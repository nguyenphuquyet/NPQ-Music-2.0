import { prisma } from "@/lib/prisma";

// Tỉ lệ bài "khám phá" (ngoài gu quen thuộc) luôn có mặt trong feed,
// kể cả với người đã có lịch sử nghe rõ ràng — giống phần Discover của
// Spotify/TikTok, tránh feed bị bó cứng trong vài thể loại cũ.
const EXPLORE_RATIO = 0.3;

export const songInclude = {
  // Đếm số lượt yêu thích qua quan hệ Favorite, giống /api/songs và
  // /api/songs/[id] — nếu không có dòng này thì song.favoritesCount
  // luôn undefined, ForYouFeed hiện "0" dù bảng favorite đã có dữ liệu.
  _count: { select: { favorites: true } },
  // uploader: để Player hiện tên người đã đăng bài hát thay vì
  // "artist" tự gõ.
  uploader: { select: { id: true, name: true, avatarUrl: true } },
} as const;

export function fetchPopular(take: number, excludeIds: string[] = []) {
  return prisma.song.findMany({
    where: excludeIds.length ? { id: { notIn: excludeIds } } : undefined,
    orderBy: { playCount: "desc" },
    take,
    include: songInclude,
  });
}

// excludeIds: id các bài đã đưa cho client ở (các) trang trước — dùng
// để trang sau không lặp lại bài đã gửi, ngoài việc tự loại bài đã
// nghe (playedSongIds) như logic gốc.
export async function recommendForUser(
  userId: string,
  total: number,
  excludeIds: string[] = []
) {
  // Lấy lịch sử rộng hơn (100 bài gần nhất) thay vì chỉ 20 như trước,
  // để tính TẦN SUẤT thể loại chính xác hơn — người nghe 15/20 bài gần
  // đây là Bolero phải được ưu tiên nhiều hơn hẳn người chỉ nghe 1 bài
  // Bolero rồi 19 bài EDM, dù trước đây cả 2 trường hợp đều ra kết quả
  // giống hệt nhau (chỉ lấy tập hợp thể loại, không tính trọng số).
  const history = await prisma.history.findMany({
    where: { userId },
    include: { song: true },
    orderBy: { playedAt: "desc" },
    take: 100,
  });

  // Chưa có lịch sử nghe -> coi như khách mới, trả thẳng top phổ biến.
  if (history.length === 0) {
    return fetchPopular(total, excludeIds);
  }

  // Điểm mỗi thể loại = tổng trọng số các lần nghe thuộc thể loại đó,
  // trong đó bài nghe càng gần đây trọng số càng cao (giảm tuyến tính
  // theo vị trí trong danh sách) — gu nhạc gần đây phản ánh sở thích
  // hiện tại tốt hơn lịch sử cũ.
  const genreScore = new Map<string, number>();
  history.forEach((h, i) => {
    const genre = h.song.genre;
    if (!genre) return;
    const weight = history.length - i;
    genreScore.set(genre, (genreScore.get(genre) ?? 0) + weight);
  });

  const topGenres = Array.from(genreScore.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([genre]) => genre);

  const playedSongIds = Array.from(new Set(history.map((h) => h.songId)));
  // Gộp cả bài đã nghe lẫn bài đã gửi ở trang trước — nguồn loại trừ
  // dùng xuyên suốt các bước bên dưới.
  const baseExcludeIds = Array.from(new Set([...playedSongIds, ...excludeIds]));

  const exploreCount = Math.round(total * EXPLORE_RATIO);
  const genreBudget = total - exploreCount;
  const totalGenreScore = topGenres.reduce(
    (sum, g) => sum + (genreScore.get(g) ?? 0),
    0
  );

  // Phân bổ số bài cho mỗi thể loại theo tỉ trọng điểm số tương đối —
  // thể loại nghe nhiều hơn thì được đề xuất nhiều bài hơn, thay vì
  // chia đều như cách where genre IN [...] cũ.
  const perGenre = topGenres.map((genre) => ({
    genre,
    take: Math.max(
      2,
      Math.round(((genreScore.get(genre) ?? 0) / totalGenreScore) * genreBudget)
    ),
  }));

  const genreSongs = (
    await Promise.all(
      perGenre.map(({ genre, take }) =>
        prisma.song.findMany({
          where: {
            genre,
            id: { notIn: baseExcludeIds }, // tránh gợi ý lại bài đã nghe/đã gửi
          },
          orderBy: { playCount: "desc" },
          take,
          include: songInclude,
        })
      )
    )
  ).flat();

  // Bù phần còn lại bằng bài phổ biến ngoài gu quen thuộc, để feed luôn
  // có chỗ cho khám phá mới thay vì chỉ quanh quẩn vài thể loại cũ.
  const excludeAfterGenre = [...baseExcludeIds, ...genreSongs.map((s) => s.id)];
  const popularSongs = await prisma.song.findMany({
    where: { id: { notIn: excludeAfterGenre } },
    orderBy: { playCount: "desc" },
    take: total - genreSongs.length,
    include: songInclude,
  });

  let recommended = [...genreSongs, ...popularSongs];

  // Nếu vẫn chưa đủ total bài (vd. người dùng đã nghe gần hết catalog
  // hoặc gần hết bài trong các thể loại yêu thích), KHÔNG để feed hụt —
  // lấp lại bằng bài đã nghe trước đó, vì "hết bài mới" không có nghĩa
  // là hết bài để đề xuất. Ưu tiên lấp bằng bài cũ trong đúng thể loại
  // yêu thích trước, chỉ rơi về top phổ biến chung nếu vẫn còn thiếu.
  if (recommended.length < total) {
    const selectedIds = new Set([
      ...baseExcludeIds,
      ...recommended.map((s) => s.id),
    ]);

    const oldFavoriteSongs = topGenres.length
      ? await prisma.song.findMany({
          where: {
            genre: { in: topGenres },
            id: { notIn: Array.from(selectedIds) },
          },
          orderBy: { playCount: "desc" },
          take: total - recommended.length,
          include: songInclude,
        })
      : [];
    oldFavoriteSongs.forEach((s) => selectedIds.add(s.id));
    recommended = [...recommended, ...oldFavoriteSongs];

    if (recommended.length < total) {
      const oldFallbackSongs = await prisma.song.findMany({
        where: { id: { notIn: Array.from(selectedIds) } },
        orderBy: { playCount: "desc" },
        take: total - recommended.length,
        include: songInclude,
      });
      recommended = [...recommended, ...oldFallbackSongs];
    }
  }

  // Trộn ngẫu nhiên thay vì xếp thành từng cụm theo thể loại, để cảm
  // giác "feed" tự nhiên hơn là danh sách chia khối.
  return shuffle(recommended);
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
