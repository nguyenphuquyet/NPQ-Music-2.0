"use client";

import { useEffect, useRef, useState } from "react";
import { Heart, Play, Pause, Share2 } from "lucide-react";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import { usePlayerStore, Song } from "@/store/usePlayerStore";
import AddToPlaylistButton from "@/components/AddToPlaylistButton";

// Đọc trực tiếp từ các biến CSS khai báo DUY NHẤT trong globals.css
// (:root: --header-h, --player-total-mobile, --player-total-desktop) —
// cùng nguồn mà Header.tsx và Player.tsx/layout.tsx đang dùng. Không
// còn số px nào gõ tay riêng ở đây nữa, nên không thể lệch khỏi Player
// thật như trước (đó chính là nguyên nhân gây dải hở màu nền cũ).
const FEED_HEIGHT_CLASS =
  "h-[calc(100dvh-var(--header-h)-var(--player-total-mobile))] md:h-[calc(100dvh-var(--header-h)-var(--player-total-desktop))]";

// Còn cách cuối feed bao nhiêu bài thì bắt đầu nạp thêm — nạp sớm
// (thay vì đợi đúng bài cuối cùng) để lúc người dùng vuốt tới nơi thì
// bài mới đã sẵn sàng, không bị khựng/thấy khoảng trắng giữa chừng.
const PREFETCH_THRESHOLD = 3;

