# web-client

运营管理后台，Vue 3 + Vite + Element Plus。

- 设计与交互标准：[DESIGN.md](./DESIGN.md)。令牌在 `src/design/`，外壳在 `src/components/shell/`，通用组件在 `src/components/ui/`。
- `pnpm --filter web-client dev` 启动开发服务器；`build` 产出 `dist/`。
- `pnpm --filter web-client generate` 在后端运行中时按 Swagger 重新生成 `src/services/api`。
- `pnpm --filter web-client lint` 跑 ESLint 和设计检查；`typecheck` 是基线棘轮，修掉历史错误后用 `typecheck:update` 下调基线。
