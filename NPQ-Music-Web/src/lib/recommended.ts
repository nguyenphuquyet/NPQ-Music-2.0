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
// (playCount trùng nhau rất nhiều nên cần id làm khoá phụ).
const BEHAVIOR_ORDER = [{ playCount: "desc" as const }, { id: "asc" as const }];

export type RecommendedMode = "behavior" | "hot" | "fallback";

export type RecommendedPage = {
  songs: any[];
  hasMore: boolean;
  page: number;
  mode: RecommendedMode;
};

/// Suy ra "gu" của người dùng từ hành vi thật:
///   - Lịch sử nghe (100 bài gần nhất): bài càng mới nghe trọng số càng
///     cao, cộng dồn theo thể loại.
///   - Bài đã yêu thích: tín hiệu mạnh hơn 1 lượt nghe, cộng thêm điểm.
/// Trả về tối đa 5 thể loại điểm cao nhất (bỏ qua bài không có genre).
async function getUserTopGenres(userId: string): Promise<string[]> {
  const [history, favorites] = await Promise.all([
    prisma.history.findMany({
      where: { userId },
      orderBy: { playedAt: "desc" },
      take: 100,
      select: { song: { select: { genre: true } } },
    }),
    prisma.favorite.findMany({
      where: { userId },
      take: 100,
      select: { song: { select: { genre: true } } },
    }),
  ]);

  const score = new Map<string, number>();

  history.forEach((entry, index) => {
    const genre = entry.song?.genre?.trim();
    if (!genre) return;
    // Bài nghe gần đây phản ánh sở thích hiện tại tốt hơn bài nghe cũ.
    score.set(genre, (score.get(genre) ?? 0) + (history.length - index));
  });

  favorites.forEach((entry) => {
    const genre = entry.song?.genre?.trim();
    if (!genre) return;
    score.set(genre, (score.get(genre) ?? 0) + 5);
  });

  return Array.from(score.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([genre]) => genre);
}

/// 1 trang đề xuất theo hành vi. Thứ tự cố định (ổn định qua các lần
/// gọi) để cuộn vô hạn không bị trùng/thiếu:
///   1. Bài thuộc các thể loại người dùng hay nghe/yêu thích, phổ biến
///      trước.
///   2. Hết bài trong gu thì nối sang phần còn lại của thư viện (khám
///      phá), cũng theo độ phổ biến.
async function getBehaviorPage(
  userId: string,
  page: number,
  take: number
): Promise<{ rows: any[]; hasMore: boolean; mode: RecommendedMode }> {
  const offset = (page - 1) * take;

  const topGenres = await getUserTopGenres(userId);
  if (topGenres.length === 0) {
    // Có lịch sử nhưng toàn bài chưa gắn genre -> không suy ra được gu,
    // để nơi gọi rơi về index "hot".
    return { rows: [], hasMore: false, mode: "hot" };
  }

  const genreWhere = { genre: { in: topGenres } };
  // Đếm để biết offset đang nằm trong phần "đúng gu" hay đã sang phần
  // khám phá; chỉ 1 COUNT, không tải cả bảng về.
  const genreCount = await prisma.song.count({ where: genreWhere });

  const rows: any[] = [];

  // Lấy dư 1 bài để biết còn trang sau hay không.
  if (offset < genreCount) {
    const genreRows = await prisma.song.findMany({
      where: genreWhere,
      orderBy: BEHAVIOR_ORDER,
      skip: offset,
      take: take + 1,
      include: SONG_INCLUDE,
    });
    rows.push(...genreRows);
  }

  if (rows.length < take + 1) {
    // `genre: { notIn: [...] }` một mình sẽ loại luôn bài genre NULL
    // (SQL NOT IN gặp NULL trả NULL) -> phải OR thêm genre: null.
    const restRows = await prisma.song.findMany({
      where: { OR: [{ genre: null }, { genre: { notIn: topGenres } }] },
      orderBy: BEHAVIOR_ORDER,
      skip: Math.max(0, offset - genreCount),
      take: take + 1 - rows.length,
      include: SONG_INCLUDE,
    });
    rows.push(...restRows);
  }

  return { rows: rows.slice(0, take), hasMore: rows.length > take, mode: "behavior" };
}

/// Lấy 1 trang "Đề Xuất" cho trang chủ:
///   - Khách / tài khoản chưa có hành vi -> index tìm kiếm SoundCloud
///     theo từ khoá "hot" (như trước).
///   - Đã nghe nhạc / yêu thích bài -> đề xuất theo hành vi (thể loại
///     hợp gu trước, hết gu thì khám phá phần còn lại).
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
