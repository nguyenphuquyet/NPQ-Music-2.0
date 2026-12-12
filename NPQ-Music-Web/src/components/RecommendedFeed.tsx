"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SongCard from "@/components/SongCard";
import { Song } from "@/store/usePlayerStore";

// Phải khớp RECOMMENDED_PAGE_SIZE bên lib/recommended.ts để trang đầu
// (render ở server) và các trang sau (client tự fetch) nối liền mạch.
const PAGE_SIZE = 24;

// Danh sách "Đề Xuất" của trang chủ: cuộn tới đâu nạp thêm trang kế của
// /api/recommended tới đó, dừng khi SoundCloud hết kết quả.
export default function RecommendedFeed({
  initialSongs,
  initialHasMore,
  initialPage = 1,
}: {
  initialSongs: Song[];
  initialHasMore: boolean;
  initialPage?: number;
}) {
  const [songs, setSongs] = useState<Song[]>(initialSongs);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);

  // Giữ trong ref để loadMore không phải phụ thuộc state (tránh tạo lại
  // IntersectionObserver liên tục) mà vẫn đọc được giá trị mới nhất.
  const pageRef = useRef(initialPage);
  const idsRef = useRef(new Set(initialSongs.map((song) => song.id)));
  const hasMoreRef = useRef(initialHasMore);
  const loadingRef = useRef(false);

  const sentinelRef = useRef<HTMLDivElement>(null);

  // Server re-render trang chủ (vd. điều hướng lại /) -> đồng bộ lại
  // danh sách ban đầu, bỏ phần đã tự nạp thêm trong lượt mount trước.
  useEffect(() => {
    setSongs(initialSongs);
    setHasMore(initialHasMore);
    pageRef.current = initialPage;
    idsRef.current = new Set(initialSongs.map((song) => song.id));
    hasMoreRef.current = initialHasMore;
    loadingRef.current = false;
  }, [initialSongs, initialHasMore, initialPage]);

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !hasMoreRef.current) return;
    loadingRef.current = true;
    setLoading(true);

    try {
      // SoundCloud có thể trả trùng bài giữa 2 offset liền nhau -> nếu
      // trang vừa nạp không có bài mới nào thì thử luôn trang kế (tối đa
      // 3 lần) để feed không bị "đứng hình" khi đang cuộn.
      let appended = 0;
      let pagesTried = 0;

      while (appended === 0 && hasMoreRef.current && pagesTried < 3) {
        pagesTried += 1;
        const nextPage = pageRef.current + 1;

        const res = await fetch(
          `/api/recommended?page=${nextPage}&take=${PAGE_SIZE}`
        );
        if (!res.ok) break;

        const data = (await res.json()) as {
          songs?: Song[];
          hasMore?: boolean;
        };

        pageRef.current = nextPage;
        hasMoreRef.current = Boolean(data.hasMore);

        const fresh = (data.songs ?? []).filter(
          (song) => song?.id && !idsRef.current.has(song.id)
        );
        if (fresh.length > 0) {
          fresh.forEach((song) => idsRef.current.add(song.id));
          setSongs((prev) => [...prev, ...fresh]);
          appended += fresh.length;
        }
      }

      setHasMore(hasMoreRef.current);
    } catch {
      // Lỗi mạng tạm thời -> giữ nguyên hasMore để lần cuộn sau thử lại.
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore();
      },
      // Nạp trước khi sentinel thực sự vào khung nhìn (còn cách 800px)
      // để cuộn tới đâu bài đã sẵn ở đó.
      { rootMargin: "800px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, songs.length, loadMore]);

  if (songs.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {songs.map((song) => (
          <SongCard key={song.id} song={song} queue={songs} />
        ))}
      </div>

      {hasMore && (
        <div
          ref={sentinelRef}
          className="h-12 flex items-center justify-center mt-4"
        >
          {loading && (
            <span className="text-sm text-slate-400">Đang tải thêm...</span>
          )}
        </div>
      )}
    </>
  );
}
