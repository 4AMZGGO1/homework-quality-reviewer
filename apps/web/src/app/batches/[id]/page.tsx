import { and, eq, ne } from "@homework/db";
import { db, homeworkBatch, homeworkImage, rubricVersion, user } from "@homework/db";
import { notFound } from "next/navigation";

import { BatchDetail } from "./batch-detail";
import { AppShell } from "@/components/app-shell";
import { requireReadyUser } from "@/lib/session";

export const metadata = { title: "作业详情" };
export const dynamic = "force-dynamic";

export default async function BatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireReadyUser();
  const { id } = await params;
  const [batch] = await db
    .select({
      id: homeworkBatch.id,
      userId: homeworkBatch.userId,
      userName: user.name,
      userEmail: user.email,
      status: homeworkBatch.status,
      createdAt: homeworkBatch.createdAt,
      submittedAt: homeworkBatch.submittedAt,
      rubricVersion: rubricVersion.version,
      promptSha256: rubricVersion.promptSha256,
      passScore: rubricVersion.passScore,
    })
    .from(homeworkBatch)
    .innerJoin(user, eq(user.id, homeworkBatch.userId))
    .innerJoin(rubricVersion, eq(rubricVersion.id, homeworkBatch.rubricVersionId))
    .where(and(eq(homeworkBatch.id, id), ne(homeworkBatch.status, "DELETING")))
    .limit(1);
  if (!batch || (batch.userId !== session.user.id && session.user.role !== "admin")) notFound();
  const images = await db
    .select({
      id: homeworkImage.id,
      originalName: homeworkImage.originalName,
      status: homeworkImage.status,
      score: homeworkImage.score,
      passed: homeworkImage.passed,
      comment: homeworkImage.comment,
      attemptCount: homeworkImage.attemptCount,
      lastErrorCode: homeworkImage.lastErrorCode,
      createdAt: homeworkImage.createdAt,
    })
    .from(homeworkImage)
    .where(eq(homeworkImage.batchId, id))
    .orderBy(homeworkImage.createdAt);

  return (
    <AppShell session={session}>
      <div className="page-header">
        <div>
          <p className="eyebrow">SUBMISSION DETAIL</p>
          <h1>作业评价</h1>
          <p className="lede">
            {session.user.role === "admin" ? `${batch.userName} · ${batch.userEmail} · ` : ""}
            标准摘要 {batch.promptSha256.slice(0, 12)}
          </p>
        </div>
      </div>
      <BatchDetail initial={{ batch, images }} />
    </AppShell>
  );
}
