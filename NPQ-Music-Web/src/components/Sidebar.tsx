"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import clsx from "clsx";
import {
  Compass,
  Sparkles,
  User,
  Heart,
  History,
  ListMusic,
  Plus,
} from "lucide-react";
import { useUIStore } from "@/store/useUIStore";
import { usePlaylistStore } from "@/store/usePlaylistStore";
import { Suspense, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import CreatePlaylistModal from "@/components/CreatePlaylistModal";

const navItems = [
  { href: "/", label: "Khám Phá", icon: Compass },
  { href: "/for-you", label: "Dành Cho Bạn", icon: Sparkles },
  { href: "/user", label: "Của Tôi", icon: User },
];

const libraryItems = [
  { href: "/library?tab=favorites", label: "Bài Hát Yêu Thích", icon: Heart },
  { href: "/library?tab=history", label: "Nghe Gần Đây", icon: History },
  { href: "/library?tab=playlists", label: "Playlist Của Tôi", icon: ListMusic },
];

// So khớp active cho cả các route con, ví dụ /user phải active luôn khi
// đang ở /user/[id] (vì /user chỉ redirect sang đó). Riêng "/" thì
// so khớp tuyệt đối để không bị active nhầm ở mọi trang.
function isNavActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

// Sidebar KHÔNG bọc Suspense ở ngoài cùng nữa. usePathname không cần
// Suspense, chỉ useSearchParams mới cần -> hook đó bị cô lập trong
// LibrarySection bên dưới. Nhờ vậy logo, nav chính, playlist render
// ngay lập tức mỗi lần load/chuyển trang, không bị pop/giật.
export default function Sidebar() {
  const pathname = usePathname();
  const { sidebarCollapsed } = useUIStore();

  return (
    <aside
      className={clsx(
        "hidden md:flex flex-col shrink-0 sticky top-0 z-40",
        // Sidebar có khối logo riêng cao 72px ở ngay trong nó (bên dưới),
        // đứng NGANG HÀNG với Header chứ không nằm dưới Header — tức
        // Sidebar trải dài từ y=0 (đỉnh viewport) chứ không bị Header
        // chiếm mất 72px đầu như cột content bên phải. Vì vậy chỉ cần
        // trừ đúng chiều cao Player (84px, khai báo tường minh ở
        // Player.tsx: md:h-[84px]) — KHÔNG trừ thêm Header nữa.
        "h-[calc(100vh-84px)]",
        "bg-white dark:bg-surface-dark-alt border-r border-black/5 dark:border-white/5",
        "transition-[width] duration-300 ease-in-out",
        sidebarCollapsed ? "w-[84px]" : "w-[248px]"
      )}
    >
      {/* Logo */}
      <div
        className={clsx(
          "flex items-center gap-2 h-[72px] shrink-0",
          // Khi collapsed phải justify-center + bỏ px-4 cố định, giống
          // hệt logic của SidebarLink bên dưới (justify-center px-0),
          // nếu không icon logo sẽ lệch tâm ~8px so với các icon nav.
          sidebarCollapsed ? "justify-center px-0" : "px-4"
        )}
      >
        <div className="relative flex h-9 w-9 items-center justify-center rounded-xl overflow-hidden shadow-pop shrink-0">
          <Image
            src="/img/logo.png"
            alt="NPQ Music"
            fill
            sizes="36px"
            className="object-cover"
            priority
          />
        </div>
        {!sidebarCollapsed && (
          <div className="overflow-hidden animate-fade-in">
            <p className="font-bold leading-tight text-[15px]">NPQ MUSIC</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight whitespace-nowrap">
              Mạng Xã Hội Âm Nhạc
            </p>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-1">
        {navItems.map((item) => {
          const active = isNavActive(pathname, item.href);
          return (
            <SidebarLink
              key={item.href}
              href={item.href}
              icon={item.icon}
              label={item.label}
              active={active}
              collapsed={sidebarCollapsed}
            />
          );
        })}

        <div className="mt-6">
          {!sidebarCollapsed && (
            <p className="px-3 mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Thư Viện
            </p>
          )}
          <LibrarySection pathname={pathname} collapsed={sidebarCollapsed} />
        </div>

        {!sidebarCollapsed && <PlaylistSection pathname={pathname} />}
      </nav>
    </aside>
  );
}

// Chỉ phần này cần useSearchParams -> chỉ phần này cần Suspense.
// Fallback render CÙNG danh sách link (chưa xác định active), không
// phải null, nên không có khoảng trống/giật khi suspend hay resuspend
// lúc chuyển trang.
function LibrarySection({
  pathname,
  collapsed,
}: {
  pathname: string;
  collapsed: boolean;
}) {
  return (
    <Suspense
      fallback={<LibraryLinks pathname={pathname} collapsed={collapsed} activeHref="" />}
    >
      <LibrarySectionInner pathname={pathname} collapsed={collapsed} />
    </Suspense>
  );
}

function LibrarySectionInner({
  pathname,
  collapsed,
}: {
  pathname: string;
  collapsed: boolean;
}) {
  const searchParams = useSearchParams();
  const activeLibraryHref =
    pathname === "/library" ? `/library?tab=${searchParams.get("tab") ?? "favorites"}` : "";
  return <LibraryLinks pathname={pathname} collapsed={collapsed} activeHref={activeLibraryHref} />;
}

function LibraryLinks({
  pathname,
  collapsed,
  activeHref,
}: {
  pathname: string;
  collapsed: boolean;
  activeHref: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      {libraryItems.map((item) => (
        <SidebarLink
          key={item.href}
          href={item.href}
          icon={item.icon}
          label={item.label}
          active={activeHref === item.href}
          collapsed={collapsed}
        />
      ))}
    </div>
  );
}

function PlaylistSection({ pathname }: { pathname: string }) {
  const { data: session } = useSession();
  const { playlists, loading, fetchPlaylists, addPlaylist, reset } = usePlaylistStore();
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    if (session) {
      fetchPlaylists();
    } else {
      reset();
    }
  }, [session, fetchPlaylists, reset]);

  if (!session) return null;

  // API /api/playlists trả về cả playlist do mình tạo (isOwner: true) lẫn
  // playlist đã yêu thích của người khác (favorited: true, isOwner: false).
  const created = playlists.filter((p) => p.isOwner !== false);
  const favorited = playlists.filter((p) => p.isOwner === false && p.favorited);

  return (
    <>
      <div className="mt-6">
        <div className="flex items-center justify-between px-3 mb-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Playlist Đã Tạo
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/5 hover:text-brand-500 transition-colors"
            aria-label="Tạo playlist mới"
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="flex flex-col gap-0.5">
          {loading && playlists.length === 0 && (
            <div className="px-3 py-1.5">
              <div className="h-3.5 w-24 rounded bg-black/5 dark:bg-white/10 animate-pulse" />
            </div>
          )}

          {!loading && created.length === 0 && (
            <p className="px-3 py-1.5 text-xs text-slate-400">Chưa có playlist nào</p>
          )}

          {created.map((p) => (
            <PlaylistLink key={p.id} playlist={p} pathname={pathname} />
          ))}
        </div>
      </div>

      {!loading && favorited.length > 0 && (
        <div className="mt-6">
          <p className="px-3 mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Playlist Yêu Thích
          </p>
          <div className="flex flex-col gap-0.5">
            {favorited.map((p) => (
              <PlaylistLink key={p.id} playlist={p} pathname={pathname} />
            ))}
          </div>
        </div>
      )}

      <CreatePlaylistModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={addPlaylist}
      />
    </>
  );
}

function PlaylistLink({
  playlist,
  pathname,
}: {
  playlist: { id: string; name: string };
  pathname: string;
}) {
  const href = `/playlist/${playlist.id}`;
  const active = pathname === href;
  return (
    <Link
      href={href}
      className={clsx(
        "truncate rounded-lg px-3 py-1.5 text-sm transition-colors",
        active
          ? "text-brand-600 dark:text-brand-300 font-medium"
          : "text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5"
      )}
    >
      {playlist.name}
    </Link>
  );
}

function SidebarLink({
  href,
  icon: Icon,
  label,
  active,
  collapsed,
}: {
  href: string;
  icon: any;
  label: string;
  active: boolean;
  collapsed: boolean;
}) {
  return (
    <Link
      href={href}
      title={collapsed ? label : undefined}
      className={clsx(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
        collapsed && "justify-center px-0",
        active
          ? "bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300"
          : "text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5"
      )}
    >
      {active && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-brand-500" />
      )}
      <Icon size={20} className="shrink-0" strokeWidth={active ? 2.5 : 2} />
      {!collapsed && <span className="whitespace-nowrap">{label}</span>}
    </Link>
  );
}