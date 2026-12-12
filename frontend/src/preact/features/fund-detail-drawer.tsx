import { useEffect, useMemo, useState } from 'preact/hooks'
import type { FundRow } from '@/shared/lib/funds'
import { buyStatusLabel, dailyLimitDisplay, limitChannelSummary, limitScopeLabel, purchaseActionLabel } from '@/shared/lib/funds'
import { asNumber, daysSince, formatDate, formatPercent, formatPrice, movementClass, movementSurfaceClass } from '@/shared/lib/format'
import { annualFeeDetail, cleanRuleCondition, formatHoldPeriod, formatRuleRate, freeHoldDays, sellRuleLabel, totalAnnualFee } from '@/shared/lib/fund-rules'
import { performanceDisplay, type PerformanceKey } from '@/shared/lib/performance'
import { dailyChange, filterTimeSeries, TIME_RANGES, type TimeRange } from '@/shared/lib/time-series'
import { fetchJson } from '@/shared/infrastructure/http'
import type { BuyStatusHistory, FundShare, HoldingsData, KlineData } from '@/types/data'
import { Drawer } from '../components/drawer'
import { LineChart } from '../charts'
import { catalog } from '../store/data'
import { isFavorite, toggleFavorite } from '../store/settings'
import { FundShareComparisonTable } from './fund-share-comparison'

type Mode = 'overview' | 'trend' | 'holdings' | 'fees'

function brandGradient(company: string): string {
  const base = catalog.value?.data.company_brands[company]?.color ?? '#506070'
  if (!base.startsWith('#') || base.length < 7) return `linear-gradient(135deg, ${base} 0%, ${base} 100%)`
  const num = parseInt(base.slice(1), 16)
  const shade = (value: number) => Math.max(0, Math.min(255, value - 28))
  const end = `#${((shade(num >> 16) << 16) | (shade((num >> 8) & 0xff) << 8) | shade(num & 0xff)).toString(16).padStart(6, '0')}`
  return `linear-gradient(135deg, ${base} 0%, ${end} 100%)`
}

function brandLetter(company: string): string {
  return catalog.value?.data.company_brands[company]?.letter ?? company.slice(0, 1)
}

