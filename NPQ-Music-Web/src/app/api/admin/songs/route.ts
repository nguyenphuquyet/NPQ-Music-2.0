import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { importSoundCloudTrackByUrl } from "@/lib/soundcloud";

// soundcloud-core dùng fetch/cheerio của Node -> bắt buộc Node runtime.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/admin/songs — admin thêm bài hát bằng cách dán link
// SoundCloud. Không còn nhận file tải lên: mọi metadata (tiêu đề,
// nghệ sĩ, ảnh bìa, thời lượng) lấy từ SoundCloud, chỉ genre là có thể
// ghi đè.
export async function POST(req: Request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const soundcloudUrl = String(body?.soundcloudUrl || "").trim();
  const genre = String(body?.genre || "").trim() || null;

  if (!soundcloudUrl) {
    return NextResponse.json(
      { error: "Vui lòng dán link SoundCloud của bài hát." },
      { status: 400 }
    );
  }

  try {
    const song = await importSoundCloudTrackByUrl(soundcloudUrl, genre);
    if (!song) {
      return NextResponse.json(
        { error: "Không lưu được bài hát, thử lại." },
        { status: 500 }
      );
    }

    // Bài mới có thể đã tồn tại từ trước -> vẫn cập nhật genre nếu admin chọn.
    const finalSong = genre
      ? await prisma.song.update({ where: { id: song.id }, data: { genre } })
      : song;

    revalidatePath("/");
    revalidatePath("/library");
    revalidatePath("/for-you");
    revalidatePath("/admin/songs");
    revalidatePath(`/song/${finalSong.id}`);

    return NextResponse.json(finalSong, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Không đọc được bài hát từ SoundCloud." },
      { status: 400 }
    );
  }
}
