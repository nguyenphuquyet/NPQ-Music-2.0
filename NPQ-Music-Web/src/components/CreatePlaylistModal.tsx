"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Lock, Globe2 } from "lucide-react";
import toast from "react-hot-toast";
import clsx from "clsx";

export type Playlist = { id: string; name: string; isPublic?: boolean; [key: string]: any };

export default function CreatePlaylistModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (playlist: Playlist) => void;
}) {
  const [name, setName] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [creating, setCreating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Chỉ render Portal sau khi đã mount ở client — tránh lỗi "document is
  // not defined" khi component render phía server, giống các modal khác
  // trong app (AddToPlaylistButton, NowPlayingOverlay).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Reset input mỗi lần mở modal, và tự focus vào ô nhập tên.
  useEffect(() => {
    if (open) {
      setName("");
      setIsPublic(false);
      const timeout = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timeout);
    }
  }, [open]);

  // Đóng bằng phím Esc.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Khoá cuộn nền khi modal mở.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, isPublic }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        console.error("Tạo playlist thất bại:", res.status, errBody);
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const playlist: Playlist = await res.json();
      onCreated(playlist);
      toast.success("Đã tạo playlist");
      onClose();
    } catch (err) {
      console.error("Lỗi khi tạo playlist:", err);
      toast.error("Không thể tạo playlist, thử lại sau");
    } finally {
      setCreating(false);
    }
  }

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 shadow-2xl animate-scale-in"
      >
        <div className="flex items-center justify-between px-4 pt-3.5 pb-2 border-b border-black/5 dark:border-white/10">
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Tạo playlist mới
          </p>
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            aria-label="Đóng"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4">
          <label htmlFor="playlist-name" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Tên playlist
          </label>
          <input
            ref={inputRef}
            id="playlist-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: Nhạc chill cuối tuần"
            className="w-full rounded-lg bg-black/5 dark:bg-white/10 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500/40"
          />

          <p className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 mt-4">
            Quyền riêng tư
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIsPublic(false)}
              className={clsx(
                "flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                !isPublic
                  ? "bg-brand-500/10 text-brand-600 dark:text-brand-400 ring-1 ring-brand-500/40"
                  : "bg-black/5 dark:bg-white/10 text-slate-500 dark:text-slate-400 hover:bg-black/10 dark:hover:bg-white/15"
              )}
            >
              <Lock size={14} />
              Riêng tư
            </button>
            <button
              type="button"
              onClick={() => setIsPublic(true)}
              className={clsx(
                "flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isPublic
                  ? "bg-brand-500/10 text-brand-600 dark:text-brand-400 ring-1 ring-brand-500/40"
                  : "bg-black/5 dark:bg-white/10 text-slate-500 dark:text-slate-400 hover:bg-black/10 dark:hover:bg-white/15"
              )}
            >
              <Globe2 size={14} />
              Công khai
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 mt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-sm font-medium text-slate-500 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={creating || !name.trim()}
              className="rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium px-4 py-2 disabled:opacity-40 transition-colors"
            >
              {creating ? "Đang tạo..." : "Tạo playlist"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}