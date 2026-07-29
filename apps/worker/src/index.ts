import os from "node:os";
import path from "node:path";
import { rm } from "node:fs/promises";

import { derivePassed } from "@homework/core";
import {
  and,
  auditEvent,
  db,
  eq,
  homeworkBatch,
  homeworkImage,
  inArray,
  lt,
  ne,
  pool,
  rubricVersion,
  sql,
  workerHeartbeat,
} from "@homework/db";
import { PgBoss, type JobWithMetadata } from "pg-boss";
import { z } from "zod";

import {
  CodexRunnerError,
  discoverMcpDisableOverrides,
  getCodexVersion,
  runCodexReview,
  type CodexRunResult,
} from "./codex-runner";
import { logger } from "./logger";

const REVIEW_QUEUE = "review-homework-image";
const jobDataSchema = z.object({ imageId: z.uuid() });

function storedPath(relativePath: string): string {
  const root = path.resolve(process.env.STORAGE_ROOT ?? path.join(process.cwd(), "storage"));
  const absolute = path.resolve(root, relativePath);
  if (!absolute.startsWith(`${root}${path.sep}`)) {
    throw new Error("Stored image path escaped STORAGE_ROOT");
  }
  return absolute;
}

function concurrency(): number {
  const value = Number(process.env.CODEX_CONCURRENCY ?? 1);
  if (!Number.isInteger(value) || value < 1 || value > 4) {
    throw new Error("CODEX_CONCURRENCY must be an integer between 1 and 4");
  }
  return value;
}

async function updateBatchState(batchId: string): Promise<void> {
  const [summary] = await db
    .select({
      total: sql<number>`count(*)::int`,
      terminal: sql<number>`count(*) filter (where ${homeworkImage.status} in ('GRADED', 'UNGRADABLE', 'FAILED'))::int`,
      failed: sql<number>`count(*) filter (where ${homeworkImage.status} = 'FAILED')::int`,
    })
    .from(homeworkImage)
    .where(eq(homeworkImage.batchId, batchId));
  if (!summary || summary.total === 0) return;
  const status =
    summary.terminal === summary.total
      ? summary.failed > 0
        ? "PARTIAL_FAILED"
        : "COMPLETED"
      : "PROCESSING";
  await db
    .update(homeworkBatch)
    .set({ status })
    .where(and(eq(homeworkBatch.id, batchId), ne(homeworkBatch.status, "DELETING")));
}

async function loadReviewContext(imageId: string) {
  const [context] = await db
    .select({
      image: homeworkImage,
      batchStatus: homeworkBatch.status,
      rubricPrompt: rubricVersion.prompt,
      rubricVersion: rubricVersion.version,
      promptSha256: rubricVersion.promptSha256,
      passScore: rubricVersion.passScore,
    })
    .from(homeworkImage)
    .innerJoin(homeworkBatch, eq(homeworkBatch.id, homeworkImage.batchId))
    .innerJoin(rubricVersion, eq(rubricVersion.id, homeworkBatch.rubricVersionId))
    .where(eq(homeworkImage.id, imageId))
    .limit(1);
  return context;
}

async function persistSuccess(imageId: string, result: CodexRunResult): Promise<void> {
  const context = await loadReviewContext(imageId);
  if (!context || context.batchStatus === "DELETING") return;
  const passed = derivePassed(result.review, context.passScore);
  await db
    .update(homeworkImage)
    .set({
      status: result.review.outcome === "GRADED" ? "GRADED" : "UNGRADABLE",
      score: result.review.score,
      passed,
      comment: result.review.comment,
      codexThreadId: result.threadId,
      inputTokens: result.usage.inputTokens,
      cachedInputTokens: result.usage.cachedInputTokens,
      outputTokens: result.usage.outputTokens,
      reasoningOutputTokens: result.usage.reasoningOutputTokens,
      completedAt: new Date(),
      lastErrorCode: null,
      lastErrorMessage: null,
    })
    .where(and(eq(homeworkImage.id, imageId), eq(homeworkImage.status, "PROCESSING")));
  await updateBatchState(context.image.batchId);
}

async function persistFailure(
  imageId: string,
  error: unknown,
  finalAttempt: boolean,
): Promise<void> {
  const context = await loadReviewContext(imageId);
  if (!context) return;
  const code = error instanceof CodexRunnerError ? error.code : "CODEX_UNKNOWN_ERROR";
  const safeMessage =
    error instanceof Error
      ? error.message.replaceAll(/[\r\n]+/g, " ").slice(0, 500)
      : "Unknown error";
  await db
    .update(homeworkImage)
    .set({
      status: finalAttempt ? "FAILED" : "QUEUED",
      lastErrorCode: code,
      lastErrorMessage: safeMessage,
      completedAt: finalAttempt ? new Date() : null,
    })
    .where(eq(homeworkImage.id, imageId));
  if (code === "CODEX_TOOL_EVENT") {
    await db.insert(auditEvent).values({
      actorId: null,
      action: "security.codex_tool_event",
      targetType: "image",
      targetId: imageId,
      metadata: { code },
    });
  }
  await updateBatchState(context.image.batchId);
}

