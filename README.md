# custom-web-project

pnpm monorepo，包含三个应用：

| 目录 | 说明 | 端口（开发） |
|---|---|---|
| `apps/web-server` | NestJS 12 + TypeORM + MySQL + Redis 的 API 服务 | 3000（HTTP，WebSocket 同端口 `/message` 命名空间） |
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
| `pnpm --filter web-server typeorm:run` | 执行数据库迁移（先 `pnpm build`） |
| `pnpm --filter web-server seed` | 写入基础数据（资源键、AI 服务类型、省市区），幂等 |
| `pnpm --filter web-server start:prod` | 生产启动：迁移 → 基础数据 → 启动服务 |
| `pnpm e2e` | 起测试库 → 迁移与基础数据 → 构建 → 跑全部 e2e → 清理测试库 |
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
| `LWS_JWT_SECRET` | JWT 签名密钥，必填，至少 32 个字符，用 `node -p "require('crypto').randomBytes(32).toString('hex')"` 生成 |
| `LWS_PORT` | HTTP 端口，默认 3000（WebSocket 同端口） |
| `LWS_SWAGGER_ENABLED` | `1` 开启 Swagger；未设置时仅非 production 环境开启 |
| `LWS_CORS_ORIGINS` | 逗号分隔的跨域来源白名单；留空表示仅同源 |
| `LWS_EXPORT_ALLOWED_HOSTS` | BI/文件导出（puppeteer）允许访问的主机白名单，逗号分隔；缺省为 `LWS_PROTOCOL://LWS_HOST` |
| `LWS_PROTOCOL` / `LWS_HOST` | 对外访问协议与域名，用于拼接回调地址和导出白名单缺省值 |

`.env*` 均被 git 忽略，仅 `.env.example` 入库。

### 数据库结构

- 表结构由迁移管理，`src/migration/1797687511227-Init.ts` 是基线迁移：53 张表，全部带 `IF NOT EXISTS`，可以在已有数据的库上重复执行。
- 生产环境保持 `LWS_DB_SYNCHRONIZE=0`，部署时先 `typeorm:run` 再 `seed`，`start:prod` 已按此顺序执行。
- `seed` 只补缺失的行：资源键、AI 服务类型、省市区（`src/seed/data/area.json`，3637 条），重复执行不会改动已有数据；遇到同名但 key 不同的历史资源时跳过并打印警告。
- 历史库的资源 key 是串行命名（`users-read`），代码里的权限键是下划线形式（`users_read`）。`1797704479586-RenameLegacyResourceKeys.ts` 把旧 key 原地改名，角色绑定不受影响；`setting-create/update/delete` 三条合并为 `setting_write`。全新数据库上它不做任何事。
- `1797707438884-AddWeixinPayApiV3Credentials.ts` 给支付配置加上 API v3 凭证列，并把三个不再使用的 v2 列放宽为可空。
- TypeORM 1.x 默认拒绝 `where` 里出现 `undefined`；数据源用 `invalidWhereValuesBehavior` 保留了 0.3 的语义（忽略 `undefined`，`null` 匹配 `IS NULL`）。

### 导出用的浏览器

BI 与文件导出依赖 puppeteer 自带的 Chrome，安装依赖时自动下载到 `~/.cache/puppeteer`。下载失败或超时后可以单独重试：

```
pnpm --filter web-server exec puppeteer browsers install chrome
```

命令输出里列出的下载地址很慢时，可以把该文件手工下载并解压到 `~/.cache/puppeteer/chrome/<平台>-<版本>`（`chrome-headless-shell` 同理）；`PUPPETEER_DOWNLOAD_BASE_URL` 可指向镜像站，但镜像站不一定同步最新版本。

## 微信支付

支付走 API v3，由 `src/weixin-platform/wechat-pay/wechat-pay.client.ts` 直接实现（请求签名、应答验签、通知验签与解密），不再依赖第三方 SDK。每个商户在「微信支付」页面配置：

| 配置项 | 来源（商户平台 → 账户中心 → API 安全） |
|---|---|
| 商户号 mchid | 产品中心 → 开发配置 |
| APIv3 密钥 | 设置 APIv3 密钥，32 个字符 |
| 商户 API 证书序列号 | 申请 API 证书后得到，同时下载 `apiclient_key.pem` |
| 商户 API 私钥 | 上传 `apiclient_key.pem` |
| 微信支付公钥 ID | 申请微信支付公钥后得到，形如 `PUB_KEY_ID_...` |
| 微信支付公钥 | 上传公钥文件（使用平台证书模式时填平台证书序列号与证书公钥） |

