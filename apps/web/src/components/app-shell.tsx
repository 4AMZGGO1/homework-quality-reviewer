import { ClipboardCheck } from "lucide-react";
import Link from "next/link";

import type { AuthSession } from "@/lib/auth";

import { SignOutButton } from "./sign-out-button";

export function AppShell({
  session,
  children,
}: {
  session: AuthSession;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="topbar">
        <div className="shell topbar-inner">
          <Link className="brand" href="/batches">
            <span className="brand-mark">
              <ClipboardCheck aria-hidden size={20} />
            </span>
            作业质检
          </Link>
          <nav className="nav" aria-label="主导航">
            <Link href="/batches">我的作业</Link>
            <Link href="/batches/new">上传作业</Link>
            {session.user.role === "admin" ? (
              <>
                <Link href="/admin/rubrics">评价标准</Link>
                <Link href="/admin/users">用户</Link>
                <Link href="/admin/batches">全部作业</Link>
              </>
            ) : null}
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main className="shell page">{children}</main>
    </>
  );
}
