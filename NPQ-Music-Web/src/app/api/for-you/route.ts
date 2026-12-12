import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { mapSongMedia } from "@/lib/media";
import { recommendForUser, fetchPopular, shuffle } from "@/lib/recommend";

// Mỗi lần vuốt gần hết, ForYouFeed nạp thêm 1 "trang" nhỏ thế này —
// không cần lấy nhiều bằng lần load đầu (TOTAL=24 ở page.tsx), tải ít
// một để mượt và đỡ tốn query hơn.
const PAGE_SIZE = 12;

// Dùng POST thay vì GET + query string: danh sách excludeIds sẽ dài
// dần theo thời gian lướt (vài chục -> vài trăm id), để trong query
// string dễ vượt giới hạn độ dài URL của trình duyệt/proxy.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);

  let excludeIds: string[] = [];
  try {
    const body = await req.json();
    if (Array.isArray(body?.excludeIds)) {
      excludeIds = body.excludeIds.filter((id: unknown) => typeof id === "string");
    }
  } catch {
    // Không có body hoặc body không phải JSON hợp lệ -> coi như trang
    // đầu tiên (excludeIds rỗng), không chặn request vì lỗi này.
  }

  const recommended = session?.user?.id
    ? await recommendForUser(session.user.id, PAGE_SIZE, excludeIds)
    : await fetchPopular(PAGE_SIZE, excludeIds);

  let finalSongs = recommended;
  let looped = false;

  if (finalSongs.length === 0) {
    // Catalog đã hết bài "mới" để gợi ý — thường gặp khi catalog nhỏ
    // (vài chục bài) và người dùng đã lướt qua gần hết. Thay vì báo
    // hết và dừng cứng, xoay vòng lại: bỏ HẲN mọi điều kiện loại trừ
    // (kể cả lịch sử đã nghe), lấy random lại từ toàn bộ catalog —
    // giống chế độ "shuffle repeat" của Spotify, feed vẫn lướt tiếp
    // được thay vì hiện thông báo trống.
    looped = true;
    // take lớn (500) để chắc chắn quét hết catalog thực tế dù nó có
    // bao nhiêu bài, rồi mới xáo và cắt đúng PAGE_SIZE — không truyền
    // excludeIds nữa nên không còn bị chặn bởi bất cứ bài nào.
    const wholeCatalog = await fetchPopular(500);
    finalSongs = shuffle(wholeCatalog).slice(0, PAGE_SIZE);
  }

  const songs = finalSongs.map(({ _count, ...song }) =>
    mapSongMedia({ ...song, favoritesCount: _count.favorites })
  );

  // hasMore chỉ false khi catalog THỰC SỰ trống (0 bài trong toàn hệ
  // thống) — mọi trường hợp còn lại đều true nhờ cơ chế xoay vòng ở
  // trên, nên client sẽ không bao giờ tự dừng nạp thêm.
  return NextResponse.json({ songs, hasMore: songs.length > 0, looped });
}
