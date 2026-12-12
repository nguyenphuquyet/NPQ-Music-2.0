import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
// ⚠️ Đổi import này cho khớp với route /api/favorites (bài hát) hiện có của bạn —
// ví dụ "@/lib/auth" hoặc "@/app/api/auth/[...nextauth]/route", tuỳ dự án đặt ở đâu.
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id as string | undefined;

  if (!userId) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const playlistId = params.id;

  const playlist = await prisma.playlist.findUnique({
    where: { id: playlistId },
    select: { id: true, ownerId: true, isPublic: true },
  });

  if (!playlist) {
    return NextResponse.json({ error: "Không tìm thấy playlist" }, { status: 404 });
  }

  // Chỉ chủ sở hữu hoặc playlist công khai mới được yêu thích.
  if (!playlist.isPublic && playlist.ownerId !== userId) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const existing = await prisma.playlistFavorite.findUnique({
    where: { userId_playlistId: { userId, playlistId } },
  });

  if (existing) {
    await prisma.playlistFavorite.delete({ where: { id: existing.id } });
  } else {
    await prisma.playlistFavorite.create({ data: { userId, playlistId } });
  }

  const favoritesCount = await prisma.playlistFavorite.count({
    where: { playlistId },
  });

  return NextResponse.json({ favorited: !existing, favoritesCount });
}

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id as string | undefined;

  const [favoritesCount, favorited] = await Promise.all([
    prisma.playlistFavorite.count({ where: { playlistId: params.id } }),
    userId
      ? prisma.playlistFavorite
          .findUnique({
            where: { userId_playlistId: { userId, playlistId: params.id } },
          })
          .then(Boolean)
      : Promise.resolve(false),
  ]);

  return NextResponse.json({ favorited, favoritesCount });
}
