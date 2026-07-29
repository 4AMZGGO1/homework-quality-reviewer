# 生产运维手册

## 目录和系统账号

推荐使用专用、不可登录的系统账号 `homework-reviewer`：

```text
/opt/homework-quality-reviewer              应用代码，只读
/etc/homework-quality-reviewer/app.env      环境变量，0600
/var/lib/homework-quality-reviewer/images   图片，0750
/var/lib/homework-quality-reviewer          Codex 系统账号 HOME
/var/backups/homework-quality-reviewer      备份，0700
```

Worker 与 Web 可以使用同一系统账号，但只有 Worker 需要读取该账号 HOME 下的 Codex 认证。确认该账号执行 `codex --version` 和一次非交互请求都成功。不要把 Codex 认证内容复制到 `.env`。

## 安装和升级

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm db:check
pnpm db:migrate
pnpm build
pnpm codex:doctor
```

首次部署：

```bash
ADMIN_INITIAL_PASSWORD='<从安全通道提供>' \
  pnpm admin:create -- --email admin@example.com --name 系统管理员
```

随后安装 `deploy/systemd/*.service`，根据主机修改 `WorkingDirectory`、`ExecStart` 和 `User`，再执行：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now homework-web homework-worker
```

升级顺序：

1. 备份数据库和图片。
2. 停止 Web 与 Worker。
3. 部署锁定的代码和依赖。
4. 执行迁移与生产构建。
5. 先启动 Worker，再启动 Web。
6. 检查 readiness 和一次受控上传。

## 反向代理

TLS 在 Nginx、Caddy 或同等代理终止，向 `127.0.0.1:3000` 转发。必须保留 `Host`、`X-Forwarded-Host`、`X-Forwarded-Proto` 和请求体流，并把单请求体上限设置为至少 16 MiB。`APP_URL` 与 `BETTER_AUTH_URL` 必须是用户实际访问的 HTTPS 源。

应用的 CSP、SameSite Cookie 和来源检查假设代理不会伪造 `Host`。只信任由受控代理注入的 `X-Forwarded-*`。

## 健康检查和指标

- `GET /api/health/live`：Web 进程存活。
- `GET /api/health/ready`：数据库可用且最近 45 秒内存在 Worker 心跳。
- `GET /api/admin/metrics`：管理员会话保护的 Prometheus 文本指标。

readiness 返回 `503 degraded` 通常表示 Worker 未运行、Codex 检查失败或心跳写入失败。查看：

```bash
journalctl -u homework-worker -n 200 --no-pager
pnpm codex:doctor
```

## 备份

备份必须把 PostgreSQL 与图片目录作为一个恢复点。最简单且一致的方式是在短维护窗口停止 Web 和 Worker：

```bash
sudo systemctl stop homework-web homework-worker
DATABASE_URL='postgresql://…' \
STORAGE_ROOT='/var/lib/homework-quality-reviewer/images' \
BACKUP_DIR='/var/backups/homework-quality-reviewer' \
  ./scripts/backup.sh
sudo systemctl start homework-worker homework-web
```

备份目录包含 `database.dump`、`images.tar.gz` 和校验文件。定期把备份复制到受控的异机介质，并实际演练恢复。

## 恢复

恢复会覆盖数据库和图片，必须在隔离环境先验证：

1. 停止 Web 和 Worker。
2. 校验备份：`sha256sum -c SHA256SUMS`。
3. 将现有数据库和图片目录保留为回退副本。
4. 恢复数据库：

   ```bash
   pg_restore --clean --if-exists --no-owner --dbname "$DATABASE_URL" database.dump
   ```

5. 将 `images.tar.gz` 解压到一个新的空目录，检查属主和 `0750/0640` 权限，再原子切换为 `STORAGE_ROOT`。
6. 执行 `pnpm db:migrate`，启动 Worker 与 Web，检查 readiness 和历史图片。

不要直接解压到非空的生产图片目录；这样会留下不属于恢复点的孤儿文件。

## 故障排查

### Worker 拒绝启动

- 确认 systemd 服务的 `HOME` 与完成 Codex 登录时一致。
- 用服务账号运行 `pnpm codex:doctor`。
- `MCP_DISCOVERY_FAILED` 表示无法枚举并确认禁用所有 MCP；修复 Codex 配置或 CLI 版本后再启动。
- `CODEX_CONCURRENCY` 只允许 1–4，默认保持 1。

### 图片上传失败

- 检查反向代理请求体上限和磁盘空间。
- 确认 `STORAGE_ROOT` 是绝对路径且服务账号可写。
- 415 表示文件魔数不是受支持图片；422 表示解码失败；413 表示字节或像素超限。

### 任务长时间排队

- readiness 中 Worker 必须为 `ok`。
- 查看 Worker 日志中的 `CODEX_PROCESS_FAILED`、`CODEX_TOOL_EVENT` 或超时。
- 不要直接修改 pg-boss 表；在管理页面对最终失败项使用“重试”。

### 灾难恢复后图片缺失

数据库和图片必须来自同一备份目录。对数据库中的相对路径进行只读核对，禁止把缺失路径自动指向仓库或系统其他目录。
