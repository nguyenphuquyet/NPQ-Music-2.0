"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";

const inputCls =
  "w-full rounded-lg bg-black/5 dark:bg-white/10 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500/40";

type SongInitial = {
  id: string;
  title: string;
  artist: string;
  genre: string | null;
  lyrics: string | null;
  coverUrl: string | null;
  audioUrl: string | null;
};

export default function SongForm({
  initial,
  genres,
}: {
  initial?: SongInitial;
  genres: string[];
}) {
  const router = useRouter();
  const [soundcloudUrl, setSoundcloudUrl] = useState(
    initial?.audioUrl ?? ""
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [artist, setArtist] = useState(initial?.artist ?? "");
  const [genre, setGenre] = useState(initial?.genre ?? "");
  const [lyrics, setLyrics] = useState(initial?.lyrics ?? "");
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl ?? "");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!initial && !soundcloudUrl.trim()) {
      toast.error("Vui lòng dán link SoundCloud của bài hát");
      return;
    }
    if (initial && (!title.trim() || !artist.trim())) {
      toast.error("Vui lòng nhập tên bài hát và ca sĩ");
      return;
    }

    setSaving(true);
    try {
      const payload = initial
        ? {
            title: title.trim(),
            artist: artist.trim(),
            genre: genre.trim(),
            lyrics,
            coverUrl: coverUrl.trim(),
            // Chỉ gửi link khi admin thực sự đổi nguồn bài hát.
            ...(soundcloudUrl.trim() && soundcloudUrl.trim() !== initial.audioUrl
              ? { soundcloudUrl: soundcloudUrl.trim() }
              : {}),
          }
        : {
            soundcloudUrl: soundcloudUrl.trim(),
            genre: genre.trim(),
          };

      const res = await fetch(
        initial ? `/api/admin/songs/${initial.id}` : "/api/admin/songs",
        {
          method: initial ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error || "Không thể lưu bài hát");
      }
      toast.success(initial ? "Đã cập nhật bài hát" : "Đã thêm bài hát từ SoundCloud");
      router.push("/admin/songs");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || "Có lỗi xảy ra");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-xl flex flex-col gap-4">
      <Field
        label={
          initial
            ? "Link SoundCloud (đổi nguồn — bỏ trống nếu giữ nguyên)"
            : "Link SoundCloud *"
        }
      >
        <input
          value={soundcloudUrl}
          onChange={(e) => setSoundcloudUrl(e.target.value)}
          className={inputCls}
          placeholder="https://soundcloud.com/nghe-si/ten-bai-hat"
        />
        <p className="text-xs text-slate-400 mt-1.5">
          Mọi thông tin bài hát (tên, ca sĩ, ảnh bìa, thời lượng) được lấy tự
          động từ SoundCloud. Không còn tải file nhạc lên máy chủ.
        </p>
      </Field>

      {initial && (
        <>
          <Field label="Tên bài hát">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputCls}
              placeholder="VD: Chờ Ngày Mưa Tan"
            />
          </Field>

          <Field label="Ca sĩ">
            <input
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              className={inputCls}
              placeholder="VD: Sơn Tùng M-TP"
            />
          </Field>
        </>
      )}

      <Field label={initial ? "Thể loại" : "Thể loại (tuỳ chọn)"}>
        <input
          value={genre}
          onChange={(e) => setGenre(e.target.value)}
          list="genre-options"
          className={inputCls}
          placeholder="VD: Pop, Ballad, Rap..."
        />
        <datalist id="genre-options">
          {genres.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </Field>

      {initial && (
        <>
          <Field label="Ảnh bìa (URL, tuỳ chọn)">
            <input
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              className={inputCls}
              placeholder="https://..."
            />
            {initial.coverUrl && (
              <p className="text-xs text-slate-400 mt-1.5 truncate">
                Hiện tại: {initial.coverUrl}
              </p>
            )}
          </Field>

          <Field label="Lời bài hát (tuỳ chọn)">
            <textarea
              value={lyrics}
              onChange={(e) => setLyrics(e.target.value)}
              rows={5}
              className={inputCls}
            />
          </Field>
        </>
      )}

      <button
        type="submit"
        disabled={saving}
        className="self-start rounded-full bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white text-sm font-medium px-5 py-2.5 transition-colors"
      >
        {saving ? "Đang lưu..." : initial ? "Lưu thay đổi" : "Thêm từ SoundCloud"}
      </button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
        {label}
      </span>
      {children}
    </label>
  );
}
