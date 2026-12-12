"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

export default function SongRowActions({ id }: { id: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!confirm("Xoá bài hát này? Hành động không thể hoàn tác.")) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/songs/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Đã xoá bài hát");
      router.refresh();
    } catch {
      toast.error("Không thể xoá bài hát");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Link
        href={`/admin/songs/${id}`}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
        aria-label="Sửa"
      >
        <Pencil size={15} />
      </Link>
      <button
        onClick={handleDelete}
        disabled={deleting}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:text-rose-500 transition-colors disabled:opacity-40"
        aria-label="Xoá"
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}
