import type { Metadata } from "next";
import { Suspense } from "react";
import SearchContent from "./SearchContent";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: { q?: string };
}): Promise<Metadata> {
  const q = searchParams.q?.trim();

  const title = q ? `Kết quả tìm kiếm cho "${q}"` : "Tìm Kiếm";
  const description = q
    ? `Kết quả tìm kiếm bài hát, playlist và người đăng cho "${q}" trên NPQ MUSIC.`
    : "Tìm kiếm bài hát, playlist và người đăng trên NPQ MUSIC.";

  return {
    title,
    description,
    alternates: {
      canonical: q ? `/search?q=${encodeURIComponent(q)}` : "/search",
    },
    robots: {
      // Trang kết quả tìm kiếm không nên bị Google index (nội dung trùng lặp,
      // đổi liên tục theo query của người dùng).
      index: false,
      follow: true,
    },
  };
}

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchContent />
    </Suspense>
  );
}