# NPQ MUSIC — Web Nhạc bằng Next.js (App Router) + MySQL

Một trang web nghe nhạc kiểu nhaccuatui.com, dựng bằng Next.js 14 (App Router,
SPA — không load lại trang), Tailwind CSS, font Be Vietnam Pro, icon
`lucide-react`, xác thực bằng NextAuth, dữ liệu lưu MySQL qua Prisma. Toàn bộ
nguồn nhạc lấy từ **SoundCloud** (qua `soundcloud-core`) — không còn tải file
nhạc lên máy chủ.

## Tính năng

- **Giao diện**: sáng/tối (mặc định sáng), sidebar đầy đủ chức năng có thể
  thu gọn, header với thanh tìm kiếm, tabbar dưới cùng khi xem trên điện thoại.
- **Chuyển trang mượt**: mỗi lần đổi route sẽ có vòng xoay loading phủ lớp mờ
  nhẹ lên nội dung cũ (vẫn nhìn thấy nội dung phía sau), không load lại trang
  (Next.js App Router = SPA thực sự).
- **Trình phát nhạc** cố định ở cuối màn hình: play/pause, next/prev, shuffle,
  repeat (off/all/one), seek, volume, yêu thích bài hát. Bài SoundCloud được
  phát qua HLS (`hls.js` ở trình duyệt không hỗ trợ HLS gốc).
- **Đăng nhập / Đăng ký** bằng email + mật khẩu (NextAuth Credentials +
  bcrypt).
- **Tìm kiếm & khám phá**: tìm trực tiếp trên SoundCloud; kết quả được lưu vào
  DB để dùng tiếp cho yêu thích / lịch sử / playlist.
- **Thư viện**: Bài hát yêu thích / Nghe gần đây / Playlist.
- **Trang cá nhân**: thông tin người dùng, tổng lượt nghe.
- **Backend đầy đủ**: API routes cho auth, songs (tìm kiếm/import + chi tiết),
  stream (resolve link SoundCloud), favorites, playlists — dữ liệu lưu MySQL
  qua Prisma ORM.
- **Quản trị**: thêm bài hát bằng link SoundCloud, sửa metadata, xoá bài.

## Cấu trúc thư mục chính

```
src/
  app/
    (main)/            # layout có Sidebar + Header + Player + TabBar
      page.tsx          # Khám Phá (trang chủ)
      for-you/          # Dành Cho Bạn
      library/          # Thư viện (yêu thích / lịch sử / playlist)
      search/           # Tìm kiếm
      profile/          # Của Tôi
      layout.tsx
    login/               # Trang đăng nhập (không có sidebar)
    register/            # Trang đăng ký
    api/
      auth/[...nextauth] # NextAuth
      auth/register      # API đăng ký
      songs              # GET tìm kiếm/import SoundCloud + danh mục
      songs/[id]         # GET chi tiết / PATCH tăng lượt nghe
      stream/[id]        # Resolve link stream SoundCloud -> 302 CDN
      favorites          # GET / POST toggle yêu thích
      playlists          # GET / POST playlist
  components/            # Sidebar, Header, Player, MobileTabBar, SongCard, ...
  lib/                   # prisma client, next-auth options, soundcloud, media
  store/                 # zustand store (player, ui)
prisma/
  schema.prisma          # User, Song, Playlist, PlaylistSong, Favorite, History
storage/uploads/         # (chỉ còn dùng cho ảnh đại diện, không lưu nhạc)
```

## Cài đặt & chạy dự án

### 1. Yêu cầu

- Node.js >= 18
- MySQL server đang chạy (local hoặc remote — ví dụ MySQL 8, MariaDB, hoặc
  dịch vụ như PlanetScale/Railway)

### 2. Cài dependencies

```bash
npm install  hoặc   npm install next@14.2.35
```
Hoặc 

```bash
npm install next@14.2.35
```
### 3. Cấu hình biến môi trường

Sao chép file mẫu và điền thông tin kết nối MySQL của bạn:

```bash
cp .env.example .env
```

Sửa file `.env`:

```
DATABASE_URL="mysql://user:password@localhost:3306/nct_clone"
NEXTAUTH_SECRET="chuỗi-bí-mật-ngẫu-nhiên-của-bạn"
NEXTAUTH_URL="http://localhost:3000"
SITE_URL="http://localhost:3000"
```

> `SITE_URL` là bắt buộc: `src/app/layout.tsx` dùng nó để tạo `metadataBase`
> (canonical/OG). Thiếu biến này thì `npm run build` sẽ lỗi `Invalid URL`.

> Tạo `NEXTAUTH_SECRET` nhanh bằng lệnh: `openssl rand -base64 32`

### 4. Tạo database schema

Đảm bảo database `nct_clone` (hoặc tên bạn đặt trong `DATABASE_URL`) đã tồn
tại trong MySQL, sau đó chạy:

```bash
npx prisma db push
```
Lệnh đầy đủ hơn (có thể dùng)
```bash
npx prisma db push
npx prisma generate
```

