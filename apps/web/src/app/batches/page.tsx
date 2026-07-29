import { and, desc, eq, ne, sql } from "@homework/db";
import { db, homeworkBatch, homeworkImage, rubricVersion } from "@homework/db";
import { ArrowRight, Camera } from "lucide-react";
import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/status-badge";
import { requireReadyUser } from "@/lib/session";

export const metadata = { title: "我的作业" };
export const dynamic = "force-dynamic";

export default async function BatchesPage() {
  const session = await requireReadyUser();
  const batches = await db
    .select({
      id: homeworkBatch.id,
      status: homeworkBatch.status,
      createdAt: homeworkBatch.createdAt,
      submittedAt: homeworkBatch.submittedAt,
      rubricVersion: rubricVersion.version,
      imageCount: sql<number>`count(${homeworkImage.id})::int`,
    })
    .from(homeworkBatch)
    .innerJoin(rubricVersion, eq(rubricVersion.id, homeworkBatch.rubricVersionId))
    .leftJoin(homeworkImage, eq(homeworkImage.batchId, homeworkBatch.id))
    .where(and(eq(homeworkBatch.userId, session.user.id), ne(homeworkBatch.status, "DELETING")))
    .groupBy(homeworkBatch.id, rubricVersion.version)
    .orderBy(desc(homeworkBatch.createdAt))
    .limit(100);

  return (
    <AppShell session={session}>
      <div className="page-header">
        <div>
          <p className="eyebrow">MY SUBMISSIONS</p>
          <h1>我的作业</h1>
          <p className="lede">每张照片独立评价，批次内始终使用同一版本的标准。</p>
        </div>
        <Link className="button" href="/batches/new">
          <Camera aria-hidden size={18} />
          上传作业
        </Link>
      </div>

      <div className="card">
        {batches.length === 0 ? (
          <div className="empty">
            <h2>还没有作业记录</h2>
            <p className="muted">从手机或电脑选择照片，系统会逐张进行评价。</p>
            <Link className="button" href="/batches/new">
              开始上传
            </Link>
          </div>
        ) : (
          batches.map((batch) => (
            <Link className="batch-row" href={`/batches/${batch.id}`} key={batch.id}>
              <div>
                <strong>{batch.imageCount} 张作业图片</strong>
                <div className="muted">
                  {new Intl.DateTimeFormat("zh-CN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(batch.createdAt)}
                  {" · "}标准 v{batch.rubricVersion}
                </div>
              </div>
              <StatusBadge status={batch.status} />
              <ArrowRight aria-hidden size={18} />
            </Link>
          ))
        )}
      </div>
    </AppShell>
  );
}
