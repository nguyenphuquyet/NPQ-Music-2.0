import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mapSongMedia } from "@/lib/media";

// GET /api/playlists/[id] — chi tiết 1 playlist kèm danh sách bài hát.
// Chủ sở hữu luôn xem được; người khác chỉ xem được nếu playlist đang công khai
// (cần thiết để tính năng "yêu thích playlist" hoạt động với playlist của người khác).
// Kèm favorited/favoritesCount để trang chi tiết hiển thị đúng trạng thái nút Tim.
export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;

  const playlist = await prisma.playlist.findUnique({
    where: { id: params.id },
    include: {
      songs: {
        orderBy: { addedAt: "asc" },
        include: { song: true },
      },
    },
  });

  const isOwner = !!userId && playlist?.ownerId === userId;

  if (!playlist || (!playlist.isPublic && !isOwner)) {
    return NextResponse.json({ error: "Không tìm thấy playlist" }, { status: 404 });
  }

  const [favoritesCount, favorited] = await Promise.all([
    prisma.playlistFavorite.count({ where: { playlistId: playlist.id } }),
    userId
      ? prisma.playlistFavorite
          .findUnique({
            where: { userId_playlistId: { userId, playlistId: playlist.id } },
          })
          .then(Boolean)
      : Promise.resolve(false),
  ]);

  return NextResponse.json({
    id: playlist.id,
    name: playlist.name,
    isPublic: playlist.isPublic,
    isOwner,
    favorited,
    favoritesCount,
    songs: playlist.songs.map((ps) => mapSongMedia(ps.song)),
  });
}

// PATCH /api/playlists/[id] — đổi tên và/hoặc bật/tắt công khai, chỉ chủ sở hữu,
// body: { name?: string, isPublic?: boolean } — cho phép gửi 1 trong 2 hoặc cả 2.
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Bạn cần đăng nhập" }, { status: 401 });
  }

  const existing = await prisma.playlist.findUnique({ where: { id: params.id } });
  if (!existing || existing.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Không tìm thấy playlist" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);

  const data: { name?: string; isPublic?: boolean } = {};

  if (body?.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Tên playlist không hợp lệ" }, { status: 400 });
    }
    data.name = name;
  }

  if (body?.isPublic !== undefined) {
    if (typeof body.isPublic !== "boolean") {
      return NextResponse.json({ error: "isPublic không hợp lệ" }, { status: 400 });
    }
    data.isPublic = body.isPublic;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Không có gì để cập nhật" }, { status: 400 });
  }

  const updated = await prisma.playlist.update({
    where: { id: params.id },
    data,
    select: { id: true, name: true, isPublic: true },
  });

  return NextResponse.json(updated);
}

// DELETE /api/playlists/[id] — xoá playlist, chỉ chủ sở hữu
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Bạn cần đăng nhập" }, { status: 401 });
  }

  const existing = await prisma.playlist.findUnique({ where: { id: params.id } });
  if (!existing || existing.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Không tìm thấy playlist" }, { status: 404 });
  }

  await prisma.playlist.delete({ where: { id: params.id } });
  return NextResponse.json({ success: true });
}
