import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

// PATCH /api/admin/genres/[id] — admin sửa thể loại.
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (body?.name !== undefined) data.name = String(body.name).trim();
  if (body?.thumbnailUrl !== undefined) data.thumbnailUrl = body.thumbnailUrl || null;
  if (body?.colorFrom !== undefined) data.colorFrom = body.colorFrom;
  if (body?.colorTo !== undefined) data.colorTo = body.colorTo;
  if (body?.order !== undefined) data.order = Number(body.order) || 0;

  const genre = await prisma.genre.update({ where: { id: params.id }, data });

  revalidatePath("/");
  revalidatePath("/admin/genres");

  return NextResponse.json(genre);
}

// DELETE /api/admin/genres/[id] — admin xoá thể loại. Lưu ý: Song.genre
// là một chuỗi tự do (không phải quan hệ khoá ngoại tới Genre), nên xoá
// ở đây không đụng tới các bài hát đang mang tên thể loại đó — chúng chỉ
// đơn giản không còn khớp với thể loại nào trong danh sách nữa.
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  await prisma.genre.delete({ where: { id: params.id } });

  revalidatePath("/");
  revalidatePath("/admin/genres");

  return NextResponse.json({ success: true });
}
