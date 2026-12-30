# 管理控制台设计标准

本文件是 `apps/web-client` 的设计与交互标准。新增页面、改造页面、封装组件都以本文件为准；`pnpm lint` 里的 `node scripts/design-check.mjs` 会拦住写死颜色和 `!important` 的样式。

技术栈：Vue 3 + Element Plus + 设计令牌（SCSS 变量）。不引入第二套组件库。

---

## 1. 设计原则

1. **管控平台先要可读、可信、不出错**。信息密度偏高但不拥挤；颜色只用来表达状态和层级，不做装饰。
2. **结构靠边框，不靠阴影**。卡片用 1px 边框，阴影只给浮层（对话框、下拉、命令面板）。
3. **一切来自令牌**。颜色、字号、间距、圆角、阴影只用 `src/design/tokens.scss` 里的变量；组件里不写十六进制色、`rgb()`、`!important`。
4. **危险操作必须说明后果**。删除、重置、停用、解绑等不可逆或影响他人的操作，确认框要写清楚"会发生什么"，并用红色确认按钮。
5. **每个页面只回答一个问题**。标题说清这是什么，描述说清在这里能做什么，主操作只有一个。
6. **状态永远可见**。加载、空数据、无权限、失败都要有明确的状态，不留空白区域。

---

## 2. 令牌

全部定义在 `src/design/tokens.scss`，`element.scss` 把它们映射到 Element Plus，`base.scss` 是全局基础样式。

| 类别 | 令牌 | 用法 |
|---|---|---|
| 品牌色 | `--color-brand-50…900` | 只通过 `--color-primary*` 使用；品牌色用于主操作、当前导航、链接 |
| 中性色 | `--color-neutral-0…900` | 文字、背景、边框都从这里取，不要自己造灰 |
| 语义色 | `--color-success/warning/danger/info` 及 `-text`、`-bg` | 状态标签、提示、确认按钮；`-text` 用于文字，`-bg` 用于底色 |
| 文字 | `--color-text`、`-secondary`、`-muted`、`-disabled`、`-inverse` | 四级文字层次，页面里不要出现第五种灰 |
| 字号 | `--font-size-xs/sm/md/lg/xl/2xl` | 表格 13、正文 14、页面标题 20、工作台问候 24；不用 13 与 14 以外的正文 |
| 字重 | `--font-weight-regular/medium/semibold` | 标题、按钮、当前项用 500/600，其余 400 |
| 间距 | `--space-1…16`（4px 基准） | 常用 2/3/4/5/6；页面内容区 24，卡片内 20，表格单元上下 10 |
| 圆角 | `--radius-sm/md/lg/xl/full` | 控件 6、卡片 10、对话框 14、状态标签全圆 |
| 阴影 | `--shadow-sm/md/lg` | `sm` 主按钮、`md` 浮层、`lg` 对话框与下拉 |
| 布局 | `--layout-sidebar-width`、`--layout-header-height`、`--layout-content-padding`、`--layout-content-max` | 侧栏 240 / 56 头部 / 24 内边距 / 1600 最大宽度 |
| 动效 | `--duration-fast/base/slow`、`--ease-out` | 悬停 120ms，展开 200ms，浮层 280ms |

深色模式：`html[data-theme='dark']` 覆盖语义令牌，组件代码不感知主题。切换入口在顶栏，偏好存在 `localStorage['lws-theme']`。

---

## 3. 外壳（AppShell）

`src/components/shell/AppShell.vue` 是唯一的布局外壳，`views/layout/index.vue` 只渲染它。

```
┌──────────┬──────────────────────────────────────────────┐
│ 品牌     │ 面包屑            搜索 ⌘K   主题   用户菜单     │ 56px
│ ──────── ├──────────────────────────────────────────────┤
│ 首页     │                                              │
│ 系统管理 ▾│  页面标题 H1              [主操作]              │
│   用户管理│  页面描述                                      │
│   …     │                                              │
│ 账号绑定  │  内容（最大 1600，居中）                        │
│ …        │                                              │
│ 收起导航  │                                              │
└──────────┴──────────────────────────────────────────────┘
  240px
```

