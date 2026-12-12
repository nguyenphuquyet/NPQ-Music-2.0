import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

// POST /api/admin/banners — admin tạo banner mới.
export async function POST(req: Request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) {
    return NextResponse.json({ error: "Thiếu tiêu đề banner." }, { status: 400 });
  }

  const banner = await prisma.banner.create({
    data: {
      title,
      href: body.href || "/",
      thumbnailUrl: body.thumbnailUrl || null,
      colorFrom: body.colorFrom || undefined,
      colorTo: body.colorTo || undefined,
      textColor: body.textColor || undefined,
      order: Number(body.order) || 0,
    },
  });

  revalidatePath("/");
  revalidatePath("/admin/banners");

  return NextResponse.json(banner, { status: 201 });
}
