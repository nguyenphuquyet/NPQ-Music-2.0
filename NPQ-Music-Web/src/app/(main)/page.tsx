import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Music2 } from "lucide-react";
import RecommendedFeed from "@/components/RecommendedFeed";
import {
  getRecommendedPage,
  RECOMMENDED_PAGE_SIZE,
} from "@/lib/recommended";

// Danh sách đề xuất lấy trực tiếp từ index tìm kiếm SoundCloud nên trang
// chủ phải render động, không được đóng băng ở thời điểm build.
export const dynamic = "force-dynamic";

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return "Chào buổi sáng";
  if (h < 14) return "Chào buổi trưa";
  if (h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

// Trang chủ chỉ có duy nhất 1 mục "Đề Xuất": lấy bài theo từ khoá "hot"
// của SoundCloud, cuộn tới đâu nạp thêm tới đó (RecommendedFeed).
export default async function HomePage() {
  const session = await getServerSession(authOptions);

  // getRecommendedPage đã tự rơi về bài phổ biến trong DB nếu
  // SoundCloud lỗi, nhưng vẫn bọc thêm để trang chủ không bao giờ 500.
  const { songs, hasMore } = await getRecommendedPage(
    1,
    RECOMMENDED_PAGE_SIZE,
    session?.user?.id
  ).catch(() => ({ songs: [], hasMore: false, page: 1, mode: "fallback" as const }));

  return (
    <div className="px-4 md:px-6 py-6 w-full">
      <h1 className="text-2xl md:text-3xl font-extrabold mb-5">{greeting()}</h1>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">Đề Xuất</h2>
        </div>
        {songs.length === 0 ? (
          <EmptyState />
        ) : (
          <RecommendedFeed initialSongs={songs} initialHasMore={hasMore} />
        )}
      </section>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center rounded-2xl border border-dashed border-black/10 dark:border-white/10">
      <div className="h-12 w-12 rounded-full bg-brand-50 dark:bg-brand-900/40 flex items-center justify-center text-brand-500">
        <Music2 size={22} />
      </div>
      <p className="font-medium">Chưa có bài hát nào</p>
      <p className="text-sm text-slate-500 max-w-xs">
        Hãy thử tìm kiếm một bài hát trên SoundCloud để bắt đầu nghe.
      </p>
    </div>
  );
}
