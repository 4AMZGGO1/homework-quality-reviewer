import { and, desc, eq, gte, inArray, lte, ne } from "@homework/db";
import { db, homeworkBatch, homeworkImage, rubricVersion, user } from "@homework/db";

import { apiErrorResponse, noStoreJson, requestId } from "@/lib/api";
import { requireApiAdmin } from "@/lib/api-auth";

export async function GET(request: Request) {
  const id = requestId(request);
  try {
    await requireApiAdmin();
    const params = new URL(request.url).searchParams;
    const userId = params.get("userId");
    const status = params.get("status");
    const from = params.get("from");
    const to = params.get("to");
    const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number.parseInt(params.get("pageSize") ?? "50", 10) || 50),
    );
    const filters = [ne(homeworkBatch.status, "DELETING")];
    if (userId) filters.push(eq(homeworkBatch.userId, userId));
    if (
      status &&
      ["DRAFT", "QUEUED", "PROCESSING", "COMPLETED", "PARTIAL_FAILED"].includes(status)
    ) {
      filters.push(
        eq(
          homeworkBatch.status,
          status as "DRAFT" | "QUEUED" | "PROCESSING" | "COMPLETED" | "PARTIAL_FAILED",
        ),
      );
    }
    if (from) filters.push(gte(homeworkBatch.createdAt, new Date(from)));
    if (to) filters.push(lte(homeworkBatch.createdAt, new Date(to)));

    const rows = await db
      .select({
        id: homeworkBatch.id,
        status: homeworkBatch.status,
        createdAt: homeworkBatch.createdAt,
        submittedAt: homeworkBatch.submittedAt,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        rubricVersion: rubricVersion.version,
      })
      .from(homeworkBatch)
      .innerJoin(user, eq(user.id, homeworkBatch.userId))
      .innerJoin(rubricVersion, eq(rubricVersion.id, homeworkBatch.rubricVersionId))
      .where(and(...filters))
      .orderBy(desc(homeworkBatch.createdAt))
      .limit(pageSize + 1)
      .offset((page - 1) * pageSize);
    const hasNext = rows.length > pageSize;
    const batches = rows.slice(0, pageSize);
    const images =
      batches.length === 0
        ? []
        : await db
            .select({ batchId: homeworkImage.batchId, status: homeworkImage.status })
            .from(homeworkImage)
            .where(
              inArray(
                homeworkImage.batchId,
                batches.map((batch) => batch.id),
              ),
            );
    return noStoreJson({
      batches: batches.map((batch) => ({
        ...batch,
        counts: images
          .filter((image) => image.batchId === batch.id)
          .reduce<Record<string, number>>((acc, image) => {
            acc[image.status] = (acc[image.status] ?? 0) + 1;
            return acc;
          }, {}),
      })),
      pagination: { page, pageSize, hasNext },
    });
  } catch (error) {
    return apiErrorResponse(error, id);
  }
}
