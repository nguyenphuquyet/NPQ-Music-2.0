"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Compass, Sparkles, ListMusic, User } from "lucide-react";

const tabs = [
  { href: "/", label: "Khám Phá", icon: Compass },
  { href: "/for-you", label: "Cho Bạn", icon: Sparkles },
  { href: "/library", label: "Thư Viện", icon: ListMusic },
  { href: "/user", label: "Của Tôi", icon: User },
];

// So khớp active cho cả các route con, ví dụ /user phải active luôn khi
// đang ở /user/[id] (vì /user chỉ redirect sang đó). Riêng "/" thì
// so khớp tuyệt đối để không bị active nhầm ở mọi trang.
function isTabActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export default function MobileTabBar() {
  const pathname = usePathname();

  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 flex items-stretch
                 bg-white/95 dark:bg-surface-dark-alt/95 backdrop-blur-md
                 border-t border-black/5 dark:border-white/5
                 pb-[env(safe-area-inset-bottom)]"
    >
      {tabs.map((tab) => {
        const active = isTabActive(pathname, tab.href);
        const Icon = tab.icon;

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5"
          >
            <Icon
              size={21}
              strokeWidth={active ? 2.5 : 2}
              className={active ? "text-brand-500" : "text-slate-400"}
            />
            <span
              className={clsx(
                "text-[10px] font-medium",
                active ? "text-brand-500" : "text-slate-400"
              )}
            >
              {tab.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
