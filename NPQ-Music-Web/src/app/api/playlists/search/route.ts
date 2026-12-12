import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { mediaUrl } from "@/lib/media";

// GET /api/playlists/search?q=... — tìm PLAYLIST CÔNG KHAI (isPublic:
// true) theo tên, dùng riêng cho trang tìm kiếm. Cố tình tách route
// riêng thay vì sửa GET /api/playlists — route đó đang phục vụ mục
// đích khác (trả về playlist của CHÍNH user đang đăng nhập, dùng ở
// trang Thư viện), sửa chung dễ gây vỡ chỗ đó.
//
// LƯU Ý: giả định model Playlist có quan hệ "owner" (ownerId) và
// "songs" (PlaylistSong[], giống route /api/playlists/[id]) — khớp
// theo đúng tên đang dùng trong các route playlist khác. Nếu tên
// quan hệ trong schema.prisma khác, đổi lại 2 chỗ "owner"/"songs"
// bên dưới cho khớp.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const take = Number(searchParams.get("take") || 20);

  if (!q) {
    return NextResponse.json([]);
  }

  const playlists = await prisma.playlist.findMany({
    where: {
      isPublic: true,
      name: { contains: q },
    },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      name: true,
      owner: { select: { name: true } },
      songs: {
        orderBy: { addedAt: "asc" },
        take: 1,
        select: { song: { select: { coverUrl: true } } },
      },
      _count: { select: { songs: true } },
    },
  });

  const result = playlists.map((p) => ({
    id: p.id,
    name: p.name,
    owner: p.owner,
    coverUrl: mediaUrl(p.songs[0]?.song?.coverUrl ?? null),
    songCount: p._count.songs,
  }));

  return NextResponse.json(result);
}
