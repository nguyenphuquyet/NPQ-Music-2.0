import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Music2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import SongCard from "@/components/SongCard";
import { mapSongMedia } from "@/lib/media";
import { ensureGenreCatalog } from "@/lib/soundcloud";

// Thể loại có thể được nạp thêm từ SoundCloud ngay khi mở trang.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { genre: string };
}): Promise<Metadata> {
  const genre = decodeURIComponent(params.genre);
  const title = `Thể Loại ${genre}`;
  const description = `Nghe các bài hát thể loại ${genre} mới nhất trên NPQ MUSIC.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/genre/${encodeURIComponent(genre)}`,
    },
    openGraph: {
      title: `${title} | NPQ MUSIC`,
      description,
      url: `/genre/${encodeURIComponent(genre)}`,
      type: "website",
    },
  };
}

export default async function GenrePage({
  params,
}: {
  params: { genre: string };
}) {
  const genre = decodeURIComponent(params.genre);

  // Nếu thể loại này còn ít bài trong DB, nạp thêm từ SoundCloud (gán
  // cứng genre để bài hiện đúng trang). Lỗi mạng không làm hỏng trang.
  // ensureGenreCatalog tự nhớ thể loại đã nạp trong process hiện tại để
  // không gọi SoundCloud lặp lại mỗi lần mở trang.
  await ensureGenreCatalog(genre, 12).catch(() => {});

  const rawSongs = await prisma.song.findMany({
    where: { genre: { equals: genre } },
    orderBy: { createdAt: "desc" },
  });

  // coverUrl trong DB là path tương đối ("cover/xxx.jpg") -> đổi thành
  // URL /media/... trước khi truyền xuống SongCard.
  const songs = rawSongs.map(mapSongMedia);

  return (
    <div className="px-4 md:px-6 py-6 w-full">
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-white mb-4 transition-colors"
      >
        <ChevronLeft size={16} /> Trang chủ
      </Link>

      <h1 className="text-2xl md:text-3xl font-extrabold mb-6">{genre}</h1>

      {songs.length === 0 ? (
        <EmptyState genre={genre} />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {songs.map((s) => (
            <SongCard key={s.id} song={s} queue={songs} />
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyState({ genre }: { genre: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center rounded-2xl border border-dashed border-black/10 dark:border-white/10">
      <div className="h-12 w-12 rounded-full bg-brand-50 dark:bg-brand-900/40 flex items-center justify-center text-brand-500">
        <Music2 size={22} />
      </div>
      <p className="font-medium">Chưa có bài hát nào thuộc thể loại &quot;{genre}&quot;</p>
      <p className="text-sm text-slate-500 max-w-xs">
        Thử tìm kiếm trên SoundCloud để khám phá thêm nhạc cùng thể loại.
      </p>
    </div>
  );
}
