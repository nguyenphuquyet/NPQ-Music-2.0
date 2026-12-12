import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { mediaUrl } from "@/lib/media";

// GET /api/users/search?q=... — tìm người dùng (người đăng bài) theo
// tên, dùng cho trang tìm kiếm. Không yêu cầu đăng nhập.
//
// LƯU Ý: giả định model User có quan hệ ngược "songs" tới Song (khớp
// với Song.uploader trong /api/songs). Nếu trong schema.prisma tên
// quan hệ này khác (vd "uploadedSongs"), đổi lại chỗ "_count.songs"
// bên dưới cho khớp.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const take = Number(searchParams.get("take") || 20);

  if (!q) {
    return NextResponse.json([]);
  }

  const users = await prisma.user.findMany({
    where: { name: { contains: q } },
    take,
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      _count: { select: { songs: true } },
    },
  });

  const result = users.map((u) => ({
    id: u.id,
    name: u.name,
    avatarUrl: mediaUrl(u.avatarUrl),
    songCount: u._count.songs,
  }));

  return NextResponse.json(result);
}
