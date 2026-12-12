import { useMemo, useRef, useState } from 'preact/hooks'
import type { FundSortKey, FundRow } from '@/shared/lib/funds'
import {
  buyStatusLabel,
  classifyBuyStatus,
  dailyLimitTitle,
  formatDailyLimit,
  limitScopeShort,
  recentBuyStatusHistory,
  sortFundRows,
} from '@/shared/lib/funds'
import { formatDate, formatPercent, formatPrice, movementClass, movementSurfaceClass } from '@/shared/lib/format'
import { performanceDisplay, type PerformanceKey } from '@/shared/lib/performance'
import { allRows, catalog } from '../store/data'
import { isFavorite, resolvedTheme, toggleFavorite } from '../store/settings'
import { FundShareComparisonTable } from './fund-share-comparison'
import { Icon } from '../components/icon'

export function FundTable(props: {
  rows: FundRow[]
  tab: 'offshore' | 'etf'
  sortKey: FundSortKey
  sortDirection: 'asc' | 'desc'
  totalScale: number
  navDate: string | null
  categoryLabel: (row: FundRow) => string
  showCategory: boolean
  onSort: (key: FundSortKey) => void
  onDetail: (row: FundRow) => void
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [purchaseTip, setPurchaseTip] = useState<{ row: FundRow; style: Record<string, string> } | null>(null)
  const tipTimer = useRef<number | null>(null)

  const sortedRows = useMemo(() => sortFundRows(props.rows, props.sortKey, props.sortDirection), [props.rows, props.sortKey, props.sortDirection])

  const columns = useMemo(() => [
    { key: null as FundSortKey | null, label: '基金系列' },
    { key: 'series_scale' as const, label: '规模', align: 'right' as const },
    { key: 'price' as const, label: props.tab === 'etf' ? '最新价' : '净值', align: 'right' as const, sub: props.navDate ? formatDate(props.navDate) : '' },
    ...(props.tab === 'etf' ? [{ key: 'premium' as const, label: '溢价率', align: 'right' as const }] : []),
    { key: 'chg_1m' as const, label: '近 1 月', align: 'right' as const },
    { key: 'chg_3m' as const, label: '近 3 月', align: 'right' as const },
    { key: 'chg_6m' as const, label: '近 6 月', align: 'right' as const },
    { key: 'chg_ytd' as const, label: '今年来', align: 'right' as const },
    { key: 'chg_1y' as const, label: '近 1 年', align: 'right' as const },
    { key: 'chg_2y' as const, label: '近 2 年', align: 'right' as const },
    { key: 'chg_3y' as const, label: '近 3 年', align: 'right' as const },
    ...(props.tab === 'offshore' ? [
      { key: 'chg_since_inception' as const, label: '成立来', align: 'right' as const },
      { key: 'daily_limit' as const, label: '申购', align: 'center' as const },
      { key: null as FundSortKey | null, label: '类型', align: 'center' as const },
    ] : []),
    { key: null as FundSortKey | null, label: '操作', align: 'center' as const },
  ], [props.tab, props.navDate])

  function toggle(code: string): void {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }

  function statusClass(row: FundRow): string {
    const status = classifyBuyStatus(row.defaultShare)
    return status === 'paused' ? 'badge-danger' : status === 'limited' ? 'badge-warn' : 'badge-open'
  }

  function purchaseStatusLabel(row: FundRow): string {
    const scope = row.defaultShare.limit_scope === 'series_shared' ? limitScopeShort(row.defaultShare, row.shares) : ''
    return [buyStatusLabel(row.defaultShare), scope].filter(Boolean).join(' · ')
  }

  function purchaseTitle(row: FundRow): string {
    return [dailyLimitTitle(row.defaultShare), limitScopeShort(row.defaultShare, row.shares)].filter(Boolean).join(' · ')
  }

  function showPurchaseTip(row: FundRow, event: Event): void {
    if (tipTimer.current !== null) window.clearTimeout(tipTimer.current)
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const width = 240
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))
    setPurchaseTip({ row, style: { left: `${left}px`, top: `${rect.bottom + 8}px` } })
  }

  function hidePurchaseTipSoon(): void {
    if (tipTimer.current !== null) window.clearTimeout(tipTimer.current)
    tipTimer.current = window.setTimeout(() => setPurchaseTip(null), 140)
  }

  function historyBadgeClass(status: string): string {
    if (status.includes('暂停') || status.includes('封闭')) return 'tip-badge-paused'
    if (status.includes('限')) return 'tip-badge-limit'
    return 'tip-badge-open'
  }

  function historyLabel(row: FundRow, entry: { buy_status: string; daily_limit: number | null }): string {
    const status = entry.buy_status
    if (status.includes('暂停') || status.includes('封闭')) return '暂停'
    const limit = Number(entry.daily_limit)
    if (status.includes('限') && Number.isFinite(limit) && limit > 0) return `限 ${formatDailyLimit(limit, row.defaultShare.currency)}`
    return status
  }

  function scaleText(value: number | null | undefined): string {
    if (!value) return '--'
    return value >= 100 ? `${value.toFixed(0)}亿` : `${value.toFixed(2)}亿`
  }

  function dailyChange(row: FundRow): number | null {
    return props.tab === 'etf'
      ? row.defaultShare.etf_change_pct ?? row.defaultShare.daily_change ?? null
      : row.defaultShare.daily_change ?? null
  }

  function price(row: FundRow): number | null {
    return props.tab === 'etf'
      ? row.defaultShare.etf_price ?? row.defaultShare.nav ?? null
      : row.defaultShare.nav ?? null
  }

  function showRowNavDate(row: FundRow): boolean {
    return Boolean(row.defaultShare.nav_date && row.defaultShare.nav_date !== props.navDate)
  }

  function logoColor(company: string): string {
    return catalog.value?.data.company_brands[company]?.color
      ?? (resolvedTheme.value === 'dark' ? '#c8d1dc' : '#506070')
  }

  function logoLetter(company: string): string {
    const configured = catalog.value?.data.company_brands[company]?.letter
    if (configured) return configured
    const sameInitial = new Set(allRows.value.map((row) => row.company).filter((name) => name.startsWith(company.slice(0, 1))))
    return sameInitial.size > 1 ? company.slice(0, 2) : company.slice(0, 1)
  }

  function logoGradient(company: string): string {
    const base = logoColor(company)
    if (!base.startsWith('#') || base.length < 7) return `linear-gradient(135deg, ${base} 0%, ${base} 100%)`
    const num = parseInt(base.slice(1), 16)
    const shade = (value: number) => Math.max(0, Math.min(255, value - 28))
    const end = `#${((shade(num >> 16) << 16) | (shade((num >> 8) & 0xff) << 8) | shade(num & 0xff)).toString(16).padStart(6, '0')}`
    return `linear-gradient(135deg, ${base} 0%, ${end} 100%)`
  }

  function companySuffix(row: FundRow): string {
    return row.display_name.includes(row.company) ? '' : row.company
  }

  function metricDisplay(row: FundRow, key: PerformanceKey): string {
    return performanceDisplay(row.defaultShare[key], key, row.defaultShare)
  }

  function priceDisplay(row: FundRow): string {
    if (price(row) === null && String(row.defaultShare.buy_status || '').includes('封闭')) return '封闭期'
    return formatPrice(price(row), props.tab === 'etf')
  }

  return (
    <>
      <div class="fund-table-summary">
        <span>{sortedRows.length} 个系列</span>
        <span>{sortedRows.reduce((sum, row) => sum + row.shares.length, 0)} 个份额</span>
        <span>总规模 {scaleText(props.totalScale)}</span>
      </div>

      <div class="table-shell fund-table-shell">
        <table class="data-table fund-table">
          <thead>
            <tr>
              <th class="expand-col" aria-label="展开" />
              {columns.map((column) => (
                <th key={column.label} class={[column.align ? `align-${column.align}` : '', column.key ? 'sortable' : ''].join(' ').trim()} aria-sort={column.key === props.sortKey ? (props.sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {column.key ? (
                    <button class="table-sort-button" type="button" onClick={() => props.onSort(column.key!)}>
                      <span>{column.label}{column.key === 'price' && <span class="nav-delay-tip" tabIndex={0}>ⓘ<span class="nav-delay-bubble">QDII 净值通常在 T+1~T+2 个工作日披露，日期滞后于海外交易日属正常。</span></span>} <span aria-hidden="true">{column.key === props.sortKey ? (props.sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></span>
                      {column.sub && <small class="column-sub">{column.sub}</small>}
                    </button>
                  ) : <span>{column.label}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => (
              <>
                <tr key={row.series_id} class="fund-row" onClick={() => props.tab === 'offshore' && toggle(row.default_share_code)}>
                  <td class="expand-col">
                    {props.tab === 'offshore' && (
                      <button type="button" class="expand-button" aria-expanded={expanded.has(row.default_share_code)} aria-label={expanded.has(row.default_share_code) ? '收起份额' : '展开份额'} onClick={(event) => { event.stopPropagation(); toggle(row.default_share_code) }}>{expanded.has(row.default_share_code) ? '▾' : '▸'}</button>
                    )}
                  </td>
                  <td>
                    <div class="fund-identity">
                      <button class={`favorite-button ${isFavorite(row.default_share_code) ? 'active' : ''}`} type="button" aria-label={isFavorite(row.default_share_code) ? '取消收藏' : '收藏基金'} onClick={(event) => { event.stopPropagation(); toggleFavorite(row.default_share_code) }}><Icon name="star" size={14} /></button>
                      <span class={`fund-logo ${logoLetter(row.company).length > 1 ? 'compact' : ''}`} style={{ background: logoGradient(row.company) }}>{logoLetter(row.company)}</span>
                      <div class="fund-name-block">
                        <strong>{props.tab === 'etf' ? row.defaultShare.name : row.display_name}</strong>
                        <span><span class="mono">{row.defaultShare.code}</span>{companySuffix(row) && ` · ${companySuffix(row)}`}{props.showCategory && <span class="badge">{props.categoryLabel(row)}</span>}</span>
                      </div>
                    </div>
                  </td>
                  <td class="align-right mono">{scaleText(row.series_scale)}</td>
                  <td class="align-right"><div class="price-cell"><strong class="mono">{priceDisplay(row)}</strong><span class={`mono ${movementClass(dailyChange(row))}`}>{formatPercent(dailyChange(row))}</span>{showRowNavDate(row) && <small class="row-nav-date mono">{formatDate(row.defaultShare.nav_date!)}</small>}</div></td>
                  {props.tab === 'etf' && <td class="align-right mono premium-cell">{formatPercent(row.defaultShare.etf_premium)}</td>}
                  {(['chg_1m', 'chg_3m', 'chg_6m', 'chg_ytd', 'chg_1y', 'chg_2y', 'chg_3y'] as PerformanceKey[]).map((key) => (
                    <td key={key} class={`align-right mono ${movementClass(row.defaultShare[key])}`}>{metricDisplay(row, key)}</td>
                  ))}
                  {props.tab === 'offshore' && (
                    <>
                      <td class={`align-right mono ${movementClass(row.defaultShare.chg_since_inception)}`}>{metricDisplay(row, 'chg_since_inception')}</td>
                      <td class="align-center"><div class="purchase-cell buy-cell" tabIndex={0} title={purchaseTitle(row)} onMouseEnter={(event) => showPurchaseTip(row, event)} onMouseLeave={hidePurchaseTipSoon} onFocus={(event) => showPurchaseTip(row, event)} onBlur={hidePurchaseTipSoon}><span class={`badge ${statusClass(row)}`}>{purchaseStatusLabel(row)}</span></div></td>
                      <td class="align-center mono">{row.shares.length}</td>
                    </>
                  )}
                  <td class="align-center"><button class="table-action" type="button" onClick={(event) => { event.stopPropagation(); props.onDetail(row) }}>详情</button></td>
                </tr>
                {props.tab === 'offshore' && expanded.has(row.default_share_code) && (
                  <tr class="shares-row"><td colspan={columns.length + 1}><div class="shares-panel"><div class="shares-title">{row.display_name} · {row.shares.length} 个份额</div><FundShareComparisonTable shares={row.shares} defaultCode={row.default_share_code} navDate={row.defaultShare.nav_date} /></div></td></tr>
                )}
              </>
            ))}
            {!sortedRows.length && <tr><td colspan={columns.length + 1} class="table-empty">没有匹配的基金，请调整分类或搜索词。</td></tr>}
          </tbody>
        </table>
      </div>

      <div class="fund-mobile-list">
        {sortedRows.map((row) => (
          <article key={row.series_id} class="fund-mobile-card">
            <div class="fund-mobile-head">
              <div class="fund-identity">
                <span class={`fund-logo ${logoLetter(row.company).length > 1 ? 'compact' : ''}`} style={{ background: logoGradient(row.company) }}>{logoLetter(row.company)}</span>
                <div class="fund-name-block"><strong>{props.tab === 'etf' ? row.defaultShare.name : row.display_name}</strong><span><span class="mono">{row.default_share_code}</span>{companySuffix(row) && ` · ${companySuffix(row)}`}{props.showCategory && <span class="badge">{props.categoryLabel(row)}</span>}</span></div>
              </div>
              <button class={`favorite-button ${isFavorite(row.default_share_code) ? 'active' : ''}`} type="button" aria-label={isFavorite(row.default_share_code) ? '取消收藏' : '收藏基金'} onClick={() => toggleFavorite(row.default_share_code)}><Icon name="star" size={16} /></button>
            </div>
            <div class="fund-mobile-metrics">
              <div><span>最新</span><strong class="mono">{priceDisplay(row)}</strong>{showRowNavDate(row) && <small class="row-nav-date">{formatDate(row.defaultShare.nav_date!)}</small>}</div>
              <div><span>日涨跌</span><strong class={`mono ${movementClass(dailyChange(row))}`}>{formatPercent(dailyChange(row))}</strong></div>
              {props.tab === 'etf' ? <div><span>溢价</span><strong class="mono premium-cell">{formatPercent(row.defaultShare.etf_premium)}</strong></div> : <div><span>申购</span><span class={`badge ${statusClass(row)}`}>{purchaseStatusLabel(row)}</span></div>}
            </div>
            <div class="fund-mobile-performance">
              {(['chg_1m', 'chg_3m', 'chg_6m', 'chg_ytd', 'chg_2y', 'chg_3y'] as PerformanceKey[]).map((key) => (
                <div key={key} class={movementSurfaceClass(row.defaultShare[key])}><span>{key === 'chg_1m' ? '近 1 月' : key === 'chg_3m' ? '近 3 月' : key === 'chg_6m' ? '近 6 月' : key === 'chg_ytd' ? '今年来' : key === 'chg_2y' ? '近 2 年' : '近 3 年'}</span><b class={`mono ${movementClass(row.defaultShare[key])}`}>{metricDisplay(row, key)}</b></div>
              ))}
            </div>
            <div class="fund-mobile-foot"><span>近 1 年 <b class={`mono ${movementClass(row.defaultShare.chg_1y)}`}>{metricDisplay(row, 'chg_1y')}</b></span>{props.tab === 'etf' && <span>规模 <b class="mono">{scaleText(row.series_scale)}</b></span>}<div class="fund-mobile-actions">{props.tab === 'offshore' && <button class="button" type="button" aria-expanded={expanded.has(row.default_share_code)} onClick={() => toggle(row.default_share_code)}>{expanded.has(row.default_share_code) ? '收起份额' : '查看份额'}</button>}<button class="button" type="button" onClick={() => props.onDetail(row)}>查看详情</button></div></div>
            {props.tab === 'offshore' && expanded.has(row.default_share_code) && (
              <div class="fund-mobile-shares"><div class="shares-title">{row.shares.length} 个份额</div><FundShareComparisonTable shares={row.shares} defaultCode={row.default_share_code} navDate={row.defaultShare.nav_date} /></div>
            )}
          </article>
        ))}
      </div>

      {purchaseTip && (
        <div class="buy-hist-tip" style={purchaseTip.style} onMouseEnter={() => { if (tipTimer.current !== null) window.clearTimeout(tipTimer.current) }} onMouseLeave={hidePurchaseTipSoon}>
          <div class="tip-header">申购变更 · 最近{recentBuyStatusHistory(purchaseTip.row.defaultShare).length}次</div>
          {recentBuyStatusHistory(purchaseTip.row.defaultShare).length ? recentBuyStatusHistory(purchaseTip.row.defaultShare).map((entry) => (
            <div key={`${entry.date}-${entry.buy_status}-${entry.daily_limit}`} class="tip-row">
              <span class="tip-date mono">{entry.date}</span>
              <span class={`tip-badge ${historyBadgeClass(entry.buy_status)}`}>{historyLabel(purchaseTip.row, entry)}</span>
            </div>
          )) : <div class="tip-empty">暂无申购历史记录</div>}
        </div>
      )}
    </>
  )
}
