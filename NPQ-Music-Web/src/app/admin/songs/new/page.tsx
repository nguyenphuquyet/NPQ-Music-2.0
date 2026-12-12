import { prisma } from "@/lib/prisma";
import SongForm from "../SongForm";

export default async function NewSongPage() {
  const genres = await prisma.genre.findMany({ orderBy: { order: "asc" } });

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Thêm bài hát từ SoundCloud</h1>
      <SongForm genres={genres.map((g) => g.name)} />
    </div>
  );
}