- 通知地址：`https://<域名>/api/weixin-platform/pay-center/notify/commonPay/<appid>/<mchid>`（退款通知把 `commonPay` 换成 `refund`）。验签失败返回 401，商户未配置返回 503，微信会据此重试。
- 已实现：JSAPI / 小程序下单与支付参数（`POST /api/weixin-platform/pay-center/payParams/:appid/:mchid`）、订单查询与关闭、申请与查询退款。
- 签名与加解密有单测和真实链路的回调用例，但没有连过微信支付的真实环境；首次上线前请用测试商户跑一笔小额支付。

## 暂缓的升级

- **TypeScript 7**：`typescript-eslint`（三个应用的 lint 门槛）支持到 6.0，`vue-tsc` 与 `ts-node` 依赖 7 已移除的 JS 编译器 API。当前停在 6.0.3。
- **vite-plugin-pages → vue-router 内置的文件路由**：vue-router 5 已可用且零破坏性变更，但路由命名规则不同，需要单独迁移。
- **monaco-editor 的真实渲染**：只在阿里云 OCR 结果弹窗中使用，e2e 无法打开该弹窗（需要真实凭证）；升级时用 Chromium 手工验证过。

## 安全模型

- **认证**：全局 `JwtAuthGuard` 默认保护所有路由，公开接口用 `@Public()` 显式标注（登录、验证码、初始化、回调、静态文件、省市区等）。
- **授权**：每条路由必须声明访问规则，三选一：`@Public()`（匿名可访问）、`@AuthenticatedOnly()`（登录即可，用于自助类接口）、`@RequirePermissions('users_read')`（角色需绑定对应的 `resource.key`；超级管理员直通）。`LWS_AUTH_STRICT_PERMISSIONS`（缺省 `1`）下未声明的路由一律 403（错误码 11017），所以新增接口要先声明；`GET /api/authz/routes` 返回全量清单，e2e 断言未声明数量为 0。
- **权限键登记**：服务启动时按代码里的声明把缺失的权限键写入 `resource`（`source=code`，按 key 前缀填 `module`），中文名来自 `apps/web-server/src/iam/authz/permission-catalogue.ts`，没登记中文名的键以 key 作为名称；代码里已移除的键回落为 `manual`。控制台不能删除代码声明的键，也不能改它的 key。管理类模块统一为 `<模块>_read`（GET）、`<模块>_write`（POST/PUT/PATCH）、`<模块>_delete`（DELETE）：users、roles、resources、department、setting、weixin、fs、ai、bi、forum（板块）、mall；另有 `file_read`/`file_write`（上传）与 `audit_read`（审计查询、路由清单）。订单、购物车、评价、帖子、评论、聊天、AI 会话、地址、账号绑定等自助接口仅要求登录。
- **访问条件（ABAC）**：角色可带访问条件，守卫逐个授予了该权限的角色求值，任何一个满足即放行（多角色取并集）。条件有三个维度：访问时段（按 `LWS_AUTH_TIMEZONE` 判断，缺省 Asia/Shanghai；结束早于开始表示跨夜，不勾选星期表示每天）、来源网络（允许与禁止的 IP 或网段，禁止优先）、来源系统（多系统接入后生效）。无法识别的条件按不满足处理。被条件拦下时返回 403、错误码 11023，`details.reason` 写明是哪个角色、哪个维度没过，审计事件里记同样的原因。
- **两级规则**：角色级条件对该角色的所有授权生效；单条授权（角色↔权限）可以在角色的 `rules` 里按维度覆盖：不写的维度继承角色，写 `null` 表示该维度不限制，写具体值表示单独设置。`POST/PUT /api/roles` 带 `rules` 即整体替换；某个权限从角色里移除时，它的规则一并删除。数据范围（`scope`）同样两级：`all` 全部、`custom` 自定义部门、`dept` 本部门、`dept_and_below` 本部门及以下、`self` 仅本人，多个放行角色的范围取并集。
- **数据范围的落地**：守卫把合并后的范围挂在请求上，`DataScopeService` 把它换算成“本人，或属于这些部门”（本部门及以下会在内存里按部门树展开）。接口用 `@DataScoped()` 标记自己已接入，`GET /api/authz/routes` 的 `dataScoped` 字段如实反映，e2e 守着这几个标记。已接入：用户管理的列表、分页、详情、编辑、删除、重置密码；商城订单的管理列表；数据分析的数据管理（列表、分页、详情、编辑、删除）。列表按范围过滤，单条记录在读取和改动前校验归属，超出范围返回 403（错误码 11024）。没接入的接口不受数据范围影响，默认能看全部——控制台的角色表单里也这样提示。
- **权限诊断**：`GET /api/authz/explain?permission=<key>&userId=<id>` 逐个角色给出是否授予、合并后的条件、当前是否放行、未通过的原因和数据范围；解释他人需要 `audit_read`。控制台在 用户中心 > 权限诊断。
- **多系统**：系统登记在 `iam_system`，内置 `console`（控制台）和 `client`（客户端），外部系统在 用户中心 > 接入系统 登记（只能登记外部系统；内置系统不能删除，控制台不能停用）。账号能否登录某个系统是多对多的授权（`iam_account_system`）：管理员创建的员工默认可登录控制台和客户端，自助注册的客户默认只有客户端，在用户表单的“可登录系统”里调整。登录请求可以用 `system` 指定目标系统；缺省取账号有权登录的第一个系统（密码登录优先控制台，短信、微信、code 登录优先客户端），无权登录时 403（错误码 11027）。会话绑定这个系统（`iam_session.systemCode`，登录审计事件同样记录）：带权限声明的路由属于控制台，其它系统的会话调用它们返回 403（错误码 11028）；自助类接口对任何系统的会话开放。角色归属一个系统（缺省控制台，清空表示对所有系统生效），只有在请求来自该系统时角色的授权才生效；角色的“来源系统”条件按会话所属的系统判断。停用的系统既不能登录也不能再把账号或角色归入其中。外部系统通过 OIDC 接入单点登录要建在这一层之上，还没有开始。
- **敏感字段**：手机号等字段由代码里的登记表声明（`SENSITIVE_FIELDS`：字段 → 权限键，目前是 `mobile` → `sensitive_mobile`）。权限键不是挂在路由上而是挂在字段上，启动时同样登记进 `resource`，可以像别的权限一样授予角色、带条件和数据范围。带 `@MaskSensitiveFields()` 的路由会在响应里把没有该权限的账号看到的手机号脱敏成 `138****1234`（含列表、分页、详情、嵌套对象），账号自己的资料始终不脱敏。已接入：用户管理的列表、分页、详情，商城订单的管理列表；自助类接口不脱敏，客户看得到自己的地址和订单。路由清单的 `masksSensitiveFields` 如实反映。
- **高危操作**：删除账号、重置密码、修改角色授权、删除角色、新增/修改/删除支付商户配置标了 `@HighRisk()`（清单的 `highRisk` 字段）。这些路由要求当前会话最近 `LWS_AUTH_HIGH_RISK_WINDOW_SECONDS`（缺省 300）内验证过密码：密码登录算一次验证，短信、微信、code 登录不算；超时或不满足时返回 403（错误码 11025）。`POST /api/auth/reauth` 用当前密码重新验证并把会话标记为刚验证过，密码错误计入登录锁定（错误码 11026）。控制台收到 11025 会弹出验证身份窗口，验证通过后自动重发刚才的请求。`LWS_AUTH_HIGH_RISK_REQUIRED=0` 关闭整条规则。
- **第三方登录**：本系统作为 OAuth2 客户端接入微信开放平台（网站应用扫码）、QQ、钉钉、飞书，各平台按官方文档实现，但只在测试里对着模拟平台跑通过，没有连过真实环境；首次上线前用真实应用各走一遍。平台配置在 系统管理 > 第三方登录（`identity_read` / `identity_write`，改配置属于高危操作）：AppID、AppSecret 保存后不回显，启用需要先填好凭据；接口地址可以覆盖，只在对接测试环境时用。
  - 流程：前端取 `GET /api/auth/identity/:provider/authorize-url` 拿授权地址与 `state`（10 分钟内只能用一次， redis 保存），把浏览器送过去；第三方带 `code` 与 `state` 回到 `GET /api/auth/identity/:provider/callback`，服务端换取账号后登录并 302 回前端；前端自己接住回调时改用 `POST /api/auth/identity/login`。回调回跳只接受 `LWS_WEB_URL` 同源或以 `/` 开头的路径，不会成为开放重定向；接口与前端不同源时必须配置 `LWS_WEB_URL`，回调地址由 `LWS_SERVER_URL`（缺省 `LWS_PROTOCOL://LWS_HOST`）生成。
  - 账号规则：第三方账号与系统账号一对一（`iam_identity`，有 unionId 的平台优先用它）。第一次见到的第三方账号按平台配置决定是否自动注册（缺省不注册，提示先登录再绑定）；已绑定的直接登录到所属账号。登录后的会话属于“客户端”系统（第三方登录没有指定系统时与短信登录一样优先客户端），所以它进不了控制台路由；要让第三方登录进控制台，给账号授予控制台并在授权地址上带 `system=console`。登录后可在 账号绑定 页把第三方账号绑到当前账号（`GET /api/auth/identity/:provider/bind-url` 发起），一个第三方账号只能属于一个系统账号（11032）；解绑不能解掉最后一种登录方式（11033）。
  - 错误码：11030 第三方接口失败或平台未启用，11031 未注册且不自动注册，11032 已绑定其它账号，11033 最后一种登录方式，11034 state 缺失、过期、已用或与本次请求不匹配；回调失败时这些以 `error` 与 `message` 参数带回前端。
