"use client";

import { CheckCircle2, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Rubric = {
  id: string;
  version: number;
  prompt: string;
  promptSha256: string;
  passScore: number;
  isActive: boolean;
  createdAt: Date | string;
};

export function RubricManager({ versions }: { versions: Rubric[] }) {
  const router = useRouter();
  const active = versions.find((version) => version.isActive);
  const [prompt, setPrompt] = useState(active?.prompt ?? "");
  const [passScore, setPassScore] = useState(active?.passScore ?? 60);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div className="grid admin-grid">
      <section className="card">
        <div className="card-body">
          <form
            className="stack"
            onSubmit={async (event) => {
              event.preventDefault();
              setPending(true);
              setError("");
              const response = await fetch("/api/admin/rubrics", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ prompt, passScore }),
              });
              setPending(false);
              if (!response.ok) {
                const body = (await response.json()) as { error?: { message?: string } };
                setError(body.error?.message ?? "保存失败");
                return;
              }
              router.refresh();
            }}
          >
            <div>
              <p className="eyebrow">ACTIVE RUBRIC</p>
              <h2>{active ? `编辑标准 v${active.version}` : "创建首个评价标准"}</h2>
              <p className="muted">保存会生成不可变的新版本，并立即用于之后创建的批次。</p>
            </div>
            <div className="field">
              <label htmlFor="prompt">评价提示词</label>
              <textarea
                id="prompt"
                value={prompt}
                maxLength={12_000}
                required
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="请描述合格作业的可观察标准、评分规则和评语要求。"
              />
              <small className="muted">{prompt.length}/12,000 字符</small>
            </div>
            <div className="field">
              <label htmlFor="passScore">合格线</label>
              <input
                id="passScore"
                type="number"
                min={0}
                max={100}
                value={passScore}
                onChange={(event) => setPassScore(Number(event.target.value))}
              />
            </div>
            {error ? <p className="error">{error}</p> : null}
            <button
              className="button"
              type="submit"
              disabled={pending || prompt.trim().length < 20}
            >
              <CheckCircle2 aria-hidden size={18} />
              {pending ? "正在保存…" : "生成并激活新版本"}
            </button>
          </form>
        </div>
      </section>
      <aside className="card">
        <div className="card-body">
          <h2>版本历史</h2>
          <div className="stack">
            {versions.length === 0 ? <p className="muted">暂无版本</p> : null}
            {versions.map((version) => (
              <div
                key={version.id}
                style={{ borderBottom: "1px solid var(--line)", paddingBottom: 14 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <strong>v{version.version}</strong>
                  {version.isActive ? <span className="status success">当前</span> : null}
                </div>
                <small className="muted">
                  合格线 {version.passScore} · {version.promptSha256.slice(0, 10)}
                </small>
                {!version.isActive ? (
                  <button
                    className="button secondary"
                    type="button"
                    style={{ marginTop: 9, width: "100%" }}
                    onClick={async () => {
                      await fetch(`/api/admin/rubrics/${version.id}/activate`, { method: "POST" });
                      router.refresh();
                    }}
                  >
                    <RotateCcw aria-hidden size={16} />
                    重新激活
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
