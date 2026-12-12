import { prisma } from "@/lib/prisma";
import BannerManager from "./BannerManager";

export default async function AdminBannersPage() {
  const banners = await prisma.banner.findMany({ orderBy: { order: "asc" } });

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Banner ({banners.length})</h1>
      <BannerManager initialBanners={banners} />
    </div>
  );
}
