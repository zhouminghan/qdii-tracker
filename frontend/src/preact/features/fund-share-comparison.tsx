import { useMemo, useRef, useState } from 'preact/hooks'
import type { FundShare } from '@/types/data'
import {
  buyStatusLabel,
  classifyBuyStatus,
  dailyLimitTitle,
  limitScopeLabel,
  limitScopeShort,
  purchaseActionLabel,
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

type RuleMode = 'buy' | 'fee' | 'sell' | 'limit'

export function FundShareComparisonTable(props: {
  shares: FundShare[]
  defaultCode: string
  navDate?: string | null
}) {
  const [rule, setRule] = useState<{ share: FundShare; mode: RuleMode; style: Record<string, string> } | null>(null)
  const hideTimer = useRef<number | null>(null)

  const orderedShares = useMemo(() => [...props.shares].sort((left, right) => {
    const currency = (left.currency === '人民币' ? 0 : 1) - (right.currency === '人民币' ? 0 : 1)
    if (currency) return currency
    return left.share_class.localeCompare(right.share_class, 'zh-CN')
  }), [props.shares])

  const headerDate = props.navDate ?? props.shares.find((share) => share.nav_date)?.nav_date ?? ''

  function purchaseTitle(share: FundShare): string {
    return [dailyLimitTitle(share), limitScopeShort(share, props.shares)].filter(Boolean).join(' · ')
  }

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

  function showRules(share: FundShare, event: Event, mode: RuleMode): void {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const width = Math.min(360, window.innerWidth - 24)
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))
    const top = Math.min(rect.bottom + 8, window.innerHeight - 300)
    setRule({ share, mode, style: { left: `${left}px`, top: `${Math.max(12, top)}px`, width: `${width}px` } })
  }

  function hideRulesSoon(): void {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setRule(null), 140)
  }

  function limitHistory(share: FundShare) {
    return [...(share.buy_status_history ?? [])].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 8)
  }

  function historyLimit(share: FundShare, entry: { buy_status: string; daily_limit: number | null }): string {
    if (entry.buy_status.includes('暂停') || entry.buy_status.includes('封闭')) return '无可用额度'
    if (entry.buy_status.includes('开放')) return '不限额'
    const limit = Number(entry.daily_limit)
    return Number.isFinite(limit) && limit > 0 ? `${formatDailyLimit(limit, share.currency)}/日` : '额度未公布'
  }

  return (
    <div class="table-shell share-comparison-shell">
      <table class="data-table compact share-comparison-table">
        <thead><tr><th>代码</th><th>份额名称</th><th>币种</th><th class="align-right">规模</th><th class="align-right">净值<small>{headerDate}</small></th><th class="align-right">近 1 月</th><th class="align-right">近 3 月</th><th class="align-right">近 6 月</th><th class="align-right">今年来</th><th class="align-right">近 1 年</th><th class="align-right">近 3 年</th><th class="align-right">成立来</th><th class="align-center">申购</th><th class="align-right">买入费</th><th class="align-right">综合费率</th><th class="align-right">卖出规则</th></tr></thead>
        <tbody>
          {orderedShares.map((share) => (
            <tr key={share.code}>
              <td class="mono">{share.code}{share.code === props.defaultCode && <span class="default-share-mark">★</span>}</td>
              <td>{share.name}</td>
              <td><span class="badge">{share.currency === '美元' ? '$ 美元' : '¥ 人民币'}</span></td>
              <td class="align-right mono">{scaleText(share)}</td>
              <td class="align-right mono">{navDisplay(share)}</td>
              <td class={`align-right mono ${movementClass(share.chg_1m)}`}>{performanceDisplay(share.chg_1m, 'chg_1m', share)}</td>
              <td class={`align-right mono ${movementClass(share.chg_3m)}`}>{performanceDisplay(share.chg_3m, 'chg_3m', share)}</td>
              <td class={`align-right mono ${movementClass(share.chg_6m)}`}>{performanceDisplay(share.chg_6m, 'chg_6m', share)}</td>
              <td class={`align-right mono ${movementClass(share.chg_ytd)}`}>{performanceDisplay(share.chg_ytd, 'chg_ytd', share)}</td>
              <td class={`align-right mono ${movementClass(share.chg_1y)}`}>{performanceDisplay(share.chg_1y, 'chg_1y', share)}</td>
              <td class={`align-right mono ${movementClass(share.chg_3y)}`}>{performanceDisplay(share.chg_3y, 'chg_3y', share)}</td>
              <td class={`align-right mono ${movementClass(share.chg_since_inception)}`}>{performanceDisplay(share.chg_since_inception, 'chg_since_inception', share)}</td>
              <td class="align-center"><button class="limit-hover-trigger purchase-cell" type="button" title={purchaseTitle(share)} aria-label={`查看 ${share.code} 申购与限额历史`} onMouseEnter={(event) => showRules(share, event, 'limit')} onMouseLeave={hideRulesSoon} onFocus={(event) => showRules(share, event, 'limit')} onBlur={hideRulesSoon} onClick={(event) => showRules(share, event, 'limit')}><span class={`badge ${classifyBuyStatus(share) === 'paused' ? 'badge-danger' : classifyBuyStatus(share) === 'limited' ? 'badge-warn' : 'badge-accent'}`}>{purchaseStatusLabel(share)}</span></button></td>
              <td class="align-right rule-anchor-cell"><button class="rule-hover-trigger mono" type="button" aria-label={`查看 ${share.code} 买入规则`} onMouseEnter={(event) => showRules(share, event, 'buy')} onMouseLeave={hideRulesSoon} onFocus={(event) => showRules(share, event, 'buy')} onBlur={hideRulesSoon} onClick={(event) => showRules(share, event, 'buy')}>{buyFee(share)}</button></td>
              <td class="align-right rule-anchor-cell"><button class="rule-hover-trigger mono" type="button" aria-label={`查看 ${share.code} 综合费率构成`} onMouseEnter={(event) => showRules(share, event, 'fee')} onMouseLeave={hideRulesSoon} onFocus={(event) => showRules(share, event, 'fee')} onBlur={hideRulesSoon} onClick={(event) => showRules(share, event, 'fee')}>{annualFee(share)}</button></td>
              <td class="align-right rule-anchor-cell"><button class="rule-hover-trigger" type="button" aria-label={`查看 ${share.code} 卖出规则`} onMouseEnter={(event) => showRules(share, event, 'sell')} onMouseLeave={hideRulesSoon} onFocus={(event) => showRules(share, event, 'sell')} onBlur={hideRulesSoon} onClick={(event) => showRules(share, event, 'sell')}>{sellRule(share)}</button></td>
            </tr>
          ))}
        </tbody>
      </table>

      {rule && (
        <div class="rule-floating-popover" style={rule.style} role="tooltip" onMouseEnter={() => { if (hideTimer.current !== null) window.clearTimeout(hideTimer.current) }} onMouseLeave={hideRulesSoon}>
          <div class="rule-popover-head"><strong>{rule.share.share_class}</strong><span class="mono">{rule.share.code} · {rule.share.currency}</span></div>
          {rule.mode === 'fee' && <section class="rule-popover-section"><h4>综合费率</h4><div class="rule-popover-row"><span>合计</span><strong class="mono">{annualFee(rule.share)}</strong></div><p class="rule-popover-note">{annualFeeDetail(rule.share)}</p></section>}
          {rule.mode === 'buy' && <section class="rule-popover-section"><h4>买入规则</h4>{(rule.share.buy_rules ?? []).map((item) => <div key={item.condition} class="rule-popover-row"><span>{cleanRuleCondition(item.condition)}</span><strong class="mono">{formatRuleRate(item.rate, true)}</strong></div>)}{!rule.share.buy_rules?.length && <p class="muted">暂无公开买入规则。</p>}</section>}
          {rule.mode === 'sell' && <section class="rule-popover-section"><h4>卖出规则</h4>{(rule.share.sell_rules ?? []).map((item) => <div key={item.condition} class="rule-popover-row"><span>{cleanRuleCondition(item.condition)}</span><strong class="mono">{sellRuleLabel(item)}</strong></div>)}{!rule.share.sell_rules?.length && <p class="muted">场内交易无申赎规则。</p>}</section>}
          {rule.mode === 'limit' && <section class="rule-popover-section"><h4>申购与限额历史</h4><p class="rule-popover-note">{purchaseActionLabel(rule.share)} · {limitScopeLabel(rule.share)}</p>{limitHistory(rule.share).map((entry) => <div key={`${entry.date}-${entry.buy_status}-${entry.daily_limit}`} class="rule-popover-row limit-history-row"><span><time class="mono">{entry.date}</time><small>{entry.buy_status}</small></span><strong class="mono">{historyLimit(rule.share, entry)}</strong></div>)}{!limitHistory(rule.share).length && <p class="muted">暂无申购限额历史。</p>}</section>}
        </div>
      )}
    </div>
  )
}