- **侧栏**：深色（`--color-sidebar-*`），分组用 `el-sub-menu`，当前项蓝底白字。可收起到 64px，偏好存 `localStorage['lws-sidebar-collapsed']`；宽度小于 1200 自动收起，小于 992 变为抽屉。图标来自 `@element-plus/icons-vue`，分组没配图标时取 `page-meta.ts` 的 `GROUP_ICONS`。
- **顶栏**：左侧面包屑（分组 / 页面 / 子页），右侧搜索、主题切换、用户菜单（账号绑定、修改密码、退出登录）。高度 56，不堆其它东西。
- **搜索**：`Ctrl/⌘ + K` 打开命令面板，列出有权限的页面，回车打开。新增页面只要在 `menu-configs` 和 `page-meta.ts` 登记，就会出现在侧栏、面包屑和搜索里。
- **内容区**：`views/layout/permission.vue` 用 `PageContainer` 包住每个路由。`page-meta.ts` 里 `layout: 'full'` 的页面（文件、消息、编辑器）不包，自己管理高度。

子页面成组的板块（公众号管理、小程序管理）用 `views/layout/router-layout`：一行卡片里放上下文选择器和横向页签，内容在下方。

---

## 4. 页面结构

### 4.1 每个页面的头部

`PageContainer` 自动从 `page-meta.ts` 读标题和描述。新增页面必须在 `src/configs/page-meta.ts` 登记：

```ts
'sys-xxx': { title: '中文名', description: '一句话说明这里能做什么' }
```

标题是名词（用户管理、安全审计），描述说明用途，不写"这是xx页面"。页面里的操作按钮叫动词（创建用户、重置密码、解除绑定）。

### 4.2 列表页（占 80%）

```
PageContainer（标题 + 描述 + 主操作）
├─ 工具栏行（可选）：主操作按钮，靠左，例如「创建用户」
├─ 筛选条 FilterBar：字段横向排列，查询/重置在右
└─ 面板 PanelCard(flush)：TableToolbar（批量操作 | 刷新/列设置） + 表格 + 分页
```

- 表格用 `auto-pagination`（`lc-vue-auto-pagination`）取数和分页，不再使用 `auto-height-wrapper`；让页面自然滚动，表格高度由内容决定。
- 列顺序：身份信息 → 分类/归属 → 状态 → 时间 → 操作（固定右侧）。
- 状态列用 `StatusTag`，不用 `el-tag`。
- 空值统一显示 `-`；时间用 `formatDateTime`；长标识用 `shorten`。
- 操作列只放文字按钮，最多三个；超过三个收进「更多」。没有权限的操作不渲染。

### 4.3 详情/设置页

- 只读信息用 `PanelCard` + `el-descriptions`（bordered）或 `dl.facts` 两列。
- 表单放在 `PanelCard` 里，按钮在卡片底部靠右：`取消`、`保存`（primary）。

### 4.4 表单对话框

- 简短表单（≤ 6 个字段）用 `el-dialog`，宽度 500；复杂表单用 760 并加 `class='scroll-body' top='5vh'`。
- 底部按钮顺序：`取消`、`确认/保存`。标题写动作（"创建用户"），不写"创建"。
- 字段标签在上（`label-position='top'`），必填项加校验，校验文案说清要求。
- 修改类对话框在关闭后刷新列表（`deferred.resolve` → `refresh()`）。

### 4.5 树形页（部门、文件、分组）

左侧树（240–320px，`PanelCard(flush)`）+ 右侧详情/操作。选中项高亮，操作按钮在右侧顶部。

---

## 5. 组件用法

| 场景 | 用 | 不要用 |
|---|---|---|
| 主操作 | `el-button type='primary'`，每页最多一个 | 多个实心按钮 |
| 次操作 | `el-button`（默认）或 `plain` | `type='info'` |
| 行内操作 | `el-button link type='primary'`；删除类 `link type='danger'` | 表格里放实心按钮 |
| 状态 | `StatusTag`：`success / warning / danger / info / neutral / brand` | `el-tag` 自拼颜色 |
| 确认 | `confirmAction({ title, message, danger })` | 直接 `ElMessageBox.confirm` |
| 危险输入（输入新密码等） | `ElMessageBox.prompt` + 校验 | — |
| 卡片 | `PanelCard`（可选标题、说明、操作区） | 裸 `el-card`（除登录页） |
| 筛选 | `FilterBar` + `lc-vue-form-filter` 的 `FormGrid` | 手拼 `el-form inline` |
| 表格工具栏 | `TableToolbar` | 手拼 flex 行 |
| 提示 | `ElMessage.success/error`，3 秒自动消失 | 弹确认框告知成功 |
| 空状态 | `el-empty` + 一句说明 | 空白 |

