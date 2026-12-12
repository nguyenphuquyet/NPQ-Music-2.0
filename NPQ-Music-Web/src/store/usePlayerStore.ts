"use client";

import { create } from "zustand";

export type Song = {
  id: string;
  title: string;
  artist: string;
  coverUrl?: string | null;
  audioUrl: string;
  duration?: number;
  genre?: string | null;
  playCount?: number;
  // Số lượt yêu thích, tính từ _count.favorites và làm phẳng ngay trong
  // API (/api/songs, /api/songs/[id]) — dùng để hiển thị ở nút tim
  // trong ForYouFeed, thay cho playCount như trước.
  favoritesCount?: number;
  // Người đã đăng bài hát này (quan hệ Song.uploader trong schema.prisma).
  // Dùng để hiện tên NGƯỜI ĐĂNG ở Player, thay cho "artist" (tên ca sĩ
  // do người đăng tự gõ, có thể không phải chính họ).
  uploader?: { id: string; name: string; avatarUrl?: string | null } | null;
};

type RepeatMode = "off" | "all" | "one";

type PlayerState = {
  queue: Song[];
  currentIndex: number;
  isPlaying: boolean;
  isShuffled: boolean;
  repeatMode: RepeatMode;
  volume: number;

  currentSong: () => Song | null;
  playSong: (song: Song, queue?: Song[]) => void;
  togglePlay: () => void;
  setIsPlaying: (v: boolean) => void;
  playNext: () => void;
  playPrev: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setVolume: (v: number) => void;
};

export const usePlayerStore = create<PlayerState>((set, get) => ({
  queue: [],
  currentIndex: -1,
  isPlaying: false,
  isShuffled: false,
  repeatMode: "off",
  volume: 1,

  currentSong: () => {
    const { queue, currentIndex } = get();
    return queue[currentIndex] ?? null;
  },

  playSong: (song, queue) => {
    const list = queue && queue.length > 0 ? queue : [song];
    const idx = list.findIndex((s) => s.id === song.id);
    set({
      queue: list,
      currentIndex: idx >= 0 ? idx : 0,
      isPlaying: true,
    });
    // Ghi log lượt nghe vào bảng History cho tab "Nghe Gần Đây".
    // Chưa đăng nhập thì API trả 401 — bỏ qua lặng lẽ, đây chỉ là log,
    // không phải hành động cần báo lỗi cho người dùng.
    fetch("/api/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ songId: song.id }),
    }).catch(() => {});
  },

  togglePlay: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setIsPlaying: (v) => set({ isPlaying: v }),

  playNext: () => {
    const { queue, currentIndex, isShuffled, repeatMode } = get();
    if (queue.length === 0) return;

    if (repeatMode === "one") {
      set({ isPlaying: true });
      return;
    }

    let nextIndex: number;
    if (isShuffled) {
      nextIndex = Math.floor(Math.random() * queue.length);
    } else {
      nextIndex = currentIndex + 1;
      if (nextIndex >= queue.length) {
        if (repeatMode === "all") {
          nextIndex = 0;
        } else {
          set({ isPlaying: false });
          return;
        }
      }
    }
    set({ currentIndex: nextIndex, isPlaying: true });
  },

  playPrev: () => {
    const { queue, currentIndex } = get();
    if (queue.length === 0) return;
    const prevIndex = currentIndex - 1 < 0 ? 0 : currentIndex - 1;
    set({ currentIndex: prevIndex, isPlaying: true });
  },

  toggleShuffle: () => set((s) => ({ isShuffled: !s.isShuffled })),

  cycleRepeat: () =>
    set((s) => {
      const order: RepeatMode[] = ["off", "all", "one"];
      const next = order[(order.indexOf(s.repeatMode) + 1) % order.length];
      return { repeatMode: next };
    }),

  setVolume: (v) => set({ volume: v }),
}));