"use client";

import { RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { StatusBadge } from "@/components/status-badge";

type BatchDto = {
  id: string;
  status: string;
  userId: string;
  userName: string;
  userEmail: string;
  rubricVersion: number;
  promptSha256: string;
  passScore: number;
  createdAt: string | Date;
  submittedAt: string | Date | null;
};

type ImageDto = {
  id: string;
  originalName: string;
  status: string;
  score: number | null;
  passed: boolean | null;
  comment: string | null;
  attemptCount: number;
  lastErrorCode: string | null;
  createdAt: string | Date;
};

type Detail = { batch: BatchDto; images: ImageDto[] };

const TERMINAL = new Set(["COMPLETED", "PARTIAL_FAILED"]);

export function BatchDetail({ initial }: { initial: Detail }) {
  const router = useRouter();
  const [detail, setDetail] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (TERMINAL.has(detail.batch.status) || detail.batch.status === "DRAFT") return;
    const timer = window.setInterval(() => {
      void (async () => {
        const response = await fetch(`/api/batches/${detail.batch.id}`, { cache: "no-store" });
        if (response.ok) setDetail((await response.json()) as Detail);
      })();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [detail.batch.id, detail.batch.status]);

  const progress = useMemo(() => {
    const terminal = detail.images.filter((image) =>
      ["GRADED", "UNGRADABLE", "FAILED"].includes(image.status),
    ).length;
    return detail.images.length ? Math.round((terminal / detail.images.length) * 100) : 0;
  }, [detail.images]);

  return (
    <div className="stack" style={{ gap: 28 }}>
      <div className="card">
        <div className="card-body">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            <div>
              <StatusBadge status={detail.batch.status} />
              <p className="muted" style={{ margin: "10px 0 0" }}>
                标准 v{detail.batch.rubricVersion} · 合格线 {detail.batch.passScore} 分 ·{" "}
                {detail.images.length} 张图片
              </p>
            </div>
            <button
              className="button danger"
              type="button"
              disabled={pending}
              onClick={async () => {
                if (!window.confirm("确认删除整个批次？图片与评价结果将无法恢复。")) return;
                setPending(true);
                const response = await fetch(`/api/batches/${detail.batch.id}`, {
                  method: "DELETE",
                });
                if (!response.ok) {
                  setError("删除失败，请稍后重试");
                  setPending(false);
                  return;
                }
                router.replace("/batches");
                router.refresh();
              }}
            >
              <Trash2 aria-hidden size={17} />
              删除批次
            </button>
          </div>
          {!TERMINAL.has(detail.batch.status) && detail.batch.status !== "DRAFT" ? (
            <div style={{ marginTop: 18 }}>
              <div className="progress">
                <span style={{ width: `${progress}%` }} />
              </div>
              <small className="muted">已完成 {progress}% · 页面会自动刷新</small>
            </div>
          ) : null}
          {error ? <p className="error">{error}</p> : null}
        </div>
      </div>

      <div className="image-grid">
        {detail.images.map((image, index) => (
          <article className="card image-card" key={image.id}>
            {/* Authorized endpoint intentionally used instead of public/static storage. */}
            <img
              src={`/api/images/${image.id}/content?variant=thumbnail`}
              alt={`作业图片 ${index + 1}`}
              loading="lazy"
            />
            <div className="card-body stack">
              <div
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
              >
                <StatusBadge status={image.status} />
                {image.score !== null ? <span className="score">{image.score}</span> : null}
              </div>
              {image.passed !== null ? (
                <strong style={{ color: image.passed ? "var(--success)" : "var(--danger)" }}>
                  {image.passed ? "合格" : "不合格"}
                </strong>
              ) : null}
              <p className={image.comment ? "" : "muted"}>
                {image.comment ??
                  (image.status === "FAILED"
                    ? "系统评价失败，可以重新尝试。"
                    : "正在等待评价结果…")}
              </p>
              <a
                className="button secondary"
                href={`/api/images/${image.id}/content?variant=review`}
                target="_blank"
                rel="noreferrer"
              >
                查看大图
              </a>
              {image.status === "FAILED" ? (
                <button
                  className="button"
                  type="button"
                  onClick={async () => {
                    setPending(true);
                    const response = await fetch(`/api/images/${image.id}/retry`, {
                      method: "POST",
                    });
                    setPending(false);
                    if (response.ok) {
                      setDetail((value) => ({
                        ...value,
                        images: value.images.map((row) =>
                          row.id === image.id ? { ...row, status: "QUEUED" } : row,
                        ),
                      }));
                    }
                  }}
                >
                  <RefreshCw aria-hidden size={17} />
                  重试
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
