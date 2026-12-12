import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const song = await prisma.song.findUnique({
    where: { id: params.id },
    select: {
      title: true,
      artist: true,
      coverUrl: true,
      genre: true,
    },
  });

  if (!song) {
    return {
      title: "Bài hát không tồn tại",
      robots: { index: false, follow: false },
    };
  }

  const artistLabel = song.artist || "Không rõ tác giả";
  const title = `${song.title} - ${artistLabel}`;
  const description = `Nghe "${song.title}" của ${artistLabel}${
    song.genre ? ` (${song.genre})` : ""
  } trên NPQ MUSIC.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/song/${params.id}`,
    },
    openGraph: {
      title,
      description,
      url: `/song/${params.id}`,
      type: "music.song",
      images: song.coverUrl
        ? [{ url: song.coverUrl, width: 500, height: 500, alt: song.title }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: song.coverUrl ? [song.coverUrl] : undefined,
    },
  };
}

export default function SongLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}