export default function ForYouFeed({ songs: initialSongs }: { songs: Song[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [favoritedIds, setFavoritedIds] = useState<Set<string>>(new Set());
  const { data: session } = useSession();
  const { playSong, currentSong, isPlaying, togglePlay } = usePlayerStore();

  // Danh sách bài hiển thị giờ là state có thể nối dài thêm, không còn
  // là props tĩnh — mỗi lần nạp thêm sẽ append vào đây.
  const [songs, setSongs] = useState<Song[]>(initialSongs);
  // Còn bài để nạp tiếp hay không — server trả hasMore:false (hết bài
  // gợi ý, kể cả sau fallback) thì dừng hẳn, không gọi lại nữa.
  const [hasMore, setHasMore] = useState(true);
  // Ref (không phải state) để chặn gọi trùng: effect theo dõi
  // activeIndex có thể chạy lại nhiều lần trong lúc 1 request đang bay,
  // dùng state cho cờ này sẽ không kịp cập nhật giữa các lần chạy sát
  // nhau, dễ bắn nhiều request cùng lúc.
  const isLoadingMoreRef = useRef(false);

  // songs prop ban đầu (từ server) có thể đổi khi Next.js re-navigate
  // lại /for-you (vd. bấm lại tab) — đồng bộ lại state trong trường hợp
  // đó, nhưng không đụng vào phần đã tự nạp thêm nếu đang cùng 1 lượt
  // mount.
  useEffect(() => {
    setSongs(initialSongs);
    setHasMore(true);
    isLoadingMoreRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSongs]);

  useEffect(() => {
    if (!hasMore) return;
    if (activeIndex < songs.length - PREFETCH_THRESHOLD) return;
    if (isLoadingMoreRef.current) return;

    isLoadingMoreRef.current = true;

    fetch("/api/for-you", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Chỉ gửi id của (tối đa) 60 bài GẦN NHẤT thay vì toàn bộ lịch sử
      // feed: đủ để server tránh lặp lại ngay bài vừa xem, nhưng không
      // để payload phình to vô hạn qua nhiều vòng xoay (server đã tự lo
      // việc loop lại toàn catalog khi hết bài mới, không cần client
      // exclude tuyệt đối mọi thứ đã từng thấy).
      body: JSON.stringify({ excludeIds: songs.slice(-60).map((s) => s.id) }),
    })
      .then((res) => res.json())
      .then((data: { songs: Song[]; hasMore: boolean; looped?: boolean }) => {
        if (data.songs?.length) {
          setSongs((prev) => [...prev, ...data.songs]);
        }
        setHasMore(Boolean(data.hasMore) && (data.songs?.length ?? 0) > 0);
      })
      .catch(() => {
        // Lỗi mạng tạm thời -> không set hasMore=false (không tự khoá
        // vĩnh viễn), chỉ đơn giản để lần cuộn/observer kế tiếp thử
        // lại (miễn activeIndex vẫn còn nằm trong vùng ngưỡng).
      })
      .finally(() => {
        isLoadingMoreRef.current = false;
      });
    // Chỉ cần theo dõi activeIndex và độ dài songs (đổi khi nạp xong) —
    // không thêm "songs" đầy đủ vào deps để tránh chạy lại effect này
    // mỗi khi songs đổi tham chiếu do favorite/playlist cập nhật chỗ
    // khác trong ứng dụng.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, songs.length, hasMore]);

  // Nạp danh sách bài đã yêu thích 1 lần cho cả feed, giống Player.tsx,
  // thay vì gọi riêng cho từng slide.
  useEffect(() => {
    if (!session) {
      setFavoritedIds(new Set());
      return;
    }
    let cancelled = false;
    // { cache: "no-store" }: giống hệt lý do ở AccountMenu.tsx cho
    // /api/me — không để trình duyệt tự cache lại response GET này.
    // Thiếu dòng này là lý do trạng thái yêu thích "mất" sau khi F5:
    // bạn bấm tim (POST) rồi reload, nhưng GET tiếp theo có thể bị trả
    // về từ cache cũ (trước lúc bấm tim) thay vì gọi lại server.
    fetch("/api/favorites", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const list: { id: string }[] = Array.isArray(data) ? data : data.songs ?? [];
        setFavoritedIds(new Set(list.map((s) => s.id)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    // Container giờ có chiều cao đúng ngay từ lần render đầu (calc()
    // tĩnh, không còn chờ đo runtime) nên có thể gắn observer thẳng lúc
    // mount, không cần chờ thêm điều kiện nào nữa — không còn nhịp
    // layout dịch chuyển gây báo activeIndex sai như trước.
    const el = containerRef.current;
    if (!el) return;

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          // Dùng >= thay vì > : intersectionRatio thường chỉ đạt đúng
          // (hoặc xấp xỉ do làm tròn) giá trị threshold tại thời điểm
          // "cắt qua" nó, nên > 0.6 gần như không bao giờ true — đây là
          // lý do slide không đổi khi lướt. Thêm nhiều mốc threshold để
          // observer lấy mẫu chính xác hơn quanh ngưỡng 0.6.
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = Number((entry.target as HTMLElement).dataset.index);
            setActiveIndex(idx);
          }
        });
      },
      { root: el, threshold: [0, 0.25, 0.5, 0.6, 0.75, 1] }
    );

    el.querySelectorAll("[data-index]").forEach((child) => io.observe(child));
    return () => io.disconnect();
  }, [songs]);

  // Chỉ tự động phát khi NGƯỜI DÙNG THẬT SỰ đã chạm/lướt/click vào feed
  // ít nhất 1 lần — không dùng kiểu "cờ bỏ qua lần render đầu" (dễ vỡ):
  // ở dev mode, React tự chạy lại effect 2 lần ngay trong lần mount đầu
  // (mount -> cleanup -> mount lại) để dò side-effect, nên một cờ kiểu
  // "isFirstRender" bị chính cơ chế đó vô hiệu hoá — lần chạy thứ nhất
  // tiêu cờ, lần chạy thứ hai (React tự lặp lại, không phải do người
  // dùng làm gì) vẫn lọt qua và gọi playSong() ngay lúc trang vừa
  // load/reload. Đúng lúc đó usePlayerStore cũng có thể đang tự khôi
  // phục bài đã phát dở từ phiên trước -> 2 nguồn cùng phát chồng nhau.
  // Gắn thẳng vào sự kiện DOM thật (touchstart/pointerdown/wheel) thì
  // không thể tự bắn được nếu không có ai thật sự chạm vào màn hình.
  const hasInteracted = useRef(false);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const mark = () => {
      hasInteracted.current = true;
    };
    el.addEventListener("touchstart", mark, { passive: true, once: true });
    el.addEventListener("pointerdown", mark, { passive: true, once: true });
    el.addEventListener("wheel", mark, { passive: true, once: true });
    return () => {
      el.removeEventListener("touchstart", mark);
      el.removeEventListener("pointerdown", mark);
      el.removeEventListener("wheel", mark);
    };
    // Container luôn mount ngay từ đầu (không còn nhánh FeedSkeleton
    // tách riêng) nên containerRef đã trỏ đúng phần tử thật ngay ở lần
    // chạy effect đầu tiên — chỉ cần chạy 1 lần lúc mount.
  }, []);

  useEffect(() => {
    if (!hasInteracted.current) return;
    const song = songs[activeIndex];
    if (!song) return;
    if (currentSong()?.id !== song.id) {
      playSong(song, songs);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  function handleTogglePlay(song: Song) {
    if (currentSong()?.id === song.id) {
      togglePlay();
    } else {
      playSong(song, songs);
    }
  }

  async function handleToggleFavorite(song: Song) {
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
    setFavoritedIds((prev) => {
      const next = new Set(prev);
      data.favorited ? next.add(song.id) : next.delete(song.id);
      return next;
    });
    toast.success(data.favorited ? "Đã thêm vào yêu thích" : "Đã bỏ yêu thích");
  }

  async function handleShare(song: Song) {
    const url = `${window.location.origin}/song/${song.id}`;

    // Clipboard API hiện đại: chỉ khả dụng trong secure context
    // (https hoặc localhost) và có thể bị chặn trong iframe/mất focus.
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        toast.success("Đã sao chép liên kết bài hát");
        return;
      }
      throw new Error("Clipboard API không khả dụng");
    } catch (err) {
      // Fallback: textarea ẩn + execCommand, hoạt động cả khi
      // Clipboard API bị chặn (http, iframe không cấp quyền, v.v.)
      try {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
        toast.success("Đã sao chép liên kết bài hát");
      } catch (fallbackErr) {
        console.error("Copy link failed:", err, fallbackErr);
        toast.error("Không thể sao chép liên kết");
      }
    }
  }

  // Khoá cuộn trang ngoài khi feed đang hiển thị — giống Douyin/TikTok:
  // chỉ có phần feed bên trong được cuộn, layout xung quanh (Header,
  // Sidebar, Player) đứng yên.
  //
  // QUAN TRỌNG: không dùng position:fixed trên <body> nữa (cách cũ).
  // Đặt position:fixed lên <body> biến nó thành containing block MỚI
  // cho MỌI phần tử position:fixed khác đang nằm bên trong nó — kể cả
  // Player (#app-player-bar, cũng dùng position:fixed). Kết quả: Player
  // không còn neo theo viewport mà neo theo <body>, và bị kéo lên đúng
  // bằng khoảng "top: -scrollY" mà đoạn code cũ set cho body — đây
  // chính là nguyên nhân Player "tự nhiên lên trên 1 khúc" khi hasOverflow
  // xảy ra (vd: URL bar mobile co giãn khiến 100dvh tính hụt vài px).
  //
  // Dùng overflow:hidden trên <html>/<body> thay thế: vẫn chặn cuộn
  // ngoài, nhưng KHÔNG tạo containing block mới, nên không ảnh hưởng gì
  // tới Player hay bất kỳ phần tử fixed/sticky nào khác. overflow:hidden
  // cũng không làm mất vị trí cuộn hiện tại, nên không cần tự lưu/khôi
  // phục scrollY như cách cũ.
  useEffect(() => {
    const scrollingEl = document.scrollingElement || document.documentElement;
    const hasOverflow = scrollingEl.scrollHeight > window.innerHeight;
    if (!hasOverflow) return;

    const html = document.documentElement;
    const body = document.body;
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
    };
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
    };
  }, []);

  if (songs.length === 0) {
    return (
      <div
        className={`${FEED_HEIGHT_CLASS} no-scrollbar w-full flex items-center justify-center bg-white text-neutral-900 dark:bg-black dark:text-white px-6 text-center`}
      >
        <p className="text-neutral-600 dark:text-white/70">
          Nghe thêm vài bài để chúng tôi hiểu gu nhạc của bạn nhé!
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`${FEED_HEIGHT_CLASS} no-scrollbar relative w-full overflow-y-scroll snap-y snap-mandatory`}
    >
      {songs.map((song, i) => (
        <FeedSlide
          key={song.id}
          song={song}
          index={i}
          isPlaying={currentSong()?.id === song.id && isPlaying}
          isFavorited={favoritedIds.has(song.id)}
          onTogglePlay={() => handleTogglePlay(song)}
          onToggleFavorite={() => handleToggleFavorite(song)}
          onShare={() => handleShare(song)}
        />
      ))}
    </div>
  );
}

