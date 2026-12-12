import Link from "next/link";
import { Music2, Users, ListMusic, Image as ImageIcon, Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";

export default async function AdminDashboardPage() {
  const [songCount, userCount, genreCount, bannerCount] = await Promise.all([
    prisma.song.count(),
    prisma.user.count(),
    prisma.genre.count(),
    prisma.banner.count(),
  ]);

  const cards = [
    { label: "Bài hát", value: songCount, icon: Music2, href: "/admin/songs" },
    { label: "Người dùng", value: userCount, icon: Users, href: "/admin/users" },
    { label: "Thể loại", value: genreCount, icon: ListMusic, href: "/admin/genres" },
    { label: "Banner", value: bannerCount, icon: ImageIcon, href: "/admin/banners" },
  ];

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Tổng quan</h1>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 p-5 hover:border-brand-500/40 transition-colors"
          >
            <c.icon size={20} className="text-brand-500 mb-3" />
            <p className="text-2xl font-bold">{c.value}</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">{c.label}</p>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/admin/songs/new"
          className="flex items-center gap-1.5 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium px-4 py-2.5 transition-colors"
        >
          <Plus size={16} /> Thêm bài hát
        </Link>
        <Link
          href="/admin/genres"
          className="flex items-center gap-1.5 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-sm font-medium px-4 py-2.5 transition-colors"
        >
          <Plus size={16} /> Thêm thể loại
        </Link>
        <Link
          href="/admin/banners"
          className="flex items-center gap-1.5 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-sm font-medium px-4 py-2.5 transition-colors"
        >
          <Plus size={16} /> Thêm banner
        </Link>
      </div>
    </div>
  );
}
