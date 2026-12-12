import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-be-vietnam",
  display: "swap",
});

const SITE_URL = process.env.SITE_URL as string; // Lấy từ .env
const SITE_NAME = "NPQ MUSIC";
const TITLE = "NPQ MUSIC — Mạng Xã Hội Âm Nhạc";
const DESCRIPTION =
  "Nghe nhạc, khám phá bài hát từ SoundCloud và chia sẻ playlist của riêng bạn trên NPQ MUSIC — nền tảng mạng xã hội âm nhạc dành cho người Việt.";
const OG_IMAGE = "/img/og-image.png"; // Ảnh đặt tại public/img/og-image.jpg (khuyến nghị 1200x630px, <300KB, định dạng jpg/webp)

export const metadata: Metadata = {
  // Bắt buộc để các URL tương đối (OG image, canonical...) tự resolve đúng domain
  metadataBase: new URL(SITE_URL),

  title: {
    default: TITLE,
    template: `%s | ${SITE_NAME}`, // các trang con chỉ cần đặt title="Tên trang" là tự nối chuẩn
  },
  description: DESCRIPTION,
  keywords: [
    "nghe nhạc online",
    "upload nhạc",
    "mạng xã hội âm nhạc",
    "chia sẻ playlist",
    "nghe nhạc Việt Nam",
    "NPQ MUSIC",
  ],
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "music",

  // Chỉ định rõ trang chính để tránh trùng lặp nội dung (duplicate content)
  alternates: {
    canonical: "/",
    languages: {
      "vi-VN": "/",
    },
  },

  // Cho phép Google/Bing index & follow link đầy đủ
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },

  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    images: [
      {
        url: OG_IMAGE,
        width: 1200,
        height: 630,
        alt: TITLE,
      },
    ],
    locale: "vi_VN",
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
    // creator: "@npqmusic", // TODO: bỏ comment nếu có tài khoản X/Twitter
  },

  icons: {
    icon: "/img/favicon.ico",
    shortcut: "/img/favicon.ico",
    apple: "/img/apple-touch-icon.png", // TODO: thêm file 180x180 vào /public nếu chưa có
  },

  manifest: "/site.webmanifest", // TODO: thêm file này vào /public nếu chưa có (PWA + SEO cho mobile)

  // TODO: điền các mã xác minh nếu có (Google Search Console, v.v.)
  // verification: {
  //   google: "your-google-site-verification-code",
  // },

  formatDetection: {
    telephone: false, // tránh trình duyệt tự động gắn link cho số điện thoại trong nội dung
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={beVietnamPro.variable} suppressHydrationWarning>
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}