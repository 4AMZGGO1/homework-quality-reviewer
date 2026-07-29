# 架构与领域约束

## 组件

- `apps/web`：Next.js 16 App Router、React 19、Better Auth、REST API 和管理/用户页面。
- `apps/worker`：独立 Node 进程，从 pg-boss 串行消费图片任务并启动 Codex CLI。
- `packages/core`：领域状态、公开类型、Zod Schema、JSON Schema 和评分派生规则。
- `packages/db`：Drizzle Schema、PostgreSQL 连接和版本化迁移。

Web 与 Worker 必须以不同进程运行。Worker 所在系统账号必须已经完成 Codex 登录；Web 不接触 Codex 凭据。

## 核心状态

批次状态：

```text
DRAFT -> QUEUED -> PROCESSING -> COMPLETED
                            \-> PARTIAL_FAILED
任意可删除状态 -> DELETING -> 物理清理
```

图片状态：

```text
UPLOADED -> QUEUED -> PROCESSING -> GRADED
                              \-> UNGRADABLE
                              \-> FAILED -> QUEUED（人工重试）
```

`UNGRADABLE` 的 `score` 和 `passed` 均为 `null`。`passed` 永远不接受模型输出，仅由后端以 `score >= rubricVersion.passScore` 计算。

## 标准一致性

标准版本包含提示词、及格线、SHA-256、创建人和激活时间。版本创建后不可编辑；“修改”实际上创建新版本，重新激活旧版本也不会改变历史记录。

草稿批次创建时绑定当前标准版本。提交批次时，在同一 PostgreSQL 事务内：

1. 验证批次仍为草稿且至少有一张图片。
2. 将批次与图片改为排队状态。
3. 通过 pg-boss 的 Drizzle 事务适配器创建每图一任务。
4. 写入只包含操作者、目标和标准摘要的审计事件。

任务只携带 `imageId`。Worker 始终从数据库重新读取图片、批次和不可变标准版本，防止任务负载篡改标准。

## 图片生命周期

- 服务端根据文件魔数判断类型，不信任扩展名或请求 `Content-Type`。
- HEIC/HEIF 解码后与其他格式统一进入 Sharp。
- 自动旋转、扁平化、转 sRGB、移除元数据，输出 JPEG 评审图和缩略图。
- 对象目录使用 UUID，数据库只保存相对路径；路径解析必须保持在 `STORAGE_ROOT` 内。
- 图片只能通过鉴权 API 读取。用户只能访问自己的图片，管理员可访问全部图片。
- 未提交草稿超过 24 小时后由 Worker 清理；批次删除会取消待处理任务并移除目录。

## 删除和幂等

处理中删除先把批次置为 `DELETING`，页面和查询立即隐藏该批次。待处理任务被取消；已经运行的 Codex 进程可以结束，但 Worker 在写入前再次检查批次状态并丢弃结果。成功写入只允许从 `PROCESSING` 更新，重复队列投递不会覆盖已完成结果。