export function FundDetailDrawer(props: { open: boolean; row: FundRow | null; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('overview')
  const [range, setRange] = useState<TimeRange>('1y')
  const [history, setHistory] = useState<KlineData | null>(null)
  const [holdings, setHoldings] = useState<HoldingsData | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [selectedFeeShareCode, setSelectedFeeShareCode] = useState('')

  const row = props.row
  const isEtf = row?.category === 'etf'
  const defaultShare = row?.defaultShare ?? null
  const feeShare = useMemo(() => row
    ? row.shares.find((share) => share.code === selectedFeeShareCode) ?? row.shares.find((share) => share.code === row.default_share_code) ?? row.shares[0] ?? null
    : null, [row, selectedFeeShareCode])
  const navAge = daysSince(defaultShare?.nav_date)

  useEffect(() => {
    if (!props.open || !row) return
    setMode('overview')
    setRange('1y')
    setSelectedFeeShareCode(row.default_share_code)
    setHistory(null)
    setHoldings(null)
    void loadDetail()
  }, [props.open, row?.default_share_code])

  function historyReturn(calendarDays: number): number | null {
    const payload = history
    if (!payload) return null
    const dates = payload.dates ?? []
    const values = payload.navs ?? payload.close
    if (!dates.length || !values?.length) return null
    const latestDate = Date.parse(`${dates[dates.length - 1]}T00:00:00Z`)
    if (Number.isNaN(latestDate)) return null
    const target = new Date(latestDate - calendarDays * 86_400_000).toISOString().slice(0, 10)
    let baseIndex = -1
    for (let index = 0; index < dates.length - 1; index += 1) if (dates[index] <= target) baseIndex = index
    if (baseIndex < 0) return null
    const latest = asNumber(values[values.length - 1])
    const base = asNumber(values[baseIndex])
    if (latest === null || base === null || base <= 0) return null
    return ((latest / base) - 1) * 100
  }

  const performanceMetrics = useMemo(() => {
    const share = defaultShare
    if (!share) return []
    return [
      { label: '近 1 周', key: 'chg_1w' as PerformanceKey, value: share.chg_1w ?? historyReturn(7) },
      { label: '近 1 月', key: 'chg_1m' as PerformanceKey, value: share.chg_1m ?? historyReturn(30) },
      { label: '近 3 月', key: 'chg_3m' as PerformanceKey, value: share.chg_3m ?? historyReturn(90) },
      { label: '近 6 月', key: 'chg_6m' as PerformanceKey, value: share.chg_6m ?? historyReturn(180) },
      { label: '今年来', key: 'chg_ytd' as PerformanceKey, value: share.chg_ytd },
      { label: '近 1 年', key: 'chg_1y' as PerformanceKey, value: share.chg_1y ?? historyReturn(365) },
      { label: '近 2 年', key: 'chg_2y' as PerformanceKey, value: share.chg_2y ?? historyReturn(730) },
      { label: '近 3 年', key: 'chg_3y' as PerformanceKey, value: share.chg_3y ?? historyReturn(1095) },
      { label: '成立来', key: 'chg_since_inception' as PerformanceKey, value: share.chg_since_inception },
      { label: '基金规模', value: row?.series_scale, scale: true },
    ]
  }, [defaultShare, row, history])

  const filteredSeries = useMemo(() => history
    ? filterTimeSeries(history.dates ?? [], history.navs ?? history.close ?? [], range)
    : { startIndex: 0, dates: [], values: [] }, [history, range])

  const historyTableRows = useMemo(() => {
    const fullValues = history?.navs ?? history?.close ?? []
    return filteredSeries.dates.map((date, index) => {
      const absoluteIndex = filteredSeries.startIndex + index
      return { date, value: filteredSeries.values[index], change: dailyChange(filteredSeries.values[index], fullValues[absoluteIndex - 1]) }
    }).slice(-30).reverse()
  }, [filteredSeries, history])

  const buyStatusHistory = useMemo(() => {
    if (isEtf) return []
    return [...(defaultShare?.buy_status_history ?? [])].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 6)
  }, [isEtf, defaultShare])

  const holdingsQuarters = Object.keys(holdings?.all_quarters ?? {}).sort().reverse()
  const previousHoldingsQuarter = holdings?.latest_quarter ? holdingsQuarters.find((quarter) => quarter !== holdings.latest_quarter) ?? null : null
  const previousHoldingByCode = new Map((previousHoldingsQuarter ? holdings?.all_quarters?.[previousHoldingsQuarter] ?? [] : []).map((item) => [item.stock_code, item]))

  async function loadDetail(): Promise<void> {
    if (!row) return
    const code = row.default_share_code
    setLoading(true)
    setLoadError('')
    const tasks: Array<Promise<void>> = [fetchJson<KlineData>(`data/nav-history/${code}.json`).then(setHistory).catch(() => setHistory(null))]
    if (!isEtf) tasks.push(fetchJson<HoldingsData>(`data/holdings/${code}.json`).then(setHoldings).catch(() => setHoldings(null)))
    try {
      await Promise.all(tasks)
    } catch (reason) {
      setLoadError(reason instanceof Error ? reason.message : '详情加载失败')
    } finally {
      setLoading(false)
    }
  }

  function statusTone(status = defaultShare?.buy_status): string {
    if (!status) return ''
    if (status.includes('暂停')) return 'badge-danger'
    if (status.includes('限')) return 'badge-warn'
    return 'badge-open'
  }

  function historyLimitText(entry: BuyStatusHistory): string {
    if (entry.buy_status.includes('暂停')) return '暂停申购，无可用额度'
    const limit = asNumber(entry.daily_limit)
    if (limit === null || limit <= 0) return entry.buy_status.includes('限') ? '限购额度未公布' : entry.buy_status.includes('开放') ? '不限额' : '额度未提供'
    const currency = defaultShare?.currency
    const unit = currency === '美元' ? '美元' : currency === '人民币' ? '元' : currency ?? ''
    return unit ? `${limit} ${unit}` : String(limit)
  }

  function shareBuyFee(share: FundShare): string {
    return share.first_buy_rate == null ? '--' : formatRuleRate(share.first_buy_rate, true)
  }

  return (
    <Drawer open={props.open && Boolean(row)} title={row?.display_name ?? '基金详情'} eyebrow="基金详情" side="center" onClose={props.onClose}>
      {row && defaultShare && (
        <>
          <div class="detail-hero">
            <div class="detail-identity">
              <div class="fund-logo" style={{ background: brandGradient(row.company ?? '') }}>{brandLetter(row.company ?? '')}</div>
              <div>
                <div class="detail-price-row"><strong class="detail-price">{formatPrice(isEtf ? defaultShare.etf_price ?? defaultShare.nav : defaultShare.nav, isEtf)}</strong><span class={movementClass(isEtf ? defaultShare.etf_change_pct ?? defaultShare.daily_change : defaultShare.daily_change)}>{formatPercent(isEtf ? defaultShare.etf_change_pct ?? defaultShare.daily_change : defaultShare.daily_change)}</span></div>
                <div class="detail-meta"><span>{defaultShare.code}</span><span>{row.company}</span><span>{defaultShare.share_class} 类</span>{defaultShare.currency === '美元' && <span>美元份额</span>}</div>
              </div>
            </div>
            <div class="detail-actions"><button class="button" type="button" aria-pressed={isFavorite(defaultShare.code)} onClick={() => toggleFavorite(defaultShare.code)}>{isFavorite(defaultShare.code) ? '已收藏' : '收藏'}</button><span class={`badge ${statusTone()}`}>{buyStatusLabel(defaultShare)}</span></div>
          </div>

          {navAge !== null && navAge >= 1 && <div class="notice notice-warn">净值日期 {formatDate(defaultShare.nav_date)}，距今 {navAge} 天。</div>}

          <div class="segmented detail-tabs" role="tablist" aria-label="详情视图">
            <button type="button" class={mode === 'overview' ? 'active' : ''} role="tab" aria-selected={mode === 'overview'} onClick={() => setMode('overview')}>概览</button>
            <button type="button" class={mode === 'trend' ? 'active' : ''} role="tab" aria-selected={mode === 'trend'} onClick={() => setMode('trend')}>走势</button>
            {!isEtf && <button type="button" class={mode === 'holdings' ? 'active' : ''} role="tab" aria-selected={mode === 'holdings'} onClick={() => setMode('holdings')}>持仓</button>}
            <button type="button" class={mode === 'fees' ? 'active' : ''} role="tab" aria-selected={mode === 'fees'} onClick={() => setMode('fees')}>费率</button>
          </div>

          {loadError && <div class="notice notice-danger">{loadError}</div>}

          {mode === 'overview' && (
            <section class="detail-section">
              <h3>业绩表现</h3>
              <div class="metric-grid">
                {performanceMetrics.map((item) => (
                  <div key={item.label} class={`metric-card ${item.scale ? 'surface-flat' : movementSurfaceClass(item.value)}`}>
                    <span class="metric-label">{item.label}</span>
                    <strong class={`metric-value ${item.scale ? '' : movementClass(item.value)}`}>{item.scale ? (asNumber(item.value) ? `${asNumber(item.value)?.toFixed(0)}亿` : '--') : item.key ? performanceDisplay(item.value, item.key, defaultShare) : '--'}</strong>
                  </div>
                ))}
              </div>
              <section class="purchase-history-block" aria-labelledby="purchase-history-title">
                <h3 id="purchase-history-title">申购状态变化</h3>
                <p>默认份额 · {defaultShare.currency}{!isEtf && ` · 单日限购 ${dailyLimitDisplay(defaultShare)} · ${limitScopeLabel(defaultShare)}`}{!isEtf && ` · ${purchaseActionLabel(defaultShare)}`} · 由新到旧</p>
                {!isEtf && limitChannelSummary(defaultShare) && (
                  <div class="limit-evidence-note"><span>{limitChannelSummary(defaultShare)}</span>{defaultShare.limit_source_url && <a href={defaultShare.limit_source_url} target="_blank" rel="noreferrer">查看公告</a>}</div>
                )}
                {buyStatusHistory.length ? (
                  <ol class="purchase-history-list" aria-label="申购状态变化记录，由新到旧">
                    {buyStatusHistory.map((entry, index) => (
                      <li key={`${entry.date}-${entry.buy_status}-${index}`} class={`purchase-history-item ${index === 0 && defaultShare.buy_status === entry.buy_status && defaultShare.daily_limit === entry.daily_limit ? 'current' : ''}`}>
                        <div class="purchase-history-date"><time datetime={entry.date}>{entry.date}</time></div>
                        <div class="purchase-history-event"><span class={`badge ${statusTone(entry.buy_status)}`}>{entry.buy_status}</span><span class="purchase-history-limit"><span>单日限购</span><strong>{historyLimitText(entry)}</strong></span></div>
                      </li>
                    ))}
                  </ol>
                ) : <div class="purchase-history-empty">{isEtf ? '场内 ETF，不适用申购额度变化记录。' : '暂无可用的申购状态变化记录。'}</div>}
              </section>
              <h3>全部份额</h3>
              <FundShareComparisonTable shares={row.shares} defaultCode={row.default_share_code} navDate={defaultShare.nav_date} />
            </section>
          )}

          {mode === 'trend' && (
            <section class="detail-section">
              <div class="section-header"><div><h3>历史净值</h3>{history && <p>更新于 {formatDate(history.updated_at)}</p>}</div><div class="segmented trend-ranges" role="group" aria-label="走势区间">{TIME_RANGES.map((item) => <button key={item.key} type="button" class={range === item.key ? 'active' : ''} onClick={() => setRange(item.key)}>{item.label}</button>)}</div></div>
              {loading ? <div class="page-state">正在加载走势...</div> : filteredSeries.values.length ? (
                <>
                  <LineChart points={filteredSeries.dates.map((date, index) => ({ x: date, y: filteredSeries.values[index] }))} formatY={(value) => value.toFixed(4)} />
                  <div class="table-shell trend-history-shell"><table class="data-table compact"><thead><tr><th>日期</th><th class="align-right">单位净值</th><th class="align-right">日涨跌</th></tr></thead><tbody>{historyTableRows.map((point) => <tr key={point.date}><td class="mono">{point.date}</td><td class="align-right mono">{point.value.toFixed(4)}</td><td class={`align-right mono ${movementClass(point.change)}`}>{formatPercent(point.change)}</td></tr>)}</tbody></table></div>
                </>
              ) : <div class="page-state">暂无可用走势数据</div>}
            </section>
          )}

          {mode === 'holdings' && (
            <section class="detail-section">
              <div class="section-header"><div><h3>前十大重仓</h3>{holdings && <p>{holdings.latest_quarter}{previousHoldingsQuarter && ` · 对比 ${previousHoldingsQuarter}`} · 合计权重 {holdings.total_weight.toFixed(2)}%</p>}</div></div>
              {loading ? <div class="page-state">正在加载持仓...</div> : holdings?.holdings.length ? (
                <div class="table-shell"><table class="data-table compact"><thead><tr><th>#</th><th>股票</th><th class="align-right">权重</th><th class="align-right">较上季</th><th class="align-right">市值</th></tr></thead><tbody>{holdings.holdings.map((stock) => { const previous = previousHoldingByCode.get(stock.stock_code); const change = previous ? stock.weight - previous.weight : null; return <tr key={stock.stock_code}><td class="muted">{stock.rank}</td><td><strong>{stock.stock_name}</strong><span class="mono muted stock-code"> · {stock.stock_code}</span></td><td class="align-right mono">{stock.weight.toFixed(2)}%</td><td class={`align-right mono ${change === null ? 'is-flat' : movementClass(change)}`}>{change === null ? '新进' : Math.abs(change) < 0.005 ? '持平' : `${change > 0 ? '+' : ''}${change.toFixed(2)}pct`}</td><td class="align-right mono">{stock.market_value ? stock.market_value.toFixed(0) : '--'}</td></tr> })}</tbody></table></div>
              ) : <div class="page-state">该基金暂未抓取到持仓数据。</div>}
            </section>
          )}

          {mode === 'fees' && feeShare && (
            <section class="detail-section">
              <h3>费率与申赎规则</h3>
              <div class="chip-row" role="group" aria-label="选择费率份额">
                {row.shares.map((share) => <button key={share.code} class={feeShare.code === share.code ? 'chip active' : 'chip'} type="button" aria-pressed={feeShare.code === share.code} onClick={() => setSelectedFeeShareCode(share.code)}>{share.share_class} · {share.code}</button>)}
              </div>
              <div class="metric-grid">
                <div class="metric-card"><span class="metric-label">首档买入费</span><strong class="metric-value">{shareBuyFee(feeShare)}</strong><small class="metric-meta">代销平台通常 1 折</small></div>
                <div class="metric-card"><span class="metric-label">综合年费率</span><strong class="metric-value">{totalAnnualFee(feeShare) > 0 ? `${parseFloat(totalAnnualFee(feeShare).toFixed(2))}%` : '--'}</strong><small class="metric-meta">{annualFeeDetail(feeShare)}</small></div>
                <div class="metric-card"><span class="metric-label">免赎回费持有期</span><strong class="metric-value">{formatHoldPeriod(freeHoldDays(feeShare))}</strong></div>
              </div>
              <div class="fee-block fee-rule-block">
                <div class="fee-block-heading"><h4>买入规则</h4></div>
                {(feeShare.buy_rules ?? []).map((rule) => <div key={rule.condition} class="fee-rule fee-rule-detailed"><span>{cleanRuleCondition(rule.condition)}</span><span class="fee-rule-rates">{rule.rate > 0 && rule.rate < 100 && <del>{formatRuleRate(rule.rate)}</del>}<strong class={`mono ${rule.rate === 0 ? 'fee-free' : ''}`}>{formatRuleRate(rule.rate, true)}</strong></span></div>)}
              </div>
              <div class="fee-block fee-rule-block">
                <div class="fee-block-heading"><h4>卖出规则</h4></div>
                {(feeShare.sell_rules ?? []).map((rule) => <div key={rule.condition} class="fee-rule fee-rule-detailed"><span>{cleanRuleCondition(rule.condition)}</span><strong class={`mono ${rule.rate === 0 ? 'fee-free' : ''}`}>{sellRuleLabel(rule)}</strong></div>)}
              </div>
            </section>
          )}
        </>
      )}
    </Drawer>
  )
}
