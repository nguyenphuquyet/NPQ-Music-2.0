import { prisma } from "@/lib/prisma";
import { mapSongMedia } from "@/lib/media";
import { importSoundCloudPage } from "@/lib/soundcloud";

// Trang chủ chỉ còn 1 mục "Đề Xuất" lấy từ index tìm kiếm của SoundCloud
// theo từ khoá này. Đổi 1 chỗ là đổi toàn bộ nguồn đề xuất (route API +
// lần render đầu ở server component).
export const RECOMMENDED_QUERY = "hot";

// Phải khớp PAGE_SIZE bên components/RecommendedFeed.tsx để trang đầu
// (render ở server) và các trang sau (client tự fetch) nối liền mạch,
// không lặp/thiếu bài.
export const RECOMMENDED_PAGE_SIZE = 24;

const SONG_INCLUDE = {
  uploader: { select: { id: true, name: true, avatarUrl: true } },
  _count: { select: { favorites: true } },
} as const;

export type RecommendedPage = {
  songs: any[];
  hasMore: boolean;
  page: number;
};

/// Lấy 1 trang "Đề Xuất" theo đúng index tìm kiếm SoundCloud (offset =
/// (page-1)*take). Bài lấy về được lưu vào DB rồi đọc lại kèm thông tin
/// uploader/favorites.
///
/// SoundCloud lỗi/timeout thì rơi về danh sách phổ biến trong DB để
/// trang chủ không trắng — vẫn phân trang được nên cuộn vẫn mượt.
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

  try {
    const imported = await importSoundCloudPage({
      query: RECOMMENDED_QUERY,
      limit: safeTake,
      offset,
    });
    hasMore = imported.hasMore;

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
      orderBy: [{ playCount: "desc" }, { id: "asc" }],
      skip: offset,
      take: safeTake + 1,
      include: SONG_INCLUDE,
    });
    hasMore = fallback.length > safeTake;
    rows = fallback.slice(0, safeTake);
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

  return { songs, hasMore, page: safePage };
}
