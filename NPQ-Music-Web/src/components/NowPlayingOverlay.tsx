"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronDown,
  Heart,
  Share2,
  Shuffle,
  SkipBack,
  Play,
  Pause,
  SkipForward,
  Repeat,
  Repeat1,
  Music2,
  ListMusic,
} from "lucide-react";
import clsx from "clsx";
import toast from "react-hot-toast";
import { Song } from "@/store/usePlayerStore";
import AddToPlaylistButton from "@/components/AddToPlaylistButton";
import VolumeControl from "@/components/VolumeControl";
import MarqueeText from "@/components/MarqueeText";

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function NowPlayingOverlay({
  open,
  onClose,
  song,
  isPlaying,
  progress,
  duration,
  onSeek,
  onTogglePlay,
  onNext,
  onPrev,
  isShuffled,
  onToggleShuffle,
  repeatMode,
  onCycleRepeat,
  favorited,
  onToggleFavorite,
  volume,
  setVolume,
  onOpenQueue,
}: {
  open: boolean;
  onClose: () => void;
  song: Song;
  isPlaying: boolean;
  progress: number;
  duration: number;
  onSeek: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  isShuffled: boolean;
  onToggleShuffle: () => void;
  repeatMode: "off" | "all" | "one";
  onCycleRepeat: () => void;
  favorited: boolean;
  onToggleFavorite: () => void;
  volume: number;
  setVolume: (v: number) => void;
  onOpenQueue: () => void;
}) {
  // Render qua Portal thẳng vào document.body — tránh bug bị "nhốt" trong
  // ancestor có backdrop-blur/transform (như thanh Player), giống lỗi đã
  // gặp ở AddToPlaylistButton trước đó.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Điều khiển animation mở/đóng: `shouldRender` quyết định có render
  // overlay trong DOM hay không, còn `visible` quyết định trạng thái
  // CSS (mờ dần + trượt). Khi đóng, ta không unmount ngay mà chờ hết
  // thời gian transition (khớp với duration-300 bên dưới) để có hiệu
  // ứng đóng mượt thay vì biến mất đột ngột.
  const [shouldRender, setShouldRender] = useState(false);
  const [visible, setVisible] = useState(false);

  // Bước 1: quyết định có render overlay trong DOM hay không.
  useEffect(() => {
    if (open) {
      setShouldRender(true);
    } else {
      setVisible(false);
      const timeout = setTimeout(() => setShouldRender(false), 300);
      return () => clearTimeout(timeout);
    }
  }, [open]);

  // Bước 2: khi overlay vừa được thêm vào DOM (shouldRender=true), đợi
  // trình duyệt paint xong trạng thái ẩn ban đầu (opacity-0, translate-y-6)
  // rồi mới bật `visible` để transition CSS thực sự chạy. Chỉ set
  // shouldRender=true rồi set visible=true ngay trong cùng effect sẽ bị
  // gộp lại thành 1 lần paint duy nhất — animation mở sẽ không chạy.
  // Dùng 2 lớp requestAnimationFrame lồng nhau để chắc chắn đã qua ít
  // nhất 1 frame paint trước khi đổi trạng thái.
  useEffect(() => {
    if (!shouldRender) return;
    const raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf2);
    });
    return () => cancelAnimationFrame(raf1);
  }, [shouldRender]);

  // Khoá cuộn nền khi overlay mở.
  // Đã thử `document.body.style.overflow = "hidden"` (+ các biến thể bù
  // scrollbar, tắt scroll-behavior) nhưng vẫn còn hiện tượng giật nhích.
  // Nghi ngờ nguyên nhân là do `Sidebar` dùng `position: sticky` — sticky
  // rất nhạy với việc đổi `overflow` trên tổ tiên/viewport, dễ gây layout
  // giật ở nhiều trình duyệt.
  // Chuyển sang kỹ thuật khoá scroll "chuẩn" mà các thư viện lớn
  // (body-scroll-lock, react-remove-scroll) dùng: cố định body bằng
  // `position: fixed` ngay tại vị trí đang cuộn, thay vì chỉ đổi
  // `overflow`. Cách này không đụng tới `overflow` của body/html chút
  // nào nên né được toàn bộ các quirk liên quan tới scrollbar/sticky đã
  // gặp ở các lần vá trước.
  useEffect(() => {
    if (!open) return;
    const scrollY = window.scrollY;
    const body = document.body;
    const prev = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    };
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    return () => {
      body.style.position = prev.position;
      body.style.top = prev.top;
      body.style.left = prev.left;
      body.style.right = prev.right;
      body.style.width = prev.width;
      // Trả lại đúng vị trí cuộn đã lưu — vì trong lúc "fixed", trang
      // trông như đang ở đỉnh nhưng thực ra vẫn giữ nguyên vị trí cũ.
      window.scrollTo(0, scrollY);
    };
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

  if (!mounted || !shouldRender) return null;

  const progressPct = duration > 0 ? (progress / duration) * 100 : 0;
  const RepeatIcon = repeatMode === "one" ? Repeat1 : Repeat;

  function handleShare() {
    const url = `${window.location.origin}/song/${song.id}`;
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Đã sao chép liên kết bài hát"))
      .catch(() => toast.error("Không thể sao chép liên kết"));
  }

  return createPortal(
    <div
      className={clsx(
        "fixed inset-0 z-[60] overflow-y-auto no-scrollbar text-neutral-900 dark:text-white transition-opacity duration-300 ease-out",
        visible ? "opacity-100" : "opacity-0"
      )}
    >
      {/* Nền dạng "kính mờ" — ảnh bìa giữ nguyên độ nét, lớp kính mờ thật
          sự nằm ở div phía dưới (dùng backdrop-blur, tức blur qua
          backdrop-filter — đúng kiểu hiệu ứng kính mờ, khác với việc
          làm mờ trực tiếp ảnh gốc). */}
      <div className="fixed inset-0 -z-10">
        {song.coverUrl ? (
          <Image
            src={song.coverUrl}
            alt=""
            fill
            className="object-cover scale-110"
            aria-hidden="true"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-brand-100 to-white dark:from-brand-900 dark:to-black" />
        )}
        {/* Lớp kính mờ: chế độ tối phủ đen mờ (như cũ), chế độ sáng phủ
            trắng mờ, để "kính mờ" luôn cùng tông với theme thay vì lúc
            nào cũng tối. */}
        <div className="absolute inset-0 backdrop-blur-3xl bg-white/55 dark:bg-black/45" />
      </div>

      <div
        className={clsx(
          "relative flex min-h-full flex-col px-5 md:px-10 py-5 md:py-8 transition-transform duration-300 ease-out",
          visible ? "translate-y-0" : "translate-y-6"
        )}
      >
        <div className="flex items-center justify-between">
          {/* Nút mở danh sách phát — chỉ hiện trên mobile. Trên desktop,
              nút queue vẫn nằm ở hàng volume/bitrate phía dưới như cũ. */}
          <button
            onClick={onOpenQueue}
            className="md:hidden flex h-9 w-9 items-center justify-center rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20 transition-colors"
            aria-label="Danh sách phát"
          >
            <ListMusic size={18} />
          </button>

          {/* md:ml-auto: trên desktop nút queue ở trên bị ẩn (md:hidden),
              nên hàng này chỉ còn lại 1 phần tử — justify-between không
              tự đẩy nó sang phải được khi chỉ có 1 item. md:ml-auto ép
              nút đóng luôn nằm ở cuối hàng (bên phải) trên desktop. */}
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20 transition-colors md:ml-auto"
            aria-label="Đóng"
          >
            <ChevronDown size={20} />
          </button>
        </div>

        <div className="flex-1 flex flex-col md:flex-row items-center md:items-start gap-8 md:gap-14 mt-4 md:mt-10 max-w-5xl mx-auto w-full">
          <div className="relative h-56 w-56 md:h-72 md:w-72 rounded-2xl overflow-hidden bg-black/5 dark:bg-white/10 shrink-0 shadow-2xl">
            {song.coverUrl ? (
              <Image src={song.coverUrl} alt={song.title} fill className="object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-neutral-500 dark:text-white/60">
                <Music2 size={48} />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 w-full text-center md:text-left">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-white/50 mb-1">
              Bài hát
            </p>
            {/* Bấm vào tiêu đề để chuyển tới trang chi tiết bài hát —
                trước đây MarqueeText đứng trơ trọi không có Link/onClick
                nên bấm vào không có tác dụng gì. Đóng overlay trước khi
                điều hướng để không bị kẹt lại phía trên trang mới. */}
            <Link href={`/song/${song.id}`} onClick={onClose} className="block">
              <MarqueeText
                text={song.title}
                className="text-2xl md:text-3xl font-bold leading-tight mb-2"
              />
            </Link>
            <p className="text-neutral-600 dark:text-white/70 mb-4">{song.artist}</p>

            <div className="flex items-center justify-center md:justify-start gap-4 mb-6">
              <button
                onClick={onToggleFavorite}
                className="text-neutral-600 dark:text-white/70 hover:text-rose-400 transition-colors"
                aria-label="Yêu thích"
              >
                <Heart size={22} className={favorited ? "fill-rose-500 text-rose-500" : ""} />
              </button>
              <button
                onClick={handleShare}
                className="text-neutral-600 dark:text-white/70 hover:text-neutral-900 dark:hover:text-white transition-colors"
                aria-label="Chia sẻ"
              >
                <Share2 size={20} />
              </button>
              <AddToPlaylistButton
                songId={song.id}
                variant="ghost"
                iconSize={20}
                className="text-neutral-600 dark:text-white/70 hover:text-neutral-900 dark:hover:text-white"
              />
            </div>

            <div className="rounded-xl bg-black/5 dark:bg-white/5 px-4 py-3 text-sm text-neutral-600 dark:text-white/60 max-w-md mx-auto md:mx-0">
              Lời bài hát sẽ sớm được cập nhật...
            </div>
          </div>
        </div>

        <div className="max-w-2xl mx-auto w-full mt-8 md:mt-10">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[11px] text-neutral-500 dark:text-white/50 w-9 text-right tabular-nums">
              {formatTime(progress)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 0}
              value={progress}
              onChange={onSeek}
              style={{ ["--range-progress" as any]: `${progressPct}%` }}
              className="flex-1"
            />
            <span className="text-[11px] text-neutral-500 dark:text-white/50 w-9 tabular-nums">
              {formatTime(duration || song.duration || 0)}
            </span>
          </div>

          <div className="flex items-center justify-center gap-6 md:gap-8 mb-4">
            <button
              onClick={onToggleShuffle}
              className={clsx(
                "transition-colors",
                isShuffled
                  ? "text-brand-400"
                  : "text-neutral-500 dark:text-white/60 hover:text-neutral-900 dark:hover:text-white"
              )}
              aria-label="Phát ngẫu nhiên"
            >
              <Shuffle size={20} />
            </button>
            <button
              onClick={onPrev}
              className="text-neutral-900 dark:text-white hover:text-neutral-600 dark:hover:text-white/80 transition-colors"
              aria-label="Bài trước"
            >
              <SkipBack size={26} className="fill-current" />
            </button>
            <button
              onClick={onTogglePlay}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black shadow-xl transition-transform active:scale-95"
              aria-label={isPlaying ? "Tạm dừng" : "Phát"}
            >
              {isPlaying ? (
                <Pause size={26} className="fill-current" />
              ) : (
                <Play size={26} className="fill-current ml-1" />
              )}
            </button>
            <button
              onClick={onNext}
              className="text-neutral-900 dark:text-white hover:text-neutral-600 dark:hover:text-white/80 transition-colors"
              aria-label="Bài tiếp theo"
            >
              <SkipForward size={26} className="fill-current" />
            </button>
            <button
              onClick={onCycleRepeat}
              className={clsx(
                "transition-colors",
                repeatMode !== "off"
                  ? "text-brand-400"
                  : "text-neutral-500 dark:text-white/60 hover:text-neutral-900 dark:hover:text-white"
              )}
              aria-label="Lặp lại"
            >
              <RepeatIcon size={20} />
            </button>
          </div>

          <div className="hidden md:flex items-center justify-center gap-4 text-neutral-500 dark:text-white/60">
            <span className="text-xs rounded-full border border-black/15 dark:border-white/20 px-2.5 py-0.5">
              128 kbps
            </span>
            <VolumeControl volume={volume} setVolume={setVolume} />
            <button
              onClick={onOpenQueue}
              className="hover:text-neutral-900 dark:hover:text-white transition-colors"
              aria-label="Danh sách phát"
            >
              <ListMusic size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}