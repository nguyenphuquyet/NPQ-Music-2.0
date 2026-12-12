import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Đăng Ký",
  description:
    "Tạo tài khoản NPQ MUSIC miễn phí để nghe nhạc, upload nhạc và chia sẻ playlist của riêng bạn.",
  alternates: {
    canonical: "/register",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "Đăng Ký | NPQ MUSIC",
    description:
      "Tạo tài khoản NPQ MUSIC miễn phí để nghe nhạc, upload nhạc và chia sẻ playlist của riêng bạn.",
    url: "/register",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Đăng Ký | NPQ MUSIC",
    description:
      "Tạo tài khoản NPQ MUSIC miễn phí để nghe nhạc, upload nhạc và chia sẻ playlist của riêng bạn.",
  },
};

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}