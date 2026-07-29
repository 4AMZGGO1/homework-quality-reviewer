import { and, eq } from "@homework/db";
import { db, homeworkBatch, homeworkImage } from "@homework/db";

import { apiErrorResponse, ApiError, requestId } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { removeStoredImage } from "@/lib/storage";

type RouteContext = { params: Promise<{ id: string; imageId: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  const requestIdentifier = requestId(request);
  try {
    const session = await requireApiUser();
    const { id, imageId } = await context.params;
    const [image] = await db
      .select({
        imageId: homeworkImage.id,
        reviewPath: homeworkImage.reviewPath,
        batchStatus: homeworkBatch.status,
        userId: homeworkBatch.userId,
      })
      .from(homeworkImage)
      .innerJoin(homeworkBatch, eq(homeworkBatch.id, homeworkImage.batchId))
      .where(and(eq(homeworkImage.id, imageId), eq(homeworkBatch.id, id)))
      .limit(1);
    if (!image) throw new ApiError(404, "IMAGE_NOT_FOUND", "图片不存在");
    if (image.userId !== session.user.id) throw new ApiError(403, "FORBIDDEN", "无权删除该图片");
    if (image.batchStatus !== "DRAFT") {
      throw new ApiError(409, "BATCH_ALREADY_SUBMITTED", "已提交的图片不能单独删除");
    }
    await db.delete(homeworkImage).where(eq(homeworkImage.id, imageId));
    await removeStoredImage(image.reviewPath);
    return new Response(null, { status: 204, headers: { "x-request-id": requestIdentifier } });
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}
