"use client";

import { useEffect, useRef, useState } from "react";
import SongCard from "@/components/SongCard";
import { Song } from "@/store/usePlayerStore";

// Phải khớp DEFAULT_TAKE ở app/api/all-songs/route.ts để mỗi lần nạp
// thêm đúng 1 "trang" đầy đủ.
const PAGE_SIZE = 24;

export default function AllSongsList({
  initialSongs,
  initialHasMore,
}: {
  initialSongs: Song[];
  initialHasMore: boolean;
}) {
  const [songs, setSongs] = useState<Song[]>(initialSongs);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  // Phần tử "lính canh" đặt ngay dưới danh sách — khi nó lọt vào
  // khung nhìn (hoặc gần lọt vào, nhờ rootMargin) thì nạp thêm 1
  // trang, giống cơ chế infinite scroll của ForYouFeed nhưng ở đây
  // root là cả trang (không phải 1 container cuộn riêng) nên dùng
  // sentinel thay vì theo dõi từng thẻ bài hát.
  const sentinelRef = useRef<HTMLDivElement>(null);
  const isLoadingRef = useRef(false);

  // Đồng bộ lại nếu server re-render trang chủ với dữ liệu mới (vd.
  // điều hướng lại /), không đụng vào phần đã tự nạp thêm trong cùng
  // 1 lượt mount.
  useEffect(() => {
    setSongs(initialSongs);
    setHasMore(initialHasMore);
    isLoadingRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSongs]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore();
      },
      // rootMargin dương: bắt đầu nạp TRƯỚC khi sentinel thực sự hiện
      // ra trong khung nhìn (còn cách 800px), để tới lúc người dùng
      // cuộn tới nơi thì bài mới đã sẵn sàng, tránh khựng/thấy khoảng
      // trắng giữa chừng.
      { rootMargin: "800px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
    // Chạy lại khi songs.length đổi để re-observe đúng vị trí sentinel
    // mới (nó luôn nằm dưới cùng danh sách, DOM dịch chuyển sau mỗi
    // lần nạp thêm).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMore, songs.length]);

  function loadMore() {
    if (isLoadingRef.current || !hasMore) return;
    isLoadingRef.current = true;
    setLoading(true);

    fetch(`/api/all-songs?skip=${songs.length}&take=${PAGE_SIZE}`)
      .then((res) => res.json())
      .then((data: { songs: Song[]; hasMore: boolean }) => {
        if (data.songs?.length) {
          setSongs((prev) => [...prev, ...data.songs]);
        }
        setHasMore(Boolean(data.hasMore) && (data.songs?.length ?? 0) > 0);
      })
      .catch(() => {
        // Lỗi mạng tạm thời -> không tắt hẳn hasMore, để lần cuộn kế
        // tiếp (sentinel vẫn còn trong DOM) thử nạp lại.
      })
      .finally(() => {
        isLoadingRef.current = false;
        setLoading(false);
      });
  }

  if (songs.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {songs.map((s) => (
          <SongCard key={s.id} song={s} queue={songs} />
        ))}
      </div>
      {hasMore && (
        <div ref={sentinelRef} className="h-12 flex items-center justify-center mt-4">
          {loading && (
            <span className="text-sm text-slate-400">Đang tải thêm...</span>
          )}
        </div>
      )}
    </>
  );
}
