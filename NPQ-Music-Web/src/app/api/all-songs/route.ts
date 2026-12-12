import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { mapSongMedia } from "@/lib/media";

const DEFAULT_TAKE = 24;
const MAX_TAKE = 100;

// Sắp theo playCount giảm dần, giống trang chủ (Trending/Mới đăng tải).
// Thêm { id: "asc" } làm khoá phụ để thứ tự luôn ổn định giữa các lần
// gọi — nếu chỉ sort theo playCount, các bài trùng điểm (vd cùng 0
// lượt nghe) có thể đổi chỗ qua lại giữa 2 lần query kế tiếp, khiến
// skip/take bị lệch: có bài xuất hiện lại hoặc mất tích khi cuộn.
const ORDER_BY: Array<{ playCount: "desc" } | { id: "asc" }> = [
  { playCount: "desc" },
  { id: "asc" },
];

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const skip = Math.max(0, Number(searchParams.get("skip")) || 0);
  const take = Math.min(
    MAX_TAKE,
    Math.max(1, Number(searchParams.get("take")) || DEFAULT_TAKE)
  );

  // Lấy dư 1 bài để biết còn dữ liệu tiếp theo hay không, thay vì phải
  // chạy thêm 1 query COUNT riêng cho mỗi lần cuộn.
  const rows = await prisma.song.findMany({
    orderBy: ORDER_BY,
    skip,
    take: take + 1,
  });

  const hasMore = rows.length > take;
  const songs = rows.slice(0, take).map(mapSongMedia);

  return NextResponse.json({ songs, hasMore });
}
