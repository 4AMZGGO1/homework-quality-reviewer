import { redirect } from "next/navigation";

import { PasswordForm } from "./password-form";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/session";

export const metadata = { title: "修改初始密码" };

export default async function PasswordPage() {
  const session = await requireUser();
  if (!session.user.mustChangePassword) redirect("/batches");
  return (
    <AppShell session={session}>
      <div className="page-header">
        <div>
          <p className="eyebrow">ACCOUNT SECURITY</p>
          <h1>设置你的密码</h1>
          <p className="lede">首次登录必须更换管理员分配的临时密码。</p>
        </div>
      </div>
      <div className="card" style={{ maxWidth: 560 }}>
        <div className="card-body">
          <PasswordForm />
        </div>
      </div>
    </AppShell>
  );
}
