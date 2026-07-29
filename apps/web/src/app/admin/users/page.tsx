import { desc } from "@homework/db";
import { db, user } from "@homework/db";

import { UserManager } from "./user-manager";
import { AppShell } from "@/components/app-shell";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "用户管理" };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const session = await requireAdmin();
  const users = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      banned: user.banned,
      mustChangePassword: user.mustChangePassword,
      createdAt: user.createdAt,
    })
    .from(user)
    .orderBy(desc(user.createdAt));
  return (
    <AppShell session={session}>
      <div className="page-header">
        <div>
          <p className="eyebrow">ACCOUNT CONTROL</p>
          <h1>用户管理</h1>
          <p className="lede">系统不开放注册，所有普通账号由管理员创建和停用。</p>
        </div>
      </div>
      <UserManager users={users} currentUserId={session.user.id} />
    </AppShell>
  );
}
