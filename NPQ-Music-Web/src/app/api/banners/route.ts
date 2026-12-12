import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Dữ liệu lấy từ DB, thay đổi khi admin sửa -> không prerender tĩnh.
export const dynamic = "force-dynamic";

/**
 * GET /api/banners — danh sách banner trang chủ, sắp theo `order asc`.
 * Không yêu cầu đăng nhập (giống GET /api/genres) — tách riêng khỏi
 * route quản trị src/app/api/admin/banners/route.ts (route đó yêu cầu
 * quyền admin và dùng để CRUD banner từ trang /admin/banners).
 *
 * Dùng đúng query mà page.tsx (trang chủ) đang chạy sẵn phía server
 * component, chỉ chuyển thành API route để app mobile (Flutter) gọi
 * được.
 *
 * LƯU Ý: `thumbnailUrl` ở đây trả về NGUYÊN dạng đang lưu trong DB,
 * KHÔNG được bọc qua `mediaUrl()` (khác với `coverUrl` của Song, đã
 * được `mapSongMedia` chuẩn hoá thành `/media/...`) — vì `MediaType`
 * trong `@/lib/media` hiện chỉ hỗ trợ avatar/cover/audio/video, chưa
 * có banner/genre (đúng như ghi chú trong page.tsx). Nếu ảnh banner
 * không hiển thị được ở phía client, cần thêm "banner" vào `MediaType`
 * rồi bọc `mediaUrl(b.thumbnailUrl)` bên dưới.
 */
export async function GET() {
  const banners = await prisma.banner.findMany({
    orderBy: { order: "asc" },
  });
  return NextResponse.json(banners);
}
