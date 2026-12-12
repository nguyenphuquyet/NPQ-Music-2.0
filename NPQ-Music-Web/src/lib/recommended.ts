import { prisma } from "@/lib/prisma";
import { mapSongMedia } from "@/lib/media";
import { importSoundCloudPage } from "@/lib/soundcloud";

// Từ khoá của index tìm kiếm SoundCloud dùng cho "Đề Xuất" lúc người
// dùng chưa có hành vi gì (khách, hoặc tài khoản mới chưa nghe/không
// yêu thích bài nào).
export const RECOMMENDED_QUERY = "hot tiktok";

// Phải khớp PAGE_SIZE bên components/RecommendedFeed.tsx để trang đầu
// (render ở server) và các trang sau (client tự fetch) nối liền mạch,
// không lặp/thiếu bài.
export const RECOMMENDED_PAGE_SIZE = 24;

const SONG_INCLUDE = {
  uploader: { select: { id: true, name: true, avatarUrl: true } },
  _count: { select: { favorites: true } },
} as const;

// Thứ tự ổn định giữa các lần gọi để offset phân trang không bị lệch
// (playCount trùng nhau rất nhiều nên cần id làm khoá phụ). Chỉ dùng cho
// khách / tài khoản chưa có hành vi; người đã có hành vi dùng thứ tự
// riêng của từng người (xem getBehaviorPage).
const BEHAVIOR_ORDER = [{ playCount: "desc" as const }, { id: "asc" as const }];

export type RecommendedMode = "behavior" | "hot" | "fallback";

export type RecommendedPage = {
  songs: any[];
  hasMore: boolean;
  page: number;
  mode: RecommendedMode;
};

/// "Gu" của một người dùng, suy ra từ chính hành vi của tài khoản đó:
///   - Thể loại / nghệ sĩ trong lịch sử nghe (200 bài gần nhất), cộng
///     điểm theo tần suất + ưu tiên nhẹ cho bài nghe gần đây.
///   - Thể loại / nghệ sĩ của bài đã yêu thích, cộng điểm mạnh hơn vì
///     đây là tín hiệu chủ động.
/// Điểm được chuẩn hoá về 0..1 theo giá trị lớn nhất để mỗi người có
/// thang điểm riêng, không phụ thuộc số bài đã nghe nhiều hay ít.
type UserTaste = {
  genre: Map<string, number>;
  artist: Map<string, number>;
  played: Set<string>;
  favorited: Set<string>;
};

async function getUserTaste(userId: string): Promise<UserTaste> {
  const [history, favorites] = await Promise.all([
    prisma.history.findMany({
      where: { userId },
      orderBy: { playedAt: "desc" },
      take: 200,
      select: {
        songId: true,
        song: { select: { genre: true, artist: true } },
      },
    }),
    prisma.favorite.findMany({
      where: { userId },
      take: 200,
      select: {
        songId: true,
        song: { select: { genre: true, artist: true } },
      },
    }),
  ]);

  const genre = new Map<string, number>();
  const artist = new Map<string, number>();

  const add = (map: Map<string, number>, key: string | null | undefined, value: number) => {
    const name = key?.trim();
    if (!name) return;
    map.set(name, (map.get(name) ?? 0) + value);
  };

  history.forEach((entry, index) => {
    // Tần suất là chính; 20 bài gần nhất được cộng thêm để phản ánh gu
    // hiện tại, nhưng không đủ mạnh để làm thứ tự feed nhảy loạn sau
    // mỗi bài vừa nghe (cuộn vô hạn vẫn ổn định).
    const weight = index < 20 ? 1.5 : 1;
    add(genre, entry.song?.genre, weight);
    add(artist, entry.song?.artist, weight);
  });

  favorites.forEach((entry) => {
    add(genre, entry.song?.genre, 3);
    add(artist, entry.song?.artist, 3);
  });

  const normalize = (map: Map<string, number>): Map<string, number> => {
    let max = 0;
    map.forEach((value) => {
      if (value > max) max = value;
    });
    if (max <= 0) return new Map();
    return new Map(Array.from(map, ([key, value]) => [key, value / max]));
  };

  return {
    genre: normalize(genre),
    artist: normalize(artist),
    played: new Set(history.map((entry) => entry.songId)),
    favorited: new Set(favorites.map((entry) => entry.songId)),
  };
}

