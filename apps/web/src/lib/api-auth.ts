import { headers } from "next/headers";

import { ApiError } from "./api";
import { auth, type AuthSession } from "./auth";

export async function requireApiUser(): Promise<AuthSession> {
  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin");
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (origin && host) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new ApiError(403, "CSRF_ORIGIN_INVALID", "请求来源无效");
    }
    if (originHost !== host) {
      throw new ApiError(403, "CSRF_ORIGIN_MISMATCH", "请求来源无效");
    }
  }
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    throw new ApiError(401, "UNAUTHENTICATED", "请先登录");
  }
  if (session.user.banned) {
    throw new ApiError(403, "ACCOUNT_DISABLED", "账号已停用");
  }
  return session;
}

export async function requireApiAdmin(): Promise<AuthSession> {
  const session = await requireApiUser();
  if (session.user.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "需要管理员权限");
  }
  return session;
}
