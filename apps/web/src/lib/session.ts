import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth, type AuthSession } from "./auth";

export async function getSession(): Promise<AuthSession | null> {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireUser(): Promise<AuthSession> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireAdmin(): Promise<AuthSession> {
  const session = await requireUser();
  if (session.user.role !== "admin") {
    redirect("/batches");
  }
  return session;
}

export async function requireReadyUser(): Promise<AuthSession> {
  const session = await requireUser();
  if (session.user.mustChangePassword) {
    redirect("/account/password");
  }
  return session;
}
