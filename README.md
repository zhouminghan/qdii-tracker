# QDII Tracker

追踪 QDII 基金、观察市场、记录账户和本地笔记的个人工作区。

线上地址：<https://zhouminghan.github.io/qdii-tracker/>

前端使用 Preact、TypeScript 和 Vite。Python 负责数据采集、补全和质量门禁。站点是纯静态页面，没有后端、账号或云端个人数据同步。

## 功能

- 市场页：全球指数、科技七姐妹、外汇、黄金和品牌金价，含年度收益、回撤、月度热力图和恐慌贪婪情绪。
- 基金页：场外 QDII 和场内 ETF 切换、搜索、排序、收藏、系列展开、申购状态、历史净值、持仓和费率规则，可导出 CSV 和 PNG。
- 南向通：与场外和场内同级，分组展示银行码、官方代码、净值和收益。
- 账户页：本地持仓和交易流水，含本金、市值、持有收益和资产分布。
- 笔记页：知识库、基金笔记、观察清单和策略记录。笔记卡片等高，点击打开居中浮层。

## 架构

公开数据源经 `scripts/pipeline/` 生成 `web/data/*.json`，再经 `public_catalog.py` 汇总成 `catalog.json` 和 `market-snapshot.json`，前端读取静态 JSON。

- 数据契约：[docs/data-contract.md](./docs/data-contract.md)
- 模块边界：[docs/architecture.md](./docs/architecture.md)
- 技术决策：[docs/decisions/](./docs/decisions/)

## 本地开发

```bash
npm ci
npm run dev                    # http://127.0.0.1:8765/

python3 -m venv .venv
source .venv/bin/activate
pip install -r scripts/requirements.txt -r scripts/requirements-dev.txt

cd scripts
python3 fundctl.py sync        # 全量数据同步
python3 fundctl.py check       # 数据质量门禁
```

默认打开基金页。hash 路由支持 `#/market`、`#/funds`、`#/portfolio`、`#/research`。

## 测试

```bash
npm run test:t0       # 类型检查、ESLint、Vitest
npm run test:t1       # 当前变更涉及的 Chromium 桌面交互
npm run test:t2       # Chromium 桌面集成
npm run test:t3       # Chromium 桌面和移动端完整回归
npm run test:e2e:funds
npm run test:e2e:research
npm run test:visual
npm run test:visual:update
npm run build
python3 -m pytest test/ -q
cd scripts && python3 fundctl.py check --offline
```

只要求本机 Chromium 或 Chrome。默认只跑 T0 和受影响的 Chromium 用例。视觉基线、测试报告和截图是本地产物，不提交。

## 个人数据

- 数据只存在浏览器 IndexedDB 中，不上传。
- 备份包含持仓、交易、笔记、观察清单和策略记录。导入先校验结构，再在一个 IndexedDB 事务中恢复。
- 删除持仓、交易和笔记都需要明确操作。

## 部署

- `update-data.yml` 在工作日更新数据。
- `deploy-pages.yml` 执行 `npm ci` 和 `npm run build`，发布 `web/` 到 GitHub Pages。
- GitHub Actions 不跑测试。测试只在本机按需执行。

## 数据来源

公开数据源包括 AKShare、天天基金、东方财富、雪球、Yahoo Finance、CNN dataviz 和证券之星。链路和失败策略见 [docs/data-sources.md](./docs/data-sources.md)。

## 目录

