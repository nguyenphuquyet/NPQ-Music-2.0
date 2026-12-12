import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { saveUploadedFile, deleteUploadedFile, mapUserMedia } from "@/lib/media";

// Dùng fs (ghi file lên disk qua saveUploadedFile) -> bắt buộc chạy ở
// Node.js runtime, không được để Next tự chọn Edge runtime.
export const runtime = "nodejs";

const MAX_AVATAR_SIZE = 5 * 1024 * 1024; // 5MB, khớp giới hạn client
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

// PATCH /api/profile — chỉ sửa CHÍNH hồ sơ của user đang đăng nhập (id
// lấy từ session, không nhận id từ client để tránh sửa hộ người khác).
// Nhận multipart/form-data:
//   - name: string (bắt buộc)
//   - avatar: File (tuỳ chọn) — nếu có thì lưu avatar mới
//   - removeAvatar: "true" (tuỳ chọn) — nếu không gửi avatar mới và cờ
//     này = true thì xoá avatar hiện tại (đưa về chữ cái đầu tên)
export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const name = formData.get("name");
  if (typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "Tên không được để trống" }, { status: 400 });
  }
  const trimmedName = name.trim().slice(0, 50);

  const avatarFile = formData.get("avatar");
  const removeAvatar = formData.get("removeAvatar") === "true";

  const data: { name: string; avatarUrl?: string | null } = { name: trimmedName };

  // Lấy avatar hiện tại trước (path tương đối, vd "avatar/abc.jpg"),
  // dùng để dọn file cũ sau khi ghi file mới thành công hoặc khi xoá.
  const existing = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { avatarUrl: true },
  });

  if (avatarFile instanceof File && avatarFile.size > 0) {
    const ext = ALLOWED_TYPES[avatarFile.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Chỉ nhận ảnh JPG, PNG, WEBP hoặc GIF" },
        { status: 400 }
      );
    }
    if (avatarFile.size > MAX_AVATAR_SIZE) {
      return NextResponse.json({ error: "Ảnh tối đa 5MB" }, { status: 400 });
    }

    // saveUploadedFile tự tạo storage/uploads/avatar/ nếu chưa có, ghi
    // file với tên random (tránh đụng tên/path traversal từ tên file
    // gốc do client gửi lên), trả về path tương đối để lưu vào DB.
    data.avatarUrl = await saveUploadedFile("avatar", avatarFile, ext);
  } else if (removeAvatar) {
    data.avatarUrl = null;
  }

  const updated = await prisma.user.update({
    where: { id: session.user.id },
    data,
    select: { id: true, name: true, avatarUrl: true },
  });

  // Dọn file avatar cũ SAU KHI update DB thành công — best-effort, lỗi
  // xoá file không nên làm fail cả request (avatar mới đã lưu và DB đã
  // cập nhật đúng rồi).
  if (
    data.avatarUrl !== undefined &&
    existing?.avatarUrl &&
    existing.avatarUrl !== data.avatarUrl
  ) {
    await deleteUploadedFile(existing.avatarUrl);
  }

  return NextResponse.json({ user: mapUserMedia(updated) });
}
