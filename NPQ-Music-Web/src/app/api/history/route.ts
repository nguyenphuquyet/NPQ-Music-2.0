import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mapSongMedia } from "@/lib/media";

// GET: trả danh sách bài hát đã nghe gần đây, MỖI BÀI CHỈ 1 LẦN (lần
// nghe gần nhất), sắp theo thời điểm nghe mới nhất trước.
//
// Dùng distinct: ["songId"] kết hợp orderBy: { playedAt: "desc" } —
// đây là cách Prisma khuyến nghị để lấy "bản ghi mới nhất theo từng
// nhóm": với mỗi songId, Prisma giữ lại bản ghi đầu tiên theo đúng thứ
// tự orderBy (tức bản playedAt mới nhất của bài đó), rồi toàn bộ kết
// quả vẫn được sắp theo playedAt desc. Nếu không có distinct, 1 bài
// nghe đi nghe lại nhiều lần sẽ chiếm hết danh sách thay vì hiện đa
// dạng các bài đã nghe.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json([]);

  const history = await prisma.history.findMany({
    where: { userId: session.user.id },
    include: { song: true },
    orderBy: { playedAt: "desc" },
    distinct: ["songId"],
    take: 200,
  });
  return NextResponse.json(history.map((h) => mapSongMedia(h.song)));
}

// POST: ghi 1 lượt nghe mới. Được gọi từ usePlayerStore.playSong() mỗi
// khi người dùng thật sự bắt đầu phát 1 bài — không validate gì thêm
// ngoài songId vì đây chỉ là log, không phải hành động có thể phá dữ
// liệu quan trọng.
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });
  }
  const { songId } = await req.json();
  if (!songId) {
    return NextResponse.json({ error: "Thiếu songId." }, { status: 400 });
  }

  await prisma.history.create({
    data: { userId: session.user.id, songId },
  });
  return NextResponse.json({ ok: true });
}
