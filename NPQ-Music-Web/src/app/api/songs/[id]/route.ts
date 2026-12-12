import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mapSongMedia } from "@/lib/media";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);

  const song = await prisma.song.findUnique({
    where: { id: params.id },
    include: {
      uploader: { select: { id: true, name: true, avatarUrl: true } },
      _count: { select: { favorites: true } },
    },
  });
  if (!song) {
    return NextResponse.json({ error: "Không tìm thấy bài hát." }, { status: 404 });
  }

  let favorited = false;
  if (session?.user?.id) {
    const existing = await prisma.favorite.findFirst({
      where: { userId: session.user.id, songId: song.id },
      select: { id: true },
    });
    favorited = Boolean(existing);
  }

  const { _count, ...rest } = song as any;

  return NextResponse.json(
    mapSongMedia({
      ...rest,
      favoritesCount: _count.favorites,
      favorited,
    })
  );
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const body = await req.json().catch(() => ({}));

  if (body?.action === "increment-play") {
    const session = await getServerSession(authOptions);
    const song = await prisma.song.update({
      where: { id: params.id },
      data: { playCount: { increment: 1 } },
    });

    if (session?.user?.id) {
      await prisma.history.create({
        data: { userId: session.user.id, songId: params.id },
      });
    }
    return NextResponse.json(mapSongMedia(song));
  }

  return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
}

// Người dùng không còn tự đăng/xoá bài hát (nguồn nhạc là SoundCloud).
// Việc xoá bài hát chỉ còn qua trang quản trị: /api/admin/songs/[id].
export async function DELETE() {
  return NextResponse.json(
    { error: "Bài hát lấy từ SoundCloud, chỉ quản trị viên mới có thể xoá." },
    { status: 405 }
  );
}