- **可信代理**：部署在反向代理后面时配置 `LWS_TRUSTED_PROXIES`（地址或网段，逗号分隔），否则 `request.ip` 是代理地址，`X-Forwarded-For` 一律不采信，审计和“来源网络”条件都不准。地址会先把 IPv4 映射的 IPv6 还原成 IPv4 再判断和记录。
- **权限缓存**：解析结果在 Redis 缓存 `LWS_AUTH_PERMISSION_CACHE_SECONDS`（缺省 60）秒；角色、用户的角色、资源的任何变更都会立即失效，不需要等待过期。
- **账号**：`user.kind` 区分员工（`staff`，后台账号）与客户（`customer`，短信、微信自助注册），会话时长按类型区分。管理员创建的账号默认是员工，客户账号不能分配角色；历史数据按“有用户名、角色或超管标记即员工”回填。员工归属部门（`department`，邻接表，可有多个一级部门），部门可带行政区划代码，供后续按部门、区域划分数据范围；停用的部门不能再归入成员或下级，删除部门前须先移走它的下级和成员。
- **密码**：argon2id 存储。管理员创建账号时设置的密码默认要求首次登录修改，也可以重置非超管用户的密码（`PUT /api/users/:id/password`），重置后该账号的全部会话立即失效。待改密期间除修改密码、退出登录、读取本人信息外的接口一律 403（错误码 11019），控制台弹出不可关闭的改密窗口。本人改密走 `POST /api/auth/password`：需要原密码，新密码受口令策略与历史约束，成功后其它设备上的登录全部失效；原密码错误计入登录锁定次数（错误码 11022）。历史数据里的无盐 sha256 在首次登录成功时自动重哈希，无需迁移。前端传输明文密码（TLS 保障传输安全），服务端负责哈希。
- **限流**：全局 300 次/分钟；验证码发送 5 次/分钟，且单个验证码最多校验 5 次。
- **上传**：单文件最大 20MB，批量最多 10 个。
- **审计**：写操作（POST/PUT/PATCH/DELETE）成功后记录到 `audit_log`（操作人、方法、路径、IP、UA）。生产库没有该表时会记录警告但不影响业务。
- **其他**：helmet 安全头；production 默认关闭 Swagger；未知请求字段一律拒绝（whitelist + forbidNonWhitelisted）；WebSocket 握手校验 token，失败即断开；房间加入校验归属（本人用户房间或本人名下的 AI 会话）。

