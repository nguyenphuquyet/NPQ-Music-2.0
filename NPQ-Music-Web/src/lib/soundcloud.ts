import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { prisma } from "./prisma";

export type SoundCloudSearchTrack = {
  id: number;
  title: string;
  permalinkUrl: string;
  duration: number; // milliseconds
  genre?: string;
  artworkUrl?: string;
  artist?: { username?: string };
};

// Mọi bài hát lấy từ SoundCloud đều có id dạng `sc_<soundcloudId>`.
// Tiền tố này được dùng để:
//   - nhận biết bài nào cần phát qua /api/stream/<id> (xem lib/media.ts)
//   - tra ngược id số của SoundCloud khi cần resolve link stream
export const SOUNDCLOUD_ID_PREFIX = "sc_";
const SOUNDCLOUD_UPLOADER_ID = "soundcloud";
const SOUNDCLOUD_UPLOADER_EMAIL = "soundcloud@npq.local";

export function soundCloudSongId(id: number | string): string {
  return `${SOUNDCLOUD_ID_PREFIX}${id}`;
}

export function isSoundCloudSongId(id: string | null | undefined): boolean {
  return typeof id === "string" && id.startsWith(SOUNDCLOUD_ID_PREFIX);
}

export function soundCloudTrackId(songId: string): number | null {
  if (!isSoundCloudSongId(songId)) return null;
  const raw = songId.slice(SOUNDCLOUD_ID_PREFIX.length);
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

// ---------------------------------------------------------------------------
// Quản lý client_id của SoundCloud
//
// client_id mà SoundCloud cấp có thể bị thu hồi/đổi bất kỳ lúc nào (thường
// sau vài giờ tới vài tuần), và mọi request (tìm kiếm, resolve link phát)
// đều dùng nó. Vì vậy:
//   - cache lại client_id + thời hạn để không phải mở soundcloud.com cho
//     từng request,
//   - nhiều request cùng lúc chỉ tạo 1 client_id (dùng chung promise),
//   - request nào lỗi 401/403/429/5xx/mạng -> tự xoá cache, tạo client_id
//     mới rồi thử lại (tối đa 3 lần) để người dùng đang nghe không bị đứt.
// ---------------------------------------------------------------------------

const globalForSoundCloud = globalThis as unknown as {
  __npqSoundCloudClientId?: string;
  __npqSoundCloudClientIdExpiresAt?: number;
  __npqSoundCloudClientIdPromise?: Promise<string> | null;
  __npqSoundCloudResetCount?: number;
};

// Tự làm mới trước khi SoundCloud kịp thu hồi (id thường sống vài giờ).
const CLIENT_ID_TTL_MS = 6 * 60 * 60 * 1000;

const SC_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/// Mọi request tới SoundCloud BẮT BUỘC `cache: "no-store"`.
///
/// Next.js cache fetch theo header Cache-Control của SoundCloud; link phát
/// (kèm token ~2 giờ) mà bị dùng lại sau khi hết hạn thì CDN trả 403, trình
/// phát báo lỗi và cứ "đang kết nối lại". Vì vậy không bao giờ để Next cache
/// phản hồi của SoundCloud, kể cả khi gọi gián tiếp qua thư viện.
async function scFetch(
  url: string,
  init: { headers?: Record<string, string> } = {}
) {
  const res = await fetch(url, {
    cache: "no-store",
    headers: { "User-Agent": SC_UA, ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`SoundCloud lỗi: HTTP ${res.status}`);
  return res;
}

async function scJson<T>(url: string): Promise<T> {
  const res = await scFetch(url, { headers: { Accept: "application/json" } });
  return (await res.json()) as T;
}

/// Lấy client_id mới từ soundcloud.com: tải HTML, lấy các bundle JS rồi
/// grep `client_id:"..."` trong bundle mới nhất.
async function fetchFreshClientId(): Promise<string> {
  const html = await (
    await scFetch("https://soundcloud.com", { headers: { Accept: "text/html" } })
  ).text();

  const scripts = Array.from(html.matchAll(/<script[^>]+src="([^"]+)"/gi))
    .map((match) => match[1])
    .filter((src) => src.includes("sndcdn.com/assets/"));

  for (const src of scripts.reverse()) {
    try {
      const js = await (await scFetch(src)).text();
      const match = js.match(/client_id[:=]\s*["']([a-zA-Z0-9]{32})["']/);
      if (match?.[1]) return match[1];
    } catch {
      // bundle lỗi/đổi tên -> thử bundle kế tiếp
    }
  }

  throw new Error("Không lấy được client_id từ SoundCloud");
}

/// Lấy client_id đang cache; hết hạn/forceFresh thì tạo lại (gộp các lần
/// gọi song song vào cùng 1 promise để không spam soundcloud.com).
async function getClientId(forceFresh = false): Promise<string> {
  const cached = globalForSoundCloud.__npqSoundCloudClientId;
  const expiresAt = globalForSoundCloud.__npqSoundCloudClientIdExpiresAt ?? 0;
  if (!forceFresh && cached && Date.now() < expiresAt) return cached;

  if (!globalForSoundCloud.__npqSoundCloudClientIdPromise) {
    globalForSoundCloud.__npqSoundCloudClientIdPromise = fetchFreshClientId()
      .then((id) => {
        globalForSoundCloud.__npqSoundCloudClientId = id;
        globalForSoundCloud.__npqSoundCloudClientIdExpiresAt =
          Date.now() + CLIENT_ID_TTL_MS;
        return id;
      })
      .finally(() => {
        globalForSoundCloud.__npqSoundCloudClientIdPromise = null;
      });
  }

  return globalForSoundCloud.__npqSoundCloudClientIdPromise;
}

/// Xoá client_id đang cache -> lần gọi kế tiếp buộc tạo lại. Dùng khi
/// SoundCloud trả lỗi xác thực (401/403) hoặc link phát không còn hợp lệ.
export function resetSoundCloudClient(reason = "không rõ") {
  globalForSoundCloud.__npqSoundCloudClientId = undefined;
  globalForSoundCloud.__npqSoundCloudClientIdExpiresAt = 0;
  globalForSoundCloud.__npqSoundCloudClientIdPromise = null;
  globalForSoundCloud.__npqSoundCloudResetCount =
    (globalForSoundCloud.__npqSoundCloudResetCount ?? 0) + 1;
  console.warn(`[soundcloud] Tạo lại client_id (${reason})`);
}

/// Lỗi có khả năng do client_id hết hạn/quá tải/mạng -> đáng thử lại với
/// client_id mới. Lỗi 404 (bài bị xoá) hay "không có link phát" thì không.
function isRetryableSoundCloudError(err: unknown): boolean {
  const message = String((err as any)?.message ?? err ?? "");
  if (/Status:\s*(401|403|408|429|5\d\d)\b/i.test(message)) return true;
  if (/\bHTTP\s*(401|403|408|429|5\d\d)\b/i.test(message)) return true;
  return /client_?id|Cannot fetch clientID|unauthori[sz]ed|forbidden|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|fetch failed|socket hang up|network|aborted/i.test(
    message
  );
}

/// Chạy [fn]; nếu lỗi thì xoá client_id, tạo lại rồi thử tiếp. Lỗi rõ ràng
/// không liên quan client_id (404, bài không có stream) chỉ thử lại 1 lần;
/// lỗi xác thực/mạng thử tối đa 3 lần.
async function withFreshClient<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const retryable = isRetryableSoundCloudError(err);
      if (attempt >= 1 && !retryable) break;

      const message = String((err as any)?.message ?? err ?? "");
      resetSoundCloudClient(`lỗi: ${message.slice(0, 120)}`);

      if (attempt < 2) await sleep(150 * (attempt + 1));
    }
  }

  throw lastError;
}

async function ensureSoundCloudUploader() {
  const existing = await prisma.user.findUnique({
    where: { id: SOUNDCLOUD_UPLOADER_ID },
    select: { id: true },
  });
  if (existing) return existing;

  // Tài khoản hệ thống để thoả quan hệ Song.uploaderId (bắt buộc).
  // Password là hash ngẫu nhiên nên không ai đăng nhập được vào tài
  // khoản này qua form credentials.
  const password = await bcrypt.hash(randomUUID(), 10);
  try {
    return await prisma.user.create({
      data: {
        id: SOUNDCLOUD_UPLOADER_ID,
        name: "NPQ Music",
        email: SOUNDCLOUD_UPLOADER_EMAIL,
        password,
        role: "SYSTEM",
      },
      select: { id: true },
    });
  } catch {
    // Có thể đã được tạo song song ở request khác (unique email/id).
    return prisma.user.findFirstOrThrow({
      where: {
        OR: [{ id: SOUNDCLOUD_UPLOADER_ID }, { email: SOUNDCLOUD_UPLOADER_EMAIL }],
      },
      select: { id: true },
    });
  }
}

function normalizeTrack(track: SoundCloudSearchTrack, genre?: string | null) {
  return {
    id: soundCloudSongId(track.id),
    title: (track.title || "Không có tiêu đề").trim(),
    artist: (track.artist?.username || "Không rõ ca sĩ").trim(),
    // Với bài SoundCloud: audioUrl lưu permalink gốc. Link phát thật
    // (HLS/CDN, có hạn) được resolve lại mỗi lần phát ở /api/stream.
    audioUrl: track.permalinkUrl,
    coverUrl: track.artworkUrl || null,
    duration: track.duration ? Math.round(track.duration / 1000) : 0,
    genre: genre?.trim() || track.genre?.trim() || null,
  };
}

// Tạo bản ghi Song nếu chưa có. Không update đè bài đã tồn tại để giữ
// nguyên các chỉnh sửa tay của admin (genre, lyrics, cover...).
async function saveTrack(track: SoundCloudSearchTrack, genre?: string | null) {
  if (!track?.id || !track.permalinkUrl) return null;

  const data = normalizeTrack(track, genre);
  const existing = await prisma.song.findUnique({ where: { id: data.id } });
  if (existing) return existing;

  const uploader = await ensureSoundCloudUploader();
  try {
    return await prisma.song.create({
      data: { ...data, uploaderId: uploader.id },
    });
  } catch {
    // Đua nhau tạo cùng lúc -> bản ghi đã tồn tại.
    return prisma.song.findUnique({ where: { id: data.id } });
  }
}

export async function searchSoundCloud(
  query: string,
  limit = 20
): Promise<SoundCloudSearchTrack[]> {
  const clean = query.trim();
  if (!clean) return [];
  return searchSoundCloudPage(clean, {
    limit: Math.max(1, Math.min(limit, 50)),
    offset: 0,
  });
}

// Gọi thẳng api-v2 (thay vì package) để kiểm soát offset + luôn no-store.
const SC_SEARCH_URL = "https://api-v2.soundcloud.com/search/tracks";

type SoundCloudRawTrack = {
  id?: number;
  title?: string;
  permalink_url?: string;
  duration?: number;
  genre?: string | null;
  artwork_url?: string | null;
  user?: { username?: string; avatar_url?: string | null };
};

// Map 1 track thô từ api-v2 sang shape dùng chung với client.search, để
// normalizeTrack/saveTrack xử lý y hệt nhau bất kể nguồn nào.
function mapRawTrack(track: SoundCloudRawTrack): SoundCloudSearchTrack | null {
  if (!track?.id || !track.permalink_url) return null;
  return {
    id: track.id,
    title: track.title || "Không có tiêu đề",
    permalinkUrl: track.permalink_url,
    duration: track.duration ?? 0,
    genre: track.genre ?? undefined,
    artworkUrl: track.artwork_url
      ? track.artwork_url.replace("-large.jpg", "-t500x500.jpg")
      : track.user?.avatar_url?.replace("-large.jpg", "-t500x500.jpg") || undefined,
    artist: { username: track.user?.username },
  };
}

/// Tìm trên index của SoundCloud có phân trang (offset/limit). Dùng cho
/// phần "Đề Xuất" ở trang chủ: mỗi lần cuộn xuống lấy thêm 1 trang.
export async function searchSoundCloudPage(
  query: string,
  { limit = 24, offset = 0 }: { limit?: number; offset?: number } = {}
): Promise<SoundCloudSearchTrack[]> {
  const clean = query.trim();
  if (!clean) return [];

  const safeLimit = Math.max(1, Math.min(limit, 50));
  const safeOffset = Math.max(0, offset);

  return withFreshClient(async () => {
    // Lấy id từ cache chung (sau khi reset sẽ tự tạo id mới) để mọi đường
    // gọi đều dùng chung một client_id.
    const clientId = await getClientId();
    const url =
      `${SC_SEARCH_URL}?q=${encodeURIComponent(clean)}` +
      `&client_id=${encodeURIComponent(clientId)}` +
      `&limit=${safeLimit}&offset=${safeOffset}`;

    const data = await scJson<{ collection?: SoundCloudRawTrack[] }>(url);
    const collection = Array.isArray(data?.collection) ? data.collection : [];
    return collection
      .map(mapRawTrack)
      .filter((track): track is SoundCloudSearchTrack => Boolean(track));
  });
}

export type ImportOptions = {
  query: string;
  limit?: number;
  /** Gán cứng genre (dùng cho trang thể loại để bài hiện đúng chỗ). */
  genre?: string | null;
};

// Tìm trên SoundCloud rồi lưu vào DB, trả về danh sách Song đã có
// (kèm thứ tự như kết quả tìm kiếm).
export async function importSoundCloudTracks({
  query,
  limit = 20,
  genre,
}: ImportOptions) {
  const tracks = await searchSoundCloud(query, limit);
  const songs = await Promise.all(
    tracks.map((track) => saveTrack(track, genre).catch(() => null))
  );
  return songs.filter((song): song is NonNullable<typeof song> => Boolean(song));
}

/// Như importSoundCloudTracks nhưng phân trang theo index tìm kiếm của
/// SoundCloud (offset), trả kèm cờ còn trang sau hay không.
export async function importSoundCloudPage({
  query,
  limit = 24,
  offset = 0,
  genre,
}: ImportOptions & { offset?: number }) {
  const pageSize = Math.max(1, Math.min(limit, 49));
  // Lấy dư 1 bài để biết còn trang sau hay không, giống cách phân trang
  // bằng DB (skip/take+1).
  const tracks = await searchSoundCloudPage(query, {
    limit: pageSize + 1,
    offset,
  });

  const hasMore = tracks.length > pageSize;
  const pageTracks = tracks.slice(0, pageSize);
  const songs = await Promise.all(
    pageTracks.map((track) => saveTrack(track, genre).catch(() => null))
  );

  return {
    songs: songs.filter((song): song is NonNullable<typeof song> => Boolean(song)),
    hasMore,
  };
}

// ---- Resolve thông tin bài + link phát (không qua package) ----
// Gọi trực tiếp api-v2 với `cache: "no-store"` để không bao giờ nhận lại
// link phát đã hết hạn từ cache của Next (nguyên nhân lỗi 403/CDN và việc
// trình phát cứ "đang kết nối lại").

type SoundCloudTranscoding = {
  url?: string;
  preset?: string;
  format?: { protocol?: string; mime_type?: string };
};

type SoundCloudRawTrackFull = SoundCloudRawTrack & {
  kind?: string;
  media?: { transcodings?: SoundCloudTranscoding[] };
  track_authorization?: string;
};

async function resolveRawTrack(
  permalink: string
): Promise<SoundCloudRawTrackFull> {
  const clientId = await getClientId();
  const url =
    `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(permalink)}` +
    `&client_id=${encodeURIComponent(clientId)}`;

  let track = await scJson<SoundCloudRawTrackFull>(url);
  if (!track || track.kind !== "track") {
    throw new Error("Link không trỏ tới một bài hát.");
  }

  // Một số bài resolve về thiếu media/track_authorization -> lấy bản đầy đủ.
  if (!track.media || !track.track_authorization) {
    track = await scJson<SoundCloudRawTrackFull>(
      `https://api-v2.soundcloud.com/tracks/${track.id}` +
        `?client_id=${encodeURIComponent(clientId)}`
    );
  }

  return track;
}

async function resolveStreamUrl(raw: SoundCloudRawTrackFull): Promise<string> {
  const transcodings = raw.media?.transcodings ?? [];
  const transcoding =
    transcodings.find(
      (t) => t.format?.protocol === "hls" && String(t.preset).includes("aac")
    ) ??
    transcodings.find(
      (t) =>
        t.format?.protocol === "progressive" &&
        String(t.format?.mime_type).includes("audio/mpeg")
    ) ??
    transcodings.find((t) => !String(t.preset).includes("opus"));

  if (!transcoding?.url) throw new Error("Bài này không có link phát.");

  const clientId = await getClientId();
  const mediaUrl =
    `${transcoding.url}?client_id=${encodeURIComponent(clientId)}` +
    (raw.track_authorization
      ? `&track_authorization=${encodeURIComponent(raw.track_authorization)}`
      : "");

  const media = await scJson<{ url?: string }>(mediaUrl);
  if (!media?.url) {
    throw new Error("Không lấy được link phát cho bài này.");
  }
  return media.url;
}

// Thêm 1 bài từ link SoundCloud (admin dán link). Trả về Song đã lưu.
export async function importSoundCloudTrackByUrl(
  url: string,
  genre?: string | null
) {
  const clean = url.trim();
  if (!/^https?:\/\/(www\.)?soundcloud\.com\//i.test(clean)) {
    throw new Error("Link bài hát chưa đúng định dạng (soundcloud.com/...).");
  }

  const track = await withFreshClient(async () => {
    const raw = await resolveRawTrack(clean);
    // Bắt buộc có link phát ngay lúc thêm để không lưu bài chết.
    await resolveStreamUrl(raw);

    const mapped = mapRawTrack({ ...raw, permalink_url: raw.permalink_url || clean });
    if (!mapped) {
      throw new Error("Không đọc được thông tin bài hát từ link này.");
    }
    return { ...mapped, permalinkUrl: clean };
  });

  return saveTrack(track, genre);
}

// Resolve link phát mới nhất (HLS/CDN có kèm token, sẽ hết hạn) cho 1
// bài đã lưu. permalink nằm trong Song.audioUrl.
export async function resolveSoundCloudStreamUrl(permalink: string) {
  return withFreshClient(async () => resolveStreamUrl(await resolveRawTrack(permalink)));
}

// Khi CSDL chưa có bài SoundCloud nào (lần chạy đầu), tự nạp một danh
// sách gợi ý để trang chủ không trống. Chỉ chạy 1 lần cho tới khi đủ
// số bài tối thiểu — sau đó mọi thứ lấy từ DB, không gọi mạng nữa.
const CATALOG_MIN = 30;
const CURATED_QUERIES = [
  "Sơn Tùng M-TP",
  "nhạc trẻ việt nam",
  "rap việt",
  "lofi chill",
  "nhạc remix",
  "ballad việt",
  "US-UK pop",
  "K-Pop",
];

// Thể loại đã thử nạp trong process này — tránh gọi SoundCloud lại mỗi
// lần mở trang thể loại (nhất là khi kết quả trùng bài đã có, count
// không tăng).
const genreImports = new Set<string>();

export async function ensureGenreCatalog(genre: string, min = 12) {
  const clean = genre.trim();
  if (!clean || genreImports.has(clean)) return;

  const count = await prisma.song.count({ where: { genre: clean } });
  if (count >= min) return;

  genreImports.add(clean);
  await importSoundCloudTracks({ query: clean, limit: 24, genre: clean }).catch(
    () => []
  );
}

const globalForCatalog = globalThis as unknown as {
  __npqCatalogPromise?: Promise<void>;
};

export async function ensureSoundCloudCatalog(): Promise<void> {
  if (globalForCatalog.__npqCatalogPromise) {
    return globalForCatalog.__npqCatalogPromise;
  }

  const scCount = await prisma.song.count({
    where: { id: { startsWith: SOUNDCLOUD_ID_PREFIX } },
  });
  if (scCount >= CATALOG_MIN) return;

  globalForCatalog.__npqCatalogPromise = (async () => {
    try {
      // Chạy theo lô 3 truy vấn song song: nhanh hơn tuần tự nhưng vẫn
      // tránh bắn 8 request cùng lúc lên SoundCloud (dễ bị 429).
      for (let i = 0; i < CURATED_QUERIES.length; i += 3) {
        await Promise.allSettled(
          CURATED_QUERIES.slice(i, i + 3).map((query) =>
            importSoundCloudTracks({ query, limit: 8 }).catch(() => [])
          )
        );
      }
    } finally {
      globalForCatalog.__npqCatalogPromise = undefined;
    }
  })();

  return globalForCatalog.__npqCatalogPromise;
}
