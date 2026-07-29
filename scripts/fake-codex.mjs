#!/usr/bin/env node

import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const mode = process.env.FAKE_CODEX_MODE ?? "success";

if (args[0] === "--version") {
  process.stdout.write("codex-cli 0.fake\n");
  process.exit(0);
}

if (args[0] === "mcp" && args[1] === "list" && args[2] === "--json") {
  process.stdout.write("[]\n");
  process.exit(0);
}

if (mode === "timeout") {
  setTimeout(() => process.exit(0), 60_000);
} else if (mode === "exit") {
  process.stderr.write("simulated process failure\n");
  process.exit(12);
} else {
  const outputIndex = args.indexOf("--output-last-message");
  const outputPath = args[outputIndex + 1];
  if (!outputPath) {
    process.stderr.write("missing --output-last-message\n");
    process.exit(2);
  }

  if (mode === "invalid-event") {
    process.stdout.write("not-json\n");
  } else if (mode !== "no-thread") {
    process.stdout.write(
      `${JSON.stringify({ type: "thread.started", thread_id: `fake-thread-${crypto.randomUUID()}` })}\n`,
    );
  }

  if (mode === "tool") {
    process.stdout.write(
      `${JSON.stringify({ type: "item.started", item: { type: "command_execution" } })}\n`,
    );
  }
  process.stdout.write(
    `${JSON.stringify({
      type: "turn.completed",
      usage: {
        input_tokens: 12,
        cached_input_tokens: 2,
        output_tokens: 5,
        reasoning_output_tokens: 0,
      },
    })}\n`,
  );

  const result =
    mode === "ungradable"
      ? { outcome: "UNGRADABLE", score: null, comment: "图片无法辨认，请重新上传。" }
      : mode === "bad-schema"
        ? { outcome: "GRADED", score: 108, comment: "invalid" }
        : { outcome: "GRADED", score: 88, comment: "书写清晰，步骤完整。" };
  writeFileSync(outputPath, mode === "invalid-json" ? "{" : JSON.stringify(result), {
    mode: 0o600,
  });
}
