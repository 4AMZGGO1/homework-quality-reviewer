import { and, eq, ne } from "@homework/db";
import { auditEvent, db, homeworkBatch, homeworkImage, rubricVersion, user } from "@homework/db";

import { apiErrorResponse, ApiError, noStoreJson, requestId } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { cancelReviewJob } from "@/lib/queue";
import { removeStoredImage } from "@/lib/storage";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const requestIdentifier = requestId(request);
  try {
    const session = await requireApiUser();
    const { id } = await context.params;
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

    if (!batch) throw new ApiError(404, "BATCH_NOT_FOUND", "作业批次不存在");
    if (batch.userId !== session.user.id && session.user.role !== "admin") {
      throw new ApiError(403, "FORBIDDEN", "无权查看该作业");
    }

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

    return noStoreJson({ batch, images });
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const requestIdentifier = requestId(request);
  try {
    const session = await requireApiUser();
    const { id } = await context.params;
    const [batch] = await db.select().from(homeworkBatch).where(eq(homeworkBatch.id, id)).limit(1);
    if (!batch) throw new ApiError(404, "BATCH_NOT_FOUND", "作业批次不存在");
    if (batch.userId !== session.user.id && session.user.role !== "admin") {
      throw new ApiError(403, "FORBIDDEN", "无权删除该作业");
    }

    await db
      .update(homeworkBatch)
      .set({ status: "DELETING", deleteRequestedAt: new Date() })
      .where(eq(homeworkBatch.id, id));
    const images = await db.select().from(homeworkImage).where(eq(homeworkImage.batchId, id));

    await Promise.allSettled(
      images.flatMap((image) => {
        const tasks: Promise<unknown>[] = [removeStoredImage(image.reviewPath)];
        if (image.jobId) tasks.push(cancelReviewJob(image.jobId));
        return tasks;
      }),
    );

    await db.transaction(async (tx) => {
      await tx.delete(homeworkBatch).where(eq(homeworkBatch.id, id));
      await tx.insert(auditEvent).values({
        actorId: session.user.id,
        action: "batch.deleted",
        targetType: "batch",
        targetId: id,
        requestId: requestIdentifier,
        metadata: { imageCount: images.length },
      });
    });
    return new Response(null, { status: 204, headers: { "x-request-id": requestIdentifier } });
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}
