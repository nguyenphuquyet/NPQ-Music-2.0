import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/admin";
import UserRowActions from "./UserRowActions";

export default async function AdminUsersPage() {
  const admin = await getAdminUser();
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { songs: true, playlists: true } } },
  });

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Người dùng ({users.length})</h1>

      <div className="rounded-2xl bg-white dark:bg-surface-dark-alt border border-black/5 dark:border-white/10 overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead className="text-left text-xs uppercase text-slate-400 border-b border-black/5 dark:border-white/10">
            <tr>
              <th className="px-4 py-3">Tên</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Vai trò</th>
              <th className="px-4 py-3">Bài đăng</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr
                key={u.id}
                className="border-b border-black/5 dark:border-white/10 last:border-0"
              >
                <td className="px-4 py-3 font-medium">{u.name}</td>
                <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{u.email}</td>
                <td className="px-4 py-3">
                  <span
                    className={
                      u.role === "ADMIN"
                        ? "text-brand-500 font-medium"
                        : "text-slate-500 dark:text-slate-400"
                    }
                  >
                    {u.role === "ADMIN" ? "Admin" : "Thành viên"}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                  {u._count.songs}
                </td>
                <td className="px-4 py-3 text-right">
                  <UserRowActions id={u.id} role={u.role} isSelf={u.id === admin?.id} />
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  Chưa có người dùng nào
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
