import { desc } from "@homework/db";
import { db, rubricVersion } from "@homework/db";

import { RubricManager } from "./rubric-manager";
import { AppShell } from "@/components/app-shell";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "评价标准" };
export const dynamic = "force-dynamic";

export default async function RubricsPage() {
  const session = await requireAdmin();
  const versions = await db
    .select()
    .from(rubricVersion)
    .orderBy(desc(rubricVersion.version))
    .limit(100);
  return (
    <AppShell session={session}>
      <div className="page-header">
        <div>
          <p className="eyebrow">RUBRIC CONTROL</p>
          <h1>评价标准</h1>
          <p className="lede">批次绑定创建时的版本，后续修改不会改写历史结果。</p>
        </div>
      </div>
      <RubricManager versions={versions} />
    </AppShell>
  );
}
