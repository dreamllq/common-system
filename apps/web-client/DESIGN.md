# 管理控制台设计标准

本文件是 `apps/web-client` 的设计与交互标准，参照主流管控平台（Ant Design Pro、TDesign Starter 一类）的做法。新增页面、改造页面、封装组件都以本文件为准；`pnpm lint` 里的 `node scripts/design-check.mjs` 会拦住写死颜色和 `!important` 的样式。

技术栈：Vue 3 + Element Plus + 设计令牌（SCSS 变量）。不引入第二套组件库；用户中心页面不再使用 `lc-vue-form-filter`、`lc-vue-auto-pagination`、`simple-deferred2`，改用本文件第 5 节的组件。

---

## 1. 设计原则

1. **先要可读、可信、不出错**。信息密度偏高但不拥挤；颜色只用来表达状态和层级，不做装饰。
2. **结构靠边框，不靠阴影**。卡片用 1px 边框，阴影只给浮层（对话框、下拉、命令面板）。
3. **一切来自令牌**。颜色、字号、间距、圆角、阴影只用 `src/design/tokens.scss` 里的变量。
4. **一个列表页就是一张卡片**。筛选、表格、分页在同一个卡片里，主操作在页面标题行右侧；不要把筛选、按钮、表格拆成三块。
5. **每个页面只回答一个问题**。标题说清这是什么；页面头部默认不放描述，只有确实需要解释的页面（在 `page-meta.ts` 里标 `explain: true`）才显示一行说明。
6. **危险操作必须说明后果**。删除、重置、停用、解绑等操作的确认框要写清"会发生什么"，并用红色确认按钮。
7. **状态永远可见**。加载、空数据、无权限、失败都要有明确的状态。
8. **取消不是错误**。用户关掉对话框、取消确认框，都是正常流程，不能在控制台留下未处理的异常。

---

## 2. 令牌

全部定义在 `src/design/tokens.scss`，`element.scss` 把它们映射到 Element Plus，`base.scss` 是全局基础样式。

| 类别 | 令牌 | 用法 |
|---|---|---|
| 品牌色 | `--color-brand-50…900` | 只通过 `--color-primary*` 使用；主操作、当前导航、链接 |
| 中性色 | `--color-neutral-0…900` | 文字、背景、边框 |
| 语义色 | `--color-success/warning/danger/info` 及 `-text`、`-bg` | 状态标签、提示、确认按钮；`-text` 用于文字，`-bg` 用于底色 |
| 文字 | `--color-text`、`-secondary`、`-muted`、`-disabled`、`-inverse` | 四级文字层次，页面里不要出现第五种灰 |
| 字号 | `--font-size-xs/sm/md/lg/xl/2xl` | 表格 13、正文 14、页面标题 20 |
| 字重 | `--font-weight-regular/medium/semibold` | 标题、按钮、当前项 500/600，其余 400 |
| 间距 | `--space-1…16`（4px 基准） | 常用 2/3/4/5 |
| 布局 | `--layout-content-padding`（20）、`--layout-block-gap`（16）、`--layout-card-padding`（20）、`--layout-filter-columns`（280）、`--layout-form-label-width`（96）、`--layout-dialog-sm/md/lg`（520/640/800） | 页面内边距、卡片间距、卡片内边距、筛选列宽、表单标签宽、对话框宽度 |
| 圆角 | `--radius-sm/md/lg/xl/full` | 控件 6、卡片 10、对话框 14、状态标签全圆 |
| 阴影 | `--shadow-sm/md/lg` | `sm` 主按钮、`md` 浮层、`lg` 对话框与下拉 |
| 动效 | `--duration-fast/base/slow`、`--ease-out` | 悬停 120ms，展开 200ms，浮层 280ms |

深色模式：`html[data-theme='dark']` 覆盖语义令牌，组件代码不感知主题。切换入口在顶栏，偏好存在 `localStorage['lws-theme']`。

---

## 3. 外壳（AppShell）

`src/components/shell/AppShell.vue` 是唯一的布局外壳。

```
┌──────────┬──────────────────────────────────────────────┐
│ 品牌     │ 面包屑            搜索 Ctrl K   主题   用户菜单  │ 56px
│ ──────── ├──────────────────────────────────────────────┤
│ 工作台    │                                              │
│ 用户中心 ▾│  页面标题                          [主操作]    │
│ 系统管理 ▾│  内容区（内边距 20，宽度撑满）                   │
│ …        │                                              │
│ 收起导航  │                                              │
└──────────┴──────────────────────────────────────────────┘
  240px
```

- **侧栏分组**：用户中心的页面统一放在"用户中心"分组下（用户管理、角色管理、部门管理、权限资源、接入系统、第三方登录、权限诊断、安全审计）；平台参数放"系统管理"。分组名用名词，条目名用"XX管理"，不用"XX维护"。个人页面（账号绑定）不占主导航，只在右上角用户菜单里。
- **权限**：菜单条目按 `permission` 过滤，过滤在会话权限载入之后才做；没有权限的入口不渲染。菜单的 `key` 必须等于路由 `name`。
- **侧栏**：深色，分组用 `el-sub-menu`，当前项蓝底白字；可收起到 64px；小于 1200 自动收起，小于 992 变为抽屉。
- **顶栏**：左侧面包屑（分组 / 页面），右侧搜索、主题切换、用户菜单（账号绑定、修改密码、退出登录）。
- **内容区**：`views/layout/permission.vue` 用 `PageContainer` 包住每个路由；`page-meta.ts` 里 `layout: 'full'` 的页面自己管理高度。

