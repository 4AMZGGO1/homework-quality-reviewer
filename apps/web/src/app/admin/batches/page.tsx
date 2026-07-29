import { BATCH_STATUSES, type BatchStatus } from "@homework/core";
import { and, desc, eq, ilike, ne, or, sql } from "@homework/db";
import { db, homeworkBatch, homeworkImage, rubricVersion, user } from "@homework/db";
import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/status-badge";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "全部作业" };
export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ page?: string; q?: string; status?: string }>;
};

function pageHref(page: number, query: string, status: string): string {
  const params = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (query) params.set("q", query);
  if (status) params.set("status", status);
  const value = params.toString();
  return value ? `/admin/batches?${value}` : "/admin/batches";
}

export default async function AdminBatchesPage({ searchParams }: PageProps) {
  const session = await requireAdmin();
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const query = (params.q ?? "").trim().slice(0, 100);
  const status = BATCH_STATUSES.includes(params.status as BatchStatus) ? params.status! : "";
  const pageSize = 20;
  const filters = [ne(homeworkBatch.status, "DELETING")];
  if (query) {
    const userFilter = or(ilike(user.name, `%${query}%`), ilike(user.email, `%${query}%`));
    if (userFilter) filters.push(userFilter);
  }
  if (status && status !== "DELETING") {
    filters.push(eq(homeworkBatch.status, status as Exclude<BatchStatus, "DELETING">));
  }

  const rows = await db
    .select({
      id: homeworkBatch.id,
      status: homeworkBatch.status,
      createdAt: homeworkBatch.createdAt,
      userName: user.name,
      userEmail: user.email,
      rubricVersion: rubricVersion.version,
      imageCount: sql<number>`count(${homeworkImage.id})::int`,
    })
    .from(homeworkBatch)
    .innerJoin(user, eq(user.id, homeworkBatch.userId))
    .innerJoin(rubricVersion, eq(rubricVersion.id, homeworkBatch.rubricVersionId))
    .leftJoin(homeworkImage, eq(homeworkImage.batchId, homeworkBatch.id))
    .where(and(...filters))
    .groupBy(homeworkBatch.id, user.id, rubricVersion.version)
    .orderBy(desc(homeworkBatch.createdAt))
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);
  const hasNext = rows.length > pageSize;
  const batches = rows.slice(0, pageSize);

  return (
    <AppShell session={session}>
      <div className="page-header">
        <div>
          <p className="eyebrow">ADMIN REVIEW</p>
          <h1>全部作业</h1>
          <p className="lede">按用户和状态筛选作业，查看评价结果及绑定的标准版本。</p>
        </div>
      </div>
      <form className="card batch-filters" action="/admin/batches" method="get">
        <div className="field">
          <label htmlFor="q">用户</label>
          <input id="q" name="q" defaultValue={query} placeholder="姓名或邮箱" />
        </div>
        <div className="field">
          <label htmlFor="status">状态</label>
          <select id="status" name="status" defaultValue={status}>
            <option value="">全部状态</option>
            {BATCH_STATUSES.filter((value) => value !== "DELETING").map((value) => (
              <option value={value} key={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <button className="button" type="submit">
          <Search aria-hidden size={17} />
          筛选
        </button>
      </form>
      <div className="card">
        {batches.length === 0 ? (
          <div className="empty">
            <h2>没有匹配的作业</h2>
          </div>
        ) : (
          batches.map((batch) => (
            <Link className="batch-row" href={`/batches/${batch.id}`} key={batch.id}>
              <div>
                <strong>{batch.userName}</strong>
                <div className="muted">
                  {batch.userEmail} · {batch.imageCount} 张 · 标准 v{batch.rubricVersion}
                </div>
              </div>
              <StatusBadge status={batch.status} />
              <ArrowRight aria-hidden size={18} />
            </Link>
          ))
        )}
      </div>
      <nav className="pagination" aria-label="作业分页">
        {page > 1 ? (
          <Link className="button secondary" href={pageHref(page - 1, query, status)}>
            <ArrowLeft aria-hidden size={17} />
            上一页
          </Link>
        ) : (
          <span />
        )}
        <span>第 {page} 页</span>
        {hasNext ? (
          <Link className="button secondary" href={pageHref(page + 1, query, status)}>
            下一页
            <ArrowRight aria-hidden size={17} />
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </AppShell>
  );
}
