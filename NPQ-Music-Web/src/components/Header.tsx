"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Sun, Moon, Bell, Menu } from "lucide-react";
import { useTheme } from "next-themes";
import { useSession } from "next-auth/react";
import { useUIStore } from "@/store/useUIStore";
import AccountMenu from "@/components/AccountMenu";

export default function Header() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { data: session } = useSession();
  const { toggleSidebar } = useUIStore();
  const [q, setQ] = useState("");

  // next-themes chỉ biết theme thật (từ localStorage/hệ thống) sau khi đã
  // chạy ở client. Lúc server render, "theme" luôn là undefined, nên nếu
  // render Sun/Moon ngay theo "theme" sẽ ra 2 icon SVG khác cấu trúc giữa
  // server và client (Sun có <circle>, Moon thì không) -> lỗi hydration.
  // Chờ mounted rồi mới render icon thật, còn trước đó dùng placeholder
  // trung tính cùng kích thước.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    // h-[var(--header-h)]: đọc từ biến CSS khai báo trong globals.css
    // (:root), cùng nguồn với FEED_HEIGHT_CLASS trong ForYouFeed.tsx —
    // đổi chiều cao Header chỉ cần sửa 1 chỗ, không lệch với feed nữa.
    <header id="app-header" className="sticky top-0 z-30 flex items-center gap-2 md:gap-3 h-[var(--header-h)] px-3 md:px-6 bg-white/80 dark:bg-surface-dark/80 backdrop-blur-md border-b border-black/5 dark:border-white/5">
      <button
        onClick={toggleSidebar}
        className="hidden md:flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-slate-500 shrink-0"
        aria-label="Thu gọn menu"
      >
        <Menu size={20} />
      </button>

      <form onSubmit={onSearch} className="flex-1 max-w-xl">
        <div className="relative">
          <Search
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm bài hát, ca sĩ..."
            className="w-full rounded-full bg-black/5 dark:bg-white/10 pl-11 pr-4 py-2.5 text-sm outline-none
                       focus:ring-2 focus:ring-brand-500/40 transition-all placeholder:text-slate-400"
          />
        </div>
      </form>

      <div className="flex items-center gap-1.5 md:gap-2 ml-auto shrink-0">
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="h-10 w-10 flex items-center justify-center rounded-full bg-black/5 dark:bg-white/10 backdrop-blur-sm hover:bg-black/10 dark:hover:bg-white/20 md:bg-transparent md:backdrop-blur-none md:hover:bg-black/5 dark:md:bg-transparent dark:md:hover:bg-white/5 text-slate-500 transition-colors shrink-0"
          aria-label="Đổi giao diện sáng/tối"
        >
          {!mounted ? (
            <div className="h-[19px] w-[19px]" />
          ) : theme === "dark" ? (
            <Sun size={19} />
          ) : (
            <Moon size={19} />
          )}
        </button>

        {session && (
          <button
            className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-slate-500 transition-colors shrink-0"
            aria-label="Thông báo"
          >
            <Bell size={19} />
          </button>
        )}

        <div className="w-px h-6 bg-black/10 dark:bg-white/10 mx-0.5 hidden md:block" />

        <div className="hidden md:block">
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}