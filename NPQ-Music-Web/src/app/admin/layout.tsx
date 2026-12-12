import { redirect } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Music2,
  ListMusic,
  Image as ImageIcon,
  Users,
  ArrowLeft,
} from "lucide-react";
import { getAdminUser } from "@/lib/admin";

export const metadata = { title: "Quản trị | NPQ MUSIC" };

const navItems = [
  { href: "/admin", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/admin/songs", label: "Bài hát", icon: Music2 },
  { href: "/admin/genres", label: "Thể loại", icon: ListMusic },
  { href: "/admin/banners", label: "Banner", icon: ImageIcon },
  { href: "/admin/users", label: "Người dùng", icon: Users },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Server-side gate: anyone who isn't a logged-in ADMIN is bounced back
  // to the homepage before any admin markup or data is ever sent.
  const admin = await getAdminUser();
  if (!admin) redirect("/");

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-surface-dark text-slate-900 dark:text-white">
      {/* sticky + h-screen: aside tự "dính" theo viewport khi <main>
          bên phải dài hơn màn hình khiến cả trang cuộn (container
          ngoài chỉ có min-h-screen nên sẽ cao hơn viewport và cuộn
          theo document). overflow-y-auto để bản thân sidebar cũng
          cuộn được riêng nếu sau này navItems dài hơn viewport, thay
          vì bị cắt cụt. */}
      <aside className="hidden md:flex flex-col w-60 shrink-0 sticky top-0 h-screen overflow-y-auto border-r border-black/5 dark:border-white/10 bg-white dark:bg-surface-dark-alt">
        <div className="h-[72px] flex items-center px-5 border-b border-black/5 dark:border-white/10 gap-2">
          <p className="font-bold">NPQ MUSIC</p>
          <span className="text-xs rounded-full bg-brand-500/10 text-brand-500 px-2 py-0.5 font-medium">
            Admin
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <item.icon size={18} />
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="p-3 border-t border-black/5 dark:border-white/10">
          <p className="px-3 pb-2 text-xs text-slate-400 truncate">
            Đăng nhập: {admin.name}
          </p>
          <Link
            href="/"
            className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-slate-500 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <ArrowLeft size={16} /> Về trang chính
          </Link>
        </div>
      </aside>

      {/* Mobile top bar (simple — admin panel is desktop-first) */}
      <div className="md:hidden fixed top-0 inset-x-0 z-30 h-14 flex items-center justify-between px-4 bg-white dark:bg-surface-dark-alt border-b border-black/5 dark:border-white/10">
        <p className="font-bold text-sm">NPQ MUSIC · Admin</p>
        <Link href="/" className="text-xs text-slate-500 flex items-center gap-1">
          <ArrowLeft size={14} /> Trang chính
        </Link>
      </div>

      <main className="flex-1 min-w-0 p-5 md:p-8 pt-20 md:pt-8">{children}</main>
    </div>
  );
}