<!-- DOCSYNC START: tree -->
```text
qdii-tracker/
├── .github/    # CI 工作流（deploy-pages / update-data / ci）
│   └── workflows/
├── .githooks/    # 本地 git hooks（pre-commit doc_sync + pre-push 门禁）
│   ├── pre-commit
│   └── pre-push
├── scripts/    # 数据流水线（Python）
│   ├── checks/
│   ├── core/
│   ├── pipeline/
│   ├── sources/
│   ├── fundctl.py
│   ├── requirements-dev.txt
│   ├── requirements.txt
│   └── setup_hooks.sh
├── config/    # 基金分类 SSOT 配置
│   ├── funds.json
│   ├── limit-scopes.json
│   └── purchase-overrides.json
├── web/    # 前端（纯静态）
│   ├── data/
│   ├── .nojekyll
│   ├── feed.rss
│   ├── icon.svg
│   ├── index.html
│   ├── manifest.json
│   ├── robots.txt
│   ├── sitemap.xml
│   └── sw.js
├── docs/    # 人读文档 — 踩坑 / 架构
│   ├── decisions/
│   ├── governance/
│   ├── architecture-review.md
│   ├── architecture.md
│   ├── audit.md
│   ├── data-contract.md
│   ├── data-sources.md
│   ├── gotchas.md
│   └── ux-audit.md
├── test/    # 测试与 UI 回归（pytest + Playwright）
│   ├── e2e/
│   ├── frontend/
│   ├── test_akshare_source.py
│   ├── test_architecture_lint.py
│   ├── test_brand_gold.py
│   ├── test_classify.py
│   ├── test_cnn_sentiment.py
│   ├── test_config_loader.py
│   ├── test_diagnose.py
│   ├── test_enrich.py
│   ├── test_fx_spot.py
│   ├── test_gold_spot.py
│   ├── test_kline_history.py
│   ├── test_limit_notices.py
│   ├── test_macro_rates.py
│   ├── test_market_snapshot.py
│   ├── test_market_temperature.py
│   ├── test_nasdaq_history.py
│   ├── test_nav_history.py
│   ├── test_ndx_pe.py
│   ├── test_performance.py
│   ├── test_premium_history.py
│   ├── test_public_catalog.py
│   ├── test_purchase_history.py
│   ├── test_ths_source.py
│   └── test_utils.py
├── frontend/
│   ├── public/
│   ├── src/
│   └── index.html
├── notes/
│   ├── 2026-11-08-a-share-us-etf-eight.md
│   ├── 2026-11-08-nasdaq-crash-playbook.md
│   ├── 2026-11-15-active-fund-risk.md
│   ├── 2026-11-15-seven-vs-qqq.md
│   ├── 2026-11-15-southbound.md
│   ├── 2026-11-21-dca-us-broad-index.md
│   ├── 2026-11-21-nasdaq-20-drawdown-recovery.md
│   ├── 2026-11-22-why-us-stocks.md
│   ├── 2026-11-23-fund-premium-discussion.md
│   ├── 2026-11-23-nasdaq-channel-comparison.md
│   ├── 2026-11-23-nasdaq-fee-comparison.md
│   ├── 2026-11-24-hk-nasdaq-currency.md
│   ├── 2026-11-25-efunds-hk-sp500-currency.md
│   ├── 2026-11-26-dividend-etf-comparison.md
│   ├── 2026-11-26-overseas-income-crs.md
│   ├── 2026-11-27-usd-deposit-and-fx-quota.md
│   ├── 2026-12-07-us-stock-extended-hours.md
│   ├── 2026-12-11-hk-account-dormancy.md
│   ├── 2026-12-11-us-stock-dca-truth.md
│   ├── 2026-12-12-a-share-global-assets.md
│   ├── 2026-12-12-modified-dca.md
│   ├── 2026-12-14-active-fund-style-drift.md
│   ├── 2026-12-17-high-dividend-reality.md
│   ├── 2026-12-17-morgan-nasdaq-limit-one-yuan.md
│   ├── 2026-12-17-southbound-nasdaq-fee-switch.md
│   ├── 2026-12-17-za-bank-alipay-remittance.md
│   ├── 2026-12-17-zhongan-visa-card-consumption.md
│   ├── 2026-12-20-morgan-qdii-purchase-limits.md
│   ├── 2026-12-20-premium-institutional-subscription-fee.md
│   └── 2026-12-23-nasdaq-a-vs-c-class.md
├── .gitignore
├── .nvmrc
├── AGENTS.md
├── LICENSE
├── README.md
├── eslint.config.js
├── package-lock.json
├── package.json
├── playwright.config.ts
├── tsconfig.json
└── vite.config.ts
```
<!-- DOCSYNC END: tree -->

## Commands

<!-- DOCSYNC START: commands -->
```bash
python3 fundctl.py add          # 新增/强制纳入一只基金
python3 fundctl.py move         # 移动分类
python3 fundctl.py brand        # 设置公司品牌 logo 文字
python3 fundctl.py remove       # 删除一只基金（从配置和数据中移除）
python3 fundctl.py refresh      # 增量刷新
python3 fundctl.py sync         # 全量同步
python3 fundctl.py nasdaq       # 刷新纳指 40 年历史图谱数据
python3 fundctl.py sentiment    # 刷新 CNN 恐慌贪婪指数
python3 fundctl.py limits       # 扫描基金公告中的共用申购额度
python3 fundctl.py catalog      # 生成前端公共基金目录契约
python3 fundctl.py diagnose     # 诊断数据异常
python3 fundctl.py check        # 一致性校验
python3 fundctl.py probe        # 数据源适配层探针（导入级）
```
<!-- DOCSYNC END: commands -->

## License

[MIT License](./LICENSE)。数据仅供个人研究参考，不构成投资建议。
