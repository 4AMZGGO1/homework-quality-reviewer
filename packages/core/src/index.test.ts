import { describe, expect, it } from "vitest";

import { codexReviewSchema, derivePassed, isTerminalImageStatus } from "./index";

describe("review domain", () => {
  it("derives pass status on the server", () => {
    expect(derivePassed({ outcome: "GRADED", score: 60, comment: "符合要求" }, 60)).toBe(true);
    expect(derivePassed({ outcome: "GRADED", score: 59, comment: "尚需改进" }, 60)).toBe(false);
    expect(
      derivePassed({ outcome: "UNGRADABLE", score: null, comment: "图片模糊" }, 60),
    ).toBeNull();
  });

  it("rejects an invalid model result", () => {
    expect(
      codexReviewSchema.safeParse({ outcome: "GRADED", score: 101, comment: "invalid" }).success,
    ).toBe(false);
  });

  it("recognizes terminal states", () => {
    expect(isTerminalImageStatus("GRADED")).toBe(true);
    expect(isTerminalImageStatus("PROCESSING")).toBe(false);
  });
});
