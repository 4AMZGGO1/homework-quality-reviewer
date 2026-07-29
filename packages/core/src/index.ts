import { z } from "zod";

export const BATCH_STATUSES = [
  "DRAFT",
  "QUEUED",
  "PROCESSING",
  "COMPLETED",
  "PARTIAL_FAILED",
  "DELETING",
] as const;

export const IMAGE_REVIEW_STATUSES = [
  "UPLOADED",
  "QUEUED",
  "PROCESSING",
  "GRADED",
  "UNGRADABLE",
  "FAILED",
] as const;

export type BatchStatus = (typeof BATCH_STATUSES)[number];
export type ImageReviewStatus = (typeof IMAGE_REVIEW_STATUSES)[number];

export const gradedReviewSchema = z.object({
  outcome: z.literal("GRADED"),
  score: z.number().int().min(0).max(100),
  comment: z.string().trim().min(1).max(2_000),
});

export const ungradableReviewSchema = z.object({
  outcome: z.literal("UNGRADABLE"),
  score: z.null(),
  comment: z.string().trim().min(1).max(2_000),
});

export const codexReviewSchema = z.discriminatedUnion("outcome", [
  gradedReviewSchema,
  ungradableReviewSchema,
]);

export type CodexReview = z.infer<typeof codexReviewSchema>;

export const codexReviewJsonSchema = {
  type: "object",
  properties: {
    outcome: {
      type: "string",
      enum: ["GRADED", "UNGRADABLE"],
    },
    score: {
      type: ["integer", "null"],
      minimum: 0,
      maximum: 100,
    },
    comment: {
      type: "string",
      minLength: 1,
      maxLength: 2000,
    },
  },
  required: ["outcome", "score", "comment"],
  additionalProperties: false,
} as const;

export function derivePassed(review: CodexReview, passScore: number): boolean | null {
  return review.outcome === "GRADED" ? review.score >= passScore : null;
}

export function isTerminalImageStatus(status: ImageReviewStatus): boolean {
  return status === "GRADED" || status === "UNGRADABLE" || status === "FAILED";
}

export const createRubricSchema = z.object({
  prompt: z.string().trim().min(20).max(12_000),
  passScore: z.number().int().min(0).max(100).default(60),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  password: z.string().min(12).max(128),
});

export const MAX_BATCH_IMAGES = 50;
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 40_000_000;