function FeedSlide({
  song,
  index,
  isPlaying,
  isFavorited,
  onTogglePlay,
  onToggleFavorite,
  onShare,
}: {
  song: Song;
  index: number;
  isPlaying: boolean;
  isFavorited: boolean;
  onTogglePlay: () => void;
  onToggleFavorite: () => void;
  onShare: () => void;
}) {
  const cover = song.coverUrl || "/placeholder-cover.jpg";

  return (
    <section
      data-index={index}
      className="relative h-full w-full snap-start snap-always overflow-hidden text-neutral-900 dark:text-white"
    >
      {/* Blurred cover as full-bleed background. Chế độ tối: làm tối
          ảnh (brightness thấp) + phủ gradient đen, giữ nguyên như cũ.
          Chế độ sáng: đảo lại — ảnh sáng hơn (brightness cao hơn) và
          phủ gradient trắng, để nền blur không còn bị "tối ngầm" giữa
          giao diện sáng. */}
      <div
        className="absolute inset-0 scale-110 bg-cover bg-center blur-2xl brightness-110 dark:brightness-[0.45]"
        style={{ backgroundImage: `url(${cover})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-white/90 via-white/40 to-white/50 dark:from-black/85 dark:via-black/20 dark:to-black/40" />

      {/* Centered cover art card, tap to play/pause */}
      <button
        onClick={onTogglePlay}
        aria-label={isPlaying ? "Tạm dừng" : "Phát"}
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[58%] group cursor-pointer"
      >
        <div className="h-56 w-56 sm:h-64 sm:w-64 rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/10">
          <img src={cover} alt={song.title} className="h-full w-full object-cover" />
        </div>
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30 rounded-2xl">
          {isPlaying ? <Pause size={40} /> : <Play size={40} />}
        </div>
        {isPlaying && (
          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 text-[11px] text-white bg-brand-500 px-2 py-0.5 rounded-full">
            Đang phát
          </span>
        )}
      </button>

      {/* Right-side action rail, Douyin-style */}
      <div className="absolute right-3 bottom-28 flex flex-col items-center gap-5">
        <button
          onClick={onToggleFavorite}
          className="flex flex-col items-center gap-1 cursor-pointer"
        >
          <Heart
            size={30}
            className={
              isFavorited
                ? "fill-rose-500 text-rose-500"
                : "text-neutral-900 dark:text-white"
            }
          />
          {/* Số lượt tim thật (favoritesCount, đếm từ bảng Favorite qua
              _count.favorites trong page.tsx/route API), không phải
              playCount (số lượt phát). */}
          <span className="text-xs">{formatCount(song.favoritesCount)}</span>
        </button>
        <AddToPlaylistButton songId={song.id} iconSize={26} variant="overlay" />
        <button
          onClick={onShare}
          className="flex flex-col items-center gap-1 cursor-pointer"
        >
          <Share2 size={28} />
          <span className="text-xs">Chia sẻ</span>
        </button>
      </div>

      {/* Bottom info panel — chỉ hiển thị text, không có phần tử
          tương tác nào bên trong, nên tắt pointer-events an toàn.
          QUAN TRỌNG: panel này dùng inset-x-0 nên trải full chiều
          ngang và render SAU action rail bên phải trong DOM -> nếu
          không tắt pointer-events, nó sẽ đè lên trên và chặn hover/
          click vào nút Tim/Thêm playlist/Chia sẻ dù mắt nhìn vẫn
          thấy các nút đó (vùng gradient phía trên trong suốt nhưng
          vẫn chiếm trọn bounding box, vẫn nhận pointer event). */}
      <div className="absolute inset-x-0 bottom-0 px-5 pb-6 pt-16 bg-gradient-to-t from-white/95 to-transparent dark:from-black/90 pointer-events-none">
        <div className="flex items-center gap-2 mb-1">
          <span className="font-bold text-lg leading-tight line-clamp-1">
            {song.title}
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm text-neutral-700 dark:text-white/80">
          <span className="line-clamp-1">{song.artist}</span>
        </div>
        {song.genre && (
          <p className="mt-2 text-xs text-neutral-600 dark:text-white/60">#{song.genre}</p>
        )}
      </div>
    </section>
  );
}

function formatCount(n?: number | null) {
  if (!n) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}tr`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return `${n}`;
}