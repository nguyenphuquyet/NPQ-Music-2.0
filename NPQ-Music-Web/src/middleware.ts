import { NextRequest, NextResponse } from "next/server";

/**
 * CORS cho toàn bộ /api/*, phục vụ app Flutter web (chạy ở origin khác,
 * ví dụ http://localhost:5000 khi dev) gọi vào backend Next.js này.
 *
 * QUAN TRỌNG: vì cookie session/csrf đã đổi sang `sameSite: "none"`
 * (xem lib/auth.ts) để trình duyệt chịu gửi cookie cross-site, thì ở
 * đây BẮT BUỘC phải:
 *   - Access-Control-Allow-Origin: đúng 1 origin cụ thể (echo lại origin
 *     của request, sau khi đã kiểm tra nó nằm trong whitelist) — không
 *     bao giờ được set "*", vì "*" không hợp lệ khi
 *     Access-Control-Allow-Credentials: true, và trình duyệt sẽ chặn.
 *   - Access-Control-Allow-Credentials: true — nếu thiếu, trình duyệt
 *     sẽ không cho JS đọc response dù server có set cookie.
 *
 * Cấu hình danh sách origin được phép qua biến môi trường
 * CORS_ALLOWED_ORIGINS (phân tách bởi dấu phẩy), ví dụ trong .env:
 *   CORS_ALLOWED_ORIGINS=http://localhost:5000,http://localhost:3001
 *
 * Khi build Flutter thành APK/app thật (không phải web), request sẽ
 * không có "Origin" header nên đoạn check này tự động bỏ qua (không
 * ảnh hưởng gì tới mobile/desktop).
 */

const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS ??
  (process.env.NODE_ENV === "development" ? "http://localhost:5000" : ""))
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

function buildCorsHeaders(origin: string | null): Headers {
  const headers = new Headers();
  if (origin && allowedOrigins.includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  }
  headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Accept, Authorization"
  );
  return headers;
}

export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin");
  const corsHeaders = buildCorsHeaders(origin);

  // Preflight: trình duyệt tự gửi OPTIONS trước request thật (GET/POST/
  // PATCH/DELETE có withCredentials) để hỏi server có đồng ý không.
  if (req.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: corsHeaders });
  }

  const res = NextResponse.next();
  corsHeaders.forEach((value, key) => res.headers.set(key, value));
  return res;
}

export const config = {
  // /media/* phục vụ ảnh bìa, avatar, file audio — Flutter web tải qua
  // XHR/fetch (không phải thẻ <img> thường) nên vẫn bị áp luật CORS
  // như API bình thường, phải liệt kê chung ở đây.
  matcher: ["/api/:path*", "/media/:path*"],
};
