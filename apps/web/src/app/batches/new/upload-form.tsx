"use client";

import { ImagePlus, LoaderCircle, UploadCloud } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type UploadItem = {
  file: File;
  state: "ready" | "uploading" | "done" | "failed";
  error?: string;
};

async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  return body?.error?.message ?? "请求失败，请稍后重试";
}

export function UploadForm() {
  const router = useRouter();
  const [items, setItems] = useState<UploadItem[]>([]);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [globalError, setGlobalError] = useState("");

  const doneCount = useMemo(() => items.filter((item) => item.state === "done").length, [items]);

  async function ensureBatch(): Promise<string> {
    if (batchId) return batchId;
    const response = await fetch("/api/batches", { method: "POST" });
    if (!response.ok) throw new Error(await readError(response));
    const body = (await response.json()) as { batch: { id: string } };
    setBatchId(body.batch.id);
    return body.batch.id;
  }

  async function uploadReadyFiles() {
    setPending(true);
    setGlobalError("");
    try {
      const id = await ensureBatch();
      const readyIndexes = items
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => item.state === "ready" || item.state === "failed");
      let cursor = 0;
      async function worker() {
        while (cursor < readyIndexes.length) {
          const current = readyIndexes[cursor++];
          if (!current) return;
          setItems((value) =>
            value.map((item, index) =>
              index === current.index ? { ...item, state: "uploading", error: undefined } : item,
            ),
          );
          const data = new FormData();
          data.append("file", current.item.file);
          const response = await fetch(`/api/batches/${id}/images`, {
            method: "POST",
            body: data,
          });
          if (!response.ok) {
            const error = await readError(response);
            setItems((value) =>
              value.map((item, index) =>
                index === current.index ? { ...item, state: "failed", error } : item,
              ),
            );
          } else {
            setItems((value) =>
              value.map((item, index) =>
                index === current.index ? { ...item, state: "done" } : item,
              ),
            );
          }
        }
      }
      await Promise.all([worker(), worker()]);
    } catch (error) {
      setGlobalError(error instanceof Error ? error.message : "上传失败");
    } finally {
      setPending(false);
    }
  }

  async function submitBatch() {
    if (!batchId) return;
    setPending(true);
    setGlobalError("");
    const response = await fetch(`/api/batches/${batchId}/submit`, { method: "POST" });
    if (!response.ok) {
      setGlobalError(await readError(response));
      setPending(false);
      return;
    }
    router.push(`/batches/${batchId}`);
    router.refresh();
  }

  return (
    <div className="stack">
      <label className="dropzone">
        <span>
          <ImagePlus aria-hidden size={34} color="#1e5f4c" />
          <h2>选择作业照片</h2>
          <p className="muted">支持 JPEG、PNG、WebP、HEIC/HEIF；每批最多 50 张。</p>
          <span className="button secondary">选择图片</span>
        </span>
        <input
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
          multiple
          capture="environment"
          onChange={(event) => {
            const selected = Array.from(event.target.files ?? []).slice(0, 50);
            setItems(selected.map((file) => ({ file, state: "ready" })));
            setBatchId(null);
            setGlobalError("");
          }}
        />
      </label>

      {items.length > 0 ? (
        <div className="card">
          <div className="card-body stack">
            <div>
              <strong>
                {doneCount}/{items.length} 张已上传
              </strong>
              <div className="progress" style={{ marginTop: 8 }}>
                <span style={{ width: `${(doneCount / items.length) * 100}%` }} />
              </div>
            </div>
            {items.map((item) => (
              <div
                key={`${item.file.name}-${item.file.lastModified}`}
                style={{ display: "flex", justifyContent: "space-between", gap: 16 }}
              >
                <span>
                  {item.file.name}
                  {item.error ? <small className="error">{item.error}</small> : null}
                </span>
                <span className="muted">
                  {item.state === "ready"
                    ? "待上传"
                    : item.state === "uploading"
                      ? "上传中"
                      : item.state === "done"
                        ? "已上传"
                        : "失败"}
                </span>
              </div>
            ))}
            {globalError ? <p className="error">{globalError}</p> : null}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {doneCount < items.length ? (
                <button className="button" onClick={uploadReadyFiles} disabled={pending}>
                  {pending ? (
                    <LoaderCircle aria-hidden size={18} />
                  ) : (
                    <UploadCloud aria-hidden size={18} />
                  )}
                  {pending ? "正在上传…" : doneCount ? "重试失败图片" : "上传图片"}
                </button>
              ) : null}
              {doneCount > 0 && !pending ? (
                <button className="button" onClick={submitBatch}>
                  提交 {doneCount} 张并开始评价
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
