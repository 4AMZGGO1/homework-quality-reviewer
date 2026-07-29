import { and, eq, sql } from "@homework/db";
import { auditEvent, db, homeworkBatch, homeworkImage } from "@homework/db";
import { fromDrizzle } from "pg-boss";

import { apiErrorResponse, ApiError, noStoreJson, requestId } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { getQueue, REVIEW_QUEUE } from "@/lib/queue";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const requestIdentifier = requestId(request);
  try {
    const session = await requireApiUser();
    const { id } = await context.params;
    const boss = await getQueue();
    const result = await db.transaction(async (tx) => {
      const [image] = await tx
        .select({
          id: homeworkImage.id,
          status: homeworkImage.status,
          userId: homeworkBatch.userId,
        })
        .from(homeworkImage)
        .innerJoin(homeworkBatch, eq(homeworkBatch.id, homeworkImage.batchId))
        .where(eq(homeworkImage.id, id))
        .limit(1);
      if (!image) throw new ApiError(404, "IMAGE_NOT_FOUND", "图片不存在");
      if (image.userId !== session.user.id && session.user.role !== "admin") {
        throw new ApiError(403, "FORBIDDEN", "无权重试该图片");
      }
      if (image.status !== "FAILED") {
        throw new ApiError(409, "IMAGE_NOT_FAILED", "仅失败的图片可以重试");
      }

      const jobId = await boss.send(
        REVIEW_QUEUE,
        { imageId: id },
        {
          db: fromDrizzle(tx, sql),
          retryLimit: 2,
          retryDelay: 30,
          retryBackoff: true,
          expireInSeconds: 360,
        },
      );
      if (!jobId) throw new Error("Could not enqueue retry");
      await tx
        .update(homeworkImage)
        .set({
          status: "QUEUED",
          jobId,
          lastErrorCode: null,
          lastErrorMessage: null,
          completedAt: null,
        })
        .where(and(eq(homeworkImage.id, id), eq(homeworkImage.status, "FAILED")));
      await tx.insert(auditEvent).values({
        actorId: session.user.id,
        action: "image.retried",
        targetType: "image",
        targetId: id,
        requestId: requestIdentifier,
      });
      return { id, status: "QUEUED" as const };
    });
    return noStoreJson({ image: result });
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}
