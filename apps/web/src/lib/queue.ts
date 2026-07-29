import { PgBoss } from "pg-boss";

import { logger } from "./logger";

export const REVIEW_QUEUE = "review-homework-image";

const globalForQueue = globalThis as unknown as {
  homeworkQueuePromise?: Promise<PgBoss>;
};

async function startQueue(): Promise<PgBoss> {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required");
  }
  const boss = new PgBoss({
    connectionString: process.env.DATABASE_URL,
    application_name: "homework-web",
  });
  boss.on("error", (error) => {
    logger.error({ error }, "pg-boss error");
  });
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
  return boss;
}

export function getQueue(): Promise<PgBoss> {
  globalForQueue.homeworkQueuePromise ??= startQueue();
  return globalForQueue.homeworkQueuePromise;
}

export async function enqueueImage(imageId: string): Promise<string> {
  const boss = await getQueue();
  const jobId = await boss.send(REVIEW_QUEUE, { imageId });
  if (!jobId) {
    throw new Error(`Could not enqueue image ${imageId}`);
  }
  return jobId;
}

export async function cancelReviewJob(jobId: string): Promise<void> {
  const boss = await getQueue();
  await boss.cancel(REVIEW_QUEUE, jobId);
}