async function processJob(job: JobWithMetadata<unknown>): Promise<{ status: string }> {
  const data = jobDataSchema.parse(job.data);
  const context = await loadReviewContext(data.imageId);
  if (!context || context.batchStatus === "DELETING") {
    return { status: "discarded" };
  }
  if (["GRADED", "UNGRADABLE"].includes(context.image.status)) {
    return { status: "already_complete" };
  }

  const [claimed] = await db
    .update(homeworkImage)
    .set({
      status: "PROCESSING",
      startedAt: new Date(),
      attemptCount: sql`${homeworkImage.attemptCount} + 1`,
    })
    .where(
      and(eq(homeworkImage.id, data.imageId), inArray(homeworkImage.status, ["QUEUED", "FAILED"])),
    )
    .returning({ id: homeworkImage.id });
  if (!claimed) return { status: "not_claimed" };

  await db
    .update(homeworkBatch)
    .set({ status: "PROCESSING" })
    .where(eq(homeworkBatch.id, context.image.batchId));
  try {
    const result = await runCodexReview({
      imagePath: context.image.reviewPath.startsWith("/")
        ? context.image.reviewPath
        : storedPath(context.image.reviewPath),
      rubricPrompt: context.rubricPrompt,
      rubricVersion: context.rubricVersion,
      promptSha256: context.promptSha256,
    });
    await persistSuccess(data.imageId, result);
    logger.info(
      {
        imageId: data.imageId,
        batchId: context.image.batchId,
        threadId: result.threadId,
        durationMs: result.durationMs,
        outcome: result.review.outcome,
      },
      "review completed",
    );
    return { status: result.review.outcome };
  } catch (error) {
    const finalAttempt = job.retryCount >= job.retryLimit;
    await persistFailure(data.imageId, error, finalAttempt);
    logger.error(
      {
        imageId: data.imageId,
        batchId: context.image.batchId,
        code: error instanceof CodexRunnerError ? error.code : "CODEX_UNKNOWN_ERROR",
        retryCount: job.retryCount,
        finalAttempt,
      },
      "review failed",
    );
    throw error;
  }
}

async function cleanupExpiredDrafts(): Promise<void> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const drafts = await db
    .select({ id: homeworkBatch.id })
    .from(homeworkBatch)
    .where(and(eq(homeworkBatch.status, "DRAFT"), lt(homeworkBatch.createdAt, cutoff)))
    .limit(100);
  for (const draft of drafts) {
    const images = await db
      .select({ reviewPath: homeworkImage.reviewPath })
      .from(homeworkImage)
      .where(eq(homeworkImage.batchId, draft.id));
    await Promise.allSettled(
      images.map((image) =>
        rm(path.dirname(storedPath(image.reviewPath)), { recursive: true, force: true }),
      ),
    );
    await db.delete(homeworkBatch).where(eq(homeworkBatch.id, draft.id));
    await db.insert(auditEvent).values({
      actorId: null,
      action: "batch.expired",
      targetType: "batch",
      targetId: draft.id,
    });
  }
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const configuredConcurrency = concurrency();
  const codexBin = process.env.CODEX_BIN ?? "codex";
  const [codexVersion, mcpDisableOverrides] = await Promise.all([
    getCodexVersion(codexBin),
    discoverMcpDisableOverrides(codexBin),
  ]);
  const boss = new PgBoss({
    connectionString: process.env.DATABASE_URL,
    application_name: "homework-worker",
  });
  boss.on("error", (error) => logger.error({ error }, "pg-boss error"));
  await boss.start();
  await boss.createQueue(REVIEW_QUEUE, {
    retryLimit: 2,
    retryDelay: 30,
    retryBackoff: true,
    retryDelayMax: 180,
    expireInSeconds: 360,
    heartbeatSeconds: 30,
    deleteAfterSeconds: 7 * 24 * 60 * 60,
  });

  const workerId = `${os.hostname()}:${process.pid}`;
  const heartbeat = async () => {
    await db
      .insert(workerHeartbeat)
      .values({
        workerId,
        hostname: os.hostname(),
        pid: process.pid,
        codexVersion,
        concurrency: configuredConcurrency,
        lastSeenAt: new Date(),
      })
      .onConflictDoUpdate({
        target: workerHeartbeat.workerId,
        set: {
          pid: process.pid,
          codexVersion,
          concurrency: configuredConcurrency,
          lastSeenAt: new Date(),
        },
      });
  };
  await heartbeat();
  await cleanupExpiredDrafts();
  const heartbeatTimer = setInterval(() => {
    void heartbeat().catch((error: unknown) => logger.error({ error }, "heartbeat failed"));
  }, 15_000);
  const cleanupTimer = setInterval(
    () => {
      void cleanupExpiredDrafts().catch((error: unknown) =>
        logger.error({ error }, "draft cleanup failed"),
      );
    },
    60 * 60 * 1000,
  );
  heartbeatTimer.unref();
  cleanupTimer.unref();

  const workOptions = {
    localConcurrency: configuredConcurrency,
    batchSize: 1,
    includeMetadata: true,
    pollingIntervalSeconds: 2,
  } as const;
  await boss.work<unknown, { status: string }, typeof workOptions>(
    REVIEW_QUEUE,
    workOptions,
    async (jobs) => {
      const job = jobs[0];
      if (!job) return { status: "empty" };
      return processJob(job);
    },
  );

  logger.info(
    {
      codexVersion,
      concurrency: configuredConcurrency,
      disabledMcpServers: mcpDisableOverrides.length / 2,
    },
    "worker ready",
  );

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "worker shutting down");
    clearInterval(heartbeatTimer);
    clearInterval(cleanupTimer);
    await boss.stop({ graceful: true, timeout: 30_000 });
    await db.delete(workerHeartbeat).where(eq(workerHeartbeat.workerId, workerId));
    await pool.end();
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((error) => {
  logger.fatal({ error }, "worker failed to start");
  process.exit(1);
});
