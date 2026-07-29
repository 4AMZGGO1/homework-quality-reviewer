import { redirect } from "next/navigation";

import { LoginForm } from "./login-form";
import { getSession } from "@/lib/session";

export const metadata = { title: "登录" };

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/batches");

  return (
    <main className="auth-shell">
      <section className="auth-story">
        <div className="brand">
          <span>作业质检</span>
        </div>
        <div>
          <p className="eyebrow" style={{ color: "#f0ba67" }}>
            CONSISTENT · TRACEABLE · SECURE
          </p>
          <h1>每一份作业，都按同一把尺子衡量。</h1>
          <p style={{ maxWidth: 560, color: "rgb(255 255 255 / 70%)" }}>
            批量上传照片，系统将逐张独立评价，并保留当时使用的标准版本。
          </p>
        </div>
        <small style={{ color: "rgb(255 255 255 / 55%)" }}>管理员创建账号后方可登录</small>
      </section>
      <section className="auth-panel">
        <div className="card auth-card">
          <div className="card-body">
            <p className="eyebrow">WELCOME BACK</p>
            <h2>登录系统</h2>
            <p className="muted">使用管理员分配的邮箱和密码。</p>
            <LoginForm />
          </div>
        </div>
      </section>
    </main>
  );
}
