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

    const submitted = await db.transaction(async (tx) => {
      const [batch] = await tx
        .select()
        .from(homeworkBatch)
        .where(and(eq(homeworkBatch.id, id), eq(homeworkBatch.userId, session.user.id)))
        .limit(1);
      if (!batch) throw new ApiError(404, "BATCH_NOT_FOUND", "作业批次不存在");
      if (batch.status !== "DRAFT") {
        throw new ApiError(409, "BATCH_ALREADY_SUBMITTED", "该批次已经提交");
      }

      const images = await tx.select().from(homeworkImage).where(eq(homeworkImage.batchId, id));
      if (images.length === 0) {
        throw new ApiError(409, "BATCH_EMPTY", "至少上传一张图片后才能提交");
      }

      await tx
        .update(homeworkBatch)
        .set({ status: "QUEUED", submittedAt: new Date() })
        .where(and(eq(homeworkBatch.id, id), eq(homeworkBatch.status, "DRAFT")));

      const drizzleDatabase = fromDrizzle(tx, sql);
      for (const image of images) {
        const jobId = await boss.send(
          REVIEW_QUEUE,
          { imageId: image.id },
          {
            db: drizzleDatabase,
            retryLimit: 2,
            retryDelay: 30,
            retryBackoff: true,
            retryDelayMax: 180,
            expireInSeconds: 360,
            heartbeatSeconds: 30,
          },
        );
        if (!jobId) throw new Error(`Could not enqueue image ${image.id}`);
        await tx
          .update(homeworkImage)
          .set({ status: "QUEUED", jobId })
          .where(eq(homeworkImage.id, image.id));
      }

      await tx.insert(auditEvent).values({
        actorId: session.user.id,
        action: "batch.submitted",
        targetType: "batch",
        targetId: id,
        requestId: requestIdentifier,
        metadata: { imageCount: images.length },
      });
      return { id, status: "QUEUED" as const, imageCount: images.length };
    });

    return noStoreJson({ batch: submitted });
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}
