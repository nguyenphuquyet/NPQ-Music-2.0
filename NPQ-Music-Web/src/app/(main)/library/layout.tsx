import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Thư Viện",
  description:
    "Xem bài hát yêu thích, lịch sử nghe gần đây và các playlist của bạn trên NPQ MUSIC.",
  alternates: {
    canonical: "/library",
  },
  robots: {
    // Nội dung cá nhân hoá theo từng user -> không cần index.
    index: false,
    follow: true,
  },
  openGraph: {
    title: "Thư Viện | NPQ MUSIC",
    description:
      "Xem bài hát yêu thích, lịch sử nghe gần đây và các playlist của bạn trên NPQ MUSIC.",
    url: "/library",
    type: "website",
  },
};

export default function LibraryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}