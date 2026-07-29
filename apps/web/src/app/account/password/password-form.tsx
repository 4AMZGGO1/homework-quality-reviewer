"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";

export function PasswordForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  return (
    <form
      className="stack"
      method="post"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        const data = new FormData(event.currentTarget);
        const currentPassword = data.get("currentPassword");
        const password = data.get("password");
        const confirmation = data.get("confirmation");
        if (
          typeof currentPassword !== "string" ||
          typeof password !== "string" ||
          typeof confirmation !== "string"
        ) {
          setError("密码格式不正确");
          setPending(false);
          return;
        }
        if (password !== confirmation) {
          setError("两次输入的新密码不一致");
          setPending(false);
          return;
        }
        const result = await authClient.changePassword({
          currentPassword,
          newPassword: password,
          revokeOtherSessions: true,
        });
        if (result.error) {
          setError("当前密码不正确，或新密码不符合要求");
          setPending(false);
          return;
        }
        await fetch("/api/account/password-changed", { method: "POST" });
        router.replace("/batches");
        router.refresh();
      }}
    >
      <div className="field">
        <label htmlFor="currentPassword">临时密码</label>
        <input id="currentPassword" name="currentPassword" type="password" required />
      </div>
      <div className="field">
        <label htmlFor="password">新密码（至少 12 位）</label>
        <input id="password" name="password" type="password" minLength={12} required />
      </div>
      <div className="field">
        <label htmlFor="confirmation">确认新密码</label>
        <input id="confirmation" name="confirmation" type="password" minLength={12} required />
      </div>
      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={pending}>
        {pending ? "正在保存…" : "保存新密码"}
      </button>
    </form>
  );
}
