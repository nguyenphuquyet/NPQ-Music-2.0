import { NextResponse } from "next/server";
import { getAdminUser } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

// PATCH /api/admin/users/[id] — admin cấp hoặc thu hồi quyền admin của
// một người dùng khác. Không cho tự đổi role của chính mình để tránh
// admin cuối cùng lỡ tay tự hạ quyền và bị khoá khỏi khu quản trị.
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }
  if (admin.id === params.id) {
    return NextResponse.json(
      { error: "Không thể tự đổi vai trò của chính mình." },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const role = body?.role === "ADMIN" ? "ADMIN" : "USER";

  const user = await prisma.user.update({
    where: { id: params.id },
    data: { role },
    select: { id: true, role: true },
  });

  return NextResponse.json(user);
}

// DELETE /api/admin/users/[id] — admin xoá một tài khoản người dùng.
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }
  if (admin.id === params.id) {
    return NextResponse.json(
      { error: "Không thể tự xoá tài khoản của chính mình." },
      { status: 400 }
    );
  }

  // Cascades sang Song / Playlist / Favorite / History của người này theo
  // `onDelete: Cascade` đã khai báo trong schema.prisma.
  await prisma.user.delete({ where: { id: params.id } });

  return NextResponse.json({ success: true });
}
