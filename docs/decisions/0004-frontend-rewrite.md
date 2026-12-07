# 前端换栈重写方案

> 2026-12-07。目标：在不减少任何功能的前提下，把前端源码从约 12k 行砍到约 6k 行。
> 旧 Vue 应用在本方案完成并全量验证前保持可用；最终切换入口后才删除旧实现。

## 目标栈

- Preact 10 + `@preact/signals`（约 4KB + 1KB，替代 Vue 3 + Pinia 的运行时与响应式样板）。
- TypeScript + Vite 不变。
- 自写约 30 行的 hash 路由器，替代 vue-router。
- 自写约 200 行的 SVG 图表模块（折线/柱状/热力/面积），替代 Apache ECharts 的 652KB bundle
  与每页手写的 option 对象。
- Dexie / IndexedDB 与 `html-to-image` 保留。
- `@lucide/vue` 换成少量内联 SVG 图标组件。

## 可复用资产（不重写）

- `shared/lib/*.ts` 是框架无关纯 TS，全部原样复用。
- `types/*.ts` 契约原样复用。
- `styles/*.css` 先原样复用，随后做去重收敛（是砍码的主要来源之一）。

## 迁移顺序

1. 工具链：Preact + TSX 与独立构建入口（旧 Vue 构建不受影响）。
2. 应用壳：入口、hash 路由、设置 store、主题切换。
3. 数据层：data store、HTTP、实时行情、本地库。
4. 页面：Funds → Market → Portfolio → Research，逐页迁移并对齐 e2e。
5. 图表模块替换 ECharts，删掉各页 option 样板。
6. CSS 收敛去重。
7. 迁移 Vitest 与 Playwright，全量绿后切换默认入口并删除 Vue 实现。

## 验收

- `fundctl.py check --offline` 全绿。
- 前端 T0 + T1 全绿（除已知的远程图片环境依赖）。
- `web/` 产物可构建、hash 路由与全部交互与现状一致。
- 前端源码行数降到约 6k，并附 `wc -l` 证据。
