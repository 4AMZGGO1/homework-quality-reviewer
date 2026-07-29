import { eq } from "@homework/db";
import { auditEvent, db, rubricVersion } from "@homework/db";

import { apiErrorResponse, ApiError, noStoreJson, requestId } from "@/lib/api";
import { requireApiAdmin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const requestIdentifier = requestId(request);
  try {
    const session = await requireApiAdmin();
    const { id } = await context.params;
    const activated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(rubricVersion)
        .where(eq(rubricVersion.id, id))
        .limit(1);
      if (!existing) throw new ApiError(404, "RUBRIC_NOT_FOUND", "标准版本不存在");
      await tx
        .update(rubricVersion)
        .set({ isActive: false })
        .where(eq(rubricVersion.isActive, true));
      const [rubric] = await tx
        .update(rubricVersion)
        .set({ isActive: true, activatedAt: new Date() })
        .where(eq(rubricVersion.id, id))
        .returning();
      await tx.insert(auditEvent).values({
        actorId: session.user.id,
        action: "rubric.activated",
        targetType: "rubric",
        targetId: id,
        requestId: requestIdentifier,
        metadata: { version: existing.version },
      });
      return rubric;
    });
    return noStoreJson({ rubric: activated });
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}
