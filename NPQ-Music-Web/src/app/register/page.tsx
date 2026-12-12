"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Mail, Lock, User, Loader2, Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Đăng ký thất bại.");
        setLoading(false);
        return;
      }

      const signInRes = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      setLoading(false);

      if (signInRes?.error) {
        toast.success("Đăng ký thành công! Vui lòng đăng nhập.");
        router.push("/login");
        return;
      }

      toast.success("Chào mừng bạn đến với NPQ MUSIC!");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Đã có lỗi xảy ra, vui lòng thử lại.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-light-alt dark:bg-surface-dark px-4">
      <div className="w-full max-w-sm animate-scale-in">
        <div className="flex flex-col items-center mb-8">
          <div className="h-14 w-14 rounded-2xl overflow-hidden shadow-pop mb-3">
            <Image
              src="/img/logo.png"
              alt="NPQ MUSIC"
              width={56}
              height={56}
              className="h-full w-full object-cover"
              priority
            />
          </div>
          <h1 className="text-xl font-extrabold">Tạo tài khoản mới</h1>
          <p className="text-sm text-slate-500">Tham gia cộng đồng yêu âm nhạc</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="relative">
            <User size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Họ và tên"
              className="w-full rounded-xl bg-white dark:bg-white/10 border border-black/10 dark:border-white/10 pl-10 pr-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-500/40 transition-all"
            />
          </div>
          <div className="relative">
            <Mail size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-xl bg-white dark:bg-white/10 border border-black/10 dark:border-white/10 pl-10 pr-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-500/40 transition-all"
            />
          </div>
          <div className="relative">
            <Lock size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showPw ? "text" : "password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mật khẩu (ít nhất 6 ký tự)"
              className="w-full rounded-xl bg-white dark:bg-white/10 border border-black/10 dark:border-white/10 pl-10 pr-10 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-500/40 transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            >
              {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white font-semibold py-3 transition-colors shadow-pop"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : "Đăng Ký"}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-6">
          Đã có tài khoản?{" "}
          <Link href="/login" className="text-brand-500 font-medium hover:underline">
            Đăng nhập
          </Link>
        </p>
        <p className="text-center text-sm mt-2">
          <Link href="/" className="text-slate-400 hover:underline">
            ← Quay lại trang chủ
          </Link>
        </p>
      </div>
    </div>
  );
}