import { createUserSchema } from "@homework/core";
import { desc } from "@homework/db";
import { auditEvent, db, user } from "@homework/db";
import { headers } from "next/headers";

import { apiErrorResponse, noStoreJson, requestId } from "@/lib/api";
import { requireApiAdmin } from "@/lib/api-auth";
import { auth } from "@/lib/auth";

export async function GET(request: Request) {
  const id = requestId(request);
  try {
    await requireApiAdmin();
    const users = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        banned: user.banned,
        mustChangePassword: user.mustChangePassword,
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(desc(user.createdAt))
      .limit(200);
    return noStoreJson({ users });
  } catch (error) {
    return apiErrorResponse(error, id);
  }
}

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const session = await requireApiAdmin();
    const input = createUserSchema.parse(await request.json());
    const created = await auth.api.createUser({
      body: {
        email: input.email,
        password: input.password,
        name: input.name,
        role: "user",
        data: { mustChangePassword: true },
      },
      headers: await headers(),
    });
    await db.insert(auditEvent).values({
      actorId: session.user.id,
      action: "user.created",
      targetType: "user",
      targetId: created.user.id,
      requestId: id,
      metadata: { email: input.email },
    });
    return noStoreJson({ user: created.user }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, id);
  }
}
