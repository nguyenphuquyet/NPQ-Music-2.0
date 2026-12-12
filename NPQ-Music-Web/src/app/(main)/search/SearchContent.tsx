"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import SongCard from "@/components/SongCard";
import { Song } from "@/store/usePlayerStore";
import { SearchX, Loader2, ListMusic, User as UserIcon } from "lucide-react";
import clsx from "clsx";

// TODO: chỉnh lại field cho khớp đúng response thật của API playlist/người
// đăng (mình đang đoán theo shape phổ biến — songCount, name, avatarUrl...).
type Playlist = {
  id: string;
  name: string;
  coverUrl?: string | null;
  songCount?: number;
  owner?: { name?: string } | null;
};

type Uploader = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  songCount?: number;
};

type Tab = "all" | "songs" | "playlists" | "users";

const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "songs", label: "Bài hát" },
  { key: "playlists", label: "Playlist" },
  { key: "users", label: "Người đăng" },
];

export default function SearchContent() {
  const params = useSearchParams();
  const q = params.get("q") || "";

  const [tab, setTab] = useState<Tab>("all");
  const [songs, setSongs] = useState<Song[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [users, setUsers] = useState<Uploader[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!q) {
      setSongs([]);
      setPlaylists([]);
      setUsers([]);
      return;
    }

    setLoading(true);

    const needSongs = tab === "all" || tab === "songs";
    const needPlaylists = tab === "all" || tab === "playlists";
    const needUsers = tab === "all" || tab === "users";

    const requests: Promise<void>[] = [];

    if (needSongs) {
      requests.push(
        fetch(`/api/songs?q=${encodeURIComponent(q)}`)
          .then((r) => r.json())
          .then((data) => setSongs(Array.isArray(data) ? data : data.songs ?? []))
          .catch(() => setSongs([]))
      );
    } else {
      setSongs([]);
    }

    if (needPlaylists) {
      requests.push(
        fetch(`/api/playlists/search?q=${encodeURIComponent(q)}`)
          .then((r) => r.json())
          .then((data) => setPlaylists(Array.isArray(data) ? data : []))
          .catch(() => setPlaylists([]))
      );
    } else {
      setPlaylists([]);
    }

    if (needUsers) {
      requests.push(
        fetch(`/api/users/search?q=${encodeURIComponent(q)}`)
          .then((r) => r.json())
          .then((data) => setUsers(Array.isArray(data) ? data : []))
          .catch(() => setUsers([]))
      );
    } else {
      setUsers([]);
    }

    Promise.all(requests).finally(() => setLoading(false));
  }, [q, tab]);

  const hasNoResult =
    !loading &&
    ((tab === "all" && songs.length === 0 && playlists.length === 0 && users.length === 0) ||
      (tab === "songs" && songs.length === 0) ||
      (tab === "playlists" && playlists.length === 0) ||
      (tab === "users" && users.length === 0));

  return (
    <div className="px-4 md:px-6 py-6 w-full">
      <h1 className="text-xl md:text-2xl font-extrabold mb-4">
        Kết quả cho <span className="text-brand-500">&quot;{q}&quot;</span>
      </h1>

      {/* Tabs lọc kết quả */}
      <div className="flex items-center gap-2 mb-6 border-b border-black/5 dark:border-white/10 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={clsx(
              "px-3.5 py-2 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors",
              tab === t.key
                ? "border-brand-500 text-brand-500"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400">
          <Loader2 className="animate-spin" size={28} />
        </div>
      ) : hasNoResult ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
          <SearchX size={32} className="text-slate-300" />
          <p className="text-slate-500">Không tìm thấy kết quả phù hợp.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {/* Bài hát */}
          {(tab === "all" || tab === "songs") && songs.length > 0 && (
            <section>
              {tab === "all" && (
                <h2 className="text-sm font-bold text-slate-500 uppercase mb-3">Bài hát</h2>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {songs.map((s) => (
                  <SongCard key={s.id} song={s} queue={songs} />
                ))}
              </div>
            </section>
          )}

          {/* Playlist */}
          {(tab === "all" || tab === "playlists") && playlists.length > 0 && (
            <section>
              {tab === "all" && (
                <h2 className="text-sm font-bold text-slate-500 uppercase mb-3">Playlist</h2>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {playlists.map((p) => (
                  <Link
                    key={p.id}
                    href={`/playlist/${p.id}`}
                    className="group flex flex-col gap-2"
                  >
                    <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-brand-100 dark:bg-brand-900">
                      {p.coverUrl ? (
                        <Image src={p.coverUrl} alt={p.name} fill className="object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-brand-500">
                          <ListMusic size={28} />
                        </div>
                      )}
                    </div>
                    <p className="text-sm font-semibold truncate" title={p.name}>
                      {p.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {p.owner?.name ?? "Playlist"}
                      {typeof p.songCount === "number" ? ` · ${p.songCount} bài` : ""}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Người đăng */}
          {(tab === "all" || tab === "users") && users.length > 0 && (
            <section>
              {tab === "all" && (
                <h2 className="text-sm font-bold text-slate-500 uppercase mb-3">Người đăng</h2>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {users.map((u) => (
                  <Link
                    key={u.id}
                    href={`/user/${u.id}`}
                    className="group flex flex-col items-center gap-2 text-center"
                  >
                    <div className="relative aspect-square w-full max-w-[120px] rounded-full overflow-hidden bg-brand-100 dark:bg-brand-900">
                      {u.avatarUrl ? (
                        <Image src={u.avatarUrl} alt={u.name} fill className="object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-brand-500">
                          <UserIcon size={28} />
                        </div>
                      )}
                    </div>
                    <p className="text-sm font-semibold truncate w-full" title={u.name}>
                      {u.name}
                    </p>
                    {typeof u.songCount === "number" && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate w-full">
                        {u.songCount} bài đăng
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}