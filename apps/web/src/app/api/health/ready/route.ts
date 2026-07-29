import { desc, gte, sql } from "@homework/db";
import { db, workerHeartbeat } from "@homework/db";

import { metrics } from "@/lib/metrics";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    const threshold = new Date(Date.now() - 45_000);
    const [worker] = await db
      .select()
      .from(workerHeartbeat)
      .where(gte(workerHeartbeat.lastSeenAt, threshold))
      .orderBy(desc(workerHeartbeat.lastSeenAt))
      .limit(1);
    metrics().activeWorker.set(worker ? 1 : 0);
    return Response.json(
      {
        status: worker ? "ready" : "degraded",
        checks: { database: "ok", worker: worker ? "ok" : "missing" },
      },
      { status: worker ? 200 : 503 },
    );
  } catch {
    return Response.json(
      { status: "not_ready", checks: { database: "error", worker: "unknown" } },
      { status: 503 },
    );
  }
}
