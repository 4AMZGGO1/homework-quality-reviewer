const LABELS: Record<string, string> = {
  DRAFT: "草稿",
  QUEUED: "等待评价",
  PROCESSING: "评价中",
  COMPLETED: "已完成",
  PARTIAL_FAILED: "部分失败",
  UPLOADED: "已上传",
  GRADED: "已评分",
  UNGRADABLE: "无法判定",
  FAILED: "失败",
};

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "COMPLETED" || status === "GRADED"
      ? "success"
      : status === "FAILED" || status === "PARTIAL_FAILED"
        ? "danger"
        : status === "UNGRADABLE" || status === "PROCESSING"
          ? "warning"
          : "";
  return <span className={`status ${tone}`}>{LABELS[status] ?? status}</span>;
}