## 管理后台的设计

前端有一套成文的设计标准：`apps/web-client/DESIGN.md`。它参照主流管控平台的做法，定义了令牌（颜色、字号、间距、圆角、阴影，全部在 `apps/web-client/src/design/tokens.scss`）、外壳（侧栏按"用户中心 / 系统管理"分组、面包屑、搜索、用户菜单，深色模式）、页面结构（一个列表页就是一张卡片：筛选、表格、分页在里面，主操作在标题行右侧；表单对话框、主从页）和交互规则（危险操作二次确认、取消不是错误、筛选条件进 URL）。列表页用 `apps/web-client/src/components/ui/` 里的 `ListPanel`、`QueryFilter`、`FormDialog`、`RowActions`、`usePagination`、`useListQuery` 组装；新增页面必须按标准的第 8 节登记路由、菜单和页面元数据，`pnpm lint` 里的 `design-check` 会拦住写死颜色和 `!important`。用户中心的页面已全部按标准迁移，其它板块的页面仍在逐步迁移。

## 测试

### 单元测试

- 服务端和前端都用 Vitest，配置分别在 `apps/web-server/vitest.config.ts` 和 `apps/web-client/vitest.config.ts`。
- 断言「期望行为」但当前实现不满足的用例，命名为 `[known defect] ...` 并以 `it.skip` 跳过；修复对应缺陷时去掉 skip 即成为回归用例。目前全部清零，可用 `grep -rn "known defect" apps` 复查。
- 覆盖率门槛是棘轮：只能升不能降。调整时同步修改对应配置里的阈值。

