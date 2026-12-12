import { create } from "zustand";

export type Playlist = {
  id: string;
  name: string;
  songIds?: string[];
  songCount?: number;
  coverUrl?: string | null;
  isPublic?: boolean;
  // true nếu playlist do chính user hiện tại tạo; false nếu đây là playlist
  // của người khác mà user đã yêu thích. API /api/playlists trả về cả 2 loại.
  isOwner?: boolean;
  // true nếu user hiện tại đã yêu thích playlist này.
  favorited?: boolean;
  [key: string]: any;
};

type PlaylistStore = {
  playlists: Playlist[];
  loading: boolean;
  fetched: boolean;
  fetchPlaylists: (force?: boolean) => Promise<void>;
  addPlaylist: (playlist: Playlist) => void;
  removePlaylist: (id: string) => void;
  reset: () => void;
};

// Store dùng chung cho danh sách playlist của user hiện tại.
// Sidebar và trang Thư viện (và bất kỳ nơi nào khác) đều đọc/ghi
// từ đây, nên tạo playlist ở một nơi sẽ tự động phản ánh ở mọi nơi
// khác — không còn hai state tách biệt bị lệch nhau.
//
// loading khởi tạo = true (thay vì false) để lần render đầu tiên khi
// có session đi thẳng vào skeleton, không lóe qua "Chưa có playlist
// nào" trước rồi mới chuyển sang skeleton rồi mới ra danh sách thật
// (3 lần đổi UI liên tiếp gây cảm giác giật).
export const usePlaylistStore = create<PlaylistStore>((set, get) => ({
  playlists: [],
  loading: true,
  fetched: false,

  fetchPlaylists: async (force = false) => {
    // Đã fetch rồi và không force -> không gọi lại API, nhưng vẫn phải
    // đảm bảo loading = false, nếu không những lần vào lại trang sau
    // (fetched: true) sẽ bị kẹt loading = true mãi mãi vì return sớm
    // trước khi set false ở finally bên dưới.
    if (get().fetched && !force) {
      if (get().loading) set({ loading: false });
      return;
    }
    set({ loading: true });
    try {
      const res = await fetch("/api/playlists", { cache: "no-store" });
      const data = await res.json();
      set({
        playlists: Array.isArray(data) ? data : data.playlists ?? [],
        fetched: true,
      });
    } catch {
      // Giữ nguyên danh sách cũ nếu fetch lỗi, tránh xoá trắng UI.
    } finally {
      set({ loading: false });
    }
  },

  addPlaylist: (playlist) => {
    set((state) => ({ playlists: [playlist, ...state.playlists] }));
  },

  // Gỡ playlist khỏi state ngay sau khi xoá thành công ở server,
  // để Sidebar và trang Thư viện cập nhật tức thì mà không cần reload
  // hay gọi lại fetchPlaylists(force).
  removePlaylist: (id) => {
    set((state) => ({ playlists: state.playlists.filter((p) => p.id !== id) }));
  },

  reset: () => set({ playlists: [], fetched: false, loading: false }),
}));