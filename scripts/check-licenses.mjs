#!/usr/bin/env node

const allowed = new Set([
  "(MIT OR CC0-1.0)",
  "0BSD",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "BlueOak-1.0.0",
  "CC-BY-4.0",
  "CC0-1.0",
  "ISC",
  "LGPL-3.0",
  "LGPL-3.0-or-later",
  "MIT",
  "MIT-0",
  "MPL-2.0",
]);

let input = "";
for await (const chunk of process.stdin) input += chunk;

let report;
try {
  report = JSON.parse(input);
} catch {
  process.stderr.write("Could not parse pnpm license report.\n");
  process.exit(1);
}

const rejected = Object.keys(report).filter((license) => !allowed.has(license));
if (rejected.length > 0) {
  process.stderr.write(`Unreviewed production licenses: ${rejected.join(", ")}\n`);
  process.exit(1);
}

process.stdout.write(
  `Reviewed ${Object.keys(report).length.toString()} production license groups.\n`,
);
