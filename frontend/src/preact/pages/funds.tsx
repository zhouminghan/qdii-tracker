import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { toPng } from 'html-to-image'
import { ETF_GROUPS, OFFSHORE_CATEGORIES } from '@/shared/constants/funds'
import type { FundSortKey, FundRow } from '@/shared/lib/funds'
import { confirmedDailyLimit, formatDailyLimit, matchesFundQuery, representativeNavDate } from '@/shared/lib/funds'
import { downloadCsv } from '@/shared/lib/csv'
import { qualityStatusLabel, qualityWarningText } from '@/shared/lib/data-quality'
import { formatDateTime } from '@/shared/lib/format'
import { fetchJson } from '@/shared/infrastructure/http'
import type { KlineData } from '@/types/data'
import type { FundLimitChannel } from '@/types/data'
import { Drawer } from '../components/drawer'
import { LineChart } from '../charts'
import { FundTable } from '../features/fund-table'
import { FundDetailDrawer } from '../features/fund-detail-drawer'
import { SouthboundPanel } from '../features/southbound-panel'
import { allRows, catalog, etfLiveError, etfLiveLoading, load as loadData, refreshEtfQuotes } from '../store/data'
import { isFavorite } from '../store/settings'
import { quickSearch, toast } from '../store/ui'
import { Icon } from '../components/icon'

const SORT_FIELDS: Array<{ key: FundSortKey; label: string }> = [
  { key: 'series_scale', label: '规模' },
  { key: 'price', label: '价格' },
  { key: 'daily_limit', label: '申购' },
  { key: 'chg_1m', label: '近 1 月' },
  { key: 'chg_3m', label: '近 3 月' },
  { key: 'chg_6m', label: '近 6 月' },
  { key: 'chg_ytd', label: '今年来' },
  { key: 'chg_1y', label: '近 1 年' },
  { key: 'chg_2y', label: '近 2 年' },
  { key: 'chg_3y', label: '近 3 年' },
  { key: 'chg_since_inception', label: '成立来' },
]

