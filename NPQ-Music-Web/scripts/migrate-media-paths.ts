/**
 * Chạy 1 lần sau khi đã:
 *   1. Di chuyển file vật lý từ public/uploads/* sang storage/uploads/*
 *      (xem lệnh mv trong README-MIGRATION.md)
 *   2. Deploy code mới (route /media, lib/media.ts, các route.ts đã sửa)
 *
 * Script này đổi giá trị audioUrl/coverUrl/avatarUrl trong DB từ dạng
 * URL cũ ("/uploads/avatar/abc.jpg") sang path tương đối mới
 * ("avatar/abc.jpg") mà lib/media.ts đang mong đợi.
 *
 * Chạy: npx tsx scripts/migrate-media-paths.ts
 * (hoặc npx ts-node nếu project không dùng tsx)
 */
import { prisma } from "@/lib/prisma";

// Map thư mục cũ (dưới public/uploads/) -> tên MediaType mới.
// "covers" (số nhiều, đúng như route /api/songs cũ) -> "cover" (số ít,
// đúng MediaType trong lib/media.ts).
const OLD_TO_NEW_DIR: Record<string, string> = {
  avatar: "avatar",
  covers: "cover",
  audio: "audio",
  video: "video",
};

function stripPrefix(value: string | null): string | null {
  if (!value) return value;
  // Đã là path tương đối mới rồi (không bắt đầu bằng "/") -> bỏ qua,
  // để script chạy lại nhiều lần không bị lỗi.
  if (!value.startsWith("/uploads/")) return value;

  const rest = value.replace(/^\/uploads\//, ""); // "avatar/abc.jpg" | "covers/xyz.jpg"
  const [oldDir, ...pathParts] = rest.split("/");
  const newDir = OLD_TO_NEW_DIR[oldDir] ?? oldDir;
  return [newDir, ...pathParts].join("/");
}

async function main() {
  const songs = await prisma.song.findMany({
    select: { id: true, audioUrl: true, coverUrl: true },
  });

  for (const s of songs) {
    const audioUrl = stripPrefix(s.audioUrl);
    const coverUrl = stripPrefix(s.coverUrl);
    if (audioUrl !== s.audioUrl || coverUrl !== s.coverUrl) {
      await prisma.song.update({
        where: { id: s.id },
        data: { audioUrl: audioUrl!, coverUrl },
      });
      console.log(`song ${s.id}: OK`);
    }
  }

  const users = await prisma.user.findMany({
    select: { id: true, avatarUrl: true },
  });

  for (const u of users) {
    const avatarUrl = stripPrefix(u.avatarUrl);
    if (avatarUrl !== u.avatarUrl) {
      await prisma.user.update({
        where: { id: u.id },
        data: { avatarUrl },
      });
      console.log(`user ${u.id}: OK`);
    }
  }

  console.log("Xong.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => process.exit(0));
