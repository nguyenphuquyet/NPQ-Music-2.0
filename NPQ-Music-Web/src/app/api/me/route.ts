import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mapUserMedia } from "@/lib/media";

// GET /api/me — thông tin user hiện tại lấy trực tiếp từ DB (không qua
// session/JWT), để những field hay đổi như avatarUrl luôn chính xác dù
// session cũ chưa refresh.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Bạn cần đăng nhập" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, avatarUrl: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Không tìm thấy user" }, { status: 404 });
  }

  return NextResponse.json(mapUserMedia(user));
}
