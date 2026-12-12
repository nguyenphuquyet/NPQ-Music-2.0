import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mediaUrl } from "@/lib/media";

// GET /api/playlists — playlist của user đang đăng nhập (isOwner: true)
// GHÉP thêm các playlist người dùng đã yêu thích nhưng không sở hữu (isOwner: false, favorited: true),
// để tab "Playlist" ở trang Thư viện có thể hiển thị cả 2 loại.
// Vẫn kèm songIds, coverUrl, songCount, isPublic như trước.
export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json([], { status: 200 });
  }

  const [owned, favoriteLinks] = await Promise.all([
    prisma.playlist.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, isPublic: true },
    }),
    prisma.playlistFavorite.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        playlist: { select: { id: true, name: true, isPublic: true, ownerId: true } },
      },
    }),
  ]);

  const ownedIds = new Set(owned.map((p) => p.id));
  // Bỏ qua playlist đã yêu thích nếu chính mình là chủ (đã có trong `owned` rồi, tránh trùng).
  const favorited = favoriteLinks
    .map((f) => f.playlist)
    .filter((p) => p && !ownedIds.has(p.id)) as {
    id: string;
    name: string;
    isPublic: boolean;
    ownerId: string;
  }[];

  const allPlaylists = [
    ...owned.map((p) => ({ ...p, isOwner: true, favorited: false })),
    ...favorited.map((p) => ({
      id: p.id,
      name: p.name,
      isPublic: p.isPublic,
      isOwner: false,
      favorited: true,
    })),
  ];

  const playlistIds = allPlaylists.map((p) => p.id);

  const playlistSongs = await prisma.playlistSong.findMany({
    where: { playlistId: { in: playlistIds } },
    orderBy: { addedAt: "asc" },
    select: {
      playlistId: true,
      songId: true,
      song: { select: { coverUrl: true } },
    },
  });

  const songIdsByPlaylist = new Map<string, string[]>();
  const coverByPlaylist = new Map<string, string | null>();
  for (const ps of playlistSongs) {
    const arr = songIdsByPlaylist.get(ps.playlistId) ?? [];
    arr.push(ps.songId);
    songIdsByPlaylist.set(ps.playlistId, arr);

    // Bài hát được thêm sớm nhất (addedAt asc) sẽ là ảnh đại diện playlist.
    if (!coverByPlaylist.has(ps.playlistId)) {
      coverByPlaylist.set(ps.playlistId, ps.song?.coverUrl ?? null);
    }
  }

  const result = allPlaylists.map((p) => {
    const songIds = songIdsByPlaylist.get(p.id) ?? [];
    return {
      ...p,
      songIds,
      songCount: songIds.length,
      coverUrl: mediaUrl(coverByPlaylist.get(p.id) ?? null),
    };
  });

  return NextResponse.json(result);
}

// POST /api/playlists — tạo playlist mới, body: { name: string, isPublic?: boolean }
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Bạn cần đăng nhập" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const isPublic = typeof body?.isPublic === "boolean" ? body.isPublic : false;

  if (!name) {
    return NextResponse.json({ error: "Tên playlist không hợp lệ" }, { status: 400 });
  }

  const playlist = await prisma.playlist.create({
    data: { name, ownerId: session.user.id, isPublic },
    select: { id: true, name: true, isPublic: true },
  });

  return NextResponse.json(
    { ...playlist, isOwner: true, favorited: false, songIds: [], songCount: 0, coverUrl: null },
    { status: 201 }
  );
}
