/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb",
    },
    // soundcloud-core (và cheerio) là package Node thuần, không nên bị
    // webpack bundle vào server component — để Next require trực tiếp
    // từ node_modules.
    serverComponentsExternalPackages: ["soundcloud-core", "cheerio"],
  },
  images: {
    remotePatterns: [
      { protocol: "http", hostname: "localhost" },
      { protocol: "https", hostname: "**" },
    ],
  },
};

export default nextConfig;
