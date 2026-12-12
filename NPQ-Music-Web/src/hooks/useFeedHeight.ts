"use client";

import { useEffect, useState } from "react";

// Đo khoảng trống thực tế giữa Header (id="app-header", sticky trên
// cùng) và thanh Player (id="app-player-bar", fixed dưới cùng — trên
// mobile còn bị đẩy cao hơn nữa bởi MobileTabBar qua "mb-14").
// Đo trực tiếp bằng getBoundingClientRect() thay vì đoán cứng số px:
// tự đúng cho mọi kích thước màn hình, và không bị lệch nếu sau này
// chỉnh lại chiều cao Header/Player.
//
// Tách ra file riêng để cả ForYouFeed.tsx (feed thật) lẫn loading.tsx
// (skeleton) cùng gọi chung 1 hook này — nếu mỗi nơi tự đoán 1 chiều
// cao khác nhau (vd skeleton dùng cứng 70dvh) thì lúc chuyển từ
// skeleton sang feed thật, khối nội dung sẽ bị nhảy/lệch vì 2 chiều
// cao không khớp nhau. Dùng chung hook thì luôn khớp tuyệt đối.
export function useFeedHeight() {
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    function measure() {
      const header = document.getElementById("app-header");
      const playerBar = document.getElementById("app-player-bar");
      const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
      const playerTop = playerBar?.getBoundingClientRect().top ?? window.innerHeight;
      const available = playerTop - headerBottom;
      // Fallback hợp lý nếu vì lý do gì đó chưa đo được (VD: Header/Player
      // chưa kịp mount) — 156px ~ 72px header + 84px player desktop.
      setHeight(available > 100 ? available : window.innerHeight - 156);
    }

    // Gắn ResizeObserver vào Header/Player NGAY nếu chúng đã có trong DOM.
    // observed tránh gọi ro.observe() lặp lại vô ích trên cùng 1 phần tử
    // mỗi lần MutationObserver bắn (không sai, nhưng tốn việc không cần thiết).
    const ro = new ResizeObserver(measure);
    const observed = new Set<HTMLElement>();
    function attachTo(el: HTMLElement | null) {
      if (el && !observed.has(el)) {
        ro.observe(el);
        observed.add(el);
      }
    }

    function trySync() {
      attachTo(document.getElementById("app-header"));
      attachTo(document.getElementById("app-player-bar"));
      measure();
    }

    trySync();
    const raf = requestAnimationFrame(trySync);

    // Player bar thường chỉ render khi usePlayerStore đã có currentSong —
    // mà store này persist qua localStorage nên rehydrate BẤT ĐỒNG BỘ,
    // trễ hơn cả lần mount đầu tiên (đặc biệt rõ khi KHÔNG còn
    // loading.tsx: page.tsx block chờ Prisma xong rồi render feed thật
    // NGAY LẦN ĐẦU, nên tại thời điểm đó #app-player-bar có thể chưa kịp
    // xuất hiện trong DOM -> hook fallback sai, và không có gì trigger đo
    // lại vì ResizeObserver chưa từng được gắn vào nó).
    // MutationObserver bắt đúng thời điểm Header/Player được chèn vào DOM
    // để gắn ResizeObserver + đo lại ngay, dù chúng xuất hiện sớm hay muộn.
    let mo: MutationObserver | null = null;
    if (
      !document.getElementById("app-header") ||
      !document.getElementById("app-player-bar")
    ) {
      mo = new MutationObserver(() => {
        trySync();
        // Cả 2 đã có và đã được observe -> không cần theo dõi DOM nữa,
        // để lại việc cho ResizeObserver (đo khi kích thước đổi).
        if (
          document.getElementById("app-header") &&
          document.getElementById("app-player-bar")
        ) {
          mo?.disconnect();
          mo = null;
        }
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener("resize", measure);
    // visualViewport thay đổi khi thanh địa chỉ trình duyệt mobile ẩn/hiện.
    window.visualViewport?.addEventListener("resize", measure);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo?.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, []);

  return height;
}