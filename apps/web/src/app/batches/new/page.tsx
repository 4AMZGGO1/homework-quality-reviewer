import { eq } from "@homework/db";
import { db, rubricVersion } from "@homework/db";

import { UploadForm } from "./upload-form";
import { AppShell } from "@/components/app-shell";
import { requireReadyUser } from "@/lib/session";

export const metadata = { title: "上传作业" };
export const dynamic = "force-dynamic";

export default async function NewBatchPage() {
  const session = await requireReadyUser();
  const [activeRubric] = await db
    .select({
      version: rubricVersion.version,
      passScore: rubricVersion.passScore,
    })
    .from(rubricVersion)
    .where(eq(rubricVersion.isActive, true))
    .limit(1);

  return (
    <AppShell session={session}>
      <div className="page-header">
        <div>
          <p className="eyebrow">NEW SUBMISSION</p>
          <h1>上传作业</h1>
          <p className="lede">
            {activeRubric
              ? `本批次将固定使用标准 v${activeRubric.version}，合格线 ${activeRubric.passScore} 分。`
              : "管理员尚未配置评价标准，暂时不能提交作业。"}
          </p>
        </div>
      </div>
      {activeRubric ? (
        <UploadForm />
      ) : (
        <div className="card empty">
          <h2>等待管理员配置标准</h2>
          <p className="muted">标准激活后即可开始上传。</p>
        </div>
      )}
    </AppShell>
  );
}
