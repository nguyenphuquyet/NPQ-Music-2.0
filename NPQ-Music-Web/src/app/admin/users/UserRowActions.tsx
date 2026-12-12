"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

export default function UserRowActions({
  id,
  role,
  isSelf,
}: {
  id: string;
  role: string;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggleRole() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: role === "ADMIN" ? "USER" : "ADMIN" }),
      });
      if (!res.ok) throw new Error();
      toast.success("Đã cập nhật vai trò");
      router.refresh();
    } catch {
      toast.error("Không thể cập nhật vai trò");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (
      !confirm(
        "Xoá người dùng này? Toàn bộ bài hát, playlist của họ cũng sẽ bị xoá."
      )
    )
      return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Đã xoá người dùng");
      router.refresh();
    } catch {
      toast.error("Không thể xoá người dùng");
    } finally {
      setBusy(false);
    }
  }

  if (isSelf) {
    return <span className="text-xs text-slate-400">Tài khoản của bạn</span>;
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <button
        onClick={toggleRole}
        disabled={busy}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-brand-500 transition-colors disabled:opacity-40"
        aria-label="Đổi vai trò"
        title={role === "ADMIN" ? "Thu hồi quyền admin" : "Cấp quyền admin"}
      >
        {role === "ADMIN" ? <ShieldOff size={15} /> : <ShieldCheck size={15} />}
      </button>
      <button
        onClick={handleDelete}
        disabled={busy}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:text-rose-500 transition-colors disabled:opacity-40"
        aria-label="Xoá"
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}