/// Nhiễu ổn định theo cặp (user, bài), dùng làm khoá phụ khi hai bài
/// cùng điểm. Nhờ nó, hai tài khoản có gu giống hệt nhau vẫn nhận thứ
/// tự khác nhau, trong khi cùng một tài khoản tải lại trang vẫn ra đúng
/// thứ tự cũ (phân trang không nhảy).
function stableJitter(userId: string, songId: string): number {
  let hash = 0x811c9dc5; // FNV-1a 32-bit
  const input = `${userId}:${songId}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0x100000000;
}

/// 1 trang đề xuất theo hành vi, tính riêng cho [userId]:
///   - Bài đúng thể loại/nghệ sĩ trong gu của người đó được ưu tiên.
///   - Trong cùng mức hợp gu, bài phổ biến hơn đứng trước (chia "bậc"
///     thô để thứ tự không đổi liên tục khi lượt nghe tăng).
///   - Bài đã nghe/đã yêu thích bị đẩy lùi (nhưng vẫn còn ở cuối feed
///     để không bao giờ hết bài khi cuộn).
///   - Hoà điểm thì xếp theo nhiễu riêng của từng tài khoản.
async function getBehaviorPage(
  userId: string,
  page: number,
  take: number
): Promise<{ rows: any[]; hasMore: boolean; mode: RecommendedMode }> {
  const offset = (page - 1) * take;

  const taste = await getUserTaste(userId);
  if (taste.genre.size === 0 && taste.artist.size === 0) {
    // Có lịch sử nhưng toàn bài chưa gắn thể loại/nghệ sĩ -> không suy
    // ra được gu, để nơi gọi rơi về index "hot".
    return { rows: [], hasMore: false, mode: "hot" };
  }

  // Danh mục hiện chỉ vài trăm bài nên chấm điểm trong bộ nhớ là đủ
  // nhanh, đổi lại mỗi tài khoản có một thứ tự hoàn toàn riêng (SQL
  // không sắp xếp theo điểm cá nhân được).
  const catalogue = await prisma.song.findMany({
    select: { id: true, genre: true, artist: true, playCount: true },
  });

  const scored = catalogue.map((song) => {
    const genreScore = taste.genre.get(song.genre?.trim() ?? "") ?? 0;
    const artistScore = taste.artist.get(song.artist?.trim() ?? "") ?? 0;
    // Thể loại quan trọng hơn nghệ sĩ: một nghệ sĩ hiếm khi lặp lại đủ
    // nhiều để phủ kín feed.
    const affinity = genreScore * 0.7 + artistScore * 0.3;
    // Bậc phổ biến 0..4: lượt nghe tăng trong ngày hầu như không đổi
    // bậc, nên thứ tự (và phân trang) ổn định.
    const popularity = Math.min(
      4,
      Math.floor(Math.log10(1 + (song.playCount ?? 0)))
    );
    // Đã nghe / đã thích -> lùi lại nhường chỗ bài mới. Mức trừ đủ lớn để
    // bài cũ tụt xuống dưới bài mới cùng gu, nhưng vẫn không biến mất
    // khỏi feed (cuộn sâu vẫn gặp lại bài quen).
    const seenPenalty = taste.played.has(song.id) ? 30 : 0;
    const favoritePenalty = taste.favorited.has(song.id) ? 12 : 0;
    const score =
      affinity * 100 +
      popularity * 3 -
      seenPenalty -
      favoritePenalty +
      // Nhiễu riêng của từng tài khoản, đủ lớn (0..4) để hai người cùng
      // gu vẫn thấy thứ tự khác nhau, nhưng nhỏ hơn khoảng cách giữa các
      // mức hợp gu (hàng chục điểm) nên không phá vỡ "đúng gu đứng trước".
      stableJitter(userId, song.id) * 4;
    return { id: song.id, score };
  });

  scored.sort(
    (a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );

  const ids = scored.slice(offset, offset + take).map((entry) => entry.id);
  if (ids.length === 0) {
    return { rows: [], hasMore: false, mode: "behavior" };
  }

  const found = await prisma.song.findMany({
    where: { id: { in: ids } },
    include: SONG_INCLUDE,
  });
  // `in` không giữ thứ tự -> sắp lại theo đúng thứ hạng vừa tính.
  const byId = new Map(found.map((song) => [song.id, song]));
  const rows = ids
    .map((id) => byId.get(id))
    .filter((song): song is NonNullable<typeof song> => Boolean(song));

  return {
    rows,
    hasMore: offset + take < scored.length,
    mode: "behavior",
  };
}

/// Lấy 1 trang "Đề Xuất" cho trang chủ:
///   - Khách / tài khoản chưa có hành vi -> index tìm kiếm SoundCloud
///     theo từ khoá "hot tiktok" (giống nhau cho mọi người).
///   - Đã nghe nhạc / yêu thích bài -> đề xuất RIÊNG theo hành vi của
///     chính tài khoản đó (thể loại + nghệ sĩ + bài đã nghe/thích),
///     không dùng chung một danh sách cho nhiều tài khoản.
///   - SoundCloud lỗi -> rơi về bài phổ biến trong DB để trang không trắng.
export async function getRecommendedPage(
  page = 1,
  take = RECOMMENDED_PAGE_SIZE,
  userId?: string
): Promise<RecommendedPage> {
  const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  const safeTake = Math.max(1, Math.min(50, Math.floor(take) || RECOMMENDED_PAGE_SIZE));
  const offset = (safePage - 1) * safeTake;

  let rows: any[] = [];
  let hasMore = false;
  let mode: RecommendedMode = "hot";

  if (userId) {
    try {
      const behavior = await getBehaviorPage(userId, safePage, safeTake);
      if (behavior.mode === "behavior") {
        rows = behavior.rows;
        hasMore = behavior.hasMore;
        mode = "behavior";
      }
    } catch {
      // Lỗi đọc hành vi -> coi như chưa có hành vi, dùng index hot.
    }
  }

  if (mode !== "behavior") {
    try {
      const imported = await importSoundCloudPage({
        query: RECOMMENDED_QUERY,
        limit: safeTake,
        offset,
      });
      hasMore = imported.hasMore;
      mode = "hot";

      const ids = imported.songs
        .map((song) => song?.id)
        .filter((id): id is string => Boolean(id));

      if (ids.length > 0) {
        const found = await prisma.song.findMany({
          where: { id: { in: ids } },
          include: SONG_INCLUDE,
        });
        // `in` không giữ thứ tự -> sắp lại theo đúng thứ hạng SoundCloud.
        const byId = new Map(found.map((song) => [song.id, song]));
        rows = ids
          .map((id) => byId.get(id))
          .filter((song): song is NonNullable<typeof song> => Boolean(song));
      }
    } catch {
      // Dự phòng: SoundCloud không trả kết quả -> dùng bài phổ biến trong DB.
      // Lấy dư 1 bài để biết còn trang sau hay không.
      const fallback = await prisma.song.findMany({
        orderBy: BEHAVIOR_ORDER,
        skip: offset,
        take: safeTake + 1,
        include: SONG_INCLUDE,
      });
      hasMore = fallback.length > safeTake;
      rows = fallback.slice(0, safeTake);
      mode = "fallback";
    }
  }

  // Gắn favoritesCount/favorited theo user đang đăng nhập (giống
  // /api/songs) để nút tim trong SongCard hiển thị đúng.
  let favoritedIds = new Set<string>();
  if (userId && rows.length > 0) {
    const favorites = await prisma.favorite.findMany({
      where: { userId, songId: { in: rows.map((song) => song.id) } },
      select: { songId: true },
    });
    favoritedIds = new Set(favorites.map((favorite) => favorite.songId));
  }

  const songs = rows.map((song) => {
    const { _count, ...rest } = song;
    return mapSongMedia({
      ...rest,
      favoritesCount: _count?.favorites ?? 0,
      favorited: favoritedIds.has(song.id),
    });
  });

  return { songs, hasMore, page: safePage, mode };
}
