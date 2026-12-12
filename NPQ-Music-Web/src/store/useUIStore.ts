"use client";

import { create } from "zustand";

type UIState = {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  isPageLoading: boolean;
  setPageLoading: (v: boolean) => void;
};

export const useUIStore = create<UIState>((set) => ({
  sidebarCollapsed: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  isPageLoading: false,
  setPageLoading: (v) => set({ isPageLoading: v }),
}));
