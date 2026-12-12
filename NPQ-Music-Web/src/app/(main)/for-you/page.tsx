import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import ForYouFeed from "@/components/ForYouFeed";
import { mapSongMedia } from "@/lib/media";
import { recommendForUser, fetchPopular } from "@/lib/recommend";

export const metadata: Metadata = {
  title: "Dành Cho Bạn",
  description:
    "Danh sách nhạc được gợi ý riêng cho bạn trên NPQ MUSIC, dựa trên gu nghe nhạc và các bài hát thịnh hành.",
  alternates: {
    canonical: "/for-you",
  },
  robots: {
    // Trang cá nhân hoá theo từng người dùng — không cần Google index.
    index: false,
    follow: true,
  },
  openGraph: {
    title: "Dành Cho Bạn | NPQ MUSIC",
    description:
      "Danh sách nhạc được gợi ý riêng cho bạn trên NPQ MUSIC, dựa trên gu nghe nhạc và các bài hát thịnh hành.",
    url: "/for-you",
    type: "website",
  },
};

const TOTAL = 24;

export default async function ForYouPage() {
  const session = await getServerSession(authOptions);

  // Không chặn khách chưa đăng nhập nữa — họ vẫn lướt được feed gợi ý
  // chung (top bài nghe nhiều nhất). Chỉ những thao tác cần tài khoản
  // (yêu thích, thêm playlist...) mới bị chặn, và việc đó đã được xử lý
  // sẵn ngay trong ForYouFeed.tsx (vd: toast "Đăng nhập để lưu bài hát
  // yêu thích"), nên không cần chặn từ page.tsx nữa.
  const recommended = session?.user?.id
    ? await recommendForUser(session.user.id, TOTAL)
    : await fetchPopular(TOTAL);

  // Làm phẳng "_count.favorites" thành "favoritesCount", đồng thời đổi
  // coverUrl/uploader.avatarUrl từ path tương đối (DB) -> URL /media/...
  // trước khi truyền xuống ForYouFeed.
  const songs = recommended.map(({ _count, ...song }) =>
    mapSongMedia({ ...song, favoritesCount: _count.favorites })
  );

  return <ForYouFeed songs={songs} />;
}
