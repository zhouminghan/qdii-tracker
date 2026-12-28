import { useMemo } from 'preact/hooks'
import type { FundShare } from '@/types/data'
import {
  buyStatusLabel,
  classifyBuyStatus,
  limitScopeLabel,
  limitScopeShort,
  purchaseActionLabel,
  recentBuyStatusHistory,
} from '@/shared/lib/funds'
import {
  annualFeeDetail,
  cleanRuleCondition,
  formatHoldPeriod,
  formatRuleRate,
  freeHoldDays,
  sellRuleLabel,
  totalAnnualFee,
} from '@/shared/lib/fund-rules'
import { formatPrice, movementClass } from '@/shared/lib/format'
import { performanceDisplay } from '@/shared/lib/performance'
import { formatDailyLimit } from '@/shared/lib/funds'
import { Tooltip } from '../components/tooltip'

type RuleMode = 'buy' | 'fee' | 'sell' | 'limit'

const PERF_COLUMNS = [
  ['chg_1m', '近 1 月'],
  ['chg_3m', '近 3 月'],
  ['chg_6m', '近 6 月'],
  ['chg_ytd', '今年来'],
  ['chg_1y', '近 1 年'],
  ['chg_2y', '近 2 年'],
  ['chg_3y', '近 3 年'],
  ['chg_since_inception', '成立来'],
] as const

