import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mapSongMedia } from "@/lib/media";
import {
  importSoundCloudPage,
  ensureGenreCatalog,
} from "@/lib/soundcloud";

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
///   ?q=<từ khoá>          tìm trên index SoundCloud (có offset, cuộn
///                         thêm được), lưu kết quả vào DB rồi trả về;
///                         trang 1 kèm thêm bài đã có trong DB khớp q
///   ?genre=<tên thể loại> lọc theo thể loại; nếu DB còn ít bài của thể
///                         loại đó thì tự nạp thêm từ SoundCloud
///   ?take=<số>            số lượng tối đa (mặc định 50, tối đa 100)
///   ?page=<số, bắt đầu 1> phân trang
///
/// Header `X-Has-More: 1|0` cho biết còn trang sau hay không (client dùng
/// để quyết định có tiếp tục cuộn tải thêm).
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

  // --- Tìm kiếm: dùng index SoundCloud có offset để cuộn thêm được.
  // Trang 1 kèm thêm bài đã lưu trong DB khớp q; nếu SoundCloud lỗi
  // (hoặc không trả bài nào ở trang 1) mới tìm trong DB như trước. ---
  if (q) {
    const scTake = Math.min(take, 49);
    const offset = (page - 1) * scTake;
    let rows: any[] = [];
    let hasMore = false;
    let fromSoundCloud = false;

    try {
      const imported = await importSoundCloudPage({
        query: q,
        limit: scTake,
        offset,
      });
      hasMore = imported.hasMore;

      const importedIds = imported.songs
        .map((song) => song?.id)
        .filter((id): id is string => Boolean(id));

      if (importedIds.length > 0) {
        fromSoundCloud = true;
        const importedSongs = await prisma.song.findMany({
          where: { id: { in: importedIds } },
          include: SONG_INCLUDE,
        });
        // `in` không giữ thứ tự -> sắp lại theo đúng thứ hạng tìm kiếm.
        const byId = new Map(importedSongs.map((s) => [s.id, s]));
        rows = importedIds
          .map((id) => byId.get(id))
          .filter((s): s is NonNullable<typeof s> => Boolean(s));

        // Chỉ trang đầu mới trộn thêm bài DB (bài import từ trước bằng
        // từ khoá khác), và chỉ khi trang SoundCloud chưa đầy: nhờ vậy
        // tổng số bài không vượt `take` (app dừng phân trang khi trang
        // cuối ngắn) và offset các trang sau vẫn khớp SoundCloud.
        if (page === 1 && rows.length < scTake) {
          const extra = await prisma.song.findMany({
            where: {
              OR: [{ title: { contains: q } }, { artist: { contains: q } }],
              id: { notIn: importedIds },
            },
            orderBy: { createdAt: "desc" },
            take: scTake - rows.length,
            include: SONG_INCLUDE,
          });
          rows = [...rows, ...extra];
        }
      }
    } catch {
      fromSoundCloud = false;
    }

    if (!fromSoundCloud) {
      // Hết kết quả SoundCloud ở trang sâu -> dừng, không lấy đè từ DB
      // (tránh lặp lại bài của các trang trước).
      if (page > 1) {
        return NextResponse.json([], { headers: { "X-Has-More": "0" } });
      }

      const found = await prisma.song.findMany({
        where: { OR: [{ title: { contains: q } }, { artist: { contains: q } }] },
        orderBy: { createdAt: "desc" },
        take: scTake + 1,
        include: SONG_INCLUDE,
      });
      hasMore = found.length > scTake;
      rows = found.slice(0, scTake);
    }

    return NextResponse.json(await decorateSongs(rows, userId), {
      headers: { "X-Has-More": hasMore ? "1" : "0" },
    });
  }

  // --- Theo thể loại: nạp thêm từ SoundCloud nếu DB còn quá ít ---
  if (genre) {
    await ensureGenreCatalog(genre, 12);
  }

  const where: any = {};
  if (genre) where.genre = genre;

  const found = await prisma.song.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: take + 1,
    skip: (page - 1) * take,
    include: SONG_INCLUDE,
  });
  const hasMore = found.length > take;
  const songs = found.slice(0, take);

  return NextResponse.json(await decorateSongs(songs, userId), {
    headers: { "X-Has-More": hasMore ? "1" : "0" },
  });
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
