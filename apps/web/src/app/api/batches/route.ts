import { and, desc, eq, ne } from "@homework/db";
import { auditEvent, db, homeworkBatch, homeworkImage, rubricVersion } from "@homework/db";

import { apiErrorResponse, ApiError, noStoreJson, requestId } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";

export async function GET(request: Request) {
  const id = requestId(request);
  try {
    const session = await requireApiUser();
    const batches = await db
      .select({
        id: homeworkBatch.id,
        status: homeworkBatch.status,
        createdAt: homeworkBatch.createdAt,
        submittedAt: homeworkBatch.submittedAt,
        rubricVersion: rubricVersion.version,
      })
      .from(homeworkBatch)
      .innerJoin(rubricVersion, eq(rubricVersion.id, homeworkBatch.rubricVersionId))
      .where(and(eq(homeworkBatch.userId, session.user.id), ne(homeworkBatch.status, "DELETING")))
      .orderBy(desc(homeworkBatch.createdAt))
      .limit(100);

    const counts = await db
      .select({
        batchId: homeworkImage.batchId,
        status: homeworkImage.status,
      })
      .from(homeworkImage)
      .innerJoin(homeworkBatch, eq(homeworkBatch.id, homeworkImage.batchId))
      .where(eq(homeworkBatch.userId, session.user.id));

    return noStoreJson({
      batches: batches.map((batch) => ({
        ...batch,
        counts: counts
          .filter((row) => row.batchId === batch.id)
          .reduce<Record<string, number>>((acc, row) => {
            acc[row.status] = (acc[row.status] ?? 0) + 1;
            return acc;
          }, {}),
      })),
    });
  } catch (error) {
    return apiErrorResponse(error, id);
  }
}

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const session = await requireApiUser();
    const [activeRubric] = await db
      .select()
      .from(rubricVersion)
      .where(eq(rubricVersion.isActive, true))
      .limit(1);
    if (!activeRubric) {
      throw new ApiError(409, "RUBRIC_NOT_CONFIGURED", "管理员尚未配置作业评价标准");
    }

    const [batch] = await db
      .insert(homeworkBatch)
      .values({
        userId: session.user.id,
        rubricVersionId: activeRubric.id,
      })
      .returning();
    if (!batch) throw new Error("Could not create batch");

    await db.insert(auditEvent).values({
      actorId: session.user.id,
      action: "batch.created",
      targetType: "batch",
      targetId: batch.id,
      requestId: id,
      metadata: {
        rubricVersion: activeRubric.version,
        promptSha256: activeRubric.promptSha256,
      },
    });
    return noStoreJson({ batch }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, id);
  }
}
