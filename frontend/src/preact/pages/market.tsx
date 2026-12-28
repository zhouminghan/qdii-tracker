import { useEffect, useMemo, useState } from 'preact/hooks'
import {
  asNumber,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  movementClass,
  movementSurfaceClass,
} from '@/shared/lib/format'
import { fxLabel } from '@/shared/lib/market'
import { marketFreshness, quoteFreshness } from '@/shared/lib/market-freshness'
import { DCA_BANDS, strategyOf } from '@/shared/lib/dca'
import { dailyChange, filterTimeSeries, TIME_RANGES, type TimeRange } from '@/shared/lib/time-series'
import { MARKET_INDEX_LABELS, TECH_LABELS } from '@/shared/constants/funds'
import { fetchJson } from '@/shared/infrastructure/http'
import type { FearGreedData, KlineData, NasdaqHistory } from '@/types/data'
import { BarChart, LineChart } from '../charts'
import { Drawer } from '../components/drawer'
import { MetricKnowledgeDrawer } from '../components/metric-knowledge'
import { AnimatedNumber } from '../components/animated-number'
import { indexLiveError, indexLiveLoading, liveIndices, market, load as loadData, refreshIndexQuotes } from '../store/data'
import { colorMode } from '../store/settings'
import { toast } from '../store/ui'
import { MARKET_INDEX_KNOWLEDGE_IDS } from '@/features/market/metricKnowledge'
import { Icon } from '../components/icon'

const MONTH_LABELS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']

