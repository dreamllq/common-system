# custom-web-project

pnpm monorepo，包含三个应用：

| 目录 | 说明 | 端口（开发） |
|---|---|---|
| `apps/web-server` | NestJS 9 + TypeORM + MySQL + Redis 的 API 服务 | 3000（HTTP）/ 3001（WebSocket） |
| `apps/web-client` | Vue 3 + Vite + Element Plus 的运营管理后台 | 5173 |
| `apps/web-e2e` | Playwright 端到端测试 | 见「端到端测试」 |

## 环境要求

- Node 22（见 `.nvmrc`）
- pnpm 10（`packageManager` 字段已声明，corepack 会自动使用）
- Docker：仅端到端测试需要

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm install` | 安装依赖 |
| `pnpm dev` | 并行启动前后端开发服务器 |
| `pnpm lint` | 三个应用一起跑 ESLint |
| `pnpm typecheck` | 三个应用一起跑类型检查 |
| `pnpm test` / `pnpm test:cov` | 单元测试 / 带覆盖率门槛 |
| `pnpm build` | 构建前后端 |
| `pnpm e2e` | 起测试库 → 构建 → 跑全部 e2e → 清理测试库 |
| `pnpm e2e -- --grep @smoke` | 只跑冒烟用例 |
| `pnpm e2e:ui` | Playwright UI 模式 |
| `pnpm --filter web-client generate` | 后端运行中时，按 Swagger 重新生成前端 API SDK |

## 服务端配置

复制 `apps/web-server/.env.example` 为 `.env` 并按需修改。服务启动时会校验必填项，缺失或非法会直接启动失败。

| 变量 | 说明 |
|---|---|
| `LWS_MYSQL_HOST` / `LWS_MYSQL_PORT` / `LWS_MYSQL_USERNAME` / `LWS_MYSQL_PASSWORD` / `LWS_MYSQL_DATABASE` | MySQL 连接 |
| `LWS_REDIS_HOST` / `LWS_REDIS_PORT` / `LWS_REDIS_DB` | Redis 连接 |
| `LWS_DB_SYNCHRONIZE` | `1` 时 TypeORM 按实体自动同步表结构，仅用于开发和测试 |
| `LWS_PORT` | HTTP 端口，默认 3000 |
| `LWS_WS_PORT` | WebSocket 端口，默认 3001 |

`.env*` 均被 git 忽略，仅 `.env.example` 入库。

## 测试

### 单元测试

- 服务端用 Jest，配置在 `apps/web-server/jest.config.js`；前端用 Vitest，配置在 `apps/web-client/vitest.config.ts`。
- 断言「期望行为」但当前实现不满足的用例，命名为 `[known defect] ...` 并以 `it.skip` / `it.skip` 跳过；修复对应缺陷时去掉 skip 即成为回归用例。可用 `grep -rn "known defect" apps` 查看清单。
- 覆盖率门槛是棘轮：只能升不能降。调整时同步修改对应配置里的阈值。

### 前端类型检查基线

前端在类型检查恢复可用时有 400 余个历史类型错误，记录在 `apps/web-client/typecheck-baseline.json`。`pnpm --filter web-client typecheck` 的规则是：不允许出现基线之外的文件报错，已有文件的错误数不允许增加。修复了一批错误后运行 `pnpm --filter web-client typecheck:update` 下调基线。

### 端到端测试

- `compose.test.yaml` 启动一次性的 MySQL（3307）和 Redis（6380），每次运行都是全新数据库，结束后连卷一起删除。
- 后端以 `NODE_ENV=test` 运行在 3100 / 3101，前端用 `vite preview` 以生产构建运行在 4173，`/api` 与 `/socket.io` 通过 `VITE_PROXY_API_TARGET`、`VITE_PROXY_WS_TARGET` 代理到测试后端。
- 初始账号由 `apps/web-e2e/src/global-setup.ts` 通过接口创建：用户名 `e2e-admin`，密码取自环境变量 `E2E_ADMIN_PASSWORD`（缺省为 `E2eAdmin@12345`）。
- 失败时保留 trace、截图和录屏，报告在 `apps/web-e2e/playwright-report/`。

首次运行前安装浏览器：`pnpm --filter web-e2e exec playwright install chromium`。

如果 Docker Hub 无法访问，可从可用的镜像源拉取后重新打标签：

```
docker pull docker.m.daocloud.io/library/mysql:8.4 && docker tag docker.m.daocloud.io/library/mysql:8.4 mysql:8.4
docker pull docker.m.daocloud.io/library/redis:7-alpine && docker tag docker.m.daocloud.io/library/redis:7-alpine redis:7-alpine
```

## 依赖安装方式

`.npmrc` 中的 `node-linker=hoisted` 让 pnpm 使用与 npm 相同的扁平 `node_modules`。两个历史应用存在幽灵依赖（直接 import 了未声明的传递依赖），切换到 pnpm 默认的隔离布局前需要先补全声明。

## 安全

本仓库建立时已清除提交在源码中的密钥（公众号 appsecret、百度/阿里云 AK/SK）。这些密钥在旧仓库历史中仍然可见，必须在各平台轮换。`.env.prod` 不再入库。

## 仓库历史

本仓库从两个旧仓库的代码快照起步，未并入旧的提交历史：

- web-server：`dreamllq/web-server` 的 `a692ef9`
- web-client：`dreamllq/web-client` 的 `17900af`
