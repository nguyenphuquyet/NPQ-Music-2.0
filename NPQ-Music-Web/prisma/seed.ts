/**
 * Script tạo dữ liệu mẫu để test nhanh sau khi cài đặt.
 * Chạy: npx tsx prisma/seed.ts   (hoặc: node -r ts-node/register prisma/seed.ts)
 *
 * Lưu ý: script này tạo 1 tài khoản demo, nạp sẵn vài chục bài hát từ
 * SoundCloud (theo từ khoá gợi ý, không cần upload file), cùng dữ liệu
 * mẫu cho Genre (thể loại) và Banner (ô nổi bật đầu trang). Bạn có thể
 * xoá hoặc chỉnh sửa danh sách bên dưới tuỳ ý.
 */
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { importSoundCloudTracks } from "../src/lib/soundcloud";

async function main() {
  const passwordHash = await bcrypt.hash("123456", 10);

  await prisma.user.upsert({
    where: { email: "demo@nctclone.vn" },
    update: {},
    create: {
      name: "Demo User",
      email: "demo@nctclone.vn",
      password: passwordHash,
    },
  });

  // Không còn bài hát mẫu trỏ tới file ngoài. Toàn bộ nhạc lấy từ
  // SoundCloud: tìm theo vài truy vấn gợi ý rồi lưu vào DB (bỏ qua bài
  // đã có, nên chạy lại nhiều lần vẫn an toàn).
  const seedQueries = [
    "Sơn Tùng M-TP",
    "nhạc trẻ việt nam",
    "rap việt",
    "lofi chill",
    "US-UK pop",
  ];

  let importedCount = 0;
  for (const query of seedQueries) {
    const songs = await importSoundCloudTracks({ query, limit: 10 }).catch(
      (err) => {
        console.warn(`Bỏ qua "${query}": ${err?.message || err}`);
        return [];
      }
    );
    importedCount += songs.length;
    console.log(`  SoundCloud "${query}": +${songs.length} bài`);
  }

  const sampleGenres = [
    {
      name: "Thư Giãn",
      thumbnailUrl: "https://images.unsplash.com/photo-1519638399535-1b036603ac77?w=400",
      colorFrom: "from-sky-400",
      colorTo: "to-cyan-500",
      order: 0,
    },
    {
      name: "Nhạc Trẻ",
      thumbnailUrl: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400",
      colorFrom: "from-teal-400",
      colorTo: "to-emerald-500",
      order: 1,
    },
    {
      name: "Nhạc Hàn",
      thumbnailUrl: "https://images.unsplash.com/photo-1601643157091-ce5c665179ab?w=400",
      colorFrom: "from-slate-700",
      colorTo: "to-slate-900",
      order: 2,
    },
    {
      name: "Rap Việt",
      thumbnailUrl: "https://images.unsplash.com/photo-1571330735066-03aaa9429d89?w=400",
      colorFrom: "from-indigo-400",
      colorTo: "to-violet-600",
      order: 3,
    },
    {
      name: "Chill Out",
      thumbnailUrl: "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=400",
      colorFrom: "from-amber-300",
      colorTo: "to-orange-400",
      order: 4,
    },
    {
      name: "Bolero",
      thumbnailUrl: "https://images.unsplash.com/photo-1487180144351-b8472da7d491?w=400",
      colorFrom: "from-rose-400",
      colorTo: "to-red-500",
      order: 5,
    },
    {
      name: "TikTok",
      thumbnailUrl: "https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=400",
      colorFrom: "from-slate-800",
      colorTo: "to-black",
      order: 6,
    },
    {
      name: "Remix",
      thumbnailUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=400",
      colorFrom: "from-fuchsia-500",
      colorTo: "to-purple-700",
      order: 7,
    },
  ];

  for (const g of sampleGenres) {
    await prisma.genre.upsert({
      where: { name: g.name },
      update: g,
      create: g,
    });
  }

  const sampleBanners = [
    {
      title: "Vũ Trụ Âm Nhạc",
      href: "/for-you",
      thumbnailUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800",
      colorFrom: "from-indigo-600",
      colorTo: "to-slate-900",
      textColor: "text-white",
      order: 0,
    },
    {
      title: "Thịnh Hành Hôm Nay",
      href: "/#trending",
      thumbnailUrl: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=800",
      colorFrom: "from-amber-200",
      colorTo: "to-yellow-500",
      textColor: "text-slate-900",
      order: 1,
    },
  ];

  for (const b of sampleBanners) {
    const exists = await prisma.banner.findFirst({ where: { title: b.title } });
    if (!exists) {
      await prisma.banner.create({ data: b });
    } else {
      await prisma.banner.update({ where: { id: exists.id }, data: b });
    }
  }

  console.log("Đã tạo dữ liệu mẫu:");
  console.log("  Tài khoản: demo@nctclone.vn / 123456");
  console.log(`  Số bài hát SoundCloud đã thêm: ${importedCount}`);
  console.log(`  Số thể loại mẫu: ${sampleGenres.length}`);
  console.log(`  Số banner mẫu: ${sampleBanners.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });