import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Đăng Nhập",
  description:
    "Đăng nhập NPQ MUSIC để tiếp tục nghe nhạc, upload nhạc và quản lý playlist của bạn.",
  alternates: {
    canonical: "/login",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "Đăng Nhập | NPQ MUSIC",
    description:
      "Đăng nhập NPQ MUSIC để tiếp tục nghe nhạc, upload nhạc và quản lý playlist của bạn.",
    url: "/login",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Đăng Nhập | NPQ MUSIC",
    description:
      "Đăng nhập NPQ MUSIC để tiếp tục nghe nhạc, upload nhạc và quản lý playlist của bạn.",
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}