---

## 4. 页面结构

### 4.1 页面头部

`PageContainer` 从 `page-meta.ts` 读标题。页面把主操作放进 `PageActions`，它会传送到标题行右侧：

```vue
<PageActions>
  <el-button v-if='can("users_create")' type='primary' @click='onCreate'>创建用户</el-button>
</PageActions>
```

- 每页最多一个 `type='primary'` 的按钮，放在标题行右侧，文案是动词加名词："创建用户""接入系统"。
- 没有权限时不渲染按钮。
- 标题行高 32；页面头不默认显示描述。

### 4.2 列表页

```
页面标题                                              [创建用户]
┌ ListPanel ──────────────────────────────────────────────────────┐
│ 筛选  用户名[________] 状态[______]                    [重置][查询] │
│ ─────────────────────────────────────────────────────────────── │
│ 工具栏（可选）批量操作…                          刷新  列设置        │
│ 表格  表头灰底 13/500，行高 44，操作列固定在右侧                    │
│ 分页  共 128 条                           ‹ 1 2 3 ›  20 条/页 前往 │
└─────────────────────────────────────────────────────────────────┘
```

- 一个列表页只有一个 `ListPanel`；筛选放在 `#filter` 插槽，表格放在默认插槽，分页由它渲染。没有分页接口的列表传 `:pagination='false'`。
- 取数和分页状态用 `usePagination`；筛选条件用 `useListQuery` 写进 `route.query`，刷新和分享链接都不丢。
- 页面结构：`index.vue` 放筛选、表格、行操作；新建和编辑合并成一个 `*-dialog.vue`；表单内容写在对话框组件里。不再拆 `filter.vue`、`table.vue`、`add-dialog.vue`、`edit-dialog.vue`、`form.vue`。

### 4.3 筛选（QueryFilter）

- 字段用 `QueryField`，标签在左、内嵌，输入框撑满所在列；网格按容器宽度自适应，每列最小 280px，时间范围这类宽控件用 `:span='2'`。
- 超过 3 个字段时只显示前 3 个，其余收进"展开"；审计这类时间范围必须可见的页面传 `:collapsed-count='4'`。
- 按钮固定在行的最右侧：`重置`（默认按钮）、`查询`（主按钮）。回车等同点击查询。
- 查询前 `await sync()` 把条件写进 URL，再 `pagination.search()` 从第一页取数。重置清空条件后同样走查询。

### 4.4 表格

- 列顺序：身份信息 → 分类/归属 → 状态 → 时间 → 操作（固定右侧）。身份列把名字放第一行、账号或代码放第二行（小号等宽字体），不要把名字和账号拆成两个窄列。
- 状态列用 `StatusTag`，不用 `el-tag`。时间用 `formatDateTime`，标识用等宽字体；空值统一显示 `-`。
- 每列给 `min-width`，长文本列加 `show-overflow-tooltip`；操作列给固定 `width`（每个文字按钮约 56px）。
- 操作列用 `RowActions`：文字按钮，最多 3 个，其余收进"更多"；没有权限的用 `hidden` 不渲染，删除类用 `type: 'danger'`。
- 加载用 `ListPanel` 的 `loading`，空数据用 Element Plus 的默认空状态，不要留空白。

### 4.5 表单对话框（FormDialog）

- `size`：`sm` 520（≤ 4 个字段）、`md` 640（两列短字段）、`lg` 800（分节的长表单，正文可滚动）。
- 标题写动作加对象："创建用户""编辑角色""接入系统"。按钮：`取消` 和 `保存`；新建时确认按钮写"创建""接入"这类动词。
- 提交按钮自动带 loading，回车等同点击保存，点遮罩不关闭，关闭时销毁内容。
- 保存逻辑放在 `@confirm` 里：校验或请求失败就留在对话框里，返回 `false` 可以留在对话框里并给出提示。`open()` 返回 `Promise<boolean>`，保存为 `true`、取消为 `false`，不会 reject，调用方用 `if (await dialog.value.open())` 刷新列表。
- 编辑时先把数据取回再打开对话框，不要先打开一个空壳再撑开。
- 危险操作不在这里做，用 `confirmAction`。

### 4.6 表单

- 标签右对齐、宽 96（`label-width='var(--layout-form-label-width)'`）。
- 短字段用 `FormSection :columns='2'` 排两列，占满一行的加 `class='is-full'`；长表单用 `FormSection` 分节并加 `divided`，每节有标题和一句说明。
- 必填项都要有校验，校验文案说清要求（例如"至少 8 位，且包含大写字母、小写字母、数字、符号中的 3 类"）。帮助文字用 `.form-help` 放在控件下方，不要把说明写进 placeholder。
- 开关、单选这类控件后面用一句话说明影响。

