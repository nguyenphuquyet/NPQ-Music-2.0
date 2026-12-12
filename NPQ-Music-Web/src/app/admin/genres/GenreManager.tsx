"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

type Genre = {
  id: string;
  name: string;
  thumbnailUrl: string | null;
  colorFrom: string;
  colorTo: string;
  order: number;
};

// Curated preset gradients — using a fixed, known list (rather than
// free-form color input) means these Tailwind utility classes actually
// exist as literal strings somewhere in the source, so Tailwind's JIT
// scanner will generate the CSS for them. If you add more presets here,
// make sure the same class names appear literally in your codebase (or
// add them to a safelist in tailwind.config.ts) — colors coming purely
// from the database as dynamic strings won't get generated otherwise.
const GRADIENTS = [
  { from: "from-slate-700", to: "to-slate-900", label: "Xám (mặc định)" },
  { from: "from-rose-600", to: "to-slate-900", label: "Hồng" },
  { from: "from-indigo-600", to: "to-slate-900", label: "Chàm" },
  { from: "from-emerald-600", to: "to-slate-900", label: "Xanh lá" },
  { from: "from-amber-600", to: "to-slate-900", label: "Vàng" },
  { from: "from-sky-600", to: "to-slate-900", label: "Xanh biển" },
  { from: "from-fuchsia-600", to: "to-slate-900", label: "Tím hồng" },
];

const inputCls =
  "w-full rounded-lg bg-black/5 dark:bg-white/10 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500/40";

export default function GenreManager({ initialGenres }: { initialGenres: Genre[] }) {
  const [genres, setGenres] = useState(initialGenres);
  const [name, setName] = useState("");
  const [thumb, setThumb] = useState("");
  const [gradientIdx, setGradientIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/genres", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          thumbnailUrl: thumb.trim() || null,
          colorFrom: GRADIENTS[gradientIdx].from,
          colorTo: GRADIENTS[gradientIdx].to,
          order: genres.length,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Không thể tạo thể loại");
      }
      const created: Genre = await res.json();
      setGenres((prev) => [...prev, created]);
      setName("");
      setThumb("");
      setGradientIdx(0);
      toast.success("Đã thêm thể loại");
    } catch (err: any) {
      toast.error(err.message || "Có lỗi xảy ra");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Xoá thể loại này?")) return;
    try {
      const res = await fetch(`/api/admin/genres/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setGenres((prev) => prev.filter((g) => g.id !== id));
      toast.success("Đã xoá thể loại");
    } catch {
      toast.error("Không thể xoá thể loại");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 p-5 grid gap-3 md:grid-cols-4"
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tên thể loại"
          className={inputCls}
        />
        <input
          value={thumb}
          onChange={(e) => setThumb(e.target.value)}
          placeholder="URL ảnh thumbnail (tuỳ chọn)"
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
          disabled={saving || !name.trim()}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white text-sm font-medium px-4 py-2 transition-colors"
        >
          <Plus size={16} /> Thêm
        </button>
      </form>

      <div className="rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 overflow-x-auto">
        <table className="w-full text-sm min-w-[480px]">
          <thead className="text-left text-xs uppercase text-slate-400 border-b border-black/5 dark:border-white/10">
            <tr>
              <th className="px-4 py-3">Tên</th>
              <th className="px-4 py-3">Màu</th>
              <th className="px-4 py-3">Thứ tự</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {genres.map((g) => (
              <tr
                key={g.id}
                className="border-b border-black/5 dark:border-white/10 last:border-0"
              >
                <td className="px-4 py-3 font-medium">{g.name}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block h-5 w-10 rounded-md bg-gradient-to-br ${g.colorFrom} ${g.colorTo}`}
                  />
                </td>
                <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{g.order}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => handleDelete(g.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:text-rose-500 transition-colors ml-auto"
                    aria-label="Xoá"
                  >
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
            {genres.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                  Chưa có thể loại nào
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