export function FundShareComparisonTable(props: {
  shares: FundShare[]
  defaultCode: string
  navDate?: string | null
}) {
  const orderedShares = useMemo(() => [...props.shares].sort((left, right) => {
    const currency = (left.currency === '人民币' ? 0 : 1) - (right.currency === '人民币' ? 0 : 1)
    if (currency) return currency
    return left.share_class.localeCompare(right.share_class, 'zh-CN')
  }), [props.shares])

  const headerDate = props.navDate ?? props.shares.find((share) => share.nav_date)?.nav_date ?? ''

  function scaleText(share: FundShare): string {
    if (share.scale_raw) return share.scale_raw
    return share.scale ? `${share.scale.toFixed(2)}亿` : '--'
  }

  function navDisplay(share: FundShare): string {
    if (share.nav == null && share.etf_price == null && String(share.buy_status || '').includes('封闭')) return '封闭期'
    return formatPrice(share.nav ?? share.etf_price)
  }

  function buyFee(share: FundShare): string {
    return share.first_buy_rate == null ? '--' : formatRuleRate(share.first_buy_rate, true)
  }

  function annualFee(share: FundShare): string {
    const rate = totalAnnualFee(share)
    return rate > 0 ? `${parseFloat(rate.toFixed(2))}%/年` : '--'
  }

  function sellRule(share: FundShare): string {
    const days = freeHoldDays(share)
    if (days !== null) return `${formatHoldPeriod(days)}免`
    const firstRate = share.sell_rules?.[0]?.rate
    return firstRate == null ? '--' : `${firstRate}%起`
  }

  function purchaseStatusLabel(share: FundShare): string {
    const scope = share.limit_scope === 'series_shared' ? limitScopeShort(share, props.shares) : ''
    return [buyStatusLabel(share), scope].filter(Boolean).join(' · ')
  }

  function historyLimit(share: FundShare, entry: { buy_status: string; daily_limit: number | null }): string {
    if (entry.buy_status.includes('暂停') || entry.buy_status.includes('封闭')) return '无可用额度'
    if (entry.buy_status.includes('开放')) return '不限额'
    const limit = Number(entry.daily_limit)
    return Number.isFinite(limit) && limit > 0 ? `${formatDailyLimit(limit, share.currency)}/日` : '额度未公布'
  }

  function popoverBody(share: FundShare, mode: RuleMode) {
    const head = <div class="rule-popover-head"><strong>{share.share_class}</strong><span class="mono">{share.code} · {share.currency}</span></div>
    if (mode === 'fee') return <>{head}<section class="rule-popover-section"><h4>综合费率</h4><div class="rule-popover-row"><span>合计</span><strong class="mono">{annualFee(share)}</strong></div><p class="rule-popover-note">{annualFeeDetail(share)}</p></section></>
    if (mode === 'buy') return <>{head}<section class="rule-popover-section"><h4>买入规则</h4>{(share.buy_rules ?? []).map((item) => <div key={item.condition} class="rule-popover-row"><span>{cleanRuleCondition(item.condition)}</span><strong class="mono">{formatRuleRate(item.rate, true)}</strong></div>)}{!share.buy_rules?.length && <p class="muted">暂无公开买入规则。</p>}</section></>
    if (mode === 'sell') return <>{head}<section class="rule-popover-section"><h4>卖出规则</h4>{(share.sell_rules ?? []).map((item) => <div key={item.condition} class="rule-popover-row"><span>{cleanRuleCondition(item.condition)}</span><strong class="mono">{sellRuleLabel(item)}</strong></div>)}{!share.sell_rules?.length && <p class="muted">场内交易无申赎规则。</p>}</section></>
    return <>{head}<section class="rule-popover-section"><h4>申购与限额历史</h4><p class="rule-popover-note">{purchaseActionLabel(share)} · {limitScopeLabel(share)}</p>{recentBuyStatusHistory(share).map((entry) => <div key={`${entry.date}-${entry.buy_status}-${entry.daily_limit}`} class="rule-popover-row limit-history-row"><span><time class="mono">{entry.date}</time><small>{entry.buy_status}</small></span><strong class="mono">{historyLimit(share, entry)}</strong></div>)}{!recentBuyStatusHistory(share).length && <p class="muted">暂无申购限额历史。</p>}</section></>
  }

  return (
    <div class="table-shell share-comparison-shell">
      <table class="data-table compact share-comparison-table">
        <thead><tr><th>代码</th><th>份额名称</th><th>币种</th><th class="align-right">规模</th><th class="align-right">净值<small>{headerDate}</small></th>{PERF_COLUMNS.map(([key, label]) => <th key={key} class="align-right">{label}</th>)}<th class="align-center">申购</th><th class="align-right">买入费</th><th class="align-right">综合费率</th><th class="align-right">卖出规则</th></tr></thead>
        <tbody>
          {orderedShares.map((share) => (
            <tr key={share.code}>
              <td class="mono">{share.code}{share.code === props.defaultCode && <span class="default-share-mark">★</span>}</td>
              <td>{share.name}</td>
              <td><span class={`badge ${share.currency === '美元' ? 'badge-usd' : 'badge-cny'}`}>{share.currency === '美元' ? '$' : '¥'}</span></td>
              <td class="align-right mono">{scaleText(share)}</td>
              <td class="align-right mono">{navDisplay(share)}</td>
              {PERF_COLUMNS.map(([key]) => (
                <td key={key} class={`align-right mono ${movementClass(share[key])}`}>{performanceDisplay(share[key], key, share)}</td>
              ))}
              <td class="align-center"><Tooltip className="rule-floating-popover" interactive content={popoverBody(share, 'limit')}><button class="limit-hover-trigger purchase-cell" type="button" aria-label={`查看 ${share.code} 申购与限额历史`}><span class={`badge ${classifyBuyStatus(share) === 'paused' ? 'badge-danger' : classifyBuyStatus(share) === 'limited' ? 'badge-warn' : 'badge-open'}`}>{purchaseStatusLabel(share)}</span></button></Tooltip></td>
              <td class="align-right rule-anchor-cell"><Tooltip className="rule-floating-popover" interactive content={popoverBody(share, 'buy')}><button class="rule-hover-trigger mono" type="button" aria-label={`查看 ${share.code} 买入规则`}>{buyFee(share)}</button></Tooltip></td>
              <td class="align-right rule-anchor-cell"><Tooltip className="rule-floating-popover" interactive content={popoverBody(share, 'fee')}><button class="rule-hover-trigger mono" type="button" aria-label={`查看 ${share.code} 综合费率构成`}>{annualFee(share)}</button></Tooltip></td>
              <td class="align-right rule-anchor-cell"><Tooltip className="rule-floating-popover" interactive content={popoverBody(share, 'sell')}><button class="rule-hover-trigger" type="button" aria-label={`查看 ${share.code} 卖出规则`}>{sellRule(share)}</button></Tooltip></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
