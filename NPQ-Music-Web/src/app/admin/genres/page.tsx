import { prisma } from "@/lib/prisma";
import GenreManager from "./GenreManager";

export default async function AdminGenresPage() {
  const genres = await prisma.genre.findMany({ orderBy: { order: "asc" } });

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Thể loại ({genres.length})</h1>
      <GenreManager initialGenres={genres} />
    </div>
  );
}
