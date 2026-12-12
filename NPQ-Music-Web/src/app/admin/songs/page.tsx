import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import SongRowActions from "./SongRowActions";

export default async function AdminSongsPage() {
  const songs = await prisma.song.findMany({
    orderBy: { createdAt: "desc" },
    take: 300,
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold">Bài hát ({songs.length})</h1>
        <Link
          href="/admin/songs/new"
          className="flex items-center gap-1.5 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium px-4 py-2 transition-colors"
        >
          <Plus size={16} /> Thêm từ SoundCloud
        </Link>
      </div>

      <div className="rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="text-left text-xs uppercase text-slate-400 border-b border-black/5 dark:border-white/10">
            <tr>
              <th className="px-4 py-3">Tên bài hát</th>
              <th className="px-4 py-3">Ca sĩ</th>
              <th className="px-4 py-3">Thể loại</th>
              <th className="px-4 py-3">Lượt phát</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {songs.map((s) => (
              <tr
                key={s.id}
                className="border-b border-black/5 dark:border-white/10 last:border-0"
              >
                <td className="px-4 py-3 font-medium">{s.title}</td>
                <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{s.artist}</td>
                <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                  {s.genre ?? "—"}
                </td>
                <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{s.playCount}</td>
                <td className="px-4 py-3 text-right">
                  <SongRowActions id={s.id} />
                </td>
              </tr>
            ))}
            {songs.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  Chưa có bài hát nào
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
