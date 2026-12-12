"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Volume2, Volume1, VolumeX } from "lucide-react";
import clsx from "clsx";

export default function VolumeControl({
  volume,
  setVolume,
}: {
  volume: number;
  setVolume: (v: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; bottom: number } | null>(null);

  // Chỉ render Portal sau khi đã mount ở client — tránh lỗi "document is
  // not defined" khi render phía server, giống các portal khác trong app
  // (AddToPlaylistButton, NowPlayingOverlay, CreatePlaylistModal).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Tính toạ độ popup mỗi khi mở, và tính lại khi resize cửa sổ trong
  // lúc đang mở. Nút loa nằm trong thanh player position:fixed nên vị
  // trí của nó chỉ đổi khi resize, không đổi khi cuộn trang — không cần
  // lắng nghe scroll.
  useEffect(() => {
    if (!open) return;
    function computePosition() {
      const rect = btnRef.current?.getBoundingClientRect();
      if (!rect) return;
      setCoords({
        left: rect.left + rect.width / 2,
        // window.innerHeight - rect.top: khoảng cách từ đáy viewport lên
        // tới mép trên của nút loa. +8 tương đương mb-2 (0.5rem) ở bản cũ.
        bottom: window.innerHeight - rect.top + 8,
      });
    }
    computePosition();
    window.addEventListener("resize", computePosition);
    return () => window.removeEventListener("resize", computePosition);
  }, [open]);

  // Đóng khi bấm ra ngoài — giờ phải kiểm tra CẢ nút loa LẪN popup, vì
  // sau khi portal, 2 phần tử này nằm ở 2 nhánh DOM tách rời nhau (popup
  // là con của document.body, không còn là con của nút loa nữa).
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      const insideButton = btnRef.current?.contains(target);
      const insidePopup = popupRef.current?.contains(target);
      if (!insideButton && !insidePopup) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const VolumeIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="relative w-9 h-9">
      <button
        ref={btnRef}
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
          open
            ? "bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300"
            : "text-slate-400 hover:bg-black/5 dark:hover:bg-white/5 hover:text-slate-600 dark:hover:text-slate-200"
        )}
        aria-label="Âm lượng"
      >
        <VolumeIcon size={18} />
      </button>

      {open &&
        mounted &&
        coords &&
        createPortal(
          // Portal thẳng ra document.body — giống AddToPlaylistButton /
          // NowPlayingOverlay / CreatePlaylistModal.
          //
          // TRƯỚC ĐÂY: popup này dùng "position: absolute" ngay bên trong
          // VolumeControl, mà VolumeControl lại được đặt bên trong
          // #app-player-bar (Player.tsx) — thanh này có overflow-hidden
          // (cố ý thêm làm "lưới an toàn" chống tràn chiều cao). Popup
          // bung "bottom-full" (lên phía TRÊN nút loa) nên bị chính
          // overflow-hidden đó cắt mất — đây là lý do popup "không hiện
          // ra ngoài được".
          //
          // Portal ra <body> và định vị bằng "position: fixed" theo toạ
          // độ thật (đo bằng getBoundingClientRect) thoát hẳn khỏi mọi
          // ancestor có overflow-hidden/clip, giống cách NowPlayingOverlay
          // và các modal khác trong app đã né đúng lỗi này.
          //
          // Div NGOÀI: chịu trách nhiệm định vị (fixed + toạ độ + canh
          // giữa theo nút loa qua -translate-x-1/2). Không gắn animation
          // ở đây để transform căn giữa không bao giờ bị animation ghi
          // đè (giữ nguyên logic tách 2 lớp div như bản gốc).
          <div
            ref={popupRef}
            className="fixed z-[80] -translate-x-1/2"
            style={{ left: coords.left, bottom: coords.bottom }}
          >
            {/* Div TRONG: chịu trách nhiệm hiển thị + animation scale-in. */}
            <div
              className="flex flex-col items-center gap-2 rounded-xl bg-white dark:bg-surface-dark-alt
                         border border-black/5 dark:border-white/10 shadow-xl py-3 px-2.5
                         animate-scale-in origin-bottom"
            >
              <span className="text-[11px] font-medium text-slate-400 tabular-nums select-none">
                {Math.round(volume * 100)}%
              </span>

              {/* Thanh trượt âm lượng dạng "cây" (dọc) — kéo lên để tăng, kéo xuống để giảm.
                  Dùng transform xoay thanh trượt ngang thay vì writing-mode/-webkit-appearance
                  (kết hợp 2 kỹ thuật đó dễ bị lệch/kích thước sai giữa các trình duyệt). */}
              <div className="h-24 w-6 flex items-center justify-center overflow-visible">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="accent-brand-500 cursor-pointer"
                  style={{
                    width: 88,
                    height: 6,
                    transform: "rotate(-90deg)",
                  }}
                  aria-label="Âm lượng"
                />
              </div>

              <VolumeIcon size={14} className="text-slate-300 dark:text-slate-500" />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}