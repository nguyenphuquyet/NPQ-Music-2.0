import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  // Production keeps cross-site HTTPS cookies for trusted Flutter Web origins.
  // Local development uses same-site cookies so localhost HTTP login works.
  cookies: {
    sessionToken: {
      name: process.env.NODE_ENV === "production" ? "__Secure-next-auth.session-token" : "next-auth.session-token",
      options: { httpOnly: true, sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", secure: process.env.NODE_ENV === "production", path: "/" },
    },
    csrfToken: {
      name: process.env.NODE_ENV === "production" ? "__Host-next-auth.csrf-token" : "next-auth.csrf-token",
      options: { httpOnly: true, sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", secure: process.env.NODE_ENV === "production", path: "/" },
    },
    callbackUrl: {
      name: process.env.NODE_ENV === "production" ? "__Secure-next-auth.callback-url" : "next-auth.callback-url",
      options: { sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", secure: process.env.NODE_ENV === "production", path: "/" },
    },
  },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        });
        if (!user) return null;

        const valid = await bcrypt.compare(credentials.password, user.password);
        if (!valid) return null;

        // Chỉ trả về id — name/email/avatarUrl không đưa vào JWT/session nữa,
        // mọi nơi cần các field này phải tự query DB (vd qua /api/me) để luôn
        // lấy dữ liệu mới nhất thay vì tin vào token có thể đã cũ.
        return { id: user.id } as any;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = (user as any).id;
      }
      // Phòng trường hợp NextAuth tự chèn name/email/picture vào token
      // từ provider mặc định — dọn sạch để token chỉ còn id.
      delete (token as any).name;
      delete (token as any).email;
      delete (token as any).picture;
      return token;
    },
    async session({ session, token }) {
      // session.user chỉ còn đúng 1 field: id.
      session.user = { id: token.id } as any;
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};