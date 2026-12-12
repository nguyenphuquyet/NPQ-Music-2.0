import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

// POST /api/admin/genres — admin tạo thể loại mới.
export async function POST(req: Request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "Thiếu tên thể loại." }, { status: 400 });
  }

  try {
    const genre = await prisma.genre.create({
      data: {
        name,
        thumbnailUrl: body.thumbnailUrl || null,
        colorFrom: body.colorFrom || undefined,
        colorTo: body.colorTo || undefined,
        order: Number(body.order) || 0,
      },
    });

    // /api/genres (danh sách công khai) và trang chủ đều đọc bảng Genre,
    // revalidate để thể loại mới hiện ra ngay không cần F5.
    revalidatePath("/");
    revalidatePath("/admin/genres");

    return NextResponse.json(genre, { status: 201 });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return NextResponse.json({ error: "Thể loại này đã tồn tại." }, { status: 409 });
    }
    return NextResponse.json({ error: "Không thể tạo thể loại." }, { status: 500 });
  }
}
