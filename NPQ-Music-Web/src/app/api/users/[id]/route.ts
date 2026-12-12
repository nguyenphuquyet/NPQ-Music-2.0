import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { mapSongMedia, mapUserMedia } from "@/lib/media";

// Public profile for mobile/web clients. Never expose email, password or role.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await prisma.user.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, avatarUrl: true },
  });
  if (!user) return NextResponse.json({ error: "Không tìm thấy người dùng" }, { status: 404 });
  const songs = await prisma.song.findMany({ where: { uploaderId: user.id }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ ...mapUserMedia(user), songs: songs.map(mapSongMedia),
    songCount: songs.length, totalPlays: songs.reduce((sum, song) => sum + song.playCount, 0) });
}
