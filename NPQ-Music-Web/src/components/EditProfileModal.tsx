"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, X, Camera } from "lucide-react";
import toast from "react-hot-toast";

const MAX_AVATAR_SIZE = 5 * 1024 * 1024; // 5MB — phải khớp với giới
// hạn phía server (route.ts) để báo lỗi sớm ở client, đỡ tốn 1 lượt
// upload rồi mới bị server từ chối.
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export default function EditProfileModal({
  currentName,
  currentAvatarUrl,
}: {
  userId: string;
  currentName: string;
  currentAvatarUrl: string | null;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(currentName);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentAvatarUrl);
  const [isSaving, setIsSaving] = useState(false);

  // previewUrl có thể là object URL tạo từ file vừa chọn (blob:...) —
  // phải revoke khi đổi ảnh khác hoặc unmount, không thì rò rỉ bộ nhớ.
  useEffect(() => {
    return () => {
      if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function resetToInitial() {
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setName(currentName);
    setSelectedFile(null);
    setRemoveAvatar(false);
    setPreviewUrl(currentAvatarUrl);
  }

  function close() {
    if (isSaving) return;
    resetToInitial();
    setOpen(false);
  }

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // cho phép chọn lại đúng file cũ lần sau
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error("Chỉ nhận ảnh JPG, PNG, WEBP hoặc GIF");
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      toast.error("Ảnh tối đa 5MB");
      return;
    }

    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setRemoveAvatar(false);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleRemoveAvatar() {
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setRemoveAvatar(true);
    setPreviewUrl(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Tên không được để trống");
      return;
    }

    const formData = new FormData();
    formData.append("name", trimmedName);
    if (selectedFile) {
      formData.append("avatar", selectedFile);
    } else if (removeAvatar) {
      formData.append("removeAvatar", "true");
    }

    setIsSaving(true);
    try {
      // Không tự set Content-Type: để trình duyệt tự gắn multipart
      // boundary, gắn tay sẽ làm hỏng request.
      const res = await fetch("/api/profile", { method: "PATCH", body: formData });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Cập nhật thất bại");
      }
      const { user: updated } = await res.json();
      toast.success("Đã cập nhật hồ sơ");
      setOpen(false);
      // page.tsx là server component đọc DB lúc render -> cần refresh
      // để thấy tên/avatar mới ngay mà không cần reload cả trang.
      router.refresh();
      // AccountMenu (trong Header) lấy dữ liệu qua /api/me ở client,
      // router.refresh() không đụng tới nó -> báo riêng bằng event để
      // header cập nhật avatar/tên ngay, khỏi phải F5.
      window.dispatchEvent(
        new CustomEvent("profile:updated", {
          detail: { name: updated.name, avatarUrl: updated.avatarUrl },
        })
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Có lỗi xảy ra");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-full border border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5 text-sm font-medium px-4 py-2.5 transition-colors cursor-pointer"
      >
        <Pencil size={16} /> Sửa hồ sơ
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          onClick={close}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-surface-dark-alt p-5 shadow-xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Sửa hồ sơ</h2>
              <button
                onClick={close}
                aria-label="Đóng"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_TYPES.join(",")}
                  onChange={handleFilePick}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="relative h-20 w-20 rounded-full bg-brand-100 dark:bg-brand-900 text-brand-700 dark:text-brand-300 flex items-center justify-center text-2xl font-bold shrink-0 overflow-hidden cursor-pointer group"
                  aria-label="Chọn ảnh đại diện"
                >
                  {previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt="Xem trước avatar"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    name?.[0]?.toUpperCase() ?? "U"
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Camera size={22} className="text-white" />
                  </span>
                </button>
                {previewUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="text-xs text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    Xoá ảnh
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Tên hiển thị
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={50}
                  className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand-500"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-2 mt-1">
                <button
                  type="button"
                  onClick={close}
                  disabled={isSaving}
                  className="rounded-full px-4 py-2.5 text-sm font-medium text-slate-500 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium px-5 py-2.5 transition-colors shadow-pop cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? "Đang lưu..." : "Lưu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}