import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: "homework-worker" },
  redact: {
    paths: ["password", "*.password", "prompt", "*.prompt", "env", "*.env", "stdout", "stderr"],
    censor: "[REDACTED]",
  },
});
