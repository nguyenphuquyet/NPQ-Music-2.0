import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getRecommendedPage,
  RECOMMENDED_PAGE_SIZE,
} from "@/lib/recommended";

// Gọi SoundCloud (fetch/undici) -> bắt buộc Node runtime.
export const runtime = "nodejs";
// Kết quả phụ thuộc SoundCloud + trạng thái yêu thích của user.
export const dynamic = "force-dynamic";

/// GET /api/recommended?page=<n>&take=<số>
///
/// 1 trang của mục "Đề Xuất" ở trang chủ. Dữ liệu lấy theo index tìm
/// kiếm SoundCloud với từ khoá "hot" (xem lib/recommended.ts), bài nào
/// chưa có thì import vào DB rồi trả ra.
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const { searchParams } = new URL(req.url);

  const pageParam = Number(searchParams.get("page"));
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;

  const takeParam = Number(searchParams.get("take"));
  const take =
    Number.isFinite(takeParam) && takeParam > 0
      ? Math.min(takeParam, 50)
      : RECOMMENDED_PAGE_SIZE;

  const { songs, hasMore, mode } = await getRecommendedPage(
    page,
    take,
    session?.user?.id
  );

  return NextResponse.json({ songs, hasMore, page, mode });
}
