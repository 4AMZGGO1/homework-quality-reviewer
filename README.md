# 作业质量评价平台

中文、移动端优先的自动作业质量评价平台。管理员维护不可变的评价标准版本，用户批量上传作业照片后，Worker 使用服务器现有的 Codex CLI 对每张图片启动独立临时会话，并返回百分制评分与中文评语。

> 这是单机生产版：Web 与 Worker 运行在主机上，PostgreSQL 同时承载业务数据和可靠队列，图片保存在主机持久化目录。应用不配置模型，也不保存 Codex 推理过程。

## 核心能力

- 关闭公开注册的邮箱密码登录；管理员创建、停用、重置用户，首次登录强制改密。
- 版本化评价标准、SHA-256 摘要和可配置及格线；历史批次永不被新标准改写。
- 每批最多 50 张，支持 JPEG、PNG、WebP、HEIC/HEIF；限制 15 MiB、40MP 和 4096px 长边。
- 自动校正方向、移除 EXIF、生成评审图和缩略图，原始存储路径不对外暴露。
- PostgreSQL + pg-boss 可靠队列，串行默认、指数退避、幂等写入、失败重试和删除竞态处理。
- 每张图片执行一次 `codex exec --ephemeral`；不传 `--model`，复用服务器已有认证和配置。
- Codex JSON Schema 与 Zod 双重校验；后端根据标准版本及格线计算 `passed`。
- 管理端标准、账号、全部作业筛选分页；用户端批量上传、实时进度和逐图结果。
- 健康检查、Worker 心跳、受保护的 Prometheus 指标、结构化日志与审计事件。

## 架构

```mermaid
flowchart LR
  U["用户 / 管理员"] --> W["Next.js Web + REST API"]
  W --> P[("PostgreSQL")]
  W --> F["主机持久化图片目录"]
  P --> Q["pg-boss 队列"]
  Q --> K["Node Worker"]
  K --> C["服务器现有 Codex CLI"]
  K --> P
  K --> F
```

关键约束和安全设计见 [架构说明](docs/architecture.md) 与 [Codex 隔离设计](docs/codex-security.md)。

## 本机启动

前置条件：

- Node.js 24 LTS
- pnpm 11.3
- Docker / 兼容的容器运行时
- 已安装并登录、可在当前系统账号下执行的 `codex` CLI

```bash
git clone https://github.com/4AMZGGO1/homework-quality-reviewer.git
cd homework-quality-reviewer
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env
```

本机开发时将 `.env` 中的 `STORAGE_ROOT` 改为仓库外的绝对目录，或临时使用 `./storage`。生成至少 32 字节的 `BETTER_AUTH_SECRET`，随后：

```bash
docker compose up -d postgres
pnpm db:migrate
pnpm codex:doctor
pnpm admin:create -- --email admin@example.com --name 系统管理员
pnpm dev
```

打开 <http://localhost:3000>。`admin:create` 会在终端中隐藏输入初始密码；非交互环境只能通过 `ADMIN_INITIAL_PASSWORD` 提供。

## Codex 调用约定

Worker 使用稳定的非交互命令，不启动实验性 app-server：

```text
codex exec --ephemeral --sandbox read-only --skip-git-repo-check \
  --ignore-rules --json --output-schema <schema> \
  --output-last-message <result> --image <review-image> -
```

命令不包含 `--model`。Worker 启动时必须成功枚举 MCP 配置，并为每个已配置 MCP 注入禁用项；Shell、unified exec、Web Search、Apps、Hooks、多代理和远程插件也被显式关闭。发现工具调用事件、无 thread ID、非法 JSON 或越权输出会失败关闭。

## 常用命令

| 命令                | 用途                                         |
| ------------------- | -------------------------------------------- |
| `pnpm check`        | 格式、Lint、类型、单元测试、许可证和生产构建 |
| `pnpm test:e2e`     | Playwright 完整用户旅程                      |
| `pnpm test:codex`   | 使用本机真实 Codex 的隔离冒烟测试            |
| `pnpm codex:doctor` | 检查 Codex CLI、认证和 MCP 禁用能力          |
| `pnpm db:generate`  | 根据 Drizzle Schema 生成迁移                 |
| `pnpm db:migrate`   | 执行数据库迁移                               |
| `pnpm db:check`     | 检查迁移一致性                               |

CI 使用 `scripts/fake-codex.mjs` 覆盖成功、不可判定、非法 JSON、工具事件、超时和进程退出；真实 Codex 测试只在受控主机上运行。

## 生产部署

生产部署、systemd、反向代理、备份恢复、健康检查与故障排查见 [运维手册](docs/operations.md)。配置模板位于 [`.env.example`](.env.example)，systemd 示例位于 [`deploy/systemd`](deploy/systemd)。

## 安全和贡献

- 安全问题请按 [SECURITY.md](SECURITY.md) 通过 GitHub 私密漏洞报告提交。
- 贡献流程、Conventional Commits 和本地验收要求见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 项目采用 [Apache-2.0](LICENSE)，第三方许可证说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