### 4.7 主从页（部门）

左侧 `PanelCard` 放树（300px，带搜索），右侧 `PanelCard` 放详情：标题行是名称、状态标签和一句摘要，按钮在标题行右侧；内容用 `el-descriptions`（两列、带边框）。没选中时显示空状态说明该做什么。两张卡片等高。

### 4.8 工具页（权限诊断）

条件放在一个 `PanelCard` 里的横向表单，按钮跟在字段后面；结果放在下面的 `PanelCard` 里，没出结果前显示空状态。

---

## 5. 组件

全部从 `@/components/ui` 引入。

| 组件 | 用途 |
|---|---|
| `PageContainer` | 页面框，标题来自 `page-meta.ts`；页面用 `PageActions` 往标题行放主操作 |
| `ListPanel` | 列表卡片：筛选插槽、工具栏插槽、默认插槽、分页 |
| `QueryFilter` / `QueryField` | 筛选条 |
| `FormDialog` | 表单对话框 |
| `FormSection` | 表单分节、两列 |
| `PanelCard` | 普通卡片（标题、说明、`title` 与 `actions` 插槽，`flush` 去内边距） |
| `StatusTag` | 状态：`success / warning / danger / info / neutral / brand` |
| `RowActions` | 表格操作列 |
| `confirmAction` | 唯一的确认框写法 |
| `usePagination` / `useListQuery` | 列表取数与筛选状态 |

按钮：主操作 `type='primary'`，每页最多一个；次操作默认按钮；行内操作 `link`；危险的非行内操作用 `plain type='danger'`。提示用 `ElMessage`，成功文案结果导向且统一："已创建 / 已保存 / 已删除 / 已重置密码 / 已解绑"。

---

## 6. 交互规则

1. **先给反馈再等结果**：提交按钮 loading，列表加载 loading，成功后 toast。
2. **错误要说清怎么办**：直接展示服务端 `message`，不改写、不吞掉。
3. **删除/停用/重置/解绑必须二次确认**，用 `confirmAction({ title, message, danger: true, confirmText })`；标题是动作，正文是后果。
4. **取消不是错误**：对话框、确认框取消后什么都不能发生，也不能有未处理的异常。
5. **筛选进 URL**：列表的筛选条件用 `useListQuery` 同步到 `route.query`；从 URL 回到页面时恢复条件并取数。
6. **键盘**：`Ctrl/⌘+K` 搜索，`Esc` 关闭浮层，筛选框回车查询，对话框回车保存（多行输入除外）。
7. **权限**：页面级用 `<route> meta.permission`；按钮级用 `checkPermission`，没权限的不渲染。

---

## 7. 文案

- 简体中文，标点用全角；按钮不加句号，提示和说明加句号。
- 用"账号"不用"用户"指登录主体；"用户"只用于 C 端客户的业务含义。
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
│  └─ ui/                  第 5 节的组件
├─ configs/
│  ├─ menu-configs/        侧栏菜单（key 必须等于路由 name）
│  └─ page-meta.ts         页面标题、描述、面包屑、搜索
├─ services/               format、authz-model、api 等
└─ views/
   ├─ pages/<area>/<name>/index.vue   页面：筛选、表格、行操作
   └─ components/<area>/<name>/       页面私有组件（*-dialog.vue、编辑器、选择器）
```

新页面的最小清单：

1. `views/pages/<area>/<name>/index.vue` + `<route>` 块（`name` 用 kebab-case，需要时加 `meta.permission`）。
2. `configs/menu-configs/index.ts` 登记菜单（用户中心相关页面放"用户中心"分组）。
3. `configs/page-meta.ts` 登记标题和描述；需要解释的页面加 `explain: true`。
4. 列表页按 4.2 组装：`PageActions` + `ListPanel` + `QueryFilter` + `usePagination` + `useListQuery`；对话框按 4.5。
5. 状态用 `StatusTag`，确认用 `confirmAction`，时间用 `formatDateTime`。
6. `pnpm lint`（含 `design-check`）与 `node scripts/typecheck.mjs` 通过。

改造旧页面的步骤：把 `el-container / el-aside / el-main` 换成 `ListPanel`；`form-grid` 换成 `QueryFilter`；`auto-pagination` 换成 `usePagination`；`add-dialog / edit-dialog / form` 合并成一个 `*-dialog.vue`；确认框换成 `confirmAction`；`el-tag` 换成 `StatusTag`；去掉内联样式。

---

## 9. 迁移状态

已按本标准完成：外壳、登录页、工作台、403/404，以及用户中心的全部页面——用户、角色（含规则弹窗）、部门、权限资源、接入系统、第三方登录、安全审计、权限诊断、账号绑定。

仍用旧写法、需要逐步迁移的：商城、论坛、微信运营、BI、AI、文件、消息、在线编辑器、系统设置下的页面。它们已经套在新外壳里并继承了全局样式，但表格里的 `el-tag`、`form-grid` 筛选、手拼的工具栏、写死的宽度还没按本标准改。改到哪个页面，就按第 8 节的步骤把它迁完，不要在旧写法上继续叠加。
