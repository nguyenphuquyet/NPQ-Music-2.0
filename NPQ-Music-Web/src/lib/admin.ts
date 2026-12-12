import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { User } from "@prisma/client";

// Trả về user hiện tại NẾU (và chỉ nếu) role của họ là "ADMIN", ngược lại
// trả về null. Role luôn được kiểm tra lại trực tiếp từ DB (không tin vào
// session/JWT), để việc thu hồi quyền admin có hiệu lực ngay lập tức mà
// không cần đợi session cũ hết hạn.
export async function getAdminUser(): Promise<User | null> {
  const session = await getServerSession(authOptions);
  console.log(">>> SESSION:", session);

  if (!session?.user?.id) {
    console.log(">>> NO SESSION / NO USER ID -> return null");
    return null;
  }

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  console.log(">>> USER FROM DB:", user);

  if (!user || user.role !== "ADMIN") {
    console.log(">>> USER NULL HOẶC ROLE SAI -> return null. role hiện tại:", user?.role);
    return null;
  }

  return user;
}