Nếu deploy lên server thật, nhớ trên server production cũng cần chạy:

```bash
npx prisma migrate deploy   # áp migration lên DB production
```

Lệnh này sẽ tự tạo toàn bộ bảng (User, Song, Playlist, Favorite, History...)
dựa theo `prisma/schema.prisma`.

(Tuỳ chọn) Xem dữ liệu bằng giao diện Prisma Studio:

```bash
npx prisma studio
```

(Tuỳ chọn) Tạo nhanh 1 tài khoản demo + nạp sẵn vài chục bài hát từ
SoundCloud (theo các truy vấn gợi ý, chạy lại nhiều lần vẫn an toàn) để test
giao diện ngay:

```bash
npm run db:seed
```


```bash
role trong user để là ADMIN là có quyền quản trị đường dẫn là /admin
```


Sau khi seed, đăng nhập bằng: `demo@nctclone.vn` / mật khẩu `123456`.

### 5. Chạy dự án

```bash
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

### 6. Build production

```bash
npm run build
npm run start
```

## Ghi chú quan trọng

- **Nguồn nhạc**: mọi bài hát lấy từ SoundCloud qua package
  `soundcloud-core`. DB chỉ lưu metadata + permalink SoundCloud (trường
  `audioUrl`), không lưu file nhạc. Khi phát, `/api/stream/[id]` resolve link
  stream mới (thường là HLS) rồi redirect sang CDN SoundCloud.
- **Lưu file**: chỉ ảnh đại diện người dùng được ghi vào `storage/uploads/`.
  Khi deploy lên nền tảng serverless (Vercel...), ổ đĩa không bền vững lâu dài
  — nên thay bằng dịch vụ lưu trữ đối tượng như Amazon S3, Cloudinary, hoặc
  Supabase Storage (chỉ cần sửa `saveUploadedFile` trong `src/lib/media.ts`).
- **Bảo mật**: đổi `NEXTAUTH_SECRET` thành chuỗi ngẫu nhiên riêng trước khi
  deploy thật; không commit file `.env`.
- **Giới hạn dung lượng**: `bodySizeLimit: "50mb"` trong `next.config.mjs`
  hiện chỉ ảnh hưởng tới request tải ảnh đại diện/server action.
- Toàn bộ giao diện responsive, hỗ trợ điện thoại (tabbar dưới cùng) và máy
  tính (sidebar + player ngang).





Chạy Next.js bằng PM2 trên VPS

Nếu npm start đang chạy thì nhấn:

Ctrl + C

1. Cài PM2
```bash
sudo npm install -g pm2
```
2. Chạy Next.js bằng PM2
```bash
cd ~/npqmusic
pm2 start npm --name npqmusic -- start
```
3. Kiểm tra trạng thái
```bash
pm2 status
```

Nếu thấy:
```
npqmusic    online
```

thì OK.

4. Lưu PM2 để VPS reboot vẫn tự chạy
```bash
pm2 save
```

Sau đó:
```bash
pm2 startup
```

Lệnh pm2 startup sẽ in ra một lệnh sudo ....

Copy chính xác lệnh mà PM2 đưa ra, chạy lệnh đó.

Sau đó chạy:
```bash
pm2 save
```
5. Xem log
```bash
pm2 logs npqmusic
```
6. Sau này sửa code/build lại

Build project:
```bash
npm run build
```

Nếu build thành công thì restart PM2:
```bash
pm2 restart npqmusic
```
Quan trọng

Nếu bạn đã xóa src như lúc trước thì chỉ thực hiện restart sau khi build thành công.

Nếu app đang chạy bình thường thì PM2 sẽ giữ app chạy kể cả khi bạn thoát SSH:

SSH
 ↓
disconnect
 ↓
PM2
 ↓
Next.js :3000
 ↓
Nginx Proxy Manager
 ↓
Domain




Config Nginx Proxy Manager fix upload

```bash
proxy_request_buffering off;
proxy_buffering off;
client_max_body_size 120m;
proxy_read_timeout 300s;
proxy_send_timeout 300s;
```












Nếu muốn dừng app nhưng giữ PM2, dùng:

pm2 stop npqmusic

Kiểm tra:

pm2 status

Nếu muốn xóa luôn app khỏi PM2:

pm2 delete npqmusic

Nếu chỉ muốn dừng tạm thời thì dùng pm2 stop npqmusic.

chạy bằng pm2 xem ram kiểu gì

Có mấy cách.

Xem RAM của từng app PM2:

pm2 status

Cột mem chính là RAM. Ví dụ:

npqmusic   online   63.5mb

Xem chi tiết realtime:

pm2 monit

Nó sẽ hiện CPU + RAM và tự cập nhật.

Hoặc xem riêng process:

pm2 show npqmusic

Nếu muốn xem RAM chính xác từ Linux:

ps -o pid,%mem,rss,cmd -p $(pm2 pid npqmusic)

Trong đó rss là RAM thực tế, đơn vị KB.

Với VPS của mày, pm2 monit là tiện nhất để theo dõi Next.js đang ăn bao nhiêu RAM.