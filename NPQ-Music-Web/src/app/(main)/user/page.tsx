import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Trang Cá Nhân",
  description: "Xem và quản lý trang cá nhân, bài hát đã đăng tải trên NPQ MUSIC.",
  alternates: {
    canonical: "/user",
  },
  robots: {
    // Trang này chỉ redirect hoặc yêu cầu đăng nhập, không có nội dung
    // riêng để index — nội dung thật nằm ở /user/[id].
    index: false,
    follow: false,
  },
};

// /profile — chuyển hướng sang /user/[id] của chính mình.
// Toàn bộ giao diện hồ sơ (bài hát đã đăng, nút đăng tải, đăng xuất...)
// giờ nằm chung ở /user/[id] để trang cá nhân và trang xem người khác
// dùng chung một logic, tránh lệch nhau về sau.
export default async function ProfilePage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return (
      <div className="flex flex-col items-center justify-center text-center gap-4 py-24 px-4">
        <h1 className="text-xl font-bold">Đăng nhập để xem trang cá nhân</h1>
        <Link
          href="/login"
          className="rounded-full bg-brand-500 hover:bg-brand-600 text-white font-medium px-6 py-2.5 transition-colors shadow-pop"
        >
          Đăng nhập ngay
        </Link>
      </div>
    );
  }

  redirect(`/user/${session.user.id}`);
}