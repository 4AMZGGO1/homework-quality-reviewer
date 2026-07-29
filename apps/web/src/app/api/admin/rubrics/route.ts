import { createHash } from "node:crypto";

import { createRubricSchema } from "@homework/core";
import { desc, eq, max } from "@homework/db";
import { auditEvent, db, rubricVersion } from "@homework/db";

import { apiErrorResponse, noStoreJson, requestId } from "@/lib/api";
import { requireApiAdmin } from "@/lib/api-auth";

export async function GET(request: Request) {
  const id = requestId(request);
  try {
    await requireApiAdmin();
    const versions = await db
      .select()
      .from(rubricVersion)
      .orderBy(desc(rubricVersion.version))
      .limit(100);
    return noStoreJson({ versions });
  } catch (error) {
    return apiErrorResponse(error, id);
  }
}

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const session = await requireApiAdmin();
    const input = createRubricSchema.parse(await request.json());
    const sha256 = createHash("sha256").update(input.prompt, "utf8").digest("hex");

    const created = await db.transaction(async (tx) => {
      const [current] = await tx.select({ value: max(rubricVersion.version) }).from(rubricVersion);
      const version = (current?.value ?? 0) + 1;
      await tx
        .update(rubricVersion)
        .set({ isActive: false })
        .where(eq(rubricVersion.isActive, true));
      const [rubric] = await tx
        .insert(rubricVersion)
        .values({
          version,
          prompt: input.prompt,
          promptSha256: sha256,
          passScore: input.passScore,
          isActive: true,
          createdBy: session.user.id,
          activatedAt: new Date(),
        })
        .returning();
      if (!rubric) throw new Error("Could not create rubric");
      await tx.insert(auditEvent).values({
        actorId: session.user.id,
        action: "rubric.created_and_activated",
        targetType: "rubric",
        targetId: rubric.id,
        requestId: id,
        metadata: { version, passScore: input.passScore, promptSha256: sha256 },
      });
      return rubric;
    });
    return noStoreJson({ rubric: created }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, id);
  }
}
