import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { buildCodexArgs, runCodexReview, type CodexRunnerError } from "./codex-runner";

let fixtureDirectory: string;
let imagePath: string;

const fakeCodexPath = fileURLToPath(new URL("../../../scripts/fake-codex.mjs", import.meta.url));

beforeAll(async () => {
  fixtureDirectory = await mkdtemp(path.join(os.tmpdir(), "fake-codex-"));
  imagePath = path.join(fixtureDirectory, "image.jpg");
  await writeFile(imagePath, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
});

afterEach(() => {
  delete process.env.FAKE_CODEX_MODE;
});

afterAll(async () => {
  await rm(fixtureDirectory, { recursive: true, force: true });
});

function review(mode = "success", timeoutMs?: number) {
  process.env.FAKE_CODEX_MODE = mode;
  return runCodexReview({
    codexBin: fakeCodexPath,
    imagePath,
    rubricPrompt: "作业应当书写清楚，并展示必要步骤。",
    rubricVersion: 1,
    promptSha256: "abc123",
    timeoutMs,
  });
}

describe.sequential("Codex runner", () => {
  it("constructs a tool-disabled invocation without a model override", () => {
    const args = buildCodexArgs({
      imagePath: "/tmp/image.jpg",
      schemaPath: "/tmp/schema.json",
      outputPath: "/tmp/output.json",
      instructionsPath: "/tmp/instructions.md",
      mcpDisableOverrides: ["-c", "mcp_servers.example.enabled=false"],
    });
    expect(args).toContain("features.shell_tool=false");
    expect(args).toContain('web_search="disabled"');
    expect(args).toContain("mcp_servers.example.enabled=false");
    expect(args).not.toContain("--model");
    expect(args.at(-1)).toBe("-");
  });

  it("parses schema-validated output and usage", async () => {
    const result = await review();
    expect(result.review).toEqual({
      outcome: "GRADED",
      score: 88,
      comment: "书写清晰，步骤完整。",
    });
    expect(result.threadId).toMatch(/^fake-thread-/u);
    expect(result.usage.inputTokens).toBe(12);
  });

  it("accepts an ungradable result with a null score", async () => {
    await expect(review("ungradable")).resolves.toMatchObject({
      review: { outcome: "UNGRADABLE", score: null },
    });
  });

  it.each([
    ["tool", "CODEX_TOOL_EVENT"],
    ["invalid-json", "CODEX_RESULT_INVALID"],
    ["bad-schema", "CODEX_RESULT_SCHEMA"],
    ["invalid-event", "CODEX_EVENT_INVALID"],
    ["no-thread", "CODEX_THREAD_MISSING"],
    ["exit", "CODEX_PROCESS_FAILED"],
  ])("fails closed for %s", async (mode, code) => {
    await expect(review(mode)).rejects.toMatchObject({
      code,
    } satisfies Partial<CodexRunnerError>);
  });

  it("terminates a timed-out Codex process", async () => {
    await expect(review("timeout", 25)).rejects.toMatchObject({
      code: "CODEX_PROCESS_FAILED",
    } satisfies Partial<CodexRunnerError>);
  });
});
