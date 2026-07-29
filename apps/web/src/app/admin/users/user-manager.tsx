"use client";

import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type UserDto = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  banned: boolean;
  mustChangePassword: boolean;
  createdAt: Date | string;
};

export function UserManager({ users, currentUserId }: { users: UserDto[]; currentUserId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  return (
    <div className="grid admin-grid">
      <section className="card">
        <div className="card-body">
          <h2>创建普通用户</h2>
          <p className="muted">临时密码至少 12 位；用户首次登录后必须更换。</p>
          <form
            className="stack"
            method="post"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              setPending(true);
              setError("");
              const data = new FormData(form);
              const response = await fetch("/api/admin/users", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  name: data.get("name"),
                  email: data.get("email"),
                  password: data.get("password"),
                }),
              });
              setPending(false);
              if (!response.ok) {
                const body = (await response.json()) as { error?: { message?: string } };
                setError(body.error?.message ?? "创建失败");
                return;
              }
              form.reset();
              router.refresh();
            }}
          >
            <div className="field">
              <label htmlFor="name">姓名</label>
              <input id="name" name="name" maxLength={100} required />
            </div>
            <div className="field">
              <label htmlFor="email">邮箱</label>
              <input id="email" name="email" type="email" required />
            </div>
            <div className="field">
              <label htmlFor="password">临时密码</label>
              <input id="password" name="password" type="password" minLength={12} required />
            </div>
            {error ? <p className="error">{error}</p> : null}
            <button className="button" type="submit" disabled={pending}>
              <UserPlus aria-hidden size={18} />
              {pending ? "正在创建…" : "创建用户"}
            </button>
          </form>
        </div>
      </section>
      <section className="card">
        <div className="card-body">
          <h2>账号列表</h2>
          <div className="stack">
            {users.map((user) => (
              <div key={user.id} className="stack user-admin-row">
                <div className="user-admin-summary">
                  <div>
                    <strong>{user.name}</strong>
                    <div className="muted">{user.email}</div>
                    <small>
                      {user.role === "admin" ? "管理员" : "普通用户"}
                      {user.mustChangePassword ? " · 待更换初始密码" : ""}
                    </small>
                  </div>
                  <div className="button-group">
                    {user.role !== "admin" ? (
                      <button
                        className="button secondary"
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          setResetUserId((value) => (value === user.id ? null : user.id));
                          setResetPassword("");
                          setError("");
                        }}
                      >
                        重置密码
                      </button>
                    ) : null}
                    <button
                      className={`button ${user.banned ? "secondary" : "danger"}`}
                      disabled={pending || user.id === currentUserId}
                      onClick={async () => {
                        setPending(true);
                        await fetch(`/api/admin/users/${user.id}/status`, {
                          method: "PATCH",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ banned: !user.banned }),
                        });
                        setPending(false);
                        router.refresh();
                      }}
                    >
                      {user.banned ? "恢复" : "停用"}
                    </button>
                  </div>
                </div>
                {resetUserId === user.id ? (
                  <form
                    className="inline-reset-form"
                    method="post"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      setPending(true);
                      setError("");
                      const response = await fetch(`/api/admin/users/${user.id}/password`, {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ password: resetPassword }),
                      });
                      setPending(false);
                      if (!response.ok) {
                        const body = (await response.json()) as { error?: { message?: string } };
                        setError(body.error?.message ?? "重置失败");
                        return;
                      }
                      setResetUserId(null);
                      setResetPassword("");
                      router.refresh();
                    }}
                  >
                    <label htmlFor={`reset-${user.id}`}>新临时密码</label>
                    <input
                      id={`reset-${user.id}`}
                      type="password"
                      minLength={12}
                      maxLength={128}
                      value={resetPassword}
                      onChange={(event) => setResetPassword(event.target.value)}
                      required
                    />
                    <button className="button" type="submit" disabled={pending}>
                      确认重置
                    </button>
                  </form>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
