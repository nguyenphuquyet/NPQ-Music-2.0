import Link from "next/link";
import Image from "next/image";
import { prisma } from "@/lib/prisma";
import SongCard from "@/components/SongCard";
import AllSongsList from "@/components/AllSongsList";
import { Music2 } from "lucide-react";
import { mapSongMedia } from "@/lib/media";
import { ensureSoundCloudCatalog } from "@/lib/soundcloud";

// Danh mục nhạc lấy trực tiếp từ SoundCloud (lưu vào DB khi import) nên
// trang chủ phải render động, không được đóng băng ở thời điểm build.
export const dynamic = "force-dynamic";

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return "Chào buổi sáng";
  if (h < 14) return "Chào buổi trưa";
  if (h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

// Trang đầu tiên của danh sách "Tất Cả Bài Hát" ở cuối trang — phải
// khớp PAGE_SIZE trong components/AllSongsList.tsx và
// app/api/all-songs/route.ts để các lần nạp thêm nối liền mạch, không
// trùng/thiếu bài.
const ALL_SONGS_PAGE_SIZE = 24;

// Cùng cách sắp xếp (playCount desc, id asc làm khoá phụ) với
// app/api/all-songs/route.ts — phải giống hệt để trang đầu (render ở
// server) và các trang sau (client tự fetch) nối tiếp đúng thứ tự,
// không bị lặp hay bỏ sót bài khi cuộn.
const ALL_SONGS_ORDER_BY = [{ playCount: "desc" as const }, { id: "asc" as const }];

export default async function HomePage() {
  // Lần chạy đầu (DB chưa có bài SoundCloud) tự nạp vài truy vấn gợi ý
  // để trang chủ có nhạc ngay, không cần seed tay. Các lần sau chỉ đọc DB.
  await ensureSoundCloudCatalog().catch(() => {});

  const [rawSongs, genres, banners, allSongsRaw] = await Promise.all([
    prisma.song.findMany({
      orderBy: { createdAt: "desc" },
      take: 24,
    }),
    prisma.genre.findMany({
      orderBy: { order: "asc" },
    }),
    prisma.banner.findMany({
      orderBy: { order: "asc" },
    }),
    // Lấy dư 1 bài để biết còn bài tiếp theo hay không (giống route
    // /api/all-songs), tránh phải chạy thêm 1 query COUNT riêng.
    prisma.song.findMany({
      orderBy: ALL_SONGS_ORDER_BY,
      take: ALL_SONGS_PAGE_SIZE + 1,
    }),
  ]);

  // coverUrl trong DB là path tương đối ("cover/xxx.jpg") -> đổi thành
  // URL /media/... trước khi truyền xuống SongCard.
  //
  // LƯU Ý: genre.thumbnailUrl / banner.thumbnailUrl KHÔNG được bọc ở
  // đây — nếu 2 field này cũng là ảnh do admin upload qua cùng cơ chế
  // storage/uploads (chứ không phải link ảnh ngoài/CDN), cần thêm
  // "genre"/"banner" vào MediaType trong lib/media.ts rồi bọc
  // mediaUrl(g.thumbnailUrl) / mediaUrl(b.thumbnailUrl) tương tự.
  const songs = rawSongs.map(mapSongMedia);
  const trending = [...songs].sort((a, b) => b.playCount - a.playCount).slice(0, 12);

  const allSongsHasMore = allSongsRaw.length > ALL_SONGS_PAGE_SIZE;
  const allSongs = allSongsRaw.slice(0, ALL_SONGS_PAGE_SIZE).map(mapSongMedia);

  return (
    <div className="px-4 md:px-6 py-6 w-full">
      <h1 className="text-2xl md:text-3xl font-extrabold mb-5">{greeting()}</h1>

      {/* Hero banners */}
      {banners.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          {banners.map((b) => (
            <Link
              key={b.id}
              href={b.href}
              className={`group relative h-40 rounded-2xl overflow-hidden bg-gradient-to-br ${b.colorFrom} ${b.colorTo} p-6 flex items-end shadow-card`}
            >
              {b.thumbnailUrl ? (
                <Image
                  src={b.thumbnailUrl}
                  alt=""
                  fill
                  className="object-cover opacity-80 transition-transform duration-300 group-hover:scale-105"
                  aria-hidden="true"
                />
              ) : (
                <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_30%_20%,white,transparent_40%)]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/5 to-transparent" />
              <p className={`relative text-xl font-bold drop-shadow ${b.textColor}`}>
                {b.title}
              </p>
            </Link>
          ))}
        </div>
      )}

      {/* Genres */}
      <section className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">Chủ Đề</h2>
        </div>
        {genres.length === 0 ? (
          <p className="text-sm text-slate-400">Chưa có thể loại nào</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {genres.map((g) => (
              <Link
                key={g.id}
                href={`/genre/${encodeURIComponent(g.name)}`}
                className={`group relative h-20 rounded-xl overflow-hidden bg-gradient-to-br ${g.colorFrom} ${g.colorTo} p-3 flex items-end cursor-pointer transition-all shadow-card`}
              >
                {g.thumbnailUrl && (
                  <Image
                    src={g.thumbnailUrl}
                    alt=""
                    fill
                    className="object-cover opacity-70 transition-transform duration-300 group-hover:scale-105 group-hover:opacity-80"
                    aria-hidden="true"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                <p className="relative text-white text-sm font-bold drop-shadow">{g.name}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Trending */}
      <section className="mb-8" id="trending">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">Đang Thịnh Hành</h2>
        </div>
        {trending.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {trending.map((s) => (
              <SongCard key={s.id} song={s} queue={trending} />
            ))}
          </div>
        )}
      </section>

      {/* Newest uploads */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">Mới Đăng Tải</h2>
        </div>
        {songs.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {songs.map((s) => (
              <SongCard key={s.id} song={s} queue={songs} />
            ))}
          </div>
        )}
      </section>

      {/* Tất cả bài hát — liệt kê từ nổi nhất đến kém nhất, tự nạp
          thêm khi cuộn tới gần cuối (infinite scroll). */}
      <section className="mt-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">Tất Cả Bài Hát</h2>
        </div>
        {allSongs.length === 0 ? (
          <EmptyState />
        ) : (
          <AllSongsList initialSongs={allSongs} initialHasMore={allSongsHasMore} />
        )}
      </section>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center rounded-2xl border border-dashed border-black/10 dark:border-white/10">
      <div className="h-12 w-12 rounded-full bg-brand-50 dark:bg-brand-900/40 flex items-center justify-center text-brand-500">
        <Music2 size={22} />
      </div>
      <p className="font-medium">Chưa có bài hát nào</p>
      <p className="text-sm text-slate-500 max-w-xs">
        Hãy thử tìm kiếm một bài hát trên SoundCloud để bắt đầu nghe.
      </p>
    </div>
  );
}
