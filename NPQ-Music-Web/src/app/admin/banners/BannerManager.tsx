"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

type Banner = {
  id: string;
  title: string;
  href: string;
  thumbnailUrl: string | null;
  colorFrom: string;
  colorTo: string;
  textColor: string;
  order: number;
};

// See the comment in GenreManager.tsx about why this is a fixed preset
// list rather than free-form color input (Tailwind JIT class scanning).
const GRADIENTS = [
  { from: "from-indigo-600", to: "to-slate-900", label: "Chàm (mặc định)" },
  { from: "from-rose-600", to: "to-slate-900", label: "Hồng" },
  { from: "from-emerald-600", to: "to-slate-900", label: "Xanh lá" },
  { from: "from-amber-600", to: "to-slate-900", label: "Vàng" },
  { from: "from-sky-600", to: "to-slate-900", label: "Xanh biển" },
];

const inputCls =
  "w-full rounded-lg bg-black/5 dark:bg-white/10 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500/40";

export default function BannerManager({ initialBanners }: { initialBanners: Banner[] }) {
  const [banners, setBanners] = useState(initialBanners);
  const [title, setTitle] = useState("");
  const [href, setHref] = useState("/");
  const [thumb, setThumb] = useState("");
  const [gradientIdx, setGradientIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/banners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          href: href.trim() || "/",
          thumbnailUrl: thumb.trim() || null,
          colorFrom: GRADIENTS[gradientIdx].from,
          colorTo: GRADIENTS[gradientIdx].to,
          order: banners.length,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Không thể tạo banner");
      }
      const created: Banner = await res.json();
      setBanners((prev) => [...prev, created]);
      setTitle("");
      setHref("/");
      setThumb("");
      setGradientIdx(0);
      toast.success("Đã thêm banner");
    } catch (err: any) {
      toast.error(err.message || "Có lỗi xảy ra");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Xoá banner này?")) return;
    try {
      const res = await fetch(`/api/admin/banners/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setBanners((prev) => prev.filter((b) => b.id !== id));
      toast.success("Đã xoá banner");
    } catch {
      toast.error("Không thể xoá banner");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 p-5 grid gap-3 md:grid-cols-5"
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tiêu đề banner"
          className={inputCls}
        />
        <input
          value={href}
          onChange={(e) => setHref(e.target.value)}
          placeholder="Đường dẫn (VD: /genre/pop)"
          className={inputCls}
        />
        <input
          value={thumb}
          onChange={(e) => setThumb(e.target.value)}
          placeholder="URL ảnh (tuỳ chọn)"
          className={inputCls}
        />
        <select
          value={gradientIdx}
          onChange={(e) => setGradientIdx(Number(e.target.value))}
          className={inputCls}
        >
          {GRADIENTS.map((g, i) => (
            <option key={g.from} value={i}>
              {g.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={saving || !title.trim()}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white text-sm font-medium px-4 py-2 transition-colors"
        >
          <Plus size={16} /> Thêm
        </button>
      </form>

      <div className="rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead className="text-left text-xs uppercase text-slate-400 border-b border-black/5 dark:border-white/10">
            <tr>
              <th className="px-4 py-3">Tiêu đề</th>
              <th className="px-4 py-3">Đường dẫn</th>
              <th className="px-4 py-3">Màu</th>
              <th className="px-4 py-3">Thứ tự</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {banners.map((b) => (
              <tr
                key={b.id}
                className="border-b border-black/5 dark:border-white/10 last:border-0"
              >
                <td className="px-4 py-3 font-medium">{b.title}</td>
                <td className="px-4 py-3 text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                  {b.href}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block h-5 w-10 rounded-md bg-gradient-to-br ${b.colorFrom} ${b.colorTo}`}
                  />
                </td>
                <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{b.order}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => handleDelete(b.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:text-rose-500 transition-colors ml-auto"
                    aria-label="Xoá"
                  >
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
            {banners.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  Chưa có banner nào
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
