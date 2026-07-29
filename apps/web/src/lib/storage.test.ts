import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ApiError } from "./api";
import { normalizeUploadedImage, readStoredImage } from "./storage";

let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), "homework-storage-"));
  process.env.STORAGE_ROOT = directory;
});

afterEach(async () => {
  delete process.env.STORAGE_ROOT;
  await rm(directory, { recursive: true, force: true });
});

describe("image normalization", () => {
  it("auto-orients, removes metadata and writes private derivatives", async () => {
    const input = await sharp({
      create: { width: 40, height: 20, channels: 3, background: "#f5efe2" },
    })
      .withMetadata({ orientation: 6, exif: { IFD0: { Artist: "private student data" } } })
      .jpeg()
      .toBuffer();
    const stored = await normalizeUploadedImage(
      new File([input], "../unsafe-name.jpg", { type: "image/jpeg" }),
    );

    expect(stored.originalName).toBe("unsafe-name.jpg");
    expect(stored.originalMime).toBe("image/jpeg");
    expect(stored.reviewPath).not.toContain("unsafe-name");
    const review = await readStoredImage(stored.reviewPath);
    const metadata = await sharp(review).metadata();
    expect(metadata.width).toBe(20);
    expect(metadata.height).toBe(40);
    expect(metadata.orientation).toBeUndefined();
    expect((await readFile(path.join(directory, stored.thumbnailPath))).length).toBeGreaterThan(0);
  });

  it("rejects bytes whose detected format is not an allowed image", async () => {
    await expect(
      normalizeUploadedImage(new File([Buffer.from("not an image")], "fake.jpg")),
    ).rejects.toMatchObject({
      status: 415,
      code: "IMAGE_TYPE_UNSUPPORTED",
    } satisfies Partial<ApiError>);
  });
});
