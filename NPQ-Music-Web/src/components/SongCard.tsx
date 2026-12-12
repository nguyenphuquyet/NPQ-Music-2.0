"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { Play, Pause, Music2 } from "lucide-react";
import { usePlayerStore, Song } from "@/store/usePlayerStore";
import clsx from "clsx";

export default function SongCard({
  song,
  queue,
}: {
  song: Song;
  queue?: Song[];
}) {
  const router = useRouter();
  const { playSong, currentSong, isPlaying, togglePlay } = usePlayerStore();
  const active = currentSong()?.id === song.id;

  function openSongPage() {
    router.push(`/song/${song.id}`);
  }

  function handlePlayClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (active) {
      togglePlay();
    } else {
      playSong(song, queue);
    }
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={openSongPage}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openSongPage();
        }
      }}
      className="group relative text-left w-full rounded-2xl p-3.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors animate-fade-in cursor-pointer"
    >
      <div className="relative aspect-square rounded-xl overflow-hidden bg-brand-100 dark:bg-brand-900 mb-3.5">
        {song.coverUrl ? (
          <Image
            src={song.coverUrl}
            alt={song.title}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-brand-500">
            <Music2 size={32} />
          </div>
        )}

        <button
          onClick={handlePlayClick}
          className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-brand-500 hover:bg-brand-600 text-white shadow-pop transition-transform active:scale-95"
          aria-label={active && isPlaying ? "Tạm dừng" : "Phát"}
        >
          {active && isPlaying ? (
            <Pause size={18} className="fill-current" />
          ) : (
            <Play size={18} className="fill-current ml-0.5" />
          )}
        </button>
      </div>

      <p
        className={clsx(
          "text-base font-semibold line-clamp-1",
          active && "text-brand-500"
        )}
      >
        {song.title}
      </p>
      <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-1">
        {song.artist}
      </p>
    </div>
  );
}