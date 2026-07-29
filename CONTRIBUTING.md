# 贡献指南

## 开发流程

1. 从最新 `main` 创建 `agent/<topic>` 或 `feature/<topic>` 分支。
2. 保持提交原子化，使用 Conventional Commits，例如 `feat(worker): isolate codex execution`。
3. 提交前运行 `pnpm check`；涉及完整用户流程时再运行 `pnpm test:e2e`。
4. 涉及 Codex 隔离、参数或输出解析时，必须额外运行 `pnpm test:codex`。
5. 创建 Draft PR，说明风险、迁移和验证结果；检查全绿后标记 Ready for Review。

允许的常用提交类型包括 `feat`、`fix`、`test`、`docs`、`chore`、`ci`、`refactor` 和 `security`。

## 数据库变更

修改 `packages/db/src/schema.ts` 后：

```bash
pnpm db:generate
pnpm db:check
pnpm db:migrate
```

迁移必须可在空数据库和已有数据库上重复验证。禁止手工改写已经发布的迁移。

## 安全要求

- 不提交 `.env`、Codex 配置、认证文件、真实作业图片或 Playwright 产物。
- 不在日志、PR 或测试夹具中写入真实用户数据。
- 模型不可决定是否合格；只输出分数和评语，后端派生及格状态。
- 任何新增 Codex 参数都必须证明不会启用工具、网络、MCP、Apps 或远程插件。
- 新增生产依赖后运行 `pnpm licenses:check` 和 `pnpm audit --prod --audit-level high`。
