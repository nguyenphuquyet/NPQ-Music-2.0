"use client";

import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, ListPlus, Plus, Check, ChevronLeft } from "lucide-react";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import clsx from "clsx";

type Playlist = { id: string; name: string; songIds?: string[] };

export default function PlayerMoreMenu({ songId }: { songId: string }) {
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"menu" | "playlists">("menu");
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(false);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setView("menu");
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function loadPlaylists() {
    setLoading(true);
    fetch("/api/playlists")
      .then((res) => res.json())
      .then((data) => {
        const list: Playlist[] = Array.isArray(data) ? data : data.playlists ?? [];
        setPlaylists(list);
        // Khôi phục trạng thái đã thêm dựa trên songIds server trả về
        const already = new Set(
          list.filter((p) => p.songIds?.includes(songId)).map((p) => p.id)
        );
        setAddedIds(already);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  function handleToggleMenu(e: React.MouseEvent) {
    e.stopPropagation();
    if (!session) {
      toast.error("Đăng nhập để sử dụng tính năng này");
      return;
    }
    setOpen((v) => !v);
    setView("menu");
  }

  function handleOpenPlaylists() {
    setView("playlists");
    loadPlaylists();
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
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error();
      const playlist: Playlist = await res.json();
      setPlaylists((prev) => [playlist, ...prev]);
      await handleAdd(playlist.id);
      setNewName("");
    } catch {
      toast.error("Không thể tạo playlist");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="relative" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button
        onClick={handleToggleMenu}
        className="flex text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
        aria-label="Tuỳ chọn khác"
      >
        <MoreHorizontal size={18} />
      </button>

      {open && (
        <div
          className="absolute right-0 bottom-full mb-2 w-60 rounded-xl bg-white dark:bg-surface-dark-alt
                     border border-black/5 dark:border-white/10 shadow-xl py-1.5 z-30 animate-scale-in origin-bottom-right text-left"
        >
          {view === "menu" && (
            <button
              onClick={handleOpenPlaylists}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <ListPlus size={16} className="text-slate-400" />
              Thêm vào playlist
            </button>
          )}

          {view === "playlists" && (
            <>
              <button
                onClick={() => setView("menu")}
                className="w-full flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              >
                <ChevronLeft size={14} /> Thêm vào playlist
              </button>

              <div className="max-h-52 overflow-y-auto">
                {loading && <p className="px-3.5 py-2 text-sm text-slate-400">Đang tải...</p>}
                {!loading && playlists.length === 0 && (
                  <p className="px-3.5 py-2 text-sm text-slate-400">Chưa có playlist nào</p>
                )}
                {playlists.map((p) => {
                  const added = addedIds.has(p.id);
                  return (
                    <button
                      key={p.id}
                      onClick={() => (added ? handleRemove(p.id) : handleAdd(p.id))}
                      className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5 transition-colors text-left"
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

              <div className="border-t border-black/5 dark:border-white/10 mt-1 pt-1.5 px-3.5">
                <form onSubmit={handleCreateAndAdd} className="flex items-center gap-1.5">
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Tạo playlist mới..."
                    className="flex-1 min-w-0 rounded-lg bg-black/5 dark:bg-white/10 px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-brand-500/40"
                  />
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
            </>
          )}
        </div>
      )}
    </div>
  );
}
