import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Dữ liệu lấy từ DB, thay đổi khi admin sửa -> không prerender tĩnh.
export const dynamic = "force-dynamic";

// GET /api/genres — danh sách thể loại nhạc, dùng cho trang thể loại
// và các nơi khác cần liệt kê Genre.
export async function GET() {
  const genres = await prisma.genre.findMany({
    orderBy: { order: "asc" },
    select: {
      id: true,
      name: true,
      thumbnailUrl: true,
      colorFrom: true,
      colorTo: true,
    },
  });

  return NextResponse.json(genres);
}