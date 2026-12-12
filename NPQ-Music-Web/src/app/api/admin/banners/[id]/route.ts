import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

// PATCH /api/admin/banners/[id] — admin sửa banner.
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
  if (body?.title !== undefined) data.title = String(body.title).trim();
  if (body?.href !== undefined) data.href = body.href || "/";
  if (body?.thumbnailUrl !== undefined) data.thumbnailUrl = body.thumbnailUrl || null;
  if (body?.colorFrom !== undefined) data.colorFrom = body.colorFrom;
  if (body?.colorTo !== undefined) data.colorTo = body.colorTo;
  if (body?.textColor !== undefined) data.textColor = body.textColor;
  if (body?.order !== undefined) data.order = Number(body.order) || 0;

  const banner = await prisma.banner.update({ where: { id: params.id }, data });

  revalidatePath("/");
  revalidatePath("/admin/banners");

  return NextResponse.json(banner);
}

// DELETE /api/admin/banners/[id] — admin xoá banner.
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  await prisma.banner.delete({ where: { id: params.id } });

  revalidatePath("/");
  revalidatePath("/admin/banners");

  return NextResponse.json({ success: true });
}