export function MarketPage() {
  const [nasdaq, setNasdaq] = useState<NasdaqHistory | null>(null)
  const [fearGreed, setFearGreed] = useState<FearGreedData | null>(null)
  const [extraLoading, setExtraLoading] = useState(false)
  const [extraError, setExtraError] = useState('')
  const [selectedIndex, setSelectedIndex] = useState('')
  const [kline, setKline] = useState<KlineData | null>(null)
  const [klineLoading, setKlineLoading] = useState(false)
  const [indexRange, setIndexRange] = useState<TimeRange>('all')
  const [activeSection, setActiveSection] = useState('market-overview')
  const [heatmapMode, setHeatmapMode] = useState<'year' | 'month'>('year')
  const [selectedKnowledge, setSelectedKnowledge] = useState<string[]>([])
  const [knowledgeTitle, setKnowledgeTitle] = useState('指标说明')

  const snapshot = market.value
  const positiveColor = colorMode.value === 'green-up' ? '#067647' : '#d92d20'
  const negativeColor = colorMode.value === 'green-up' ? '#d92d20' : '#067647'

  const indexItems = useMemo(() => Object.entries(snapshot?.market_indices.items ?? {})
    .filter(([key]) => key !== 'au9999')
    .map(([key, quote]) => {
      const live = liveIndices.value[key]
      return [key, live
        ? { ...quote, price: live.price, change_pct: live.changePct, as_of: live.asOf ?? quote.as_of }
        : quote] as const
    }), [snapshot, liveIndices.value])

  const pulseCards = useMemo(() => snapshot ? [
    { key: 'vix', label: 'VIX', value: snapshot.macro.vix.value, suffix: '', as_of: snapshot.macro.vix.as_of, freshness: marketFreshness(snapshot.macro.vix.as_of, 'macro') },
    { key: 'ndx_pe', label: '纳指100 TTM PE', value: snapshot.macro.ndx_pe.value, suffix: '', as_of: snapshot.macro.ndx_pe.as_of, freshness: marketFreshness(snapshot.macro.ndx_pe.as_of, 'monthly') },
  ] : [], [snapshot])

  const macroCards = useMemo(() => snapshot ? [
    { key: 'treasury_2y', label: '美国 2 年', value: snapshot.macro.treasury_2y.value, suffix: '%', as_of: snapshot.macro.treasury_2y.as_of, freshness: marketFreshness(snapshot.macro.treasury_2y.as_of, 'macro') },
    { key: 'treasury_10y', label: '美国 10 年', value: snapshot.macro.treasury_10y.value, suffix: '%', as_of: snapshot.macro.treasury_10y.as_of, freshness: marketFreshness(snapshot.macro.treasury_10y.as_of, 'macro') },
    { key: 'treasury_30y', label: '美国 30 年', value: snapshot.macro.treasury_30y.value, suffix: '%', as_of: snapshot.macro.treasury_30y.as_of, freshness: marketFreshness(snapshot.macro.treasury_30y.as_of, 'macro') },
    { key: 'dxy', label: '美元指数', value: snapshot.macro.dxy.value, suffix: '', as_of: snapshot.macro.dxy.as_of, freshness: marketFreshness(snapshot.macro.dxy.as_of, 'macro') },
  ] : [], [snapshot])

  const fxItems = useMemo(() => ['fxUSDCNY', 'fxUSDJPY', 'fxCNYHKD', 'fxUSDHKD']
    .map((key) => [key, snapshot?.fx.items[key]] as const)
    .filter(([, item]) => Boolean(item)), [snapshot])

  const dca = useMemo(() => strategyOf(fearGreed?.score, snapshot?.macro.vix.value, snapshot?.macro.ndx_pe.value), [fearGreed, snapshot])

  const annualHeatSummary = useMemo(() => {
    const rows = (nasdaq?.annual ?? []).filter((item) => !item.is_ytd && Number.isFinite(item.return_pct))
    if (!rows.length) return null
    const average = rows.reduce((sum, item) => sum + item.return_pct, 0) / rows.length
    const best = rows.reduce((left, right) => right.return_pct > left.return_pct ? right : left)
    const worst = rows.reduce((left, right) => right.return_pct < left.return_pct ? right : left)
    return {
      up: rows.filter((item) => item.return_pct > 0).length,
      down: rows.filter((item) => item.return_pct < 0).length,
      average, best, worst,
    }
  }, [nasdaq])

  const seasonalityWindows = useMemo(() => ['5y', '10y', '20y'].map((key) => {
    const rows = (nasdaq?.ranking[key] ?? []).filter((item) => Number.isFinite(item.avg_pct))
    return { key, top: rows.slice(0, 3), bottom: rows.slice(-3).reverse(), complete: rows.length === 12 }
  }), [nasdaq])

  const fullYearCount = useMemo(() => (nasdaq?.annual ?? []).filter((item) => !item.is_ytd).length, [nasdaq])
  const annualYtd = nasdaq?.annual.find((item) => item.is_ytd) ?? null

  const filteredKline = useMemo(() => kline
    ? filterTimeSeries(kline.dates ?? [], kline.close ?? [], indexRange)
    : { startIndex: 0, dates: [], values: [] }, [kline, indexRange])

  const klineTableRows = useMemo(() => filteredKline.dates.map((date, index) => {
    const absoluteIndex = filteredKline.startIndex + index
    return { date, value: filteredKline.values[index], change: dailyChange(filteredKline.values[index], kline?.close?.[absoluteIndex - 1]) }
  }).slice(-30).reverse(), [filteredKline, kline])

  useEffect(() => {
    void loadData()
    void loadExtras()
  }, [])

  async function loadExtras(): Promise<void> {
    setExtraLoading(true)
    setExtraError('')
    const results = await Promise.allSettled([
      fetchJson<NasdaqHistory>('data/nasdaq-history.json'),
      fetchJson<FearGreedData>('data/cnn-fear-greed.json'),
    ])
    if (results[0].status === 'fulfilled') setNasdaq(results[0].value)
    if (results[1].status === 'fulfilled') setFearGreed(results[1].value)
    const rejected = results.find((result) => result.status === 'rejected')
    if (rejected?.status === 'rejected') setExtraError(rejected.reason instanceof Error ? rejected.reason.message : '市场扩展数据加载失败')
    setExtraLoading(false)
  }

  async function openIndex(key: string): Promise<void> {
    setSelectedIndex(key)
    setKline(null)
    setIndexRange('all')
    setKlineLoading(true)
    try {
      setKline(await fetchJson<KlineData>(`data/index-kline/${key}.json`))
    } catch {
      setKline(null)
    } finally {
      setKlineLoading(false)
    }
  }

  function scrollToSection(id: string): void {
    setActiveSection(id)
    document.getElementById(id)?.scrollIntoView({ block: 'start' })
  }

  function heatCellStyle(value: unknown): Record<string, string> {
    const number = asNumber(value)
    const strength = number === null ? 0 : Math.min(Math.abs(number) / 15, 1)
    return { '--heat-alpha': `${Math.round(8 + strength * 40)}%` }
  }

  async function refreshLive(): Promise<void> {
    await refreshIndexQuotes()
    if (indexLiveError.value) toast(indexLiveError.value, 'error')
    else toast('指数行情已刷新', 'success')
  }

  const techItems = Object.entries(snapshot?.big_tech.items ?? {})

  function indexFreshness(key: string, fallbackAsOf: string | null | undefined) {
    const live = liveIndices.value[key]
    return live?.asOf ? quoteFreshness(live, 'index') : marketFreshness(fallbackAsOf, 'index')
  }

  function infoButton(label: string, ids: string[], title: string) {
    return <button class="icon-button" type="button" aria-label={`了解 ${label}`} onClick={() => { setSelectedKnowledge(ids); setKnowledgeTitle(title) }}><Icon name="info" size={14} /></button>
  }

  return (
    <div class="page market-page">
      <header class="page-header">
        <div class="page-title-group"><div class="eyebrow">市场情报</div><h1>市场</h1><p class="page-subtitle">全球指数、宏观利率、黄金与纳指历史。数据来自本地收盘快照，展示实际日期与来源状态。</p></div>
        <div class="page-actions">
          {snapshot && <span class="data-stamp">基金快照 {formatDateTime(snapshot.generated_at)}</span>}
          <button class="button button-secondary" type="button" disabled={indexLiveLoading.value} onClick={() => void refreshLive()}>刷新行情</button>
        </div>
      </header>

      {snapshot ? (
        <>
          <nav class="anchor-bar" aria-label="市场分区">
            <a href="#market-overview" class={activeSection === 'market-overview' ? 'active' : ''} aria-current={activeSection === 'market-overview' ? 'location' : undefined} onClick={(event) => { event.preventDefault(); scrollToSection('market-overview') }}>概览</a>
            <a href="#market-global" class={activeSection === 'market-global' ? 'active' : ''} aria-current={activeSection === 'market-global' ? 'location' : undefined} onClick={(event) => { event.preventDefault(); scrollToSection('market-global') }}>全球指数</a>
            <a href="#market-macro" class={activeSection === 'market-macro' ? 'active' : ''} aria-current={activeSection === 'market-macro' ? 'location' : undefined} onClick={(event) => { event.preventDefault(); scrollToSection('market-macro') }}>宏观与汇率</a>
            <a href="#market-nasdaq" class={activeSection === 'market-nasdaq' ? 'active' : ''} aria-current={activeSection === 'market-nasdaq' ? 'location' : undefined} onClick={(event) => { event.preventDefault(); scrollToSection('market-nasdaq') }}>纳指分析</a>
          </nav>

          <section id="market-overview" class="market-overview-band">
            <div class="temperature-panel">
              <div class={`temperature-orbit ${snapshot.temperature.band}`} aria-hidden="true"><span>{snapshot.temperature.score}</span></div>
              <div>
                <div class="temperature-label"><div class="eyebrow">市场温度</div><button class="icon-button" type="button" aria-label="了解 市场温度" onClick={() => { setSelectedKnowledge(['market-temperature']); setKnowledgeTitle('市场温度') }}><Icon name="info" size={14} /></button></div>
                <h2>{snapshot.temperature.verdict}</h2>
                <p>{snapshot.temperature.summary}</p>
                {snapshot.temperature.coverage?.degraded && (
                  <div class="temperature-degraded"><span class="badge badge-warn">数据降级</span><small>{snapshot.temperature.coverage.fresh}/{snapshot.temperature.coverage.total} 项数据本次更新成功</small></div>
                )}
              </div>
            </div>
            <div class="market-pulse-grid">
              {pulseCards.map((card) => (
                <article key={card.key} class="pulse-card surface-flat">
                  <div class="pulse-label"><span>{card.label}</span>{infoButton(card.key === 'vix' ? 'VIX' : '纳指100 TTM PE', [card.key === 'vix' ? 'vix' : 'ttm-pe'], card.label)}</div>
                  <strong class="mono">{card.value == null ? '--' : <AnimatedNumber value={card.value} suffix={card.suffix} />}</strong>
                  <div class="pulse-meta"><small class="mono muted">{formatDate(card.as_of)}</small><span class={`freshness-badge is-${card.freshness.tone}`}>{card.freshness.label}</span></div>
                </article>
              ))}
            </div>
          </section>

          <section id="market-global" class="section">
            <div class="section-header">
              <div><div class="eyebrow">全球指数</div><h2>全球市场</h2><p>点击指数查看多区间历史走势和每日收盘明细。</p></div>
              <div class="section-header-actions"><button class="button button-secondary" type="button" onClick={() => { setSelectedKnowledge([...MARKET_INDEX_KNOWLEDGE_IDS]); setKnowledgeTitle('指数知识') }}>指数说明</button></div>
            </div>
            <div class="index-grid">
              {indexItems.map(([key, quote]) => (
                <button key={key} class={`index-card ${movementSurfaceClass(quote.change_pct)}`} type="button" onClick={() => void openIndex(key)}>
                  <span class="index-name">{MARKET_INDEX_LABELS[key] || key}</span>
                  <strong class="mono">{quote.price === null ? '暂无数据' : <AnimatedNumber value={quote.price} />}</strong>
                  <span class={`mono ${movementClass(quote.change_pct)}`}>{formatPercent(quote.change_pct)}</span>
                  <small class="index-meta"><span>{formatDate(quote.as_of)}</span><span class={`freshness-badge is-${indexFreshness(key, quote.as_of).tone}`}>{indexFreshness(key, quote.as_of).label}</span></small>
                </button>
              ))}
            </div>
          </section>

          <section class="market-split-grid">
            <article class="panel">
              <header class="panel-header"><div><h3>科技七姐妹</h3><p class="inline-note">{formatDate(snapshot.big_tech.as_of)}</p></div></header>
              <div class="market-list">
                {techItems.map(([key, quote]) => (
                  <div key={key} class="market-list-row"><div><strong>{TECH_LABELS[key] || key}</strong><span class="mono">{key.replace('us', '')}</span></div><span class="mono">{formatNumber(quote.price)}</span><span class={`move-chip mono ${movementClass(quote.change_pct)}`}>{formatPercent(quote.change_pct)}</span></div>
                ))}
              </div>
            </article>

            <article class="panel">
              <header class="panel-header"><div><h3>品牌金价</h3><p class="inline-note">{formatDate(snapshot.brand_gold.as_of)}</p></div></header>
              <div class="market-list brand-gold-list" role="table" aria-label="品牌金价">
                <div class="market-list-row gold-row gold-head" role="row"><span role="columnheader">品牌</span><span role="columnheader">足金饰品</span><span role="columnheader">投资金条</span></div>
                {snapshot.brand_gold.brands.slice(0, 7).map((item) => (
                  <div key={item.brand} class="market-list-row gold-row" role="row"><strong role="cell">{item.brand}</strong><span role="cell" class="mono">{formatNumber(item.ornament, 0)}</span><span role="cell" class="mono muted">{formatNumber(item.investment_bar, 0)}</span></div>
                ))}
              </div>
            </article>

            <article class="panel gold-market-panel">
              <header class="panel-header"><div><h3>黄金多市场</h3><p class="inline-note">{formatDate(snapshot.gold.as_of)} · 独立行情与本地折算参考分开标注</p></div>{infoButton('伦敦金 XAU/USD', ['xau-usd'], '伦敦金 XAU/USD')}</header>
              <div class="gold-market-grid">
                <div class={`gold-market-cell ${movementSurfaceClass(snapshot.gold.au9999.change_pct)}`}>
                  <span class="source-tag is-independent">独立来源</span><span>上海金 au9999</span><strong class="mono">{formatNumber(snapshot.gold.au9999.price)}</strong>
                  <small><span class={movementClass(snapshot.gold.au9999.change_pct)}>{formatPercent(snapshot.gold.au9999.change_pct)}</span> · 元 / 克</small>
                </div>
                <div class={`gold-market-cell ${movementSurfaceClass(snapshot.gold.xau.change_pct)}`}>
                  <span class={`source-tag ${snapshot.gold.xau.derived ? 'is-derived' : 'is-independent'}`}>{snapshot.gold.xau.derived ? '折算参考' : '独立来源'}</span><span>XAU / USD</span><strong class="mono">{formatNumber(snapshot.gold.xau.price)}</strong>
                  <small>{snapshot.gold.xau.derived ? '非独立伦敦金' : '伦敦金现货'}</small>
                </div>
                {snapshot.gold.xau.derived === false && snapshot.gold.converted_cny_per_gram.value !== null && snapshot.gold.premium_pct.value !== null && (
                  <>
                    <div class="gold-market-cell"><span class="source-tag is-derived">折算</span><span>折合国内价</span><strong class="mono">{formatNumber(snapshot.gold.converted_cny_per_gram.value)}</strong><small class="muted">元 / 克</small></div>
                    <div class="gold-market-cell"><span class="source-tag is-derived">价差</span><span>国内溢价</span><strong class={`mono ${movementClass(snapshot.gold.premium_pct.value)}`}>{formatPercent(snapshot.gold.premium_pct.value)}</strong><small class="muted">元 / 克</small></div>
                  </>
                )}
              </div>
            </article>
          </section>

          <section id="market-macro" class="section">
            <div class="section-header"><div><div class="eyebrow">利率与汇率</div><h2>宏观与汇率</h2><p>利率与汇率读数用于理解 QDII 的估值和汇率敞口。</p></div></div>
            <div class="macro-grid">
              {macroCards.map((item) => (
                <article key={item.key} class="metric-card"><span class="metric-label">{item.label}</span><strong class="metric-value">{item.value == null ? '--' : <AnimatedNumber value={item.value} suffix={item.suffix} />}</strong><span class="metric-meta">{formatDate(item.as_of)}<span class={`freshness-badge is-${item.freshness.tone}`}>{item.freshness.label}</span></span></article>
              ))}
            </div>
            <div class="fx-strip">
              {fxItems.map(([key, item]) => (
                <div key={key} class="fx-item"><span class="fx-label">{fxLabel(key)}</span><strong class="mono">{formatNumber(item?.price, 4)}</strong><div class="fx-meta"><small class="muted">{formatDate(item?.as_of)}</small><span class={`move-chip mono ${movementClass(item?.change_pct)}`}>{formatPercent(item?.change_pct)}</span></div></div>
              ))}
            </div>
          </section>

          <section id="market-nasdaq" class="section">
            <div class="section-header"><div><div class="eyebrow">纳指 100 历史</div><h2>纳指分析</h2></div>{nasdaq && <span class="badge">{fullYearCount} 个完整年度{annualYtd && ` + ${annualYtd.year} YTD`}</span>}</div>
            {extraLoading ? <div class="page-state">正在加载历史图谱...</div> : extraError ? <div class="notice notice-warn">{extraError}</div> : (
              <>
                <div class="chart-grid">
                  <article class="panel chart-panel heatmap-panel">
                    <header class="panel-header">
                      <div><h3>纳指热力图</h3><p class="inline-note">每格直接显示区间涨跌幅。</p></div>
                      <div class="segmented" role="group" aria-label="热力图周期">
                        <button type="button" class={heatmapMode === 'year' ? 'active' : ''} aria-pressed={heatmapMode === 'year'} onClick={() => setHeatmapMode('year')}>年度</button>
                        <button type="button" class={heatmapMode === 'month' ? 'active' : ''} aria-pressed={heatmapMode === 'month'} onClick={() => setHeatmapMode('month')}>月度</button>
                      </div>
                    </header>
                    <div class="panel-body heatmap-body">
                      {annualHeatSummary && (
                        <div class="heatmap-summary">
                          <span>上涨 <strong>{annualHeatSummary.up}</strong> 年</span>
                          <span>下跌 <strong>{annualHeatSummary.down}</strong> 年</span>
                          <span>均值 <strong class={movementClass(annualHeatSummary.average)}>{formatPercent(annualHeatSummary.average)}</strong></span>
                          <span>最佳 <strong>{annualHeatSummary.best.year} · {formatPercent(annualHeatSummary.best.return_pct)}</strong></span>
                          <span>最差 <strong>{annualHeatSummary.worst.year} · {formatPercent(annualHeatSummary.worst.return_pct)}</strong></span>
                        </div>
                      )}
                      {heatmapMode === 'year' ? (
                        <div class="annual-heat-grid" aria-label="纳指年度涨跌热力图">
                          {nasdaq?.annual.map((item) => (
                            <article key={item.year} class={`annual-heat-cell ${item.return_pct > 0 ? 'heat-up' : item.return_pct < 0 ? 'heat-down' : 'heat-flat'} ${item.is_ytd ? 'is-ytd' : ''}`} style={heatCellStyle(item.return_pct)}>
                              <span>{item.year}{item.is_ytd && <small class="ytd-tag">YTD</small>}</span><strong>{formatPercent(item.return_pct)}</strong><small>日线回撤 {formatPercent(item.max_drawdown_pct)}</small>
                            </article>
                          ))}
                        </div>
                      ) : (
                        <div class="monthly-heat-scroll" role="region" tabindex={0} aria-label="纳指月度涨跌热力图，可横向滚动">
                          <table class="monthly-heat-table">
                            <thead><tr><th scope="col">年份</th>{MONTH_LABELS.map((month) => <th key={month} scope="col">{month}</th>)}</tr></thead>
                            <tbody>
                              {nasdaq?.heatmap.rows.map((row, rowIndex) => (
                                <tr key={nasdaq.heatmap.years[rowIndex]}>
                                  <th scope="row">{nasdaq.heatmap.years[rowIndex]}{nasdaq.heatmap.years[rowIndex] === nasdaq.heatmap.partial_year && <small class="ytd-tag">进行中</small>}</th>
                                  {row.map((value, monthIndex) => <td key={`${rowIndex}-${monthIndex}`} class={value > 0 ? 'heat-up' : value < 0 ? 'heat-down' : 'heat-flat'} style={heatCellStyle(value)}>{formatPercent(value)}</td>)}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </article>

                  <article class="panel">
                    <header class="panel-header"><div><h3>情绪与风险</h3><p class="inline-note">CNN 恐慌贪婪指数</p></div></header>
                    <div class="panel-body fear-greed-summary">
                      <div class={`fear-score ${fearGreed?.band ?? 'neutral'}`}><strong class="mono">{formatNumber(fearGreed?.score, 0)}</strong><span>{fearGreed?.label || '--'}</span></div>
                      {fearGreed && <LineChart points={fearGreed.history.map((item) => ({ x: item.date, y: item.score }))} formatY={(value) => value.toFixed(0)} />}
                    </div>
                  </article>
                </div>

                {nasdaq && (
                  <article class="panel chart-panel">
                    <header class="panel-header"><div><h3>年度涨跌幅</h3><p class="inline-note">红涨绿跌口径随设置变化，正负号始终可见。</p></div></header>
                    <div class="panel-body">
                      <BarChart items={nasdaq.annual.map((item) => ({ label: String(item.year), value: item.return_pct, color: item.return_pct >= 0 ? positiveColor : negativeColor }))} formatY={(value) => `${value > 0 ? '+' : ''}${value.toFixed(2)}%`} />
                    </div>
                  </article>
                )}

                {nasdaq && (
                  <article class="panel seasonality-panel">
                    <header class="panel-header"><div><h3>月份季节性</h3><p class="inline-note">仅使用完整自然月。</p></div></header>
                    <div class="panel-body seasonality-grid">
                      {seasonalityWindows.map((window) => (
                        <section key={window.key} class="seasonality-window">
                          <header><h4>{window.key === '5y' ? '近 5 年' : window.key === '10y' ? '近 10 年' : '近 20 年'}</h4><small>{window.complete ? '12 个月均有样本' : '部分月份样本不足'}</small></header>
                          <table class="seasonality-table">
                            <thead><tr><th scope="col">区间</th><th scope="col">月份</th><th scope="col">均值</th><th scope="col">上涨占比</th><th scope="col">样本</th></tr></thead>
                            <tbody>
                              {window.top.map((row) => <tr key={`${window.key}-top-${row.month}`}><td><span class="badge">最强</span></td><td>{row.month}月</td><td class={`mono ${movementClass(row.avg_pct)}`}>{formatPercent(row.avg_pct)}</td><td class="mono">{formatPercent(row.positive_ratio)}</td><td class="mono">n={row.n}</td></tr>)}
                              {window.bottom.map((row) => <tr key={`${window.key}-bottom-${row.month}`}><td><span class="badge badge-warn">最弱</span></td><td>{row.month}月</td><td class={`mono ${movementClass(row.avg_pct)}`}>{formatPercent(row.avg_pct)}</td><td class="mono">{formatPercent(row.positive_ratio)}</td><td class="mono">n={row.n}</td></tr>)}
                            </tbody>
                          </table>
                        </section>
                      ))}
                    </div>
                  </article>
                )}

                <article class="panel dca-panel">
                  <header class="panel-header"><div><h3>VIX &amp; 纳指100 TTM PE 阶梯定投</h3></div>{infoButton('估值指标 PE', ['pe', 'ttm-pe', 'forward-pe', 'cape'], '估值指标')}{dca.band ? <span class={`badge dca-${dca.band.tone}`}>{dca.band.label}</span> : <span class="badge badge-warn">数据不足</span>}</header>
                  <div class="panel-body dca-body">
                    <div class="dca-verdict"><span class="eyebrow">当前动作</span>{dca.band ? <><h3>{dca.band.action}</h3><p>{dca.band.strategy}</p></> : <><h3>无法生成有效策略</h3><p>恐慌贪婪指数缺失，暂不给出定投动作。</p></>}<div class="dca-checks"><span class="badge">{dca.peLabel}</span></div>{dca.note && <p class="inline-note">{dca.note}</p>}</div>
                    <div class="dca-matrix" role="table" aria-label="VIX 与纳指100 TTM PE 阶梯定投矩阵" tabindex={0}>
                      <div class="dca-matrix-row dca-matrix-head" role="row"><span role="columnheader">情绪区间</span><span role="columnheader">状态</span><span role="columnheader">动作</span><span role="columnheader">策略</span></div>
                      {DCA_BANDS.map((band) => <div key={band.key} class={`dca-matrix-row ${dca.band?.key === band.key ? 'active' : ''}`} role="row"><span class="mono" role="cell">{band.lo}–{band.hi}</span><span role="cell">{band.label}</span><span role="cell">{band.action}</span><span role="cell">{band.strategy}</span></div>)}
                    </div>
                  </div>
                </article>
              </>
            )}
          </section>
        </>
      ) : <div class="page-state">正在加载市场数据...</div>}

      <Drawer open={Boolean(selectedIndex)} title={MARKET_INDEX_LABELS[selectedIndex] || selectedIndex} eyebrow="市场走势" width="min(820px, 100vw)" onClose={() => setSelectedIndex('')}>
        {klineLoading ? <div class="page-state">正在加载走势...</div> : kline && filteredKline.values.length ? (
          <>
            <div class="index-trend-toolbar"><span class="inline-note">{filteredKline.dates[0]} 至 {filteredKline.dates[filteredKline.dates.length - 1]}</span><div class="segmented trend-ranges" role="group" aria-label="指数走势区间">{TIME_RANGES.map((item) => <button key={item.key} type="button" class={indexRange === item.key ? 'active' : ''} onClick={() => setIndexRange(item.key)}>{item.label}</button>)}</div></div>
            <LineChart points={filteredKline.dates.map((date, index) => ({ x: date, y: filteredKline.values[index] }))} formatY={(value) => formatNumber(value)} />
            <div class="table-shell trend-history-shell">
              <table class="data-table compact"><thead><tr><th>日期</th><th class="align-right">收盘</th><th class="align-right">日涨跌</th></tr></thead><tbody>{klineTableRows.map((row) => <tr key={row.date}><td class="mono">{row.date}</td><td class="align-right mono">{formatNumber(row.value)}</td><td class={`align-right mono ${movementClass(row.change)}`}>{formatPercent(row.change)}</td></tr>)}</tbody></table>
            </div>
          </>
        ) : <div class="page-state">暂无该指数历史走势数据。</div>}
      </Drawer>

      <MetricKnowledgeDrawer open={selectedKnowledge.length > 0} metricIds={selectedKnowledge} title={knowledgeTitle} onClose={() => setSelectedKnowledge([])} />
    </div>
  )
}
