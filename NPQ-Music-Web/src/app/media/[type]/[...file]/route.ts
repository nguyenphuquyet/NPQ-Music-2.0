import { NextRequest, NextResponse } from "next/server";
import { createReadStream, existsSync, statSync } from "fs";
import path from "path";

// Dùng fs (đọc file từ đĩa) -> bắt buộc Node.js runtime, Edge không có fs.
export const runtime = "nodejs";

// Chỉ cho phép các loại thư mục này — chặn path traversal kiểu
// /media/../../etc/passwd ngay từ bước validate "type".
const ALLOWED_TYPES = new Set(["avatar", "cover", "audio", "video"]);

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".mp4": "video/mp4",
};

export async function GET(
  req: NextRequest,
  { params }: { params: { type: string; file: string[] } }
) {
  const { type, file } = params;

  if (!ALLOWED_TYPES.has(type)) {
    return NextResponse.json({ error: "Loại tài nguyên không hợp lệ" }, { status: 400 });
  }

  // Ghép an toàn: path.join không tự loại bỏ "..", nên phải tự chặn —
  // nếu segment nào chứa ".." thì từ chối ngay.
  if (file.some((seg) => seg.includes(".."))) {
    return NextResponse.json({ error: "Đường dẫn không hợp lệ" }, { status: 400 });
  }

  const root = path.join(process.cwd(), "storage", "uploads", type);
  const filePath = path.join(root, ...file);

  // Double-check filePath vẫn nằm trong root sau khi join.
  if (!filePath.startsWith(root)) {
    return NextResponse.json({ error: "Đường dẫn không hợp lệ" }, { status: 400 });
  }

  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    return NextResponse.json({ error: "Không tìm thấy file" }, { status: 404 });
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] ?? "application/octet-stream";
  const fileSize = statSync(filePath).size;

  const baseHeaders: Record<string, string> = {
    "Content-Type": contentType,
    // Ảnh/audio upload không đổi nội dung sau khi ghi, cache dài hạn
    // ở trình duyệt/CDN là an toàn.
    "Cache-Control": "public, max-age=31536000, immutable",
    // Báo cho trình duyệt biết server hỗ trợ Range -> <audio>/<video>
    // mới cho phép tua (seek) thay vì chỉ phát tuần tự từ đầu.
    "Accept-Ranges": "bytes",
  };

  const range = req.headers.get("range");

  // Không có header Range (request bình thường, vd tải ảnh) -> trả cả
  // file như cũ, chỉ thêm Content-Length + Accept-Ranges.
  if (!range) {
    const stream = createReadStream(filePath);
    return new NextResponse(stream as any, {
      headers: {
        ...baseHeaders,
        "Content-Length": String(fileSize),
      },
    });
  }

  // Có header Range (đây là lúc trình duyệt tua audio/video) -> parse
  // "bytes=start-end" và chỉ trả đúng đoạn được yêu cầu kèm 206.
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) {
    return new NextResponse(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${fileSize}` },
    });
  }

  const start = match[1] ? parseInt(match[1], 10) : 0;
  const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

  if (Number.isNaN(start) || Number.isNaN(end) || start > end || end >= fileSize) {
    return new NextResponse(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${fileSize}` },
    });
  }

  const chunkSize = end - start + 1;
  const stream = createReadStream(filePath, { start, end });

  return new NextResponse(stream as any, {
    status: 206,
    headers: {
      ...baseHeaders,
      "Content-Range": `bytes ${start}-${end}/${fileSize}`,
      "Content-Length": String(chunkSize),
    },
  });
}
