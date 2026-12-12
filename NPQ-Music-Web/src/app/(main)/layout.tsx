import { Suspense } from "react";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import MobileTabBar from "@/components/MobileTabBar";
import Player from "@/components/Player";
import PageTransition from "@/components/PageTransition";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-surface-light-alt dark:bg-surface-dark">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        {/* pb-[var(--player-total-mobile)] md:pb-[var(--player-total-desktop)]:
            đọc từ biến CSS khai báo DUY NHẤT trong globals.css (:root),
            cùng nguồn với Player.tsx (định nghĩa gốc) và FEED_HEIGHT_CLASS
            trong ForYouFeed.tsx. Không còn số cứng nào ở đây nữa — đổi
            chiều cao Player chỉ cần sửa globals.css, 3 file này tự khớp. */}
        <main className="flex-1 pb-[var(--player-total-mobile)] md:pb-[var(--player-total-desktop)]">{children}</main>
      </div>
      <Player />
      <MobileTabBar />
      <Suspense fallback={null}>
        <PageTransition />
      </Suspense>
    </div>
  );
}