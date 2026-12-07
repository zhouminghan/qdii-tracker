import { useEffect, useMemo, useState } from 'preact/hooks'
import { fetchJson } from '@/shared/infrastructure/http'
import { formatDate, formatNumber, formatPercent, movementClass } from '@/shared/lib/format'
import type { SouthboundData, SouthboundProduct, SouthboundShare } from '@/types/data'
import { quickSearch } from '../store/ui'

function normalized(value: unknown): string {
  return String(value ?? '').toLowerCase().replace(/[\s（）()【】·•,，。._/\\-]+/g, '')
}

function queryTokens(query: string): string[] {
  return query.trim().split(/\s+/).map(normalized).filter(Boolean)
}

function shareMatches(product: SouthboundProduct, share: SouthboundShare, tokens: string[]): boolean {
  if (!tokens.length) return true
  const haystack = normalized([
    product.name,
    ...(product.aliases ?? []),
    product.index_name,
    product.channel_type,
    ...product.channels,
    share.code,
    share.bank_code,
    share.bank_name,
    share.ticker,
    share.isin,
    share.currency,
    share.currency_code,
    share.share_class,
  ].join('|'))
  return tokens.every((token) => haystack.includes(token))
}

export function SouthboundPanel() {
  const [payload, setPayload] = useState<SouthboundData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => { void load() }, [])

  async function load(): Promise<void> {
    setLoading(true)
    setError('')
    try {
      setPayload(await fetchJson<SouthboundData>('data/southbound.json'))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '南向通资料加载失败')
    } finally {
      setLoading(false)
    }
  }

  const groups = useMemo(() => {
    const tokens = queryTokens(quickSearch.value)
    return (payload?.products ?? [])
      .map((product) => ({ product, shares: product.shares.filter((share) => shareMatches(product, share, tokens)) }))
      .filter((group) => group.shares.length > 0)
  }, [payload, quickSearch.value])

  if (loading) return <div class="page-state">正在加载南向通资料...</div>
  if (error) return <div class="notice notice-danger">{error}</div>
  if (!payload) return null

  return (
    <section class="southbound-view" aria-labelledby="southbound-title">
      <div class="fund-toolbar southbound-toolbar southbound-mobile-search">
        <label class="inline-search"><input value={quickSearch.value} onInput={(event) => { quickSearch.value = (event.target as HTMLInputElement).value }} type="search" placeholder="产品名、代码、ISIN、银行码、币种" aria-label="搜索南向通基金代码和份额" />{quickSearch.value && <button type="button" aria-label="清空南向通搜索" onClick={() => { quickSearch.value = '' }}>×</button>}</label>
      </div>
      <div class="southbound-coverage"><p>{payload.coverage_note}</p>{payload.coverage_source_url && <a href={payload.coverage_source_url} target="_blank" rel="noreferrer">查看银行完整名单 ↗</a>}</div>
      <div class="table-shell fund-table-shell southbound-table-shell" tabindex={0}>
        <table class="data-table fund-table southbound-table">
          <caption id="southbound-title">跨境理财通南向通基金份额</caption>
          <thead><tr><th scope="col">产品 / 份额</th><th scope="col">币种</th><th scope="col">银行码</th><th scope="col">官方代码</th><th scope="col" class="align-right">净值</th><th scope="col" class="align-right">近 1 年</th><th scope="col">销售渠道</th></tr></thead>
          <tbody>
            {groups.map((group) => group.shares.map((share, shareIndex) => (
              <tr key={share.isin ?? share.code} class="southbound-row">
                {shareIndex === 0 && <td rowspan={group.shares.length} class="southbound-product-cell"><div class="fund-identity"><span class="fund-logo compact southbound-logo">跨</span><div class="fund-name-block"><strong>{group.product.name}</strong><span>{group.product.index_name} · {group.product.channel_type}</span></div></div></td>}
                <td><span class={`badge southbound-currency currency-${share.currency_code.toLowerCase()}`}>{share.currency}</span><small class="southbound-sub">{share.share_class}</small></td>
                <td class="southbound-bank-code">{share.bank_code ? <><strong class="mono">{share.bank_code}</strong><small class="southbound-sub">{share.bank_name}</small></> : <span class="muted">--</span>}</td>
                <td class="southbound-code-cell"><strong class="mono">{share.ticker ?? share.code}</strong><small class="southbound-sub">{share.isin ? `ISIN ${share.isin}` : '非上市类别 · 无公开 ISIN'}</small></td>
                <td class="align-right"><strong class="mono">{formatNumber(share.nav, 4)}</strong><small class="southbound-sub">{share.nav_date ? formatDate(share.nav_date) : '待核验'}</small></td>
                <td class={`align-right mono ${movementClass(share.one_year_return_pct)}`}><strong>{share.one_year_return_pct == null ? '--' : formatPercent(share.one_year_return_pct)}</strong></td>
                <td><div class="southbound-channels">{group.product.channels.map((channel) => <span key={channel} class="chip">{channel}</span>)}</div></td>
              </tr>
            )))}
            {!groups.length && <tr><td colspan={7} class="table-empty">没有匹配的南向通代码或份额。</td></tr>}
          </tbody>
        </table>
      </div>

      <section class="southbound-notes" aria-labelledby="southbound-notes-title">
        <header class="southbound-notes-head"><div><div class="eyebrow">备注说明</div><h2 id="southbound-notes-title">渠道、额度与风险</h2></div><p>以下内容独立于上方基金表，不随搜索筛选折叠。</p></header>
        <div class="southbound-note-grid">
          {payload.products.map((product) => (
            <article key={product.id} class="southbound-note-card">
              <header class="southbound-note-head"><div><h3>{product.name}</h3><p>{product.index_name} · {product.channel_type}</p></div><span class="badge">{product.verified_at} 核验</span></header>
              <div class="southbound-note-codes">{product.shares.map((share) => <span key={share.code} class="chip mono">{share.currency} · {share.bank_code ? `${share.bank_name ?? '银行'} ${share.bank_code}` : share.ticker ?? share.code}</span>)}</div>
              <p class="southbound-note-quota"><strong>个人总额度</strong>{product.quota_note}</p>
              <div class="southbound-note-columns">
                <section><h4>渠道优势</h4><ul>{product.advantages.map((item) => <li key={item}>{item}</li>)}</ul></section>
                <section><h4>风险与核验</h4><ul>{product.risks.map((item) => <li key={item}>{item}</li>)}</ul></section>
              </div>
              <footer class="southbound-note-sources"><span>来源</span>{product.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" title={source.scope}>{source.label} ↗</a>)}</footer>
            </article>
          ))}
        </div>
        <p class="inline-note">{payload.disclaimer} {payload.source}</p>
      </section>
    </section>
  )
}
