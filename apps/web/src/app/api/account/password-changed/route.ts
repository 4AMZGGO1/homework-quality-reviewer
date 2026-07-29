import { eq } from "@homework/db";
import { auditEvent, db, user } from "@homework/db";

import { apiErrorResponse, noStoreJson, requestId } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const session = await requireApiUser();
    await db.transaction(async (tx) => {
      await tx.update(user).set({ mustChangePassword: false }).where(eq(user.id, session.user.id));
      await tx.insert(auditEvent).values({
        actorId: session.user.id,
        action: "user.password_changed",
        targetType: "user",
        targetId: session.user.id,
        requestId: id,
      });
    });
    return noStoreJson({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, id);
  }
}
