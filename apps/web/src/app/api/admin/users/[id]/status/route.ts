import { auditEvent, db } from "@homework/db";
import { headers } from "next/headers";
import { z } from "zod";

import { apiErrorResponse, ApiError, noStoreJson, requestId } from "@/lib/api";
import { requireApiAdmin } from "@/lib/api-auth";
import { auth } from "@/lib/auth";

const statusSchema = z.object({ banned: z.boolean() });

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const requestIdentifier = requestId(request);
  try {
    const session = await requireApiAdmin();
    const { id } = await context.params;
    const input = statusSchema.parse(await request.json());
    if (id === session.user.id && input.banned) {
      throw new ApiError(409, "CANNOT_DISABLE_SELF", "不能停用当前管理员账号");
    }
    const result = input.banned
      ? await auth.api.banUser({
          body: { userId: id, banReason: "管理员停用" },
          headers: await headers(),
        })
      : await auth.api.unbanUser({
          body: { userId: id },
          headers: await headers(),
        });
    await db.insert(auditEvent).values({
      actorId: session.user.id,
      action: input.banned ? "user.banned" : "user.unbanned",
      targetType: "user",
      targetId: id,
      requestId: requestIdentifier,
    });
    return noStoreJson({ user: result.user });
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}
