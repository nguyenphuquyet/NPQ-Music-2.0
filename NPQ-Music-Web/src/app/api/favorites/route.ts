import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mapSongMedia } from "@/lib/media";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json([]);

  const favorites = await prisma.favorite.findMany({
    where: { userId: session.user.id },
    include: { song: true },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(favorites.map((f) => mapSongMedia(f.song)));
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });
  }
  const { songId } = await req.json();
  if (!songId) {
    return NextResponse.json({ error: "Thiếu songId." }, { status: 400 });
  }

  const existing = await prisma.favorite.findUnique({
    where: { userId_songId: { userId: session.user.id, songId } },
  });

  if (existing) {
    await prisma.favorite.delete({ where: { id: existing.id } });
    return NextResponse.json({ favorited: false });
  } else {
    await prisma.favorite.create({
      data: { userId: session.user.id, songId },
    });
    return NextResponse.json({ favorited: true });
  }
}
