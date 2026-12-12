"use client";

import Image from "next/image";
import { X, Music2, Play, Pause } from "lucide-react";
import clsx from "clsx";
import { Song } from "@/store/usePlayerStore";

export default function PlayerQueueSidebar({
  open,
  onClose,
  queue,
  currentIndex,
  isPlaying,
  onSelectIndex,
}: {
  open: boolean;
  onClose: () => void;
  queue: Song[];
  currentIndex: number;
  isPlaying: boolean;
  onSelectIndex: (index: number) => void;
}) {
  return (
    <>
      {/* Lớp phủ mờ trên mobile để bấm ra ngoài là đóng.
          z-[65]: cao hơn NowPlayingOverlay (z-[60]) vì sidebar này có thể
          được mở từ bên trong màn hình Now Playing (nút queue mobile) —
          trước đây z-40 bị Now Playing đè lên, bấm không thấy gì. */}
      {open && (
        <div
          className="fixed inset-0 z-[65] bg-black/20 dark:bg-black/40"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={clsx(
          "fixed top-0 right-0 z-[70] h-full w-[320px] max-w-[85vw]",
          "bg-white dark:bg-surface-dark-alt border-l border-black/5 dark:border-white/10 shadow-xl",
          "flex flex-col transition-transform duration-300 ease-in-out",
          open ? "translate-x-0" : "translate-x-full pointer-events-none"
        )}
        aria-hidden={!open}
      >
        <div className="flex items-center justify-between px-4 h-[64px] border-b border-black/5 dark:border-white/10 shrink-0">
          <p className="font-semibold text-sm">Danh sách phát</p>
          <button
            onClick={onClose}
            className="h-8 w-8 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-slate-400 transition-colors"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {queue.length === 0 && (
            <p className="px-4 py-6 text-sm text-slate-400 text-center">
              Chưa có bài hát nào trong danh sách phát
            </p>
          )}

          {queue.map((song, index) => {
            const active = index === currentIndex;
            return (
              <button
                key={`${song.id}-${index}`}
                onClick={() => onSelectIndex(index)}
                className={clsx(
                  "w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors",
                  active
                    ? "bg-brand-50 dark:bg-brand-900/40"
                    : "hover:bg-black/5 dark:hover:bg-white/5"
                )}
              >
                <div className="relative h-10 w-10 rounded-lg overflow-hidden bg-brand-100 dark:bg-brand-900 shrink-0">
                  {song.coverUrl ? (
                    <Image src={song.coverUrl} alt={song.title} fill className="object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-brand-500">
                      <Music2 size={16} />
                    </div>
                  )}
                  {active && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
                      {isPlaying ? (
                        <Pause size={14} className="fill-current" />
                      ) : (
                        <Play size={14} className="fill-current ml-0.5" />
                      )}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    className={clsx(
                      "text-sm font-medium truncate",
                      active && "text-brand-600 dark:text-brand-300"
                    )}
                  >
                    {song.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {song.artist}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>
    </>
  );
}