# web-client

- 设计与交互标准在 `DESIGN.md`，新增或改造页面前先读它；列表页按它第 4.2 节组装，新页面按它第 8 节的最小清单做。
- 列表页只用 `@/components/ui` 里的 `ListPanel`、`QueryFilter`、`FormDialog`、`RowActions`、`usePagination`、`useListQuery`；不要再用 `lc-vue-form-filter`、`lc-vue-auto-pagination`、`simple-deferred2` 写新页面。
- `pnpm lint` 包含 `scripts/design-check.mjs`：颜色只能是 `src/design/tokens.scss` 里的变量，不允许 `!important`。
- 新页面要同时登记三处：`<route>` 的 `name`、`configs/menu-configs`（用户中心相关页面放"用户中心"分组）、`configs/page-meta.ts`（标题、描述、面包屑、搜索都从这里来）。
- 类型检查是基线棘轮（`typecheck-baseline.json`）：不允许基线之外的文件报错，已有文件的错误数不允许增加。
- LSP 诊断不可靠，用 `node scripts/typecheck.mjs` 与 `pnpm exec eslint .`。
