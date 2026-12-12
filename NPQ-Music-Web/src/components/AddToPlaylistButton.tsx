"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ListPlus, Plus, Check, X, Lock, Globe2 } from "lucide-react";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import clsx from "clsx";
import { usePlaylistStore } from "@/store/usePlaylistStore";

type Playlist = { id: string; name: string; songIds?: string[]; isPublic?: boolean };

export default function AddToPlaylistButton({
  songId,
  className,
  iconSize = 18,
  variant = "overlay",
}: {
  songId: string;
  className?: string;
  iconSize?: number;
  variant?: "overlay" | "ghost";
}) {
  const { data: session } = useSession();
  // Playlist tạo mới ở đây cần được đẩy vào store dùng chung (cùng store
  // mà Sidebar và trang Library đang đọc) — nếu không, playlist mới chỉ
  // nằm trong state cục bộ của popup này, các nơi khác sẽ không thấy.
  const { addPlaylist } = usePlaylistStore();
  const [open, setOpen] = useState(false);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(false);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIsPublic, setNewIsPublic] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  // Chỉ render Portal sau khi đã mount ở client — tránh lỗi "document is
  // not defined" khi component này được render phía server (Next.js SSR).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Đóng popup khi nhấn phím Esc — hành vi chuẩn cho modal.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Khoá cuộn nền khi popup đang mở, giống các modal thông thường.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function openModal(e: React.MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    if (!session) {
      toast.error("Đăng nhập để thêm vào playlist");
      return;
    }
    setOpen(true);
    setLoading(true);
    setNewIsPublic(false);
    fetch("/api/playlists")
      .then((res) => res.json())
      .then((data) => {
        const list: Playlist[] = Array.isArray(data) ? data : data.playlists ?? [];
        setPlaylists(list);
        // Khôi phục đúng trạng thái đã thêm dựa trên songIds server trả về,
        // thay vì luôn bắt đầu từ rỗng — đây là chỗ trước đây bị mất trạng thái.
        const already = new Set(
          list.filter((p) => p.songIds?.includes(songId)).map((p) => p.id)
        );
        setAddedIds(already);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  function closeModal() {
    setOpen(false);
  }

  async function handleAdd(playlistId: string) {
    try {
      const res = await fetch(`/api/playlists/${playlistId}/songs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songId }),
      });
      if (!res.ok) throw new Error();
      setAddedIds((prev) => new Set(prev).add(playlistId));
      toast.success("Đã thêm vào playlist");
    } catch {
      toast.error("Không thể thêm bài hát vào playlist");
    }
  }

  async function handleRemove(playlistId: string) {
    try {
      const res = await fetch(`/api/playlists/${playlistId}/songs`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songId }),
      });
      if (!res.ok) throw new Error();
      setAddedIds((prev) => {
        const next = new Set(prev);
        next.delete(playlistId);
        return next;
      });
      toast.success("Đã bỏ khỏi playlist");
    } catch {
      toast.error("Không thể bỏ bài hát khỏi playlist");
    }
  }

  async function handleCreateAndAdd(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const res = await fetch("/api/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, isPublic: newIsPublic }),
      });
      if (!res.ok) throw new Error();
      const playlist: Playlist = await res.json();
      setPlaylists((prev) => [playlist, ...prev]);
      // Đẩy vào store dùng chung để Sidebar / trang Library cập nhật
      // ngay lập tức, không cần load lại trang.
      addPlaylist(playlist as any);
      await handleAdd(playlist.id);
      setNewName("");
      setNewIsPublic(false);
    } catch {
      toast.error("Không thể tạo playlist");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className={clsx("relative", className)}>
      <button
        onClick={openModal}
        className={clsx(
          "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
          variant === "overlay"
            ? "bg-black/40 hover:bg-black/60 text-white"
            : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
        )}
        aria-label="Thêm vào playlist"
      >
        <ListPlus size={iconSize} />
      </button>

      {open &&
        mounted &&
        createPortal(
          // Render thẳng vào document.body bằng Portal — thoát khỏi mọi
          // ancestor có backdrop-blur / transform (như thanh Player), để
          // "fixed inset-0" luôn phủ đúng toàn bộ viewport, không bị "nhốt"
          // lại trong khung của component cha.
          // z-[70]: cao hơn NowPlayingOverlay (z-[60]) để modal này vẫn
          // hiện được khi mở từ bên trong màn hình Now Playing — trước
          // đây cả hai đều portal vào <body> nên z-50 bị đè bởi z-60.
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            onClick={(e) => {
              e.stopPropagation();
              closeModal();
            }}
          >
            {/* Hộp popup chính giữa màn hình — stopPropagation để bấm bên trong
                không bị coi là "bấm ra ngoài" và đóng nhầm. */}
            <div
              ref={modalRef}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 shadow-2xl animate-scale-in text-left"
            >
              <div className="flex items-center justify-between px-4 pt-3.5 pb-2 border-b border-black/5 dark:border-white/10">
                <p className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                  Thêm vào playlist
                </p>
                <button
                  onClick={closeModal}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  aria-label="Đóng"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto py-1">
                {loading && <p className="px-4 py-3 text-sm text-slate-400">Đang tải...</p>}
                {!loading && playlists.length === 0 && (
                  <p className="px-4 py-3 text-sm text-slate-400">Chưa có playlist nào</p>
                )}
                {playlists.map((p) => {
                  const added = addedIds.has(p.id);
                  return (
                    <button
                      key={p.id}
                      onClick={() => (added ? handleRemove(p.id) : handleAdd(p.id))}
                      className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/5 transition-colors text-left"
                    >
                      <span className="truncate">{p.name}</span>
                      {added ? (
                        <Check size={15} className="text-brand-500 shrink-0" />
                      ) : (
                        <Plus size={15} className="text-slate-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-black/5 dark:border-white/10 px-4 py-3">
                <form onSubmit={handleCreateAndAdd} className="flex items-center gap-1.5">
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Tạo playlist mới..."
                    className="flex-1 min-w-0 rounded-lg bg-black/5 dark:bg-white/10 px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-brand-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => setNewIsPublic((v) => !v)}
                    title={newIsPublic ? "Công khai — bấm để chuyển sang riêng tư" : "Riêng tư — bấm để chuyển sang công khai"}
                    className={clsx(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors",
                      newIsPublic
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-black/5 dark:bg-white/10 text-slate-400 dark:text-slate-400"
                    )}
                    aria-label={newIsPublic ? "Công khai" : "Riêng tư"}
                  >
                    {newIsPublic ? <Globe2 size={14} /> : <Lock size={14} />}
                  </button>
                  <button
                    type="submit"
                    disabled={creating || !newName.trim()}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-500 hover:bg-brand-600 text-white disabled:opacity-40 transition-colors"
                    aria-label="Tạo"
                  >
                    <Plus size={14} />
                  </button>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}