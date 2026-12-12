import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const playlist = await prisma.playlist.findUnique({
    where: { id: params.id },
    select: { name: true, isPublic: true },
  });

  if (!playlist) {
    return {
      title: "Playlist không tồn tại",
      robots: { index: false, follow: false },
    };
  }

  const title = playlist.name;
  const description = `Nghe playlist "${playlist.name}" trên NPQ MUSIC.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/playlist/${params.id}`,
    },
    robots: {
      // Playlist riêng tư không nên bị Google index dù URL có thể truy cập.
      index: playlist.isPublic,
      follow: true,
    },
    openGraph: {
      title: `${title} | NPQ MUSIC`,
      description,
      url: `/playlist/${params.id}`,
      type: "website",
    },
  };
}

export default function PlaylistLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}