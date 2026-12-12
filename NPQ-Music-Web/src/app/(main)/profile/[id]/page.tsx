import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import SongCard from "@/components/SongCard";
import Link from "next/link";
import SignOutButton from "@/components/SignOutButton";
import EditProfileModal from "@/components/EditProfileModal";
import { Music2, User as UserIcon } from "lucide-react";
import { mediaUrl, mapSongMedia } from "@/lib/media";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const user = await prisma.user.findUnique({
    where: { id: params.id },
    select: { name: true, avatarUrl: true },
  });

  if (!user) {
    return {
      title: "Người dùng không tồn tại",
      robots: { index: false, follow: false },
    };
  }

  const title = user.name ?? "Trang cá nhân";
  const description = `Xem trang cá nhân và các bài hát đã đăng tải của ${
    user.name ?? "người dùng này"
  } trên NPQ MUSIC.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/user/${params.id}`,
    },
    openGraph: {
      title: `${title} | NPQ MUSIC`,
      description,
      url: `/user/${params.id}`,
      type: "profile",
      images: user.avatarUrl ? [{ url: mediaUrl(user.avatarUrl)! }] : undefined,
    },
  };
}

// /user/[id] — hồ sơ công khai của một user bất kỳ.
// Nếu id trùng với user đang đăng nhập, hiển thị thêm các hành động
// riêng tư (Đăng tải nhạc, Đăng xuất) và email — giống hệt /profile cũ.
// Nếu là người khác xem, ẩn email và các hành động riêng tư đi.
export default async function PublicProfilePage({
  params,
}: {
  params: { id: string };
}) {
  const session = await getServerSession(authOptions);
  const isOwnProfile = session?.user?.id === params.id;

  const rawUser = await prisma.user.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, email: true, avatarUrl: true },
  });

  if (!rawUser) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-center px-4">
        <UserIcon size={40} className="text-slate-300" />
        <p className="text-sm text-slate-500">Không tìm thấy người dùng này</p>
        <Link
          href="/"
          className="rounded-full border border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5 text-sm font-medium px-5 py-2.5 transition-colors"
        >
          Về trang chủ
        </Link>
      </div>
    );
  }

  // avatarUrl trong DB là path tương đối ("avatar/xxx.jpg") -> đổi
  // thành URL /media/... trước khi render <img>.
  const user = { ...rawUser, avatarUrl: mediaUrl(rawUser.avatarUrl) };

  const rawSongs = await prisma.song.findMany({
    where: { uploaderId: user.id },
    orderBy: { createdAt: "desc" },
  });
  const songs = rawSongs.map(mapSongMedia);

  const totalPlays = songs.reduce((sum, s) => sum + s.playCount, 0);

  return (
    <div className="px-4 md:px-6 py-6 w-full">
      <div className="flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left gap-5 mb-8">
        <div className="h-20 w-20 rounded-full bg-brand-100 dark:bg-brand-900 text-brand-700 dark:text-brand-300 flex items-center justify-center text-3xl font-bold shrink-0 overflow-hidden">
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatarUrl} alt={user.name} className="h-full w-full object-cover" />
          ) : (
            user.name?.[0]?.toUpperCase() ?? "U"
          )}
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-extrabold">{user.name}</h1>
          {isOwnProfile && <p className="text-slate-500 text-sm">{user.email}</p>}
          <div className="flex justify-center sm:justify-start gap-4 mt-2 text-sm">
            <span>
              <b>{songs.length}</b>{" "}
              <span className="text-slate-500">bài hát</span>
            </span>
            <span>
              <b>{totalPlays}</b>{" "}
              <span className="text-slate-500">lượt nghe</span>
            </span>
          </div>
        </div>
        {isOwnProfile && (
          <div className="flex flex-wrap justify-center gap-2">
            <EditProfileModal
              userId={user.id}
              currentName={user.name ?? ""}
              currentAvatarUrl={user.avatarUrl}
            />

            <SignOutButton />
          </div>
        )}
      </div>

      <section>
        <h2 className="text-lg font-bold mb-3">Bài Hát Đã Đăng</h2>
        {songs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14 text-center rounded-2xl border border-dashed border-black/10 dark:border-white/10">
            <div className="h-12 w-12 rounded-full bg-brand-50 dark:bg-brand-900/40 flex items-center justify-center text-brand-500">
              <Music2 size={22} />
            </div>
            <p className="font-medium">
              {isOwnProfile ? "Bạn chưa có bài hát nào" : "Người này chưa có bài hát nào"}
            </p>
            {isOwnProfile && (
              <p className="text-sm text-slate-500 max-w-xs">
                Bài hát giờ được lấy từ SoundCloud qua tìm kiếm — hãy tìm và lưu
                vào thư viện của bạn.
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {songs.map((s) => (
              <SongCard key={s.id} song={s} queue={songs} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
