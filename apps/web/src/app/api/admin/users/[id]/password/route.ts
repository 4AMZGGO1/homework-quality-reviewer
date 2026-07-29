import { auditEvent, db, eq, user } from "@homework/db";
import { headers } from "next/headers";
import { z } from "zod";

import { apiErrorResponse, ApiError, noStoreJson, requestId } from "@/lib/api";
import { requireApiAdmin } from "@/lib/api-auth";
import { auth } from "@/lib/auth";

const resetPasswordSchema = z.object({
  password: z.string().min(12).max(128),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const requestIdentifier = requestId(request);
  try {
    const session = await requireApiAdmin();
    const { id } = await context.params;
    const input = resetPasswordSchema.parse(await request.json());
    if (id === session.user.id) {
      throw new ApiError(409, "CANNOT_RESET_SELF", "请在个人账号页面修改自己的密码");
    }
    const [target] = await db.select({ id: user.id }).from(user).where(eq(user.id, id)).limit(1);
    if (!target) throw new ApiError(404, "USER_NOT_FOUND", "用户不存在");

    const requestHeaders = await headers();
    await auth.api.setUserPassword({
      body: { userId: id, newPassword: input.password },
      headers: requestHeaders,
    });
    await auth.api.revokeUserSessions({
      body: { userId: id },
      headers: requestHeaders,
    });
    await db.update(user).set({ mustChangePassword: true }).where(eq(user.id, id));
    await db.insert(auditEvent).values({
      actorId: session.user.id,
      action: "user.password_reset",
      targetType: "user",
      targetId: id,
      requestId: requestIdentifier,
    });
    return noStoreJson({ reset: true });
  } catch (error) {
    return apiErrorResponse(error, requestIdentifier);
  }
}