export function FundsPage() {
  const [tab, setTab] = useState<'offshore' | 'etf' | 'southbound'>('offshore')
  const [selectedGroup, setSelectedGroup] = useState('sp500')
  const search = quickSearch
  const [sortKey, setSortKey] = useState<FundSortKey>('series_scale')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [selectedRow, setSelectedRow] = useState<FundRow | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [compareRows, setCompareRows] = useState<FundRow[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [compareSeries, setCompareSeries] = useState<Array<{ name: string; dates: string[]; values: number[] }>>([])
  const [limitBoardOpen, setLimitBoardOpen] = useState(false)
  const shareSurface = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void loadData()
  }, [])

  const groups = useMemo(() => {
    if (tab === 'southbound') return []
    if (tab === 'etf') return ETF_GROUPS.map((group) => ({ ...group, count: allRows.value.filter((row) => row.category === 'etf' && etfGroupOf(row) === group.key).length }))
    return OFFSHORE_CATEGORIES.map((group) => ({ ...group, count: catalog.value?.data.categories[group.key]?.series.length ?? 0 }))
  }, [tab, allRows.value, catalog.value])

  const currentRows = useMemo(() => allRows.value.filter((row) => {
    if (tab === 'southbound') return false
    if (tab === 'offshore') return search.value ? row.category !== 'etf' : row.category === selectedGroup
    return row.category === 'etf' && (search.value || etfGroupOf(row) === selectedGroup)
  }), [allRows.value, tab, search.value, selectedGroup])

  const visibleRows = useMemo(() => currentRows
    .filter((row) => matchesFundQuery(row, search.value))
    .map((row) => {
      const code = search.value.trim()
      if (!/^\d{6}$/.test(code)) return row
      const matched = row.shares.find((share) => share.code === code)
      if (!matched || matched.code === row.default_share_code) return row
      return { ...row, defaultShare: matched, default_share_code: matched.code, starred: isFavorite(matched.code) }
    }), [currentRows, search.value])

  const totalScale = useMemo(() => visibleRows.reduce((sum, row) => sum + (row.series_scale ?? 0), 0), [visibleRows])
  const visibleNavDate = useMemo(() => representativeNavDate(visibleRows.map((row) => row.defaultShare.nav_date)) ?? catalog.value?.data.summary.newest_nav_date ?? null, [visibleRows, catalog.value])
  const qualityLabel = qualityStatusLabel(catalog.value?.quality?.status)

  const sharedLimitGroups = useMemo(() => {
    const groups = new Map<string, { key: string; name: string; shareCodes: string[]; shareClasses: string[]; channels: FundLimitChannel[]; effectiveDate: string | null; source: string | null; sourceUrl: string | null }>()
    for (const row of allRows.value) {
      const shared = row.shares.filter((share) => share.limit_scope === 'series_shared' && share.limit_group_id)
      if (!shared.length) continue
      const first = shared[0]
      const key = first.limit_group_id as string
      if (groups.has(key)) continue
      groups.set(key, {
        key,
        name: row.display_name,
        shareCodes: shared.map((share) => share.code),
        shareClasses: [...new Set(shared.map((share) => share.share_class))],
        channels: first.limit_channels ?? [],
        effectiveDate: first.limit_effective_date ?? null,
        source: first.limit_source ?? null,
        sourceUrl: first.limit_source_url ?? null,
      })
    }
    return [...groups.values()].sort((left, right) => left.name.localeCompare(right.name, 'zh-CN'))
  }, [allRows.value])

  function channelAmount(channel: FundLimitChannel): string {
    return `${formatDailyLimit(channel.amount, channel.currency)}/日`
  }

  const sortOptions = useMemo(() => {
    const fields = tab === 'etf'
      ? [SORT_FIELDS[0], SORT_FIELDS[1], { key: 'premium' as FundSortKey, label: '溢价率' }, ...SORT_FIELDS.slice(3).filter((field) => field.key !== 'daily_limit')]
      : SORT_FIELDS.filter((field) => field.key !== 'premium')
    return fields.flatMap((field) => [
      { value: `${field.key}:desc`, label: `${field.label} · 降序` },
      { value: `${field.key}:asc`, label: `${field.label} · 升序` },
    ])
  }, [tab])

  const groupPurchaseSummary = useMemo(() => {
    if (tab !== 'offshore' || search.value) return null
    let limited = 0, paused = 0, open = 0, unknown = 0, totalLimit = 0
    for (const row of currentRows) {
      const share = row.shares.find((item) => String(item.share_class).includes('A') && item.currency === '人民币') ?? row.shares.find((item) => String(item.share_class).includes('A'))
      if (!share) continue
      const status = String(share.buy_status || '')
      if (status.includes('暂停')) paused += 1
      else if (status.includes('限')) {
        limited += 1
        const limit = confirmedDailyLimit(share)
        if (limit === null) unknown += 1
        else totalLimit += limit
      } else if (status.includes('开放')) open += 1
    }
    if (!limited && !paused && !open) return null
    const parts = []
    if (totalLimit > 0) parts.push(`A 类每日限购合计 ${formatDailyLimit(totalLimit, '人民币')}`)
    parts.push(`限购 ${limited} 只`, `暂停 ${paused} 只`, `开放 ${open} 只`)
    if (unknown) parts.push(`${unknown} 只额度待核验`)
    return parts.join(' · ')
  }, [tab, search.value, currentRows])

  function etfGroupOf(row: FundRow): string {
    return row.etf_target === 'sp500' || row.etf_target === 'nasdaq100' ? row.etf_target : 'global_other'
  }

  function categoryLabel(row: FundRow): string {
    if (row.category === 'etf') return ETF_GROUPS.find((group) => group.key === etfGroupOf(row))?.label ?? '场内 ETF'
    return OFFSHORE_CATEGORIES.find((group) => group.key === row.category)?.label ?? row.category
  }

  function sortBy(key: FundSortKey): void {
    if (sortKey === key) setSortDirection((direction) => direction === 'desc' ? 'asc' : 'desc')
    else { setSortKey(key); setSortDirection('desc') }
  }

  function exportRows(): void {
    const isEtf = tab === 'etf'
    const headers = isEtf ? ['代码', '名称', '公司', '最新价', '涨跌幅%', '溢价率%', '近1月%', '今年来%', '近1年%', '规模(亿)', '净值日期'] : ['代码', '名称', '公司', '净值', '涨跌幅%', '近1月%', '今年来%', '近1年%', '成立来%', '申购状态', '规模(亿)', '净值日期']
    const rows = visibleRows.map((row) => {
      const share = row.defaultShare
      return isEtf ? [share.code, share.name, row.company, share.etf_price, share.etf_change_pct, share.etf_premium, share.chg_1m, share.chg_ytd, share.chg_1y, row.series_scale, share.nav_date] : [share.code, row.display_name, row.company, share.nav, share.daily_change, share.chg_1m, share.chg_ytd, share.chg_1y, share.chg_since_inception, share.buy_status, row.series_scale, share.nav_date]
    })
    downloadCsv(`qdii-${tab}-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows)
    toast('CSV 已生成', 'success')
  }

  async function refreshLive(): Promise<void> {
    await refreshEtfQuotes()
    if (etfLiveError.value) toast(etfLiveError.value, 'error')
    else toast('场内 ETF 行情已刷新', 'success')
  }

  async function exportImage(): Promise<void> {
    if (!shareSurface.current) return
    try {
      const dataUrl = await toPng(shareSurface.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: document.documentElement.dataset.theme === 'dark' ? '#0f1217' : '#f5f7fb',
      })
      const anchor = document.createElement('a')
      anchor.href = dataUrl
      anchor.download = `qdii-${tab}-${new Date().toISOString().slice(0, 10)}.png`
      anchor.click()
      toast('分享图片已生成', 'success')
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : '图片生成失败', 'error')
    }
  }

  async function addCompareFund(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement
    const row = allRows.value.find((candidate) => candidate.default_share_code === select.value)
    select.value = ''
    if (!row) return
    if (compareRows.length >= 3) return toast('最多同时对比 3 只基金', 'info')
    setCompareRows([...compareRows, row])
    if (compareRows.length + 1 >= 2) void loadCompareSeries([...compareRows, row])
  }

  async function loadCompareSeries(rows: FundRow[]): Promise<void> {
    const results = await Promise.all(rows.map(async (row) => {
      const payload = await fetchJson<KlineData>(`data/nav-history/${row.default_share_code}.json`)
      return { name: row.display_name, dates: payload.dates, values: payload.navs ?? payload.close }
    }))
    const dateSet = new Set<string>()
    results.forEach((result) => result.dates.slice(-260).forEach((date) => dateSet.add(date)))
    const dates = [...dateSet].sort()
    setCompareSeries(results.map((result) => {
      const firstIndex = Math.max(0, result.dates.length - 260)
      const base = result.values.slice(firstIndex).find((value) => Number.isFinite(value) && value > 0)
      let cursor = firstIndex
      const values = dates.map((date) => {
        while (cursor + 1 < result.dates.length && result.dates[cursor + 1] <= date) cursor += 1
        const value = result.values[cursor]
        return base && Number.isFinite(value) && value > 0 ? (value / base - 1) * 100 : 0
      })
      return { name: result.name, dates, values }
    }))
  }

  return (
    <div class="page funds-page">
      <header class="page-header">
        <div class="page-title-group"><div class="eyebrow">基金全景</div><h1>基金追踪</h1><p class="page-subtitle">场外 QDII 与场内 ETF 的分类、净值、申购状态和限购额度。</p></div>
        <div class="page-actions">
          {catalog.value && <span class="data-stamp">数据 {formatDateTime(catalog.value.generated_at)}</span>}
          <button class="button button-secondary" type="button" onClick={exportRows}>CSV</button>
          <button class="button button-secondary" type="button" onClick={() => void exportImage()}>分享 PNG</button>
          {tab === 'etf' && <button class="button button-secondary" type="button" disabled={etfLiveLoading.value} onClick={() => void refreshLive()}>实时行情</button>}
          {sharedLimitGroups.length > 0 && <button class="button button-secondary" type="button" onClick={() => setLimitBoardOpen(true)}>共用额度 {sharedLimitGroups.length}</button>}
          <button class={compareRows.length ? 'button button-primary' : 'button button-secondary'} type="button" onClick={() => setCompareOpen(true)}>对比{compareRows.length ? ` ${compareRows.length}` : ''}</button>
        </div>
      </header>

      <section class="fund-toolbar fund-type-toolbar" aria-label="基金类型">
        <div class="segmented" role="group" aria-label="基金类型">
          <button type="button" class={tab === 'offshore' ? 'active' : ''} aria-pressed={tab === 'offshore'} onClick={() => setTab('offshore')}>场外基金</button>
          <button type="button" class={tab === 'etf' ? 'active' : ''} aria-pressed={tab === 'etf'} onClick={() => setTab('etf')}>场内 ETF</button>
          <button type="button" class={tab === 'southbound' ? 'active' : ''} aria-pressed={tab === 'southbound'} onClick={() => setTab('southbound')}>南向通</button>
        </div>
      </section>

      {tab === 'southbound' ? (
        <SouthboundPanel />
      ) : catalog.value ? (
        <>
          {catalog.value.quality?.status !== 'ok' && (
            <div class="notice notice-warn" role="status"><span>数据目录状态：{qualityLabel}。{catalog.value.quality?.warnings[0] ? qualityWarningText(catalog.value.quality.warnings[0]) : '请查看数据诊断。'}</span></div>
          )}

          <section class="fund-toolbar funds-mobile-search" aria-label="基金筛选">
            <label class="inline-search"><input value={search.value} onInput={(event) => { search.value = (event.target as HTMLInputElement).value }} type="search" placeholder="代码、名称、公司" aria-label="搜索基金目录（跨分类）" />{search.value && <button type="button" aria-label="清空搜索" onClick={() => { search.value = '' }}><Icon name="x" size={14} /></button>}</label>
            <div class="mobile-sort"><label><span>排序</span><select class="select" aria-label="排序方式" value={`${sortKey}:${sortDirection}`} onChange={(event) => { const [key, direction] = (event.target as HTMLSelectElement).value.split(':') as [FundSortKey, 'asc' | 'desc']; setSortKey(key); setSortDirection(direction) }}>{sortOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label></div>
          </section>

          {!search.value && (
            <div class="chip-row" role="group" aria-label="分类筛选">
              {groups.map((group) => <button key={group.key} class={selectedGroup === group.key ? 'chip active' : 'chip'} type="button" aria-pressed={selectedGroup === group.key} onClick={() => setSelectedGroup(group.key)}>{group.label}<span class="chip-count">{group.count}</span></button>)}
            </div>
          )}

          {groupPurchaseSummary && <aside class="group-brief group-brief-info"><div><p>{groupPurchaseSummary}</p></div></aside>}

          <div class="funds-share-surface" ref={shareSurface}>
            <div class="list-heading"><div><h2>{tab === 'offshore' ? '场外 QDII' : '场内 ETF'}</h2><p>{search.value ? `跨分类搜索“${search.value}”` : '规模降序 · 收藏置顶'}</p></div><span class="badge">{visibleRows.length} 个系列</span></div>
            <FundTable rows={visibleRows} tab={tab} sortKey={sortKey} sortDirection={sortDirection} totalScale={totalScale} navDate={visibleNavDate} categoryLabel={categoryLabel} showCategory={Boolean(search.value)} onSort={sortBy} onDetail={(row) => { setSelectedRow(row); setDetailOpen(true) }} />
          </div>
        </>
      ) : <div class="page-state">正在加载基金目录...</div>}

      <FundDetailDrawer open={detailOpen} row={selectedRow} onClose={() => setDetailOpen(false)} />

      <Drawer open={compareOpen} title="基金走势对比" eyebrow="归一化表现" width="min(920px, 100vw)" onClose={() => setCompareOpen(false)}>
        <div class="compare-picker"><label class="field span-2"><span>添加基金</span><select class="select" aria-label="添加对比基金" disabled={compareRows.length >= 3} onChange={(event) => void addCompareFund(event)}><option value="">选择基金加入对比</option>{allRows.value.map((row) => <option key={row.default_share_code} value={row.default_share_code}>{row.display_name} · {row.default_share_code}</option>)}</select></label></div>
        {compareRows.length < 2 ? <div class="page-state">再选择 {2 - compareRows.length} 只基金开始对比。</div> : compareSeries.length ? (
          <LineChart points={compareSeries[0].dates.map((date, index) => ({ x: date, y: compareSeries[0].values[index] }))} formatY={(value) => `${value > 0 ? '+' : ''}${value.toFixed(2)}%`} label="多基金归一化收益对比图" />
        ) : <div class="page-state">正在加载对比数据...</div>}
      </Drawer>

      <Drawer open={limitBoardOpen} title="共用额度看板" eyebrow="公告口径" width="min(760px, 100vw)" onClose={() => setLimitBoardOpen(false)}>
        <p class="inline-note">仅展示公募基金公告正文明确写明“多份额合计”或“合并计算”的记录。</p>
        {sharedLimitGroups.length ? (
          <div class="limit-board-list">
            {sharedLimitGroups.map((group) => (
              <article key={group.key} class="limit-board-item">
                <header><div><h3>{group.name}</h3><p>{group.shareClasses.join(' / ')} 共用 · {group.shareCodes.join(' · ')}</p></div><span class="badge badge-accent">公告已核验</span></header>
                <div class="limit-channel-grid">{group.channels.length ? group.channels.map((channel) => <div key={`${group.key}-${channel.channel}-${channel.amount}`} class="limit-channel"><span>{channel.channel}</span><strong class="mono">{channelAmount(channel)}</strong><small>{channel.includes_installment ? '申购与定投合计' : '仅申购'}</small></div>) : <div class="limit-channel"><span>公告口径</span><strong>见详情</strong><small>未解析出单渠道金额</small></div>}</div>
                <footer><span>{group.effectiveDate ? `生效 ${group.effectiveDate}` : '生效日期见公告'}{group.source && ` · ${group.source}`}</span>{group.sourceUrl && <a href={group.sourceUrl} target="_blank" rel="noreferrer">查看公告 ↗</a>}</footer>
              </article>
            ))}
          </div>
        ) : <div class="page-state">暂无已核验的共用额度公告。</div>}
      </Drawer>
    </div>
  )
}