按钮文案：`创建X`、`保存`、`取消`、`删除`、`重置密码`、`解绑`、`刷新`。确认框标题是动作，正文是后果，例如："删除后「张三」立即失去所有已登录的会话，且无法恢复。确认删除吗？"

---

## 6. 交互规则

1. **先给反馈再等结果**：按钮提交时 `loading`，列表刷新时 `v-loading`，成功后 toast。
2. **错误要说清怎么办**：直接展示服务端 `message`，不改写、不吞掉。
3. **删除/停用/重置/解绑必须二次确认**，确认按钮红色（`danger: true`）。
4. **不可逆操作写明不可逆**；影响他人的操作写明影响谁。
5. **键盘**：`Ctrl/⌘+K` 搜索，`Esc` 关闭浮层，`Enter` 提交对话框。
6. **路由变化不丢筛选**：重要列表的筛选条件写进 `route.query`（新页面要求，旧页面逐步补）。
7. **权限**：没权限的入口不渲染；页面级用 `<route> meta.permission`，由 `permission.vue` 拦截显示 403。

---

## 7. 文案

- 简体中文，标点用全角；按钮不加句号，提示和说明加句号。
- 用"账号"不用"用户"指登录主体，"用户"只用于 C 端客户的业务含义。
- 错误码对应的话术由服务端给出，前端不猜。

---

## 8. 文件组织

```
src/
├─ design/                 令牌与全局样式（唯一允许写颜色字面量的地方）
│  ├─ tokens.scss          变量
│  ├─ element.scss         Element Plus 变量映射
│  └─ base.scss            重置、排版、覆盖
├─ components/
│  ├─ shell/               AppShell、SideNav、CommandPalette、use-theme、use-layout
│  └─ ui/                  PageContainer、PanelCard、FilterBar、StatusTag、TableToolbar、use-confirm
├─ configs/
│  ├─ menu-configs/        侧栏菜单（key 必须等于路由 name）
│  └─ page-meta.ts         页面标题、描述、面包屑、搜索
├─ services/
│  ├─ format.ts            formatDateTime / formatBytes / shorten
│  └─ …                    其余业务服务
└─ views/
   ├─ pages/<area>/<name>/index.vue   页面，含 <route> 块
   └─ components/<area>/<name>/       页面私有组件（table.vue、form.vue、*-dialog.vue）
```

新页面的最小清单：

1. `views/pages/<area>/<name>/index.vue` + `<route>` 块（`name` 用 kebab-case，需要时加 `meta.permission`）。
2. `configs/menu-configs/index.ts` 登记菜单（`key` 等于路由 `name`，需要时加 `subPages`）。
3. `configs/page-meta.ts` 登记标题和描述。
4. 用 `PageContainer` 的头由外壳提供；页面内容用工具栏 / `FilterBar` / `PanelCard(flush)`。
5. 状态用 `StatusTag`，确认用 `confirmAction`，时间用 `formatDateTime`。
6. `pnpm lint`（含 `design-check`）通过。

---

## 9. 迁移状态

已完成：外壳、登录页、工作台、403/404、用户管理、第三方登录、账号绑定、权限诊断、系统/部门/角色/资源/审计页面的框架样式、所有列表页的表格取消固定高度。

仍用旧写法、需要逐步迁移的：商城、论坛、微信运营、BI、AI、文件、消息、在线编辑器下的页面——它们已经套在新外壳里并继承了全局样式，但表格里的 `el-tag`、手拼的工具栏、写死的宽度还没按本标准改。改到哪个页面，就把那个页面按第 4 节和第 8 节对齐，不要在旧写法上继续叠加。
