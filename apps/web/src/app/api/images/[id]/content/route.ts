import { eq } from "@homework/db";
import { db, homeworkBatch, homeworkImage } from "@homework/db";

import { apiErrorResponse, ApiError, requestId } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { readStoredImage } from "@/lib/storage";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const requestIdentifier = requestId(request);
  try {
    const session = await requireApiUser();
    const { id } = await context.params;
    const [image] = await db
      .select({
        reviewPath: homeworkImage.reviewPath,
        thumbnailPath: homeworkImage.thumbnailPath,
        userId: homeworkBatch.userId,
      })
      .from(homeworkImage)
      .innerJoin(homeworkBatch, eq(homeworkBatch.id, homeworkImage.batchId))
      .where(eq(homeworkImage.id, id))
      .limit(1);
    if (!image) throw new ApiError(404, "IMAGE_NOT_FOUND", "图片不存在");
    if (image.userId !== session.user.id && session.user.role !== "admin") {
      throw new ApiError(403, "FORBIDDEN", "无权查看该图片");
    }

    const variant = new URL(request.url).searchParams.get("variant");
    const buffer = await readStoredImage(
      variant === "review" ? image.reviewPath : image.thumbnailPath,
    );
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "content-type": "image/jpeg",
        "content-length": String(buffer.byteLength),
        "cache-control": "private, max-age=300",
        "content-disposition": "inline",
        "x-content-type-options": "nosniff",
        "x-request-id": requestIdentifier,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}
