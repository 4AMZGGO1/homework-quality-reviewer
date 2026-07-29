import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS } from "@homework/core";
import { fileTypeFromBuffer } from "file-type";
import decodeHeic from "heic-decode";
import sharp, { type Sharp } from "sharp";

import { ApiError } from "./api";

const ACCEPTED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export type StoredImage = {
  originalName: string;
  originalMime: string;
  reviewPath: string;
  thumbnailPath: string;
  byteSize: number;
  sha256: string;
  width: number;
  height: number;
};

export function storageRoot(): string {
  const defaultRoot = "/var/lib/homework-quality-reviewer/images";
  return path.resolve(process.env.STORAGE_ROOT ?? defaultRoot);
}

function resolveStoredPath(relativePath: string): string {
  const root = storageRoot();
  const absolute = path.resolve(/* turbopackIgnore: true */ root, relativePath);
  if (!absolute.startsWith(`${root}${path.sep}`)) {
    throw new ApiError(400, "INVALID_STORAGE_PATH", "图片路径无效");
  }
  return absolute;
}

function safeOriginalName(name: string): string {
  const base = Array.from(path.basename(name))
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 31 && code !== 127;
    })
    .join("");
  return base.slice(0, 180) || "homework-image";
}

async function imagePipeline(buffer: Buffer, mime: string): Promise<Sharp> {
  if (mime === "image/heic" || mime === "image/heif") {
    const decoded = await decodeHeic({ buffer });
    if (decoded.width * decoded.height > MAX_IMAGE_PIXELS) {
      throw new ApiError(413, "IMAGE_TOO_LARGE", "图片像素超过 4000 万限制");
    }
    return sharp(Buffer.from(decoded.data.buffer), {
      raw: {
        width: decoded.width,
        height: decoded.height,
        channels: 4,
      },
      limitInputPixels: MAX_IMAGE_PIXELS,
    });
  }
  return sharp(buffer, {
    autoOrient: true,
    limitInputPixels: MAX_IMAGE_PIXELS,
    pages: 1,
    animated: false,
  });
}

export async function normalizeUploadedImage(file: File): Promise<StoredImage> {
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    throw new ApiError(413, "IMAGE_SIZE_INVALID", "单张图片必须小于 15 MiB");
  }

  const input = Buffer.from(await file.arrayBuffer());
  if (input.byteLength > MAX_IMAGE_BYTES) {
    throw new ApiError(413, "IMAGE_SIZE_INVALID", "单张图片必须小于 15 MiB");
  }

  const detected = await fileTypeFromBuffer(input);
  const mime = detected?.mime ?? "";
  if (!ACCEPTED_MIME.has(mime)) {
    throw new ApiError(415, "IMAGE_TYPE_UNSUPPORTED", "仅支持 JPEG、PNG、WebP、HEIC/HEIF");
  }

  let pipeline: Sharp;
  try {
    pipeline = await imagePipeline(input, mime);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(422, "IMAGE_DECODE_FAILED", "图片无法解码，请更换文件");
  }

  const metadata = await pipeline.metadata();
  const width = metadata.autoOrient?.width ?? metadata.width;
  const height = metadata.autoOrient?.height ?? metadata.height;
  if (!width || !height || width * height > MAX_IMAGE_PIXELS) {
    throw new ApiError(413, "IMAGE_DIMENSIONS_INVALID", "图片尺寸无效或像素过大");
  }

  const basePipeline = pipeline
    .rotate()
    .resize({
      width: 4096,
      height: 4096,
      fit: "inside",
      withoutEnlargement: true,
    })
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb");

  const reviewBuffer = await basePipeline.clone().jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  const thumbnailBuffer = await basePipeline
    .clone()
    .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  const normalizedMetadata = await sharp(reviewBuffer).metadata();

  const imageId = randomUUID();
  const directory = path.join("images", imageId.slice(0, 2), imageId);
  const absoluteDirectory = resolveStoredPath(directory);
  await mkdir(absoluteDirectory, { recursive: true, mode: 0o750 });

  const reviewPath = path.join(directory, "review.jpg");
  const thumbnailPath = path.join(directory, "thumbnail.jpg");
  const reviewTemp = resolveStoredPath(`${reviewPath}.tmp`);
  const thumbnailTemp = resolveStoredPath(`${thumbnailPath}.tmp`);

  try {
    await Promise.all([
      writeFile(reviewTemp, reviewBuffer, { mode: 0o640 }),
      writeFile(thumbnailTemp, thumbnailBuffer, { mode: 0o640 }),
    ]);
    await Promise.all([
      rename(reviewTemp, resolveStoredPath(reviewPath)),
      rename(thumbnailTemp, resolveStoredPath(thumbnailPath)),
    ]);
  } catch (error) {
    await rm(absoluteDirectory, { recursive: true, force: true });
    throw error;
  }

  return {
    originalName: safeOriginalName(file.name),
    originalMime: mime,
    reviewPath,
    thumbnailPath,
    byteSize: reviewBuffer.byteLength,
    sha256: createHash("sha256").update(reviewBuffer).digest("hex"),
    width: normalizedMetadata.width ?? width,
    height: normalizedMetadata.height ?? height,
  };
}

export async function readStoredImage(relativePath: string): Promise<Buffer> {
  return readFile(resolveStoredPath(relativePath));
}

export async function removeStoredImage(relativePath: string): Promise<void> {
  const directory = path.dirname(resolveStoredPath(relativePath));
  await rm(directory, { recursive: true, force: true });
}
