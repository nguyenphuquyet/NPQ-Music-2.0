import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// POST /api/playlists/[id]/songs — thêm bài hát vào playlist, body: { songId: string }
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Bạn cần đăng nhập" }, { status: 401 });
  }

  const playlist = await prisma.playlist.findUnique({ where: { id: params.id } });
  if (!playlist || playlist.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Không tìm thấy playlist" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const songId = typeof body?.songId === "string" ? body.songId : "";
  if (!songId) {
    return NextResponse.json({ error: "Thiếu songId" }, { status: 400 });
  }

  const song = await prisma.song.findUnique({ where: { id: songId } });
  if (!song) {
    return NextResponse.json({ error: "Không tìm thấy bài hát" }, { status: 404 });
  }

  try {
    await prisma.playlistSong.create({
      data: { playlistId: params.id, songId },
    });
  } catch (err: any) {
    // P2002 = vi phạm unique constraint [playlistId, songId] — bài hát đã có sẵn trong playlist,
    // coi như thành công, không cần báo lỗi cho người dùng.
    if (err?.code !== "P2002") {
      return NextResponse.json({ error: "Không thể thêm bài hát" }, { status: 500 });
    }
  }

  return NextResponse.json({ success: true });
}

// DELETE /api/playlists/[id]/songs — xoá bài hát khỏi playlist, body: { songId: string }
export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Bạn cần đăng nhập" }, { status: 401 });
  }

  const playlist = await prisma.playlist.findUnique({ where: { id: params.id } });
  if (!playlist || playlist.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Không tìm thấy playlist" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const songId = typeof body?.songId === "string" ? body.songId : "";
  if (!songId) {
    return NextResponse.json({ error: "Thiếu songId" }, { status: 400 });
  }

  await prisma.playlistSong.deleteMany({
    where: { playlistId: params.id, songId },
  });

  return NextResponse.json({ success: true });
}