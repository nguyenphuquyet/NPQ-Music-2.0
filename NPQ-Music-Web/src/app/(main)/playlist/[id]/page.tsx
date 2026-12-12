"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Play,
  Pause,
  Music2,
  ListMusic,
  Heart,
  Share2,
  MoreHorizontal,
  Trash2,
  Download,
  Clock,
  Lock,
  Globe2,
} from "lucide-react";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import clsx from "clsx";
import { usePlayerStore, Song } from "@/store/usePlayerStore";
import { usePlaylistStore } from "@/store/usePlaylistStore";

type PlaylistDetail = {
  id: string;
  name: string;
  songs: Song[];
  isPublic: boolean;
  isOwner?: boolean;
  favorited?: boolean;
  favoritesCount?: number;
};

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function PlaylistPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { status } = useSession();
  const { playSong, currentSong, isPlaying, togglePlay } = usePlayerStore();
  const removePlaylist = usePlaylistStore((s) => s.removePlaylist);

  const [playlist, setPlaylist] = useState<PlaylistDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [updatingPrivacy, setUpdatingPrivacy] = useState(false);
  const [favoritingPlaylist, setFavoritingPlaylist] = useState(false);

  // Menu "..." (xoá playlist, v.v.)
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Menu "..." trên từng dòng bài hát (xoá bài hát khỏi playlist)
  const [openSongMenuId, setOpenSongMenuId] = useState<string | null>(null);
  const [removingSongId, setRemovingSongId] = useState<string | null>(null);
  const songMenuRef = useRef<HTMLDivElement>(null);

  // Chỉ render Portal sau khi đã mount ở client, giống các modal khác trong app.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!params?.id) return;
    setLoading(true);
    setNotFound(false);

    fetch(`/api/playlists/${params.id}`)
      .then(async (res) => {
        if (res.status === 404) {
          setNotFound(true);
          return null;
        }
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (data) setPlaylist(data);
      })
      .catch(() => toast.error("Không tải được playlist"))
      .finally(() => setLoading(false));
  }, [params?.id]);

  // Đóng menu "..." khi bấm ra ngoài.
  useEffect(() => {
    if (!menuOpen) return;
    function onClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [menuOpen]);

  // Đóng menu "..." của dòng bài hát khi bấm ra ngoài.
  useEffect(() => {
    if (!openSongMenuId) return;
    function onClickOutside(e: MouseEvent) {
      if (songMenuRef.current && !songMenuRef.current.contains(e.target as Node)) {
        setOpenSongMenuId(null);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [openSongMenuId]);

  const active = currentSong();
  const isPlaylistActive = playlist?.songs.some((s) => s.id === active?.id) ?? false;

  function handlePlayAll() {
    if (!playlist || playlist.songs.length === 0) return;
    if (isPlaylistActive) {
      togglePlay();
    } else {
      playSong(playlist.songs[0], playlist.songs);
    }
  }

  function handlePlaySong(song: Song) {
    if (!playlist) return;
    if (active?.id === song.id) {
      togglePlay();
    } else {
      playSong(song, playlist.songs);
    }
  }

  function handleShare() {
    if (typeof window === "undefined") return;
    navigator.clipboard
      .writeText(window.location.href)
      .then(() => toast.success("Đã sao chép liên kết playlist"))
      .catch(() => toast.error("Không thể sao chép liên kết"));
  }

  function handleDownload() {
    toast("Tính năng tải về đang được phát triển", { icon: "🚧" });
  }

  function handleTogglePrivacy() {
    if (!playlist || updatingPrivacy) return;
    const nextIsPublic = !playlist.isPublic;
    setUpdatingPrivacy(true);

    fetch(`/api/playlists/${playlist.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic: nextIsPublic }),
    })
      .then((res) => {
        if (!res.ok) throw new Error();
        setPlaylist((prev) => (prev ? { ...prev, isPublic: nextIsPublic } : prev));
        toast.success(
          nextIsPublic ? "Playlist đã được công khai" : "Playlist đã chuyển sang riêng tư"
        );
      })
      .catch(() => toast.error("Không thể cập nhật quyền riêng tư"))
      .finally(() => setUpdatingPrivacy(false));
  }

  function handleToggleFavoritePlaylist() {
    if (!playlist || favoritingPlaylist) return;
    if (status !== "authenticated") {
      toast.error("Đăng nhập để yêu thích playlist");
      return;
    }
    setFavoritingPlaylist(true);

    fetch(`/api/playlists/${playlist.id}/favorite`, { method: "POST" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data: { favorited: boolean; favoritesCount: number }) => {
        setPlaylist((prev) =>
          prev
            ? { ...prev, favorited: data.favorited, favoritesCount: data.favoritesCount }
            : prev
        );
        toast.success(data.favorited ? "Đã thêm vào yêu thích" : "Đã bỏ yêu thích");
      })
      .catch(() => toast.error("Không thể cập nhật yêu thích"))
      .finally(() => setFavoritingPlaylist(false));
  }

  function handleDeletePlaylist() {
    if (!playlist || deleting) return;
    setMenuOpen(false);
    setConfirmOpen(true);
  }

  function handleRemoveSongFromPlaylist(songId: string) {
    if (!playlist || removingSongId) return;
    setOpenSongMenuId(null);
    setRemovingSongId(songId);

    fetch(`/api/playlists/${playlist.id}/songs`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ songId }),
    })
      .then((res) => {
        if (!res.ok) throw new Error();
        setPlaylist((prev) =>
          prev ? { ...prev, songs: prev.songs.filter((s) => s.id !== songId) } : prev
        );
        toast.success("Đã xoá khỏi playlist");
      })
      .catch(() => toast.error("Không thể xoá bài hát khỏi playlist"))
      .finally(() => setRemovingSongId(null));
  }

  function confirmDelete() {
    if (!playlist || deleting) return;
    setDeleting(true);
    fetch(`/api/playlists/${playlist.id}`, { method: "DELETE" })
      .then((res) => {
        if (!res.ok) throw new Error();
        removePlaylist(playlist.id);
        toast.success("Đã xoá playlist");
        router.push("/library?tab=playlists");
      })
      .catch(() => {
        toast.error("Không thể xoá playlist");
        setDeleting(false);
        setConfirmOpen(false);
      });
  }

  // Loading state
  if (status === "loading" || loading) {
    return (
      <div className="p-4 md:p-6 animate-pulse">
        <div className="flex flex-col sm:flex-row gap-5 md:gap-6 mb-8">
          <div className="h-[180px] w-[180px] md:h-[212px] md:w-[212px] rounded-xl bg-black/5 dark:bg-white/10 shrink-0 mx-auto sm:mx-0" />
          <div className="flex-1 space-y-3 pt-2">
            <div className="h-3 w-24 rounded bg-black/5 dark:bg-white/10" />
            <div className="h-8 w-64 rounded bg-black/5 dark:bg-white/10" />
            <div className="h-4 w-48 rounded bg-black/5 dark:bg-white/10" />
          </div>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 rounded-xl bg-black/5 dark:bg-white/10" />
          ))}
        </div>
      </div>
    );
  }

  // Not logged in
  if (status === "unauthenticated") {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-center px-4">
        <ListMusic size={40} className="text-slate-300" />
        <p className="text-sm text-slate-500">Đăng nhập để xem playlist của bạn</p>
        <Link
          href="/login"
          className="rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium px-5 py-2.5 transition-colors"
        >
          Đăng nhập
        </Link>
      </div>
    );
  }

  // Playlist not found / not owned by user
  if (notFound || !playlist) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-center px-4">
        <Music2 size={40} className="text-slate-300" />
        <p className="text-sm text-slate-500">Không tìm thấy playlist này</p>
        <button
          onClick={() => router.push("/library?tab=playlists")}
          className="rounded-full border border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5 text-sm font-medium px-5 py-2.5 transition-colors"
        >
          Quay lại thư viện
        </button>
      </div>
    );
  }

  // Unique artist names across the playlist, for the "Justin Bieber, Ludacris... và nhiều hơn" line
  const artistNames = Array.from(
    new Set(
      playlist.songs
        .flatMap((s) => s.artist.split(","))
        .map((a) => a.trim())
        .filter(Boolean)
    )
  );
  const shownArtists = artistNames.slice(0, 3);
  const hasMoreArtists = artistNames.length > shownArtists.length;

  return (
    <div className="relative pb-24">
      {/* Header — layout matches the song detail page */}
      <div className="p-4 md:p-6 pb-0 max-w-5xl">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors mb-4"
        >
          <ArrowLeft size={16} />
          Quay lại
        </button>

        <div className="flex flex-col sm:flex-row gap-5 md:gap-6">
          <div className="relative h-[180px] w-[180px] md:h-[212px] md:w-[212px] rounded-xl overflow-hidden bg-brand-100 dark:bg-brand-900 shrink-0 shadow-pop mx-auto sm:mx-0">
            {playlist.songs[0]?.coverUrl ? (
              <Image
                src={playlist.songs[0].coverUrl}
                alt={playlist.name}
                fill
                className="object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-brand-500">
                <ListMusic size={48} />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 flex flex-col justify-center sm:justify-between text-center sm:text-left">
            {/* Text block — pinned to the top on desktop */}
            <div>
              <div className="flex items-center gap-2 justify-center sm:justify-start mb-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-500">
                  Playlist · {playlist.songs.length} Bài hát
                </p>
                {playlist.isOwner && (
                  <button
                    onClick={handleTogglePrivacy}
                    disabled={updatingPrivacy}
                    title={playlist.isPublic ? "Chuyển sang riêng tư" : "Chuyển sang công khai"}
                    className={clsx(
                      "flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-50",
                      playlist.isPublic
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                        : "bg-black/5 dark:bg-white/10 text-slate-500 dark:text-slate-400 hover:bg-black/10 dark:hover:bg-white/15"
                    )}
                  >
                    {playlist.isPublic ? <Globe2 size={12} /> : <Lock size={12} />}
                    {playlist.isPublic ? "Công khai" : "Riêng tư"}
                  </button>
                )}
              </div>
              <h1 className="text-xl md:text-3xl font-bold leading-tight truncate">
                {playlist.name}
              </h1>

              {shownArtists.length > 0 && (
                <div className="flex items-center gap-2 mt-3 justify-center sm:justify-start">
                  <span className="text-sm text-slate-500 dark:text-slate-400 truncate">
                    {shownArtists.map((a, i) => (
                      <span key={a} className="font-medium">
                        {a}
                        {i < shownArtists.length - 1 && <span className="font-normal">, </span>}
                      </span>
                    ))}
                    {hasMoreArtists && (
                      <span className="text-slate-400 font-normal"> và nhiều hơn</span>
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Button block — pinned to the bottom on desktop */}
            <div>
              <div className="flex items-center gap-3 mt-4 justify-center sm:justify-start">
                <button
                  onClick={handleToggleFavoritePlaylist}
                  disabled={favoritingPlaylist}
                  className={clsx(
                    "flex flex-col items-center gap-1 transition-colors disabled:opacity-50",
                    playlist.favorited
                      ? "text-rose-500"
                      : "text-slate-400 hover:text-rose-500"
                  )}
                  aria-label="Yêu thích playlist"
                  title="Yêu thích playlist"
                >
                  <Heart size={20} className={playlist.favorited ? "fill-rose-500" : ""} />
                </button>

                <button
                  onClick={handleShare}
                  className="flex flex-col items-center gap-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  aria-label="Chia sẻ playlist"
                  title="Sao chép liên kết"
                >
                  <Share2 size={20} />
                </button>

                {/* Menu "..." — hiện có mục Xoá playlist, chỉ chủ sở hữu mới thấy */}
                {playlist.isOwner && (
                  <div className="relative" ref={menuRef}>
                    <button
                      onClick={() => setMenuOpen((v) => !v)}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/5 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                      aria-label="Thêm tuỳ chọn"
                    >
                      <MoreHorizontal size={20} />
                    </button>

                    {menuOpen && (
                      <div className="absolute left-1/2 -translate-x-1/2 sm:left-0 sm:translate-x-0 top-full mt-1.5 w-44 rounded-xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 shadow-2xl py-1 z-10 text-left">
                        <button
                          onClick={handleDeletePlaylist}
                          disabled={deleting}
                          className="w-full flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium text-rose-500 hover:bg-rose-500/10 transition-colors disabled:opacity-50"
                        >
                          <Trash2 size={15} />
                          {deleting ? "Đang xoá..." : "Xoá playlist"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5 mt-4 justify-center sm:justify-start">
                <button
                  onClick={handlePlayAll}
                  disabled={playlist.songs.length === 0}
                  className="flex items-center gap-2 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium px-6 py-2.5 shadow-pop transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isPlaylistActive && isPlaying ? (
                    <Pause size={16} className="fill-current" />
                  ) : (
                    <Play size={16} className="fill-current" />
                  )}
                  {isPlaylistActive && isPlaying ? "Tạm dừng" : "Phát tất cả"}
                </button>
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-2 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-sm font-medium px-5 py-2.5 transition-colors"
                >
                  <Download size={16} />
                  Tải về
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Song list */}
      <div className="px-2 md:px-6 mt-8">
        {playlist.songs.length === 0 ? (
          <p className="px-3 py-10 text-center text-sm text-slate-400">
            Playlist chưa có bài hát nào
          </p>
        ) : (
          <div className="flex flex-col">
            {/* Table header — desktop only */}
            <div className="hidden md:flex items-center gap-3 px-3 pb-2 mb-1 border-b border-black/5 dark:border-white/10 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <div className="w-6 text-center shrink-0">#</div>
              <div className="flex-1 min-w-0">Tiêu đề</div>
              <div className="w-48 shrink-0">Nghệ sĩ</div>
              <div className="w-12 shrink-0 flex justify-end">
                <Clock size={14} />
              </div>
              <div className="w-8 shrink-0" />
            </div>

            {playlist.songs.map((song, i) => {
              const isActive = active?.id === song.id;
              return (
                <div
                  key={song.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => router.push(`/song/${song.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      router.push(`/song/${song.id}`);
                    }
                  }}
                  className="group flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <div className="w-6 shrink-0 text-center text-sm text-slate-400 tabular-nums">
                    {i + 1}
                  </div>

                  <div className="relative h-10 w-10 rounded-lg overflow-hidden bg-brand-100 dark:bg-brand-900 shrink-0">
                    {song.coverUrl ? (
                      <Image src={song.coverUrl} alt={song.title} fill className="object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-brand-500">
                        <Music2 size={16} />
                      </div>
                    )}

                    <div
                      className={clsx(
                        "absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity",
                        isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                      )}
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlaySong(song);
                        }}
                        className="flex h-6 w-6 items-center justify-center text-white"
                        aria-label={isActive && isPlaying ? "Tạm dừng" : "Phát"}
                      >
                        {isActive && isPlaying ? (
                          <Pause size={14} className="fill-current" />
                        ) : (
                          <Play size={14} className="fill-current ml-0.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={clsx(
                        "text-sm font-medium truncate",
                        isActive && "text-brand-500"
                      )}
                    >
                      {song.title}
                    </p>
                    {/* Artist shown here on mobile only; desktop uses its own column */}
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate md:hidden">
                      {song.artist}
                    </p>
                  </div>

                  <div className="hidden md:block w-48 shrink-0 text-sm text-slate-500 dark:text-slate-400 truncate">
                    {song.artist}
                  </div>

                  <span className="text-xs text-slate-400 tabular-nums shrink-0 w-12 text-right">
                    {formatTime(song.duration ?? 0)}
                  </span>

                  {playlist.isOwner && (
                    <div
                      className="relative w-8 shrink-0 flex justify-end"
                      ref={openSongMenuId === song.id ? songMenuRef : undefined}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() =>
                          setOpenSongMenuId((v) => (v === song.id ? null : song.id))
                        }
                        disabled={removingSongId === song.id}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/5 hover:text-slate-600 dark:hover:text-slate-200 transition-colors disabled:opacity-50"
                        aria-label="Thêm tuỳ chọn"
                      >
                        <MoreHorizontal size={18} />
                      </button>

                      {openSongMenuId === song.id && (
                        <div className="absolute right-0 top-full mt-1.5 w-48 rounded-xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 shadow-2xl py-1 z-10 text-left">
                          <button
                            onClick={() => handleRemoveSongFromPlaylist(song.id)}
                            className="w-full flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium text-rose-500 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 size={15} />
                            Xoá khỏi playlist
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal xác nhận xoá playlist */}
      {confirmOpen &&
        mounted &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            onClick={() => !deleting && setConfirmOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 shadow-2xl animate-scale-in p-5"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-500/10 text-rose-500 mb-3">
                <Trash2 size={20} />
              </div>
              <h2 className="text-base font-bold mb-1.5">Xoá playlist này?</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
                "{playlist.name}" sẽ bị xoá vĩnh viễn. Hành động này không thể hoàn tác.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setConfirmOpen(false)}
                  disabled={deleting}
                  className="rounded-full px-4 py-2 text-sm font-medium text-slate-500 hover:bg-black/5 dark:hover:bg-white/5 transition-colors disabled:opacity-50"
                >
                  Huỷ
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={deleting}
                  className="rounded-full bg-rose-500 hover:bg-rose-600 text-white text-sm font-medium px-4 py-2 disabled:opacity-50 transition-colors"
                >
                  {deleting ? "Đang xoá..." : "Xoá playlist"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}