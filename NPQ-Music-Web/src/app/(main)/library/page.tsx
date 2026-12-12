"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import clsx from "clsx";
import { Heart, History, ListMusic, Music2, Plus } from "lucide-react";
import SongCard from "@/components/SongCard";
import { Song } from "@/store/usePlayerStore";
import Image from "next/image";
import Link from "next/link";
import CreatePlaylistModal, { Playlist } from "@/components/CreatePlaylistModal";
import { usePlaylistStore } from "@/store/usePlaylistStore";

const tabs = [
  { key: "favorites", label: "Yêu Thích", icon: Heart },
  { key: "history", label: "Nghe Gần Đây", icon: History },
  { key: "playlists", label: "Playlist", icon: ListMusic },
];

function LibraryContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { data: session, status } = useSession();
  const activeTab = params.get("tab") || "favorites";

  const [songs, setSongs] = useState<Song[]>([]);
  const { playlists, loading: playlistsLoading, fetchPlaylists, addPlaylist } = usePlaylistStore();
  const [loadingSongs, setLoadingSongs] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const loading = activeTab === "playlists" ? playlistsLoading && playlists.length === 0 : loadingSongs;

  useEffect(() => {
    if (status !== "authenticated") {
      setLoadingSongs(false);
      return;
    }
    if (activeTab === "playlists") {
      fetchPlaylists();
      setLoadingSongs(false);
    } else if (activeTab === "favorites") {
      setLoadingSongs(true);
      fetch("/api/favorites", { cache: "no-store" })
        .then((r) => r.json())
        .then(setSongs)
        .finally(() => setLoadingSongs(false));
    } else {
      setLoadingSongs(true);
      fetch("/api/history", { cache: "no-store" })
        .then((r) => r.json())
        .then(setSongs)
        .finally(() => setLoadingSongs(false));
    }
  }, [activeTab, status, fetchPlaylists]);

  function handlePlaylistCreated(playlist: Playlist) {
    addPlaylist(playlist);
  }

  if (status === "unauthenticated") {
    return (
      <div className="flex flex-col items-center justify-center text-center gap-4 py-24 px-4">
        <h1 className="text-xl font-bold">Đăng nhập để xem thư viện của bạn</h1>
        <Link
          href="/login"
          className="rounded-full bg-brand-500 hover:bg-brand-600 text-white font-medium px-6 py-2.5 transition-colors shadow-pop"
        >
          Đăng nhập ngay
        </Link>
      </div>
    );
  }

  return (
    <div className="px-4 md:px-6 py-6 w-full">
      <h1 className="text-2xl md:text-3xl font-extrabold mb-5">Thư Viện</h1>

      <div className="flex items-center justify-between gap-2 mb-6">
        <div className="flex gap-2 overflow-x-auto">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => router.push(`/library?tab=${t.key}`)}
                className={clsx(
                  "flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                  active
                    ? "bg-brand-500 text-white shadow-pop"
                    : "bg-black/5 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-black/10"
                )}
              >
                <Icon size={16} />
                {t.label}
              </button>
            );
          })}
        </div>

        {activeTab === "playlists" && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 rounded-full bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 hover:bg-brand-100 dark:hover:bg-brand-900/70 text-sm font-medium px-4 py-2 transition-colors shrink-0"
          >
            <Plus size={16} />
            <span className="hidden sm:inline">Tạo Playlist</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-lg bg-black/5 dark:bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : activeTab === "playlists" ? (
        playlists.length === 0 ? (
          <EmptyState text="Bạn chưa có playlist nào." />
        ) : (
          <PlaylistTabContent playlists={playlists} />
        )
      ) : songs.length === 0 ? (
        <EmptyState
          text={
            activeTab === "favorites"
              ? "Bạn chưa yêu thích bài hát nào."
              : "Bạn chưa nghe bài hát nào."
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {songs.map((s) => (
            <SongCard key={s.id} song={s} queue={songs} />
          ))}
        </div>
      )}

      <CreatePlaylistModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={handlePlaylistCreated}
      />
    </div>
  );
}

// API /api/playlists trả về cả playlist do mình tạo (isOwner: true) lẫn
// playlist đã yêu thích của người khác (favorited: true, isOwner: false).
function PlaylistTabContent({ playlists }: { playlists: Playlist[] }) {
  const created = playlists.filter((p) => p.isOwner !== false);
  const favorited = playlists.filter((p) => p.isOwner === false && p.favorited);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3">
          Playlist Đã Tạo
        </h2>
        {created.length === 0 ? (
          <p className="text-sm text-slate-400">Bạn chưa tạo playlist nào.</p>
        ) : (
          <PlaylistGrid playlists={created} />
        )}
      </div>

      {favorited.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Playlist Yêu Thích
          </h2>
          <PlaylistGrid playlists={favorited} />
        </div>
      )}
    </div>
  );
}

function PlaylistGrid({ playlists }: { playlists: Playlist[] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
      {playlists.map((p) => {
        const coverUrl = p.coverUrl as string | undefined;
        return (
          <Link
            key={p.id}
            href={`/playlist/${p.id}`}
            className="rounded-xl p-2.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <div className="relative aspect-square rounded-lg overflow-hidden bg-brand-100 dark:bg-brand-900 flex items-center justify-center text-brand-500 mb-2.5">
              {coverUrl ? (
                <Image src={coverUrl} alt={p.name} fill className="object-cover" />
              ) : (
                <ListMusic size={28} />
              )}
              {p.favorited && (
                <div className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/40 backdrop-blur-sm text-rose-400">
                  <Heart size={13} className="fill-current" />
                </div>
              )}
            </div>
            <p className="text-sm font-semibold truncate">{p.name}</p>
            <p className="text-xs text-slate-500">{p.songCount ?? 0} bài hát</p>
          </Link>
        );
      })}
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center rounded-2xl border border-dashed border-black/10 dark:border-white/10">
      <div className="h-12 w-12 rounded-full bg-brand-50 dark:bg-brand-900/40 flex items-center justify-center text-brand-500">
        <Music2 size={22} />
      </div>
      <p className="font-medium">{text}</p>
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense fallback={null}>
      <LibraryContent />
    </Suspense>
  );
}