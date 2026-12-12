"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";

export default function MarqueeText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  // Bề rộng chữ đo được — dùng để tính thời lượng chạy tỉ lệ theo độ
  // dài, chữ càng dài chạy càng lâu (thay vì cố định 1 thời lượng cho
  // mọi tiêu đề, làm chữ dài bị "vội" còn chữ ngắn bị "lê thê").
  const [textWidth, setTextWidth] = useState(0);

  // QUAN TRỌNG: luôn render CÙNG MỘT cây DOM (container + span đo),
  // chỉ đổi class/nội dung hiển thị theo trạng thái `overflowing`.
  //
  // Bản trước đây `return` hẳn 2 cây JSX khác nhau tuỳ `overflowing`.
  // Vấn đề: containerRef được ResizeObserver gắn vào lúc effect chạy
  // lần đầu (khi overflowing còn là false mặc định) -> observer trỏ
  // vào node của cây "không tràn". Ngay sau đó check() phát hiện tràn,
  // setOverflowing(true) khiến React unmount cây cũ và mount cây "tràn"
  // hoàn toàn mới (node khác) — nhưng effect không chạy lại (dependency
  // chỉ có [text]) nên observer cũ bị "treo" trên 1 node đã bị gỡ khỏi
  // DOM, không còn tác dụng. Nếu lần đo đầu tiên (trước khi font load
  // xong / trước khi overlay animate xong) lỡ sai, không có gì sửa lại
  // được nữa -> chữ bị cắt cứng, không bao giờ chạy marquee dù tràn.
  //
  // Giữ 1 cây DOM cố định giải quyết tận gốc: containerRef/measureRef
  // không bao giờ bị đổi node, nên ResizeObserver/timer luôn theo dõi
  // đúng phần tử đang hiển thị suốt vòng đời component.
  useEffect(() => {
    function check() {
      if (!containerRef.current || !measureRef.current) return;
      // Dùng getBoundingClientRect() thay vì scrollWidth/clientWidth.
      // scrollWidth/clientWidth vốn được thiết kế cho phần tử block —
      // với measureRef là một <span> hiển thị inline thuần (không set
      // display), nhiều trình duyệt/webview đo scrollWidth không đáng
      // tin (có lúc trả về đúng bằng clientWidth của dòng chứa nó dù
      // nội dung thực sự dài hơn nhiều), khiến overflow luôn bị tính
      // sai thành false. getBoundingClientRect().width đo trực tiếp
      // kích thước hình học đã render, đúng bất kể phần tử là loại
      // display gì.
      const textWidthPx = measureRef.current.getBoundingClientRect().width;
      const containerWidth = containerRef.current.getBoundingClientRect().width;
      setTextWidth(textWidthPx);
      // +1px để chừa sai số làm tròn subpixel, tránh chữ vừa khít vẫn
      // bị coi là tràn.
      setOverflowing(textWidthPx > containerWidth + 1);
    }

    check();
    // Đo lại sau khi layout đã "settle" qua ít nhất 1 frame — tránh đo
    // ngay giữa lúc overlay đang animate mở (opacity/translate).
    const raf = requestAnimationFrame(check);

    // Font web (đặc biệt font-bold, cỡ lớn) có thể load sau lần đo đầu
    // tiên, làm bề rộng chữ thực tế thay đổi -> đo lại khi chắc chắn đã
    // load xong.
    document.fonts?.ready?.then(check).catch(() => {});

    // Theo dõi mọi thay đổi kích thước của khung chứa (không chỉ resize
    // cửa sổ) — ví dụ sidebar thu gọn/mở rộng làm khung chứa đổi bề
    // rộng dù cửa sổ trình duyệt không đổi.
    const ro = new ResizeObserver(check);
    if (containerRef.current) ro.observe(containerRef.current);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [text]);

  return (
    <div
      ref={containerRef}
      className={clsx(
        "marquee-wrap relative",
        !overflowing && "overflow-hidden whitespace-nowrap",
        // Kỹ thuật "bleed": padding-left 8px CỘNG margin-left -8px triệt
        // tiêu nhau về mặt vị trí hiển thị của chữ (chữ vẫn đứng đúng
        // chỗ cũ), nhưng khung (box) được mượn thêm 8px về bên trái —
        // vùng mờ dần của mask (xem style bên dưới) nằm trọn trong 8px
        // mượn thêm này, không còn đè lên chữ, mà cũng không cần dịch
        // chữ sang phải như cách làm trước (nhìn bị lệch, không đẹp).
        overflowing && "pl-2 -ml-2",
        className
      )}
      style={
        overflowing
          ? {
              // Mờ dần ở CẢ 2 cạnh. Cạnh trái chỉ mờ trong đúng 8px đầu
              // của khung — và nhờ kỹ thuật bleed ở className phía trên,
              // 8px này nằm hết trong khoảng "mượn thêm", ở phía TRƯỚC
              // vị trí bắt đầu thật của chữ, không chạm vào chữ. Cạnh
              // phải vẫn mờ trong 10% cuối như thiết kế gốc (marquee-wrap
              // trong CSS), không đổi.
              maskImage: "linear-gradient(to right, transparent 0, black 8px, black 90%, transparent 100%)",
            }
          : undefined
      }
    >
      {/* Span dùng để ĐO, luôn tồn tại trong DOM để containerRef/measureRef
          không bao giờ bị mất "mục tiêu" khi overflowing đổi.
          - Khi KHÔNG tràn: đây chính là nội dung hiển thị.
          - Khi CÓ tràn: ẩn đi (absolute + invisible), chỉ dùng để đo;
            nội dung hiển thị thật nằm ở khối animate-marquee bên dưới. */}
      <span
        ref={measureRef}
        aria-hidden={overflowing || undefined}
        className={overflowing ? "invisible absolute whitespace-nowrap" : undefined}
      >
        {text}
      </span>

      {overflowing && (
        <div
          className="inline-flex animate-marquee"
          style={{
            // Tốc độ chạy chậm rãi, dễ đọc: ~26px/giây. Chia cho 0.88
            // vì theo keyframes mới, 88% thời lượng (6%->94%) là thực
            // sự di chuyển, 12% còn lại là khoảng dừng giữa các vòng —
            // chia bù lại để tốc độ *lúc đang chạy* luôn ổn định
            // ~26px/giây bất kể tiêu đề dài ngắn.
            animationDuration: `${Math.min(30, Math.max(12, textWidth / 26 / 0.88)).toFixed(1)}s`,
          }}
        >
          <span className="pr-12">{text}</span>
          {/* Bản sao thứ 2, để vòng lặp liền mạch không bị khựng */}
          <span aria-hidden="true" className="pr-12">
            {text}
          </span>
        </div>
      )}
    </div>
  );
}