import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import SongForm from "../SongForm";

export default async function EditSongPage({
  params,
}: {
  params: { id: string };
}) {
  const [song, genres] = await Promise.all([
    prisma.song.findUnique({ where: { id: params.id } }),
    prisma.genre.findMany({ orderBy: { order: "asc" } }),
  ]);

  if (!song) notFound();

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Sửa bài hát</h1>
      <SongForm initial={song} genres={genres.map((g) => g.name)} />
    </div>
  );
}
