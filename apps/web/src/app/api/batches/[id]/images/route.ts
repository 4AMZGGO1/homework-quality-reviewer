import { MAX_BATCH_IMAGES } from "@homework/core";
import { and, count, eq, gte } from "@homework/db";
import { db, homeworkBatch, homeworkImage } from "@homework/db";

import { apiErrorResponse, ApiError, noStoreJson, requestId } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { metrics } from "@/lib/metrics";
import { normalizeUploadedImage, removeStoredImage } from "@/lib/storage";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const requestIdentifier = requestId(request);
  try {
    const session = await requireApiUser();
    const { id } = await context.params;
    const [batch] = await db
      .select()
      .from(homeworkBatch)
      .where(and(eq(homeworkBatch.id, id), eq(homeworkBatch.userId, session.user.id)))
      .limit(1);
    if (!batch) throw new ApiError(404, "BATCH_NOT_FOUND", "作业批次不存在");
    if (batch.status !== "DRAFT") {
      throw new ApiError(409, "BATCH_ALREADY_SUBMITTED", "已提交的批次不能继续上传");
    }

    const [imageCount] = await db
      .select({ value: count() })
      .from(homeworkImage)
      .where(eq(homeworkImage.batchId, id));
    if ((imageCount?.value ?? 0) >= MAX_BATCH_IMAGES) {
      throw new ApiError(409, "BATCH_IMAGE_LIMIT", `每批最多上传 ${MAX_BATCH_IMAGES} 张图片`);
    }

    const oneMinuteAgo = new Date(Date.now() - 60_000);
    const [recentCount] = await db
      .select({ value: count() })
      .from(homeworkImage)
      .innerJoin(homeworkBatch, eq(homeworkBatch.id, homeworkImage.batchId))
      .where(
        and(eq(homeworkBatch.userId, session.user.id), gte(homeworkImage.createdAt, oneMinuteAgo)),
      );
    if ((recentCount?.value ?? 0) >= 30) {
      throw new ApiError(429, "UPLOAD_RATE_LIMIT", "上传过于频繁，请稍后再试");
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new ApiError(400, "IMAGE_REQUIRED", "请选择一张图片");
    }

    const stored = await normalizeUploadedImage(file);
    try {
      const [image] = await db
        .insert(homeworkImage)
        .values({ batchId: id, ...stored })
        .returning();
      if (!image) throw new Error("Could not create image");
      metrics().uploads.inc();
      metrics().uploadBytes.observe(stored.byteSize);
      return noStoreJson({ image }, { status: 201 });
    } catch (error) {
      await removeStoredImage(stored.reviewPath);
      throw error;
    }
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}
