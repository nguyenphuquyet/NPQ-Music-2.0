"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Hls from "hls.js";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  Music2,
  ListMusic,
  Maximize2,
} from "lucide-react";
import clsx from "clsx";
import Link from "next/link";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import PlayerQueueSidebar from "@/components/PlayerQueueSidebar";
import VolumeControl from "@/components/VolumeControl";
import AddToPlaylistButton from "@/components/AddToPlaylistButton";
import NowPlayingOverlay from "@/components/NowPlayingOverlay";

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// Số lần tự nối lại nguồn phát khi lỗi (client_id bị SoundCloud thu hồi,
// link CDN hết token, mạng chập chờn...). Mỗi lần nối lại, server sẽ
// resolve link phát mới và tạo lại client_id nếu cần.
const MAX_STREAM_RETRIES = 3;

export default function Player() {
  const {
    queue,
    currentIndex,
    isPlaying,
    isShuffled,
    repeatMode,
    volume,
    setIsPlaying,
    playNext,
    playPrev,
    playSong,
    toggleShuffle,
    cycleRepeat,
    setVolume,
  } = usePlayerStore();
  const { data: session } = useSession();

  const song = queue[currentIndex];
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  // Nguồn phát chỉ sẵn sàng sau khi đã gắn src (audio thường) hoặc
  // attachMedia (HLS) — tránh gọi play() khi thẻ <audio> còn trống.
  const [sourceReady, setSourceReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [favorited, setFavorited] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [showNowPlaying, setShowNowPlaying] = useState(false);
  const hasReportedPlay = useRef<string | null>(null);
  // Trong lúc người dùng đang kéo thanh seek, KHÔNG cho onTimeUpdate của
  // <audio> ghi đè state "progress" nữa — nếu không, timeupdate báo vị
  // trí CŨ (currentTime thật của audio cập nhật bất đồng bộ, chưa kịp
  // theo kịp lúc đang kéo) sẽ đua với giá trị mới vừa kéo, làm thanh
  // trượt bị giật ngược lại ngay lập tức -> cảm giác "tua không được".
  const [isSeeking, setIsSeeking] = useState(false);

  // Tự nối lại khi lỗi phát: mỗi lần tăng sourceVersion, effect nạp nguồn
  // bên dưới chạy lại -> gọi /api/stream/<id> để lấy link phát mới.
  const [sourceVersion, setSourceVersion] = useState(0);
  const retryCountRef = useRef(0);
  // Đã thử bỏ đuôi .m3u8 để phát MP3 progressive chưa (cho nguồn phát hiện
  // tại, reset mỗi lần đổi bài/nối lại).
  const directTriedRef = useRef(false);
  const resumeAtRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const songIdRef = useRef<string | null>(null);
  const isPlayingRef = useRef(isPlaying);

  // Đổi bài -> đếm lại từ đầu và huỷ hẹn nối lại của bài cũ.
  useEffect(() => {
    const id = song?.id ?? null;
    if (songIdRef.current === id) return;
    songIdRef.current = id;
    retryCountRef.current = 0;
    resumeAtRef.current = 0;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, [song?.id]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Hẹn nối lại nguồn phát sau [delay]; giữ vị trí đang nghe để phát tiếp.
  const retryStream = useCallback((reason: string) => {
    if (!songIdRef.current) return;
    // Đang chờ một lần nối lại khác rồi -> bỏ qua (HLS và thẻ audio có
    // thể cùng báo lỗi một lúc).
    if (retryTimerRef.current) return;

    if (retryCountRef.current >= MAX_STREAM_RETRIES) {
      toast.error("Không phát được bài này. Thử lại hoặc chọn bài khác nhé.");
      return;
    }

    const attempt = retryCountRef.current + 1;
    retryCountRef.current = attempt;

    const audio = audioRef.current;
    if (audio && Number.isFinite(audio.currentTime) && audio.currentTime > 0) {
      const duration = audio.duration;
      const nearEnd =
        Number.isFinite(duration) && duration > 0 && duration - audio.currentTime <= 2;
      resumeAtRef.current = nearEnd ? 0 : audio.currentTime;
    }

    if (attempt > 1) toast(`Đang kết nối lại (${attempt}/${MAX_STREAM_RETRIES})...`);
    console.warn(`[player] nối lại nguồn phát (${reason}) lần ${attempt}`);

    const delay = attempt === 1 ? 600 : attempt === 2 ? 1800 : 4000;
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      setSourceVersion((v) => v + 1);
    }, delay);
  }, []);

  // Phát trực tiếp bằng thẻ audio (không qua HLS). Gọi play() ngay và thêm
  // một lần nữa khi canplay: sau lỗi, play() sớm có thể bị huỷ do load().
  function playDirect(audio: HTMLAudioElement, url: string) {
    audio.src = url;
    audio.load();
    audio.addEventListener(
      "canplay",
      () => {
        if (isPlayingRef.current) audio.play().catch(() => {});
      },
      { once: true }
    );
    audio.play().catch(() => {});
  }

  // Lỗi từ thẻ audio. Vài trình duyệt (Electron/Chromium) báo "maybe" hỗ trợ
  // HLS nhưng lại từ chối bài progressive MP3 vì URL kết thúc bằng .m3u8;
  // khi đó thử bỏ đuôi .m3u8 một lần trước khi nối lại từ đầu.
  function handleAudioError() {
    const audio = audioRef.current;
    const current = audio?.currentSrc || audio?.src || "";
    if (audio && !directTriedRef.current && /\.m3u8(\?|$)/i.test(current)) {
      directTriedRef.current = true;
      playDirect(audio, current.replace(/\.m3u8(\?|$)/i, "$1"));
      return;
    }
    retryStream("audio-error");
  }

  // Nạp nguồn phát. Bài SoundCloud được backend trả về dạng
  // /api/stream/<id> -> route đó redirect sang HLS (.m3u8). Chrome/
  // Firefox không phát HLS trực tiếp nên phải dùng hls.js; Safari/iOS
  // phát HLS gốc, không cần thư viện.
  useEffect(() => {
    const audio = audioRef.current;
    const url = song?.audioUrl;
    setSourceReady(false);

    if (!audio || !url) return;

    // sourceVersion > 0: đang nối lại -> thêm query để bỏ qua cache của
    // trình duyệt/CDN và buộc /api/stream resolve lại link phát.
    const srcUrl =
      sourceVersion > 0
        ? `${url}${url.includes("?") ? "&" : "?"}retry=${sourceVersion}`
        : url;

    hlsRef.current?.destroy();
    hlsRef.current = null;
    directTriedRef.current = false;
    // Dọn nguồn cũ trước khi gắn nguồn mới (HLS dùng MediaSource, không
    // dùng thuộc tính src).
    audio.removeAttribute("src");
    audio.load();

    const isStreamRoute = url.startsWith("/api/stream/");
    // Safari/iOS phát HLS gốc tốt hơn. Chromium (kể cả Electron) trả
    // canPlayType("...mpegurl") = "maybe" dù không thật sự phát được HLS,
    // nên ưu tiên hls.js ở mọi nơi có MSE và không phải Safari.
    const isSafari =
      /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);

    if (isStreamRoute && Hls.isSupported() && !isSafari) {
      // Không retry manifest: nếu server trả MP3 (không phải HLS) thì báo
      // lỗi ngay để chuyển sang phát trực tiếp, không bắt người dùng chờ.
      const hls = new Hls({
        enableWorker: true,
        manifestLoadingMaxRetry: 0,
        manifestLoadingRetryDelay: 200,
      });
      hlsRef.current = hls;

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        hls.destroy();
        hlsRef.current = null;

        // Server trả MP3 progressive (không phải HLS) -> hls.js không đọc
        // được manifest; chuyển sang phát trực tiếp bằng thẻ audio. Nếu thẻ
        // audio cũng lỗi thì onError -> retryStream xử lý tiếp.
        const manifestBroken =
          data.type === Hls.ErrorTypes.NETWORK_ERROR &&
          (data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR ||
            data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR);
        if (manifestBroken) {
          // Bỏ đuôi .m3u8: Chrome từ chối phát MP3 khi URL kết thúc bằng
          // .m3u8 (báo lỗi "no supported source") dù server redirect sang MP3.
          playDirect(audio, srcUrl.replace(/\.m3u8(\?|$)/i, "$1"));
          return;
        }

        // Lỗi còn lại (link CDN hết token, client_id bị thu hồi, segment
        // 403, giải mã lỗi...) -> nạp lại từ server để lấy link phát mới.
        retryStream(`hls:${data.type}${data.details ? `:${data.details}` : ""}`);
      });

      hls.loadSource(srcUrl);
      hls.attachMedia(audio);
      setSourceReady(true);
    } else {
      audio.src = srcUrl;
      setSourceReady(true);
    }

    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [song?.id, song?.audioUrl, sourceVersion, retryStream]);

  // Play / pause control
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !sourceReady) return;
    if (isPlaying) {
      audio.play().catch(() => setIsPlaying(false));
    } else {
      audio.pause();
    }
  }, [isPlaying, song?.id, sourceReady, setIsPlaying]);

  // Report play count once per song
  useEffect(() => {
    if (!song) return;
    if (hasReportedPlay.current === song.id) return;
    hasReportedPlay.current = song.id;
    fetch(`/api/songs/${song.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "increment-play" }),
    }).catch(() => {});
  }, [song]);

  // Load whether the CURRENT song is already favorited, whenever the
  // song changes (or the user logs in) — this is what makes the heart
  // icon show the correct state after a reload, instead of always
  // starting at "not favorited".
  useEffect(() => {
    if (!song || !session) {
      setFavorited(false);
      return;
    }
    let cancelled = false;
    fetch("/api/favorites")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const list: { id: string }[] = Array.isArray(data) ? data : data.songs ?? [];
        setFavorited(list.some((s) => s.id === song.id));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [song?.id, session]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const progressPct = duration > 0 ? (progress / duration) * 100 : 0;

  function handleSeek(e: React.ChangeEvent<HTMLInputElement>) {
    if (!song) return;
    const val = Number(e.target.value);
    if (audioRef.current) audioRef.current.currentTime = val;
    setProgress(val);
  }

  // Đánh dấu đang kéo thanh seek — chặn onTimeUpdate ghi đè state trong
  // lúc kéo. onEnd luôn được gọi (kể cả khi thả chuột ngoài thanh
  // trượt) nhờ dùng mouseup/touchend/pointerup thay vì chỉ dựa vào
  // onChange, nên không bị kẹt isSeeking = true mãi.
  function startSeek() {
    setIsSeeking(true);
  }
  function endSeek() {
    setIsSeeking(false);
  }

  async function toggleFavorite() {
    if (!song) return;
    if (!session) {
      toast.error("Đăng nhập để lưu bài hát yêu thích");
      return;
    }
    const res = await fetch("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ songId: song.id }),
    });
    const data = await res.json();
    setFavorited(data.favorited);
    toast.success(data.favorited ? "Đã thêm vào yêu thích" : "Đã bỏ yêu thích");
  }

  function handleSelectQueueIndex(index: number) {
    const target = queue[index];
    if (!target) return;
    if (index === currentIndex) {
      // Bài này đang là bài hiện tại rồi -> chỉ toggle play/pause,
      // không gọi lại playSong (nếu không sẽ phát lại từ đầu thay vì dừng).
      setIsPlaying(!isPlaying);
    } else {
      playSong(target, queue);
    }
  }

  const RepeatIcon = repeatMode === "one" ? Repeat1 : Repeat;

  return (
    <>
      <div
        id="app-player-bar"
        // h-[var(--player-h-mobile)] md:h-[var(--player-h)]: chiều cao CỐ
        // ĐỊNH, đọc từ biến CSS khai báo DUY NHẤT trong globals.css (:root)
        // — không còn số cứng lặp lại ở nhiều file. --player-h là biến ĐÃ
        // CÓ SẴN từ trước (không đổi tên, đề phòng nơi khác trong code đang
        // dùng nó). Đổi chiều cao Player -> chỉ sửa các biến --player-*
        // trong globals.css, layout.tsx và ForYouFeed.tsx tự động khớp
        // theo vì cùng đọc var() đó.
        // flex flex-col justify-center: nội dung (progress bar mobile +
        // hàng chính) được CĂN GIỮA trong khung cố định, thay vì dồn hết
        // lên đỉnh rồi để dư khoảng trắng ở đáy (do trước đây các phần tử
        // con chỉ xếp chồng theo block flow bình thường trong 1 div
        // không có định nghĩa flex).
        // overflow-hidden: lưới an toàn — nếu sau này nội dung lỡ cao
        // hơn khung (đổi font, thêm phần tử...), nó sẽ bị CẮT GỌN thay vì
        // đẩy chiều cao thật vượt quá biến --player-* đang khai báo, tức
        // là lỗi sẽ HIỆN RÕ NGAY (nội dung bị cắt, dễ phát hiện khi test)
        // thay vì âm thầm đẩy lùi lỗi hở viền cũ quay lại.
        className="fixed bottom-0 md:bottom-0 inset-x-0 z-40 mb-[var(--player-mb-mobile)] md:mb-0
                   h-[var(--player-h-mobile)] md:h-[var(--player-h)] flex flex-col justify-center overflow-hidden
                   bg-white/95 dark:bg-surface-dark-alt/95 backdrop-blur-md
                   border-t border-black/5 dark:border-white/5"
      >
        {song && (
          <audio
            // key={song.id}: bắt React UNMOUNT hẳn thẻ <audio> cũ và tạo
            // thẻ mới mỗi khi đổi bài, thay vì chỉ đổi thuộc tính "src"
            // trên cùng 1 node. Chỉ đổi "src" từng bị trường hợp luồng âm
            // thanh cũ chưa dừng hẳn (đặc biệt khi đổi bài liên tục,
            // nhanh — như lúc lướt feed) thì luồng mới đã autoplay chồng
            // lên, nghe như 2 bản phát đè nhau. Remount hẳn node đảm bảo
            // luồng cũ bị huỷ sạch trước khi luồng mới bắt đầu.
            key={song.id}
            ref={audioRef}
            autoPlay={isPlaying}
            playsInline
            onTimeUpdate={(e) => {
              if (!isSeeking) setProgress(e.currentTarget.currentTime);
            }}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              setDuration(el.duration || song.duration || 0);
              // Vừa nối lại sau lỗi -> tua về đúng chỗ đang nghe dở.
              if (resumeAtRef.current > 0) {
                try {
                  el.currentTime = resumeAtRef.current;
                } catch {
                  // Media chưa seek được (đang tải manifest) -> bỏ qua.
                }
                resumeAtRef.current = 0;
              }
            }}
            onPlaying={() => {
              // Phát ổn định trở lại -> cho phép nối lại từ đầu nếu sau này lỗi.
              retryCountRef.current = 0;
            }}
            onError={handleAudioError}
            onEnded={playNext}
          />
        )}

        {/* Mobile mini progress bar — absolute + top-0 để dính sát mép
            trên cùng của player bar, tách khỏi flex column đang canh
            giữa (justify-center) để không bị đẩy xuống theo nội dung. */}
        <div className="md:hidden absolute top-0 inset-x-0 h-0.5 w-full bg-black/5 dark:bg-white/10">
          <div
            className="h-full bg-brand-500 transition-[width]"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center gap-3 px-3 md:px-5 py-2.5 md:py-3">
          {/* Song info */}
          <div className="flex items-center gap-3 min-w-0 max-w-[50%] md:max-w-[360px] shrink-0">
            <button
              onClick={() => song && setShowNowPlaying(true)}
              disabled={!song}
              className="group relative h-11 w-11 md:h-14 md:w-14 rounded-lg overflow-hidden bg-brand-100 dark:bg-brand-900 shrink-0 disabled:cursor-default"
              aria-label="Mở toàn màn hình"
            >
              {song?.coverUrl ? (
                <Image src={song.coverUrl} alt={song.title} fill className="object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-brand-500">
                  <Music2 size={20} />
                </div>
              )}
              {song && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 transition-colors">
                  <Maximize2
                    size={16}
                    className="text-white opacity-0 group-hover:opacity-100 transition-opacity"
                  />
                </div>
              )}
            </button>
            {/* Mobile: bấm vào chữ mở overlay toàn màn hình */}
            <button
              onClick={() => song && setShowNowPlaying(true)}
              disabled={!song}
              className="md:hidden min-w-0 text-left disabled:cursor-default"
              aria-label="Mở toàn màn hình"
            >
              <p className="text-sm font-semibold truncate" title={song?.title}>
                {song?.title ?? "Chưa có bài hát nào"}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {/* Hiện tên tác giả (artist) thay vì tên người đăng
                    (uploader) — người nghe quan tâm ai hát/sáng tác bài
                    này hơn là ai upload nó lên hệ thống. */}
                {song ? song.artist : "Chọn một bài hát để bắt đầu"}
              </p>
            </button>

            {/* Desktop: giữ hành vi cũ — chuyển tới trang chi tiết bài hát */}
            {song ? (
              <Link href={`/song/${song.id}`} className="hidden md:block min-w-0">
                <p className="text-sm font-semibold truncate" title={song.title}>
                  {song.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {song.artist}
                </p>
              </Link>
            ) : (
              <div className="hidden md:block min-w-0">
                <p className="text-sm font-semibold truncate text-slate-400">Chưa có bài hát nào</p>
                <p className="text-xs text-slate-400 truncate">Chọn một bài hát để bắt đầu</p>
              </div>
            )}
            <button
              onClick={toggleFavorite}
              disabled={!song}
              className="hidden md:flex ml-1 text-slate-400 hover:text-rose-500 transition-colors disabled:opacity-40 disabled:hover:text-slate-400"
              aria-label="Yêu thích"
            >
              <Heart size={18} className={favorited ? "fill-rose-500 text-rose-500" : ""} />
            </button>
            {song && (
              <div className="hidden md:flex">
                <AddToPlaylistButton songId={song.id} variant="ghost" iconSize={18} />
              </div>
            )}
          </div>

          {/* Controls */}
          {/* translate-x-3 md:translate-x-0: trên mobile chỉ còn 3 nút
              (Trước/Play/Sau) nằm trong khối này — vì không có gì cân
              bằng ở bên phải (phần âm lượng/queue chỉ hiện ở desktop),
              centered mặc định để lại khoảng trống lớn bên phải. Dịch
              nhẹ sang phải để nhìn cân đối hơn so với khung player. */}
          <div className="flex-1 flex flex-col items-center gap-1 min-w-0 translate-x-4 md:translate-x-0">
            <div className="flex items-center gap-4 md:gap-5">
              <button
                onClick={toggleShuffle}
                disabled={!song}
                className={clsx(
                  "hidden md:flex transition-colors disabled:opacity-40",
                  isShuffled ? "text-brand-500" : "text-slate-400 hover:text-slate-600"
                )}
                aria-label="Phát ngẫu nhiên"
              >
                <Shuffle size={18} />
              </button>
              <button
                onClick={playPrev}
                disabled={!song}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors disabled:opacity-40 disabled:hover:text-slate-500"
                aria-label="Bài trước"
              >
                <SkipBack size={20} className="fill-current" />
              </button>
              <button
                onClick={() => song && setIsPlaying(!isPlaying)}
                disabled={!song}
                className="flex h-9 w-9 md:h-10 md:w-10 items-center justify-center rounded-full bg-brand-500 hover:bg-brand-600 text-white shadow-pop transition-transform active:scale-95 disabled:opacity-40 disabled:active:scale-100"
                aria-label={isPlaying ? "Tạm dừng" : "Phát"}
              >
                {isPlaying ? (
                  <Pause size={18} className="fill-current" />
                ) : (
                  <Play size={18} className="fill-current ml-0.5" />
                )}
              </button>
              <button
                onClick={playNext}
                disabled={!song}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors disabled:opacity-40 disabled:hover:text-slate-500"
                aria-label="Bài tiếp theo"
              >
                <SkipForward size={20} className="fill-current" />
              </button>
              <button
                onClick={cycleRepeat}
                disabled={!song}
                className={clsx(
                  "hidden md:flex transition-colors disabled:opacity-40",
                  repeatMode !== "off" ? "text-brand-500" : "text-slate-400 hover:text-slate-600"
                )}
                aria-label="Lặp lại"
              >
                <RepeatIcon size={18} />
              </button>
            </div>

            <div className="hidden md:flex items-center gap-2 w-full max-w-md">
              <span className="text-[11px] text-slate-400 w-9 text-right tabular-nums">
                {formatTime(progress)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 0}
                value={progress}
                onChange={handleSeek}
                onMouseDown={startSeek}
                onTouchStart={startSeek}
                onMouseUp={endSeek}
                onTouchEnd={endSeek}
                disabled={!song}
                style={{ ["--range-progress" as any]: `${progressPct}%` }}
                className="flex-1 disabled:opacity-40"
              />
              <span className="text-[11px] text-slate-400 w-9 tabular-nums">
                {formatTime(duration || song?.duration || 0)}
              </span>
            </div>
          </div>

          {/* Âm lượng + nút mở danh sách phát */}
          <div className="hidden md:flex items-center gap-1 shrink-0">
            <VolumeControl volume={volume} setVolume={setVolume} />

            <button
              onClick={() => setShowQueue((v) => !v)}
              className={clsx(
                "flex h-9 w-9 items-center justify-center rounded-full transition-colors shrink-0",
                showQueue
                  ? "bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300"
                  : "text-slate-400 hover:bg-black/5 dark:hover:bg-white/5 hover:text-slate-600 dark:hover:text-slate-200"
              )}
              aria-label="Mở danh sách phát"
            >
              <ListMusic size={18} />
            </button>
          </div>
        </div>
      </div>

      <PlayerQueueSidebar
        open={showQueue}
        onClose={() => setShowQueue(false)}
        queue={queue}
        currentIndex={currentIndex}
        isPlaying={isPlaying}
        onSelectIndex={handleSelectQueueIndex}
      />

      {song && (
        <NowPlayingOverlay
          open={showNowPlaying}
          onClose={() => setShowNowPlaying(false)}
          song={song}
          isPlaying={isPlaying}
          progress={progress}
          duration={duration}
          onSeek={handleSeek}
          onTogglePlay={() => setIsPlaying(!isPlaying)}
          onNext={playNext}
          onPrev={playPrev}
          isShuffled={isShuffled}
          onToggleShuffle={toggleShuffle}
          repeatMode={repeatMode}
          onCycleRepeat={cycleRepeat}
          favorited={favorited}
          onToggleFavorite={toggleFavorite}
          volume={volume}
          setVolume={setVolume}
          onOpenQueue={() => setShowQueue(true)}
        />
      )}
    </>
  );
}