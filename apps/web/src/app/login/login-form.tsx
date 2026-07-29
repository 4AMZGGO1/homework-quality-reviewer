"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <form
      className="stack"
      method="post"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        const form = new FormData(event.currentTarget);
        const email = form.get("email");
        const password = form.get("password");
        if (typeof email !== "string" || typeof password !== "string") {
          setError("登录信息格式不正确");
          setPending(false);
          return;
        }
        const result = await authClient.signIn.email({
          email,
          password,
        });
        setPending(false);
        if (result.error) {
          setError("邮箱或密码不正确，或账号已停用");
          return;
        }
        router.replace("/batches");
        router.refresh();
      }}
    >
      <div className="field">
        <label htmlFor="email">邮箱</label>
        <input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="field">
        <label htmlFor="password">密码</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          minLength={12}
          required
        />
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="button" type="submit" disabled={pending}>
        {pending ? <LoaderCircle className="spin" aria-hidden size={18} /> : null}
        {pending ? "正在登录…" : "登录"}
      </button>
    </form>
  );
}