### 前端类型检查基线

前端在类型检查恢复可用时有 400 余个历史类型错误，记录在 `apps/web-client/typecheck-baseline.json`。`pnpm --filter web-client typecheck` 的规则是：不允许出现基线之外的文件报错，已有文件的错误数不允许增加。修复了一批错误后运行 `pnpm --filter web-client typecheck:update` 下调基线。

### 端到端测试

- `compose.test.yaml` 启动一次性的 MySQL（3307）和 Redis（6380），每次运行都是全新数据库，结束后连卷一起删除。
- 后端以 `NODE_ENV=test` 运行在 3100，前端用 `vite preview` 以生产构建运行在 4173，`/api` 与 `/socket.io` 通过 `VITE_PROXY_API_TARGET` 代理到测试后端。
- 初始账号由 `apps/web-e2e/src/global-setup.ts` 通过接口创建：用户名 `e2e-admin`，密码取自环境变量 `E2E_ADMIN_PASSWORD`（缺省为 `E2eAdmin@12345`），仅存在于一次性测试库。
- 公众号回调用例使用同一个脚本通过接口创建的公众号应用 `wx-e2e-official-account`，Token 与 EncodingAESKey 都是测试专用值，不会请求微信服务器。
- 微信支付回调用例使用脚本现场生成的一对 RSA 密钥：公钥和私钥文件通过接口上传，商户 `e2e-merchant-0001` 据此创建；平台私钥与 APIv3 密钥写入 `apps/web-e2e/.auth/wechat-pay.json` 供用例签名。同样不会请求微信服务器。
- 文件树与商品分组树有各自的写入用例（根目录新建、层级、重名、整树删除、改名）。
- 前端单测运行在 happy-dom 下，DOMPurify 在其中无法真正净化（读不到节点的标签名），相关用例对它做了 mock；净化行为以真实浏览器为准。
- 失败时保留 trace、截图和录屏，报告在 `apps/web-e2e/playwright-report/`。

首次运行前安装浏览器：`pnpm --filter web-e2e exec playwright install chromium`。

如果 Docker Hub 无法访问，可从可用的镜像源拉取后重新打标签：

```
docker pull docker.m.daocloud.io/library/mysql:8.4 && docker tag docker.m.daocloud.io/library/mysql:8.4 mysql:8.4
docker pull docker.m.daocloud.io/library/redis:7-alpine && docker tag docker.m.daocloud.io/library/redis:7-alpine redis:7-alpine
```

## 依赖安装方式

`.npmrc` 中的 `node-linker=hoisted` 让 pnpm 使用与 npm 相同的扁平 `node_modules`。历史上两个应用直接 import 过未声明的传递依赖（CKEditor 子包、`simple-async-debounce`），这两处已随依赖升级补齐声明或收敛为单个包；切换到 pnpm 默认的隔离布局之前仍需完整审计一遍。

这个布局有两个已知的坑：

- 依赖目录变动后 turbo 的构建缓存不会失效（它的哈希不包含 `node_modules`），用 `pnpm exec turbo run build --force` 强制重新构建。
- 增量安装会残留旧版本的嵌套目录，可能让一个包加载到不兼容的依赖版本（曾导致 TypeORM CLI 启动即崩）。大范围升级依赖后请删掉根目录与各应用的 `node_modules` 再 `pnpm install --frozen-lockfile`，并以干净安装的结果为准。

## 安全

本仓库建立时已清除提交在源码中的密钥（公众号 appsecret、百度/阿里云 AK/SK）。这些密钥在旧仓库历史中仍然可见且旧仓库公开，必须在各平台轮换，并在管理后台更新数据库中的对应记录。`.env.prod` 不再入库。
