"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  Play,
  Pause,
  Heart,
  Share2,
  MoreHorizontal,
  Music2,
  Copy,
  X,
} from "lucide-react";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import clsx from "clsx";
import { usePlayerStore, Song } from "@/store/usePlayerStore";
import AddToPlaylistButton from "@/components/AddToPlaylistButton";

type SongDetail = Song & {
  genre?: string | null;
  playCount?: number;
  lyrics?: string | null;
  createdAt?: string;
  uploaderId?: string;
  uploader?: { id: string; name: string; avatarUrl?: string | null } | null;
  favoritesCount?: number;
  favorited?: boolean;
};

export default function SongDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const { playSong, currentSong, isPlaying, togglePlay } = usePlayerStore();

  const [song, setSong] = useState<SongDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [favorited, setFavorited] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Chỉ render Portal sau khi đã mount ở client — tránh lỗi "document is
  // not defined" khi render phía server, giống các portal khác trong app
  // (AddToPlaylistButton, NowPlayingOverlay, CreatePlaylistModal).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!params?.id) return;
    setLoading(true);
    setNotFound(false);

    // cache: "no-store" — luôn lấy dữ liệu mới nhất từ server (kể cả trạng thái
    // "favorited"), tránh việc browser/Next.js trả về response GET đã cache
    // khiến trạng thái yêu thích không cập nhật sau khi reload trang.
    fetch(`/api/songs/${params.id}`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 404) {
          setNotFound(true);
          return null;
        }
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data: SongDetail | null) => {
        if (data) {
          setSong(data);
          setFavorited(Boolean(data.favorited));
        }
      })
      .catch(() => toast.error("Không tải được bài hát"))
      .finally(() => setLoading(false));
  }, [params?.id]);

  // Bấm ra ngoài để đóng menu "..."
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const active = currentSong();
  const isActive = active?.id === song?.id;

  function handlePlay() {
    if (!song) return;
    if (isActive) {
      togglePlay();
    } else {
      playSong(song, [song]);
    }
  }

  async function toggleFavorite() {
    if (!song) return;
    if (!session) {
      toast.error("Đăng nhập để lưu bài hát yêu thích");
      return;
    }
    try {
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songId: song.id }),
      });
      const data = await res.json();
      setFavorited(Boolean(data.favorited));
      toast.success(data.favorited ? "Đã thêm vào yêu thích" : "Đã bỏ yêu thích");
    } catch {
      toast.error("Có lỗi xảy ra, thử lại sau");
    }
  }

  async function handleShare() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: song?.title, url });
      } catch {
        /* user cancelled */
      }
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success("Đã sao chép liên kết");
  }

  async function handleCopyLink() {
    await navigator.clipboard.writeText(window.location.href);
    toast.success("Đã sao chép liên kết");
    setMenuOpen(false);
  }

  if (loading) {
    return (
      <div className="p-4 md:p-6 animate-pulse">
        <div className="flex flex-col md:flex-row gap-6">
          <div className="h-48 w-48 rounded-xl bg-black/5 dark:bg-white/10 shrink-0" />
          <div className="flex-1 space-y-3 pt-2">
            <div className="h-3 w-16 rounded bg-black/5 dark:bg-white/10" />
            <div className="h-8 w-2/3 rounded bg-black/5 dark:bg-white/10" />
            <div className="h-4 w-32 rounded bg-black/5 dark:bg-white/10" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !song) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-center px-4">
        <Music2 size={40} className="text-slate-300" />
        <p className="text-sm text-slate-500">Không tìm thấy bài hát này</p>
        <button
          onClick={() => router.push("/")}
          className="rounded-full border border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5 text-sm font-medium px-5 py-2.5 transition-colors"
        >
          Về trang chủ
        </button>
      </div>
    );
  }

  const isSoundCloudSong = song.id.startsWith("sc_");

  return (
    <div className="p-4 md:p-6 pb-28 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row gap-5 md:gap-6">
        <div className="relative h-[180px] w-[180px] md:h-[212px] md:w-[212px] rounded-xl overflow-hidden bg-brand-100 dark:bg-brand-900 shrink-0 shadow-pop mx-auto sm:mx-0">
          {song.coverUrl ? (
            <Image src={song.coverUrl} alt={song.title} fill className="object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-brand-500">
              <Music2 size={48} />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 flex flex-col justify-center sm:justify-between text-center sm:text-left">
          {/* Text block — pinned to the top on desktop */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-500 mb-1.5">
              Bài hát
            </p>
            <h1 className="text-xl md:text-3xl font-bold leading-tight">{song.title}</h1>

            <div className="flex items-center gap-2 mt-3 justify-center sm:justify-start">
              {/* Dưới tiêu đề hiện tên tác giả (song.artist) thay vì tên
                  người đăng — người nghe quan tâm ai hát/sáng tác bài này
                  hơn là ai là người upload lên hệ thống. Tên người đăng
                  vẫn còn ở khối "Người đăng" phía dưới trang. */}
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {song.artist || "Không rõ tác giả"}
              </span>
            </div>
          </div>

          {/* Button block — pinned to the bottom on desktop */}
          <div>
          <div className="flex items-center gap-3 mt-4 justify-center sm:justify-start">
            <button
              onClick={toggleFavorite}
              className="flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors"
              aria-label="Yêu thích"
            >
              <Heart size={20} className={favorited ? "fill-rose-500 text-rose-500" : ""} />
            </button>

            <button
              onClick={handleShare}
              className="flex flex-col items-center gap-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              aria-label="Chia sẻ"
            >
              <Share2 size={20} />
            </button>

            <AddToPlaylistButton songId={song.id} variant="ghost" iconSize={20} />

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/5 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                aria-label="Thêm"
              >
                <MoreHorizontal size={20} />
              </button>

              {menuOpen && (
                <>
                  {/* Desktop/tablet: dropdown thông thường, không dùng trên mobile để tránh
                      tràn ngang màn hình (nguyên nhân khiến tabbar dưới bị "tụt" khi mở menu) */}
                  <div
                    className="hidden sm:block absolute left-0 sm:left-auto sm:right-0 mt-2 w-48 rounded-xl bg-white dark:bg-surface-dark-alt
                               border border-black/5 dark:border-white/10 shadow-xl py-1.5 z-20 animate-scale-in origin-top text-left"
                  >
                    <button
                      onClick={handleCopyLink}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    >
                      <Copy size={16} className="text-slate-400" /> Sao chép liên kết
                    </button>
                  </div>

                  {/* Mobile: popup căn giữa màn hình — cùng kiểu với modal
                      "Thêm vào playlist" (AddToPlaylistButton.tsx), thay cho
                      bottom sheet trước đây. Portal thẳng ra document.body
                      để thoát khỏi mọi ancestor có overflow-hidden/transform,
                      giống các modal khác trong app. */}
                  {mounted &&
                    createPortal(
                      <div
                        className="sm:hidden fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in"
                        onClick={() => setMenuOpen(false)}
                      >
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="w-full max-w-sm rounded-2xl bg-white dark:bg-surface-dark-alt
                                     border border-black/5 dark:border-white/10 shadow-2xl animate-scale-in text-left"
                        >
                          <div className="flex items-center justify-between px-4 pt-3.5 pb-2 border-b border-black/5 dark:border-white/10">
                            <p className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                              Thêm
                            </p>
                            <button
                              onClick={() => setMenuOpen(false)}
                              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                              aria-label="Đóng"
                            >
                              <X size={16} />
                            </button>
                          </div>

                          <div className="py-1.5">
                            <button
                              onClick={handleCopyLink}
                              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                            >
                              <Copy size={18} className="text-slate-400" /> Sao chép liên kết
                            </button>
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 mt-4 justify-center sm:justify-start">
            <button
              onClick={handlePlay}
              className="flex items-center gap-2 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium px-6 py-2.5 shadow-pop transition-transform active:scale-95"
            >
              {isActive && isPlaying ? (
                <Pause size={16} className="fill-current" />
              ) : (
                <Play size={16} className="fill-current ml-0.5" />
              )}
              {isActive && isPlaying ? "Tạm dừng" : "Phát"}
            </button>
          </div>
          </div>
        </div>
      </div>

      {/* Lyrics + Artist */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mt-8">
        <div className="lg:col-span-2">
          <h2 className="text-base font-bold mb-3">Lời bài hát</h2>
          <div className="rounded-xl bg-black/[0.03] dark:bg-white/5 p-4">
            {song.lyrics ? (
              <>
                {!isSoundCloudSong && song.uploader?.name && (
                  <>
                    <p className="text-xs text-slate-400 mb-2">
                      Đăng bởi <span className="font-medium">{song.uploader.name}</span>
                    </p>
                    <div className="h-px bg-black/5 dark:bg-white/10 mb-3" />
                  </>
                )}
                <p className="text-sm leading-relaxed whitespace-pre-line">{song.lyrics}</p>
              </>
            ) : (
              <p className="text-sm text-slate-400">Chưa có lời bài hát cho bài này.</p>
            )}
          </div>
        </div>

        <div>
          <h2 className="text-base font-bold mb-3">Nguồn</h2>
          {isSoundCloudSong ? (
            <div className="flex items-center gap-3 rounded-xl bg-black/[0.03] dark:bg-white/5 p-4">
              <div className="h-12 w-12 rounded-full bg-brand-100 dark:bg-brand-900 text-brand-600 dark:text-brand-300 flex items-center justify-center shrink-0">
                <Music2 size={20} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">SoundCloud</p>
                <p className="text-xs text-slate-400">
                  Phát trực tiếp từ SoundCloud
                </p>
              </div>
            </div>
          ) : song.uploader ? (
            <Link
              href={`/user/${song.uploader.id}`}
              className="flex items-center gap-3 rounded-xl bg-black/[0.03] dark:bg-white/5 hover:bg-black/[0.06] dark:hover:bg-white/10 p-4 transition-colors"
            >
              <div className="h-12 w-12 rounded-full bg-brand-100 dark:bg-brand-900 text-brand-600 dark:text-brand-300 flex items-center justify-center text-base font-semibold shrink-0 overflow-hidden">
                {song.uploader.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={song.uploader.avatarUrl}
                    alt={song.uploader.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  song.uploader.name?.[0]?.toUpperCase() ?? "?"
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{song.uploader.name}</p>
                <p className="text-xs text-slate-400">Xem trang cá nhân</p>
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-3 rounded-xl bg-black/[0.03] dark:bg-white/5 p-4">
              <div className="h-12 w-12 rounded-full bg-brand-100 dark:bg-brand-900 text-brand-600 dark:text-brand-300 flex items-center justify-center text-base font-semibold shrink-0">
                ?
              </div>
              <p className="text-sm text-slate-400">Không rõ người đăng</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}