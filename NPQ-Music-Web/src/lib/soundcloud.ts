import soundcloudCore from "soundcloud-core";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { prisma } from "./prisma";

// soundcloud-core là package CommonJS (`export =` namespace), nên lấy
// class qua default import + destructure để vừa đúng kiểu, vừa chạy
// được khi Next bundle.
const { SoundCloudClient } = soundcloudCore as unknown as {
  SoundCloudClient: new (options?: { userAgent?: string; clientId?: string }) => {
    search(options: {
      query: string;
      limit?: number;
    }): Promise<SoundCloudSearchTrack[]>;
    getMetaData(options: { url: string }): Promise<SoundCloudMeta>;
    getClientId?(options?: unknown): Promise<string>;
  };
};

export type SoundCloudSearchTrack = {
  id: number;
  title: string;
  permalinkUrl: string;
  duration: number; // milliseconds
  genre?: string;
  artworkUrl?: string;
  artist?: { username?: string };
};

type SoundCloudMeta = {
  id: number;
  title: string;
  duration?: number;
  genre?: string | null;
  artworkUrl?: string | null;
  streamUrl: string;
  artist?: { username?: string } | null;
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

// Giữ 1 client dùng lại toàn process: client_id được cache bên trong
// package, tạo mới liên tục sẽ phải đi lấy client_id lại từ đầu.
const globalForSoundCloud = globalThis as unknown as {
  __npqSoundCloudClient?: InstanceType<typeof SoundCloudClient>;
};

function getClient(): InstanceType<typeof SoundCloudClient> {
  if (!globalForSoundCloud.__npqSoundCloudClient) {
    globalForSoundCloud.__npqSoundCloudClient = new SoundCloudClient();
  }
  return globalForSoundCloud.__npqSoundCloudClient;
}

// client_id có thể hết hạn/ bị SoundCloud thu hồi giữa chừng. Khi gặp
// lỗi, tạo client mới (buộc lấy client_id mới) và thử lại đúng 1 lần.
async function withFreshClient<T>(
  fn: (client: InstanceType<typeof SoundCloudClient>) => Promise<T>
): Promise<T> {
  try {
    return await fn(getClient());
  } catch (err) {
    globalForSoundCloud.__npqSoundCloudClient = new SoundCloudClient();
    return fn(getClient());
  }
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
        name: "SoundCloud",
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
    artist: (track.artist?.username || "SoundCloud").trim(),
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
  const tracks = await withFreshClient((client) =>
    client.search({ query: clean, limit: Math.max(1, Math.min(limit, 50)) })
  );
  return Array.isArray(tracks) ? tracks : [];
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

// Thêm 1 bài từ link SoundCloud (admin dán link). Trả về Song đã lưu.
export async function importSoundCloudTrackByUrl(
  url: string,
  genre?: string | null
) {
  const clean = url.trim();
  if (!/^https?:\/\/(www\.)?soundcloud\.com\//i.test(clean)) {
    throw new Error("Link phải là link SoundCloud (soundcloud.com/...).");
  }

  const meta = await withFreshClient((client) =>
    client.getMetaData({ url: clean })
  );

  if (!meta?.id) throw new Error("Không đọc được thông tin bài hát từ SoundCloud.");

  const track: SoundCloudSearchTrack = {
    id: meta.id,
    title: meta.title || "Không có tiêu đề",
    permalinkUrl: clean,
    duration: meta.duration ?? 0,
    genre: meta.genre ?? undefined,
    artworkUrl: meta.artworkUrl ?? undefined,
    artist: { username: meta.artist?.username },
  };

  return saveTrack(track, genre);
}

// Resolve link phát mới nhất (HLS/CDN có kèm token, sẽ hết hạn) cho 1
// bài đã lưu. permalink nằm trong Song.audioUrl.
export async function resolveSoundCloudStreamUrl(permalink: string) {
  const meta = await withFreshClient((client) =>
    client.getMetaData({ url: permalink })
  );
  if (!meta?.streamUrl) {
    throw new Error("SoundCloud không trả về link phát cho bài này.");
  }
  return meta.streamUrl;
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
