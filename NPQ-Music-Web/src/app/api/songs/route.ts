import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mapSongMedia } from "@/lib/media";
import { importSoundCloudTracks, ensureGenreCatalog } from "@/lib/soundcloud";

// soundcloud-core cần Node runtime (fetch/cheerio/stream của Node).
export const runtime = "nodejs";
// Kết quả tìm kiếm phụ thuộc SoundCloud + trạng thái yêu thích của
// người dùng -> không được cache tĩnh.
export const dynamic = "force-dynamic";

const SONG_INCLUDE = {
  uploader: { select: { id: true, name: true, avatarUrl: true } },
  _count: { select: { favorites: true } },
} as const;

// Gắn favoritesCount/favorited (theo user đang đăng nhập) vào từng bài.
async function decorateSongs<T extends { id: string; _count?: { favorites: number } }>(
  songs: T[],
  userId?: string
) {
  let favoritedIds = new Set<string>();
  if (userId && songs.length > 0) {
    const favs = await prisma.favorite.findMany({
      where: {
        userId,
        songId: { in: songs.map((s) => s.id) },
      },
      select: { songId: true },
    });
    favoritedIds = new Set(favs.map((f) => f.songId));
  }

  return songs.map((song) => {
    const { _count, ...rest } = song as any;
    return mapSongMedia({
      ...rest,
      favoritesCount: _count?.favorites ?? 0,
      favorited: favoritedIds.has(song.id),
    });
  });
}

/// GET /api/songs
///
/// Nguồn nhạc duy nhất là SoundCloud:
///   ?q=<từ khoá>          tìm trên SoundCloud, lưu kết quả vào DB rồi
///                         trả về (merge với bài đã có trong DB khớp q)
///   ?genre=<tên thể loại> lọc theo thể loại; nếu DB còn ít bài của thể
///                         loại đó thì tự nạp thêm từ SoundCloud
///   ?take=<số>            số lượng tối đa (mặc định 50, tối đa 100)
///   ?page=<số, bắt đầu 1> phân trang
///
/// Không có q/genre -> trả danh mục bài hát đã lưu trong DB (mới nhất
/// trước), đúng thứ tự cũ.
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;

  const { searchParams } = new URL(req.url);
  const genre = searchParams.get("genre")?.trim() || undefined;
  const q = searchParams.get("q")?.trim() || undefined;
  const takeParam = Number(searchParams.get("take"));
  const take = Number.isFinite(takeParam) && takeParam > 0 ? Math.min(takeParam, 100) : 50;
  const pageParam = Number(searchParams.get("page"));
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;

  // --- Tìm kiếm: luôn hỏi SoundCloud trước, sau đó merge với DB ---
  if (q) {
    const imported = await importSoundCloudTracks({
      query: q,
      limit: Math.min(Math.max(take, 20), 50),
    }).catch(() => []);

    const importedIds = imported.map((s) => s.id);
    const importedSongs = importedIds.length
      ? await prisma.song.findMany({
          where: { id: { in: importedIds } },
          include: SONG_INCLUDE,
        })
      : [];

    // `in` không giữ thứ tự -> sắp lại theo đúng thứ hạng tìm kiếm.
    const byId = new Map(importedSongs.map((s) => [s.id, s]));
    const ordered = importedIds
      .map((id) => byId.get(id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    // Bài đã có trong DB nhưng không nằm trong kết quả SoundCloud lần
    // này (vd bài đã import trước đó, hoặc admin thêm tay).
    const localSongs = await prisma.song.findMany({
      where: {
        OR: [{ title: { contains: q } }, { artist: { contains: q } }],
        ...(importedIds.length ? { id: { notIn: importedIds } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take,
      include: SONG_INCLUDE,
    });

    return NextResponse.json(
      await decorateSongs([...ordered, ...localSongs].slice(0, take), userId)
    );
  }

  // --- Theo thể loại: nạp thêm từ SoundCloud nếu DB còn quá ít ---
  if (genre) {
    await ensureGenreCatalog(genre, 12);
  }

  const where: any = {};
  if (genre) where.genre = genre;

  const songs = await prisma.song.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take,
    skip: (page - 1) * take,
    include: SONG_INCLUDE,
  });

  return NextResponse.json(await decorateSongs(songs, userId));
}

// Không còn nhận file tải lên. Việc thêm bài hát giờ chỉ diễn ra qua
// SoundCloud: người dùng tìm kiếm (route này tự import), admin dán link
// SoundCloud ở /api/admin/songs.
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Đã ngừng nhận tải file. Bài hát được lấy từ SoundCloud qua tìm kiếm.",
    },
    { status: 405 }
  );
}
