import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isSoundCloudSongId,
  resolveSoundCloudStreamUrl,
} from "@/lib/soundcloud";

// Route này chạy trên Node (fetch tới SoundCloud, không dùng Edge) và
// luôn phải chạy động: link stream của SoundCloud có token hết hạn nên
// không thể cache/redirect tĩnh.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/stream/[id]
//
// Với bài SoundCloud (id sc_...): resolve link phát mới nhất từ
// SoundCloud rồi 302 sang CDN. Trình phát (hls.js ở web, ExoPlayer/
// AVPlayer ở app) sẽ tự theo redirect và phát tiếp. Link trả về
// thường là HLS .m3u8 (aac_96k/abr_sq), đôi khi là MP3 progressive.
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  // URL phát có đuôi .m3u8 (mapSongMedia thêm vào để ExoPlayer nhận
  // diện HLS) -> bỏ đuôi trước khi tra DB.
  const songId = params.id.replace(/\.m3u8$/i, "");

  const song = await prisma.song.findUnique({
    where: { id: songId },
    select: { id: true, audioUrl: true },
  });

  if (!song) {
    return NextResponse.json(
      { error: "Không tìm thấy bài hát." },
      { status: 404 }
    );
  }

  // Bài cũ (file tải lên trước đây): chuyển về route /media như cũ.
  if (!isSoundCloudSongId(song.id)) {
    return NextResponse.redirect(new URL(`/media/${song.audioUrl}`, req.url));
  }

  try {
    const streamUrl = await resolveSoundCloudStreamUrl(song.audioUrl);
    const response = NextResponse.redirect(streamUrl, 302);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (err) {
    // Không cache lỗi: lần thử lại của trình phát phải vào server để resolve
    // link mới (và tạo lại client_id nếu SoundCloud đã thu hồi id cũ).
    return NextResponse.json(
      {
        error:
          "Không lấy được link phát. Bài hát có thể đã bị xoá hoặc đang bị giới hạn.",
      },
      {
        status: 502,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": "1",
        },
      }
    );
  }
}
