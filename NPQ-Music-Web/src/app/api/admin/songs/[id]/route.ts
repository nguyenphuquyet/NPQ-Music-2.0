import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { importSoundCloudTrackByUrl, isSoundCloudSongId } from "@/lib/soundcloud";
import { deleteUploadedFile } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// PATCH /api/admin/songs/[id] — admin sửa metadata (không nhận file).
// Có thể dán link SoundCloud mới để đổi nguồn bài hát; khi đó metadata
// được đọc lại từ SoundCloud (trừ genre/lyrics admin đã nhập).
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const existing = await prisma.song.findUnique({ where: { id: params.id } });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy bài hát." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const title = String(body.title || "").trim();
  const artist = String(body.artist || "").trim();
  const genreRaw = body.genre;
  const lyricsRaw = body.lyrics;
  const coverUrlRaw = body.coverUrl;
  const soundcloudUrl = String(body.soundcloudUrl || "").trim();

  const data: Record<string, unknown> = {};

  if (title) data.title = title;
  if (artist) data.artist = artist;
  if (genreRaw !== undefined) data.genre = String(genreRaw).trim() || null;
  if (lyricsRaw !== undefined) data.lyrics = String(lyricsRaw).trim() || null;
  if (coverUrlRaw !== undefined) {
    data.coverUrl = String(coverUrlRaw).trim() || null;
  }

  // Đổi link SoundCloud: đọc lại metadata thật rồi lưu.
  if (soundcloudUrl && soundcloudUrl !== existing.audioUrl) {
    try {
      const imported = await importSoundCloudTrackByUrl(
        soundcloudUrl,
        typeof data.genre === "string" ? (data.genre as string) : existing.genre
      );
      // Nếu link trỏ tới một track khác, chuyển hẳn bản ghi sang track
      // mới (id sc_... khác) để /api/stream resolve đúng.
      if (imported && imported.id !== params.id) {
        await prisma.song.delete({ where: { id: params.id } });
        revalidatePath("/");
        revalidatePath("/library");
        revalidatePath("/for-you");
        revalidatePath("/admin/songs");
        return NextResponse.json(imported);
      }
      if (imported) {
        data.audioUrl = imported.audioUrl;
        data.coverUrl = imported.coverUrl ?? data.coverUrl;
        data.duration = imported.duration;
      }
    } catch (err: any) {
      return NextResponse.json(
        { error: err?.message || "Không đọc được thông tin bài hát từ link này." },
        { status: 400 }
      );
    }
  }

  const song = await prisma.song.update({ where: { id: params.id }, data });

  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath("/for-you");
  revalidatePath(`/song/${params.id}`);
  revalidatePath("/admin/songs");

  return NextResponse.json(song);
}

// DELETE /api/admin/songs/[id] — admin xoá bất kỳ bài hát nào.
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const existing = await prisma.song.findUnique({ where: { id: params.id } });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy bài hát." }, { status: 404 });
  }

  // Favorite / History / PlaylistSong của bài này cascade-delete theo
  // `onDelete: Cascade` đã khai báo trong schema.prisma.
  await prisma.song.delete({ where: { id: params.id } });

  // Bài cũ tải file lên trước đây: dọn file thật trên đĩa (best-effort).
  // Bài SoundCloud không có file trên máy chủ nên bỏ qua.
  if (!isSoundCloudSongId(existing.id)) {
    await deleteUploadedFile(existing.audioUrl).catch(() => {});
    await deleteUploadedFile(existing.coverUrl).catch(() => {});
  }

  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath("/for-you");
  revalidatePath("/admin/songs");

  return NextResponse.json({ success: true });
}
