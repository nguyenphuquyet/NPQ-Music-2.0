"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import clsx from "clsx";
import { User, LogOut, ChevronDown, LogIn, ShieldCheck } from "lucide-react";

type Me = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: string;
};

export default function AccountMenu() {
  const { data: session, status } = useSession();
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // Session chỉ dùng để biết đã đăng nhập chưa (và lấy id ban đầu).
  // Toàn bộ thông tin hiển thị (name, email, avatarUrl, role) lấy trực
  // tiếp từ DB qua /api/me, không tin vào dữ liệu trong session/JWT.
  useEffect(() => {
    if (!session) {
      setMe(null);
      return;
    }
    fetch("/api/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setMe(data ?? null))
      .catch(() => {});
  }, [session]);

  // EditProfileModal bắn event "profile:updated" (kèm name/avatarUrl mới)
  // ngay sau khi PATCH /api/profile thành công. AccountMenu không nằm
  // trong cây mà router.refresh() đụng tới (đó chỉ refresh server
  // components), nên đây là cách duy nhất để header cập nhật ngay mà
  // không cần reload cả trang.
  useEffect(() => {
    function onProfileUpdated(e: Event) {
      const detail = (e as CustomEvent<Partial<Me>>).detail;
      if (!detail) return;
      setMe((prev) => (prev ? { ...prev, ...detail } : prev));
    }
    window.addEventListener("profile:updated", onProfileUpdated);
    return () => window.removeEventListener("profile:updated", onProfileUpdated);
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  if (status === "loading") {
    return <div className="h-10 w-10 rounded-full bg-black/5 dark:bg-white/10 animate-pulse" />;
  }

  if (!session) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/login"
          className="hidden sm:inline-flex items-center rounded-full border border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5 text-sm font-medium px-4 py-2 transition-colors"
        >
          Đăng nhập
        </Link>
        <Link
          href="/register"
          className="inline-flex items-center rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium px-4 py-2 transition-colors shadow-pop"
        >
          Đăng ký
        </Link>
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-full pl-1 pr-2.5 py-1 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
      >
        <div className="h-8 w-8 rounded-full bg-brand-100 dark:bg-brand-900 text-brand-700 dark:text-brand-300 flex items-center justify-center text-sm font-semibold shrink-0 overflow-hidden">
          {me?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={me.avatarUrl}
              alt={me?.name ?? "Avatar"}
              className="h-full w-full object-cover"
            />
          ) : (
            me?.name?.[0]?.toUpperCase() ?? "U"
          )}
        </div>
        <span className="hidden lg:inline text-sm font-medium max-w-[110px] truncate">
          {me?.name}
        </span>
        <ChevronDown
          size={15}
          className={clsx("text-slate-400 transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-surface-dark-alt
                     border border-black/5 dark:border-white/10 shadow-xl py-1.5 z-50 animate-scale-in origin-top-right"
        >
          <div className="px-3.5 py-2 border-b border-black/5 dark:border-white/10 mb-1 flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-brand-100 dark:bg-brand-900 text-brand-700 dark:text-brand-300 flex items-center justify-center text-sm font-semibold shrink-0 overflow-hidden">
              {me?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={me.avatarUrl}
                  alt={me?.name ?? "Avatar"}
                  className="h-full w-full object-cover"
                />
              ) : (
                me?.name?.[0]?.toUpperCase() ?? "U"
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{me?.name}</p>
              <p className="text-xs text-slate-400 truncate">{me?.email}</p>
            </div>
          </div>

          {me?.role === "ADMIN" && (
            <MenuLink
              href="/admin"
              icon={ShieldCheck}
              label="Trang quản trị"
              onClick={() => setOpen(false)}
            />
          )}
          <MenuLink href="/user" icon={User} label="Trang cá nhân" onClick={() => setOpen(false)} />

          <button
            onClick={() => {
              setOpen(false);
              signOut({ callbackUrl: "/" });
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
          >
            <LogOut size={16} /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}

function MenuLink({
  href,
  icon: Icon,
  label,
  onClick,
}: {
  href: string;
  icon: any;
  label: string;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="flex items-center gap-2.5 px-3.5 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
    >
      <Icon size={16} className="text-slate-400" /> {label}
    </Link>
  );
}