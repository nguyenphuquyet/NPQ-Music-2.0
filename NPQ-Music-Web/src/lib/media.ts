import fs from "fs/promises";
import { createWriteStream } from "fs";
import { pipeline } from "stream/promises";
import { Transform } from "stream";
import path from "path";
import { randomUUID } from "crypto";

export type MediaType = "avatar" | "cover" | "audio" | "video";

const STORAGE_ROOT = path.join(process.cwd(), "storage", "uploads");

// DB chỉ lưu path tương đối kiểu "cover/xxx.jpg" — hàm này ghép thành
// URL /media/... để trả cho client. Dùng ở MỌI nơi trả song/user ra
// ngoài (route API lẫn Server Component đọc thẳng Prisma).
//
// Từ khi chuyển nguồn nhạc sang SoundCloud, cover/audio có thể là URL
// tuyệt đối (https://i1.sndcdn.com/...) -> giữ nguyên, không ghép
// /media/ nữa. Các URL đặc biệt của trình duyệt (data:, blob:,
// /api/...) cũng được trả nguyên trạng.
export function mediaUrl(relativePath: string | null | undefined): string | null {
  if (!relativePath) return null;
  if (
    /^https?:\/\//i.test(relativePath) ||
    relativePath.startsWith("data:") ||
    relativePath.startsWith("blob:") ||
    relativePath.startsWith("/")
  ) {
    return relativePath;
  }
  return `/media/${relativePath}`;
}

// Lưu file upload xuống storage/uploads/{type}/, trả về PATH TƯƠNG ĐỐI
// (vd "avatar/abc.jpg") để lưu thẳng vào DB — không lưu URL đầy đủ.
// Giữ lại cho các chỗ khác (vd avatar/profile) vẫn đang dùng File object
// nhỏ, không cần streaming.
export async function saveUploadedFile(
  type: MediaType,
  file: File,
  ext: string
): Promise<string> {
  const dir = path.join(STORAGE_ROOT, type);
  await fs.mkdir(dir, { recursive: true });

  const filename = `${randomUUID()}${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(dir, filename), buffer);

  return `${type}/${filename}`;
}

// Ghi file theo stream thẳng xuống đĩa, không buffer toàn bộ vào RAM.
// Dùng cho file nhạc (audio) trong route upload chính vì file này có
// thể lớn (tới 100MB) và không nên nằm nguyên khối trong memory.
// Giới hạn size được kiểm tra NGAY TRONG LÚC ghi (đếm byte qua
// Transform), nếu vượt quá thì huỷ ghi và xoá file dở ngay lập tức.
export async function saveUploadedFileLimited(
  type: MediaType,
  nodeStream: NodeJS.ReadableStream,
  ext: string,
  maxBytes: number
): Promise<string> {
  const dir = path.join(STORAGE_ROOT, type);
  await fs.mkdir(dir, { recursive: true });

  const filename = `${randomUUID()}${ext}`;
  const fullPath = path.join(dir, filename);

  let total = 0;
  const limiter = new Transform({
    transform(chunk, _enc, callback) {
      total += chunk.length;
      if (total > maxBytes) {
        const err = Object.assign(new Error("File quá lớn"), {
          code: "LIMIT_EXCEEDED",
        });
        callback(err);
        return;
      }
      callback(null, chunk);
    },
  });

  try {
    await pipeline(nodeStream, limiter, createWriteStream(fullPath));
  } catch (err) {
    // dọn file dở dang nếu ghi lỗi/bị huỷ giữa chừng
    await fs.unlink(fullPath).catch(() => {});
    throw err;
  }

  return `${type}/${filename}`;
}

// Xoá file cũ khi thay avatar/cover mới, hoặc khi xoá song/user.
// Best-effort: lỗi xoá không nên làm fail request chính.
export async function deleteUploadedFile(
  relativePath: string | null | undefined
): Promise<void> {
  if (!relativePath) return;
  const full = path.join(STORAGE_ROOT, relativePath);
  // An toàn: nếu vì lý do gì đó relativePath chứa ".." và thoát khỏi
  // STORAGE_ROOT, tuyệt đối không xoá.
  if (!full.startsWith(STORAGE_ROOT)) return;
  await fs.unlink(full).catch(() => {});
}

type SongLike = {
  coverUrl?: string | null;
  audioUrl?: string | null;
  uploader?: { avatarUrl?: string | null } | null;
  [key: string]: unknown;
};

// Bọc 1 song trước khi trả ra client: coverUrl/audioUrl và
// uploader.avatarUrl (nếu có) đều được đổi từ path tương đối -> /media/...
//
// Riêng bài SoundCloud (id `sc_...`): DB lưu permalink trong audioUrl,
// nhưng trình phát cần link stream tươi (HLS kèm token hết hạn). Vì
// vậy audioUrl trả ra luôn là route nội bộ /api/stream/<id>.m3u8 —
// đuôi .m3u8 để ExoPlayer (Android) nhận diện đây là HLS; route này
// resolve link thật rồi redirect.
export function mapSongMedia<T extends SongLike>(song: T): T {
  const isSoundCloud =
    typeof (song as { id?: unknown }).id === "string" &&
    ((song as { id?: string }).id as string).startsWith("sc_");

  return {
    ...song,
    ...(("coverUrl" in song) ? { coverUrl: mediaUrl(song.coverUrl) } : {}),
    ...(("audioUrl" in song)
      ? {
          audioUrl: isSoundCloud
            ? `/api/stream/${(song as { id?: string }).id}.m3u8`
            : mediaUrl(song.audioUrl),
        }
      : {}),
    ...(song.uploader
      ? { uploader: { ...song.uploader, avatarUrl: mediaUrl(song.uploader.avatarUrl) } }
      : {}),
  };
}

type UserLike = { avatarUrl?: string | null; [key: string]: unknown };

export function mapUserMedia<T extends UserLike>(user: T): T {
  return { ...user, avatarUrl: mediaUrl(user.avatarUrl) };
}