import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { downloadJson, formatDate, formatNumber, formatPercent, movementClass, todayIso } from '@/shared/lib/format'
import { exportLocalBackup, importLocalBackup, parseBackup } from '@/shared/infrastructure/local-db'
import { fetchJson } from '@/shared/infrastructure/http'
import type { KlineData } from '@/types/data'
import type { Trade } from '@/types/local'
import { PieChart, LineChart } from '../charts'
import { Drawer } from '../components/drawer'
import { allRows, fundByCode, load as loadData } from '../store/data'
import * as portfolio from '../store/portfolio'
import { toast } from '../store/ui'
import { Icon } from '../components/icon'

type View = 'positions' | 'trades'

const PLATFORMS = ['支付宝', '天天基金', '理财通', '基金公司 App', '券商 App', '其他']

function today(): string {
  return todayIso()
}

export function PortfolioPage() {
  const [activeView, setActiveView] = useState<View>('positions')
  const [positionOpen, setPositionOpen] = useState(false)
  const [tradeOpen, setTradeOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteCode, setDeleteCode] = useState('')
  const [deleteTradeOpen, setDeleteTradeOpen] = useState(false)
  const [deleteTradeId, setDeleteTradeId] = useState<number | null>(null)
  const [editingTradeId, setEditingTradeId] = useState<number | null>(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [trendLoading, setTrendLoading] = useState(false)
  const [trendSeries, setTrendSeries] = useState<Array<{ date: string; pnl: number; value: number }>>([])
  const [positionForm, setPositionForm] = useState({ code: '', principal: '', total: '', gain: '', platform: '支付宝' })
  const [tradeForm, setTradeForm] = useState<{
    code: string
    side: 'buy' | 'sell'
    amount: string
    price: string
    fee: string
    date: string
  }>({ code: '', side: 'buy', amount: '', price: '', fee: '', date: today() })
  const importInput = useRef<HTMLInputElement>(null)

  const rows = portfolio.rows.value
  const totalPnl = portfolio.pnl.value

  const allocation = useMemo(() => {
    const entries = rows
      .map((row) => ({ name: row.name, value: row.value ?? row.cost }))
      .sort((a, b) => b.value - a.value)
    if (entries.length <= 7) return entries
    const head = entries.slice(0, 6)
    const other = entries.slice(6).reduce((sum, item) => sum + item.value, 0)
    return [...head, { name: '其他', value: other }]
  }, [rows])

  const positionCodes = useMemo(() => {
    const result: Array<{ code: string; label: string }> = []
    for (const row of allRows.value) {
      for (const share of row.shares) result.push({ code: share.code, label: `${share.code} ${share.name}` })
    }
    return result
  }, [])

  useEffect(() => {
    void loadData().then(portfolio.load).then(loadTrend)
  }, [])

  function deriveAmounts(next = positionForm): typeof next {
    const principal = next.principal === '' ? null : Number(next.principal)
    const total = next.total === '' ? null : Number(next.total)
    const gain = next.gain === '' ? null : Number(next.gain)
    if (principal !== null && total !== null && gain === null) next.gain = (total - principal).toFixed(2)
    else if (principal !== null && gain !== null && total === null) next.total = (principal + gain).toFixed(2)
    else if (total !== null && gain !== null && principal === null) next.principal = (total - gain).toFixed(2)
    return next
  }

  async function savePosition(): Promise<void> {
    setFormError('')
    const derived = deriveAmounts({ ...positionForm })
    const principal = Number(derived.principal)
    const total = Number(derived.total)
    if (!derived.code) return setFormError('请输入已收录的基金代码')
    if (!(principal >= 0) || !(total > 0)) return setFormError('请至少填写本金、总金额、持有收益中的两项')
    setSaving(true)
    try {
      await portfolio.savePosition({
        code: derived.code.match(/\d{6}/)?.[0] ?? derived.code,
        principal,
        total,
        platform: derived.platform,
      })
      setPositionOpen(false)
      toast('持仓已保存', 'success')
      void loadTrend()
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : '持仓保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function saveTrade(): Promise<void> {
    setFormError('')
    setSaving(true)
    try {
      const code = tradeForm.code.match(/\d{6}/)?.[0] ?? tradeForm.code
      if (editingTradeId !== null) {
        const existing = portfolio.trades.value.find((trade) => trade.id === editingTradeId)
        if (!existing) throw new Error('交易记录不存在')
        const amount = Number(tradeForm.amount)
        const price = Number(tradeForm.price)
        if (!(amount > 0) || !(price > 0)) throw new Error('金额和成交价必须大于 0')
        await portfolio.updateTrade({ ...existing, code, side: tradeForm.side, amount, price, qty: amount / price, fee: Number(tradeForm.fee) || 0, date: tradeForm.date })
      } else {
        await portfolio.recordTrade({
          code,
          side: tradeForm.side,
          amount: Number(tradeForm.amount),
          price: tradeForm.price ? Number(tradeForm.price) : undefined,
          fee: tradeForm.fee ? Number(tradeForm.fee) : 0,
          date: tradeForm.date,
        })
      }
      setTradeOpen(false)
      setEditingTradeId(null)
      toast('交易已保存', 'success')
      void loadTrend()
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : '交易记录失败')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete(): Promise<void> {
    await portfolio.removePosition(deleteCode)
    setDeleteOpen(false)
    toast('持仓已删除', 'success')
    void loadTrend()
  }

  async function confirmDeleteTrade(): Promise<void> {
    if (deleteTradeId === null) return
    await portfolio.deleteTrade(deleteTradeId)
    setDeleteTradeOpen(false)
    setDeleteTradeId(null)
    toast('交易记录已删除', 'success')
  }

  async function exportBackup(): Promise<void> {
    try {
      downloadJson(`qdii-tracker-backup-${today()}.json`, await exportLocalBackup())
      toast('本地备份已导出', 'success')
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : '备份导出失败', 'error')
    }
  }

  async function importBackup(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      const backup = parseBackup(await file.text())
      await importLocalBackup(backup)
      await Promise.all([portfolio.load(), loadData()])
      toast('备份已校验并恢复', 'success')
      void loadTrend()
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : '备份恢复失败', 'error')
    } finally {
      if (importInput.current) importInput.current.value = ''
    }
  }

  async function loadTrend(): Promise<void> {
    setTrendLoading(true)
    try {
      const histories = await Promise.allSettled(portfolio.positions.value.map(async (position) => {
        const payload = await fetchJson<KlineData>(`data/nav-history/${position.code}.json`)
        return { position, payload }
      }))
      const valid = histories
        .filter((item) => item.status === 'fulfilled')
        .map((item) => (item as PromiseFulfilledResult<{ position: { code: string; shares: number; avgCost: number }; payload: KlineData }>).value)
      if (!valid.length) return setTrendSeries([])
      const dateSet = new Set<string>()
      valid.forEach(({ payload }) => payload.dates.slice(-90).forEach((date) => dateSet.add(date)))
      const dates = [...dateSet].sort()
      const result: Array<{ date: string; pnl: number; value: number }> = []
      for (const date of dates) {
        let totalValue = 0
        let totalCost = 0
        for (const { position, payload } of valid) {
          let index = -1
          for (let cursor = payload.dates.length - 1; cursor >= 0; cursor -= 1) {
            if (payload.dates[cursor] <= date) { index = cursor; break }
          }
          if (index < 0) continue
          const price = payload.navs?.[index] ?? payload.close?.[index]
          if (price === undefined || price === null) continue
          totalValue += price * position.shares
          totalCost += position.shares * position.avgCost
        }
        if (totalCost > 0) result.push({ date, pnl: totalValue - totalCost, value: totalValue })
      }
      setTrendSeries(result.slice(-60))
    } finally {
      setTrendLoading(false)
    }
  }

  function resetPositionForm(): void {
    setPositionForm({ code: '', principal: '', total: '', gain: '', platform: '支付宝' })
    setFormError('')
    setPositionOpen(true)
  }

  function resetTradeForm(): void {
    setEditingTradeId(null)
    setTradeForm({ code: '', side: 'buy', amount: '', price: '', fee: '', date: today() })
    setFormError('')
    setTradeOpen(true)
  }

  function editTrade(trade: Trade): void {
    if (!trade.id) return
    setEditingTradeId(trade.id)
    setTradeForm({ code: trade.code, side: trade.side, amount: String(trade.amount), price: String(trade.price), fee: String(trade.fee), date: trade.date })
    setFormError('')
    setTradeOpen(true)
  }

  return (
    <div class="page portfolio-page">
      <header class="page-header">
        <div class="page-title-group">
          <div class="eyebrow">本地账户</div>
          <h1>我的账户</h1>
          <p class="page-subtitle">持仓与交易只保存在当前浏览器。价格来自公共目录，个人数据不会上传。</p>
        </div>
        <div class="page-actions">
          <button class="button button-secondary" type="button" onClick={() => void exportBackup()}>备份</button>
          <button class="button button-secondary" type="button" onClick={() => importInput.current?.click()}>恢复</button>
          <input ref={importInput} class="visually-hidden" type="file" accept="application/json,.json" aria-label="选择本地备份文件" onChange={(event) => void importBackup(event)} />
          {rows.length > 0 && <button class="button button-primary" type="button" onClick={resetTradeForm}>记录交易</button>}
        </div>
      </header>

      <div class="portfolio-metrics">
        <article class="portfolio-metric hero-metric"><span>总资产</span><strong class="mono">¥{formatNumber(portfolio.value.value)}</strong><small>{portfolio.positions.value.length} 只持仓</small></article>
        <article class="portfolio-metric"><span>持仓成本</span><strong class="mono">¥{formatNumber(portfolio.cost.value)}</strong><small>按当前份额和成本价</small></article>
        <article class="portfolio-metric"><span>持有收益</span><strong class={`mono ${movementClass(totalPnl)}`}>¥{formatNumber(totalPnl)}</strong><small class={movementClass(portfolio.pnlPercent.value)}>{formatPercent(portfolio.pnlPercent.value)}</small></article>
        <article class="portfolio-metric"><span>交易记录</span><strong class="mono">{portfolio.trades.value.length}</strong><small>本地 IndexedDB</small></article>
      </div>

      <div class="portfolio-layout">
        <section class="panel portfolio-main">
          <header class="panel-header">
            <div class="segmented" role="group" aria-label="组合视图">
              <button type="button" class={activeView === 'positions' ? 'active' : ''} onClick={() => setActiveView('positions')}>持仓</button>
              <button type="button" class={activeView === 'trades' ? 'active' : ''} onClick={() => setActiveView('trades')}>交易流水</button>
            </div>
            <button class="button button-secondary" type="button" onClick={resetPositionForm}>添加持仓</button>
          </header>

          {activeView === 'positions' ? (
            <div class="panel-body no-padding">
              {!rows.length ? (
                <div class="page-state portfolio-empty">
                  <div><strong>还没有持仓</strong><p>录入本金和总金额即可开始计算成本、市值与盈亏。</p></div>
                  <button class="button button-primary" type="button" onClick={resetPositionForm}>添加第一笔持仓</button>
                </div>
              ) : (
                <div class="table-shell portfolio-table-shell">
                  <table class="data-table">
                    <thead><tr><th>基金</th><th class="align-right">份额 / 成本</th><th class="align-right">市值</th><th class="align-right">收益</th><th class="align-right">收益率</th><th class="align-center">操作</th></tr></thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.position.code}>
                          <td><strong>{row.name}</strong><span class="mono muted"> {row.position.code}</span><small class="platform-tag">{row.position.platform || '未标记平台'}</small></td>
                          <td class="align-right mono">{formatNumber(row.position.shares, 2)}<small>@ {formatNumber(row.position.avgCost, 4)}</small></td>
                          <td class="align-right mono">¥{formatNumber(row.value)}</td>
                          <td class={`align-right mono ${movementClass(row.pnl)}`}>¥{formatNumber(row.pnl)}</td>
                          <td class={`align-right mono ${movementClass(row.pnlPercent)}`}>{formatPercent(row.pnlPercent)}</td>
                          <td class="align-center"><button class="icon-button table-delete" type="button" aria-label="删除持仓" onClick={() => { setDeleteCode(row.position.code); setDeleteOpen(true) }}><Icon name="trash" size={14} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {rows.length > 0 && (
                <div class="portfolio-mobile-list">
                  {rows.map((row) => (
                    <article key={row.position.code} class="portfolio-mobile-card">
                      <div class="portfolio-mobile-head"><div><strong>{row.name}</strong><span class="mono">{row.position.code} · {row.position.platform || '未标记平台'}</span></div><button class="icon-button table-delete" type="button" aria-label="删除持仓" onClick={() => { setDeleteCode(row.position.code); setDeleteOpen(true) }}><Icon name="trash" size={14} /></button></div>
                      <div class="portfolio-mobile-metrics"><div><span>市值</span><strong class="mono">¥{formatNumber(row.value)}</strong></div><div><span>持有收益</span><strong class={`mono ${movementClass(row.pnl)}`}>¥{formatNumber(row.pnl)}</strong></div><div><span>收益率</span><strong class={`mono ${movementClass(row.pnlPercent)}`}>{formatPercent(row.pnlPercent)}</strong></div></div>
                      <div class="portfolio-mobile-cost"><span>{formatNumber(row.position.shares, 2)} 份</span><span>成本 {formatNumber(row.position.avgCost, 4)}</span></div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div class="panel-body no-padding">
              {!portfolio.trades.value.length ? <div class="page-state">暂无交易记录。</div> : (
                <div class="trade-list">
                  {portfolio.trades.value.slice(0, 40).map((trade) => (
                    <div key={trade.id} class="trade-row">
                      <span class={`trade-icon ${trade.side}`}>{trade.side === 'buy' ? '↗' : '↘'}</span>
                      <div><strong>{fundByCode.value.get(trade.code)?.share.name || trade.code}</strong><span>{formatDate(trade.date)} · {trade.side === 'buy' ? '买入' : '卖出'} {formatNumber(trade.qty, 2)} 份 @ {formatNumber(trade.price, 4)}</span></div>
                      <div class="trade-side-actions"><span class="mono">¥{formatNumber(trade.amount)}</span><button class="icon-button" type="button" aria-label="编辑交易" onClick={() => editTrade(trade)}>✎</button><button class="icon-button" type="button" aria-label="删除交易" onClick={() => { setDeleteTradeId(trade.id ?? null); setDeleteTradeOpen(true) }}>×</button></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <aside class="portfolio-side">
          <article class="panel">
            <header class="panel-header"><div><h3>资产分布</h3><p class="inline-note">按当前市值计算</p></div></header>
            <div class="panel-body">{allocation.length ? <PieChart items={allocation} /> : <div class="mini-empty">暂无资产</div>}</div>
          </article>
          <article class="panel">
            <header class="panel-header"><div><h3>近似收益趋势</h3><p class="inline-note">按当前份额回看最近净值，不还原历史交易</p></div><button class={trendLoading ? 'icon-button spin' : 'icon-button'} type="button" aria-label="刷新趋势" onClick={() => void loadTrend()}>↻</button></header>
            <div class="panel-body">{trendSeries.length ? <LineChart points={trendSeries.map((item) => ({ x: item.date, y: item.pnl }))} formatY={(value) => `¥${formatNumber(value)}`} /> : <div class="mini-empty">添加持仓后显示趋势</div>}</div>
          </article>
        </aside>
      </div>

      <Drawer open={positionOpen} title="添加持仓" eyebrow="本地持仓" side="responsive" onClose={() => setPositionOpen(false)} footer={<><button class="button button-secondary" type="button" onClick={() => setPositionOpen(false)}>取消</button><button class="button button-primary" type="button" disabled={saving} onClick={() => void savePosition()}>保存持仓</button></>}>
        <div class="form-grid">
          <label class="field span-2"><span>基金代码</span><input value={positionForm.code} onInput={(event) => setPositionForm({ ...positionForm, code: (event.target as HTMLInputElement).value })} class="input" list="position-funds" aria-label="基金代码" placeholder="输入代码或名称" /><datalist id="position-funds">{positionCodes.map((fund) => <option key={fund.code} value={fund.code}>{fund.label}</option>)}</datalist></label>
          <label class="field"><span>本金</span><input value={positionForm.principal} onInput={(event) => setPositionForm({ ...positionForm, principal: (event.target as HTMLInputElement).value })} class="input" aria-label="本金" type="number" step="any" min="0" onBlur={() => setPositionForm(deriveAmounts({ ...positionForm }))} /></label>
          <label class="field"><span>总金额 / 市值</span><input value={positionForm.total} onInput={(event) => setPositionForm({ ...positionForm, total: (event.target as HTMLInputElement).value })} class="input" aria-label="总金额 / 市值" type="number" step="any" min="0" onBlur={() => setPositionForm(deriveAmounts({ ...positionForm }))} /></label>
          <label class="field"><span>持有收益</span><input value={positionForm.gain} onInput={(event) => setPositionForm({ ...positionForm, gain: (event.target as HTMLInputElement).value })} class="input" aria-label="持有收益" type="number" step="any" onBlur={() => setPositionForm(deriveAmounts({ ...positionForm }))} /></label>
          <label class="field"><span>平台</span><select value={positionForm.platform} onChange={(event) => setPositionForm({ ...positionForm, platform: (event.target as HTMLSelectElement).value })} class="select" aria-label="平台">{PLATFORMS.map((platform) => <option key={platform}>{platform}</option>)}</select></label>
        </div>
        <p class="form-help">本金 + 持有收益 = 总金额；填写任意两项会自动补第三项。</p>
        {formError && <p class="form-error" role="alert">{formError}</p>}
      </Drawer>

      <Drawer open={tradeOpen} title={editingTradeId ? '修改交易' : '记录交易'} eyebrow="本地交易" side="responsive" onClose={() => setTradeOpen(false)} footer={<><button class="button button-secondary" type="button" onClick={() => setTradeOpen(false)}>取消</button><button class="button button-primary" type="button" disabled={saving} onClick={() => void saveTrade()}>保存交易</button></>}>
        <div class="form-grid">
          <div class="field span-2"><span>方向</span><div class="segmented"><button type="button" class={tradeForm.side === 'buy' ? 'active' : ''} onClick={() => setTradeForm({ ...tradeForm, side: 'buy' })}>买入</button><button type="button" class={tradeForm.side === 'sell' ? 'active' : ''} onClick={() => setTradeForm({ ...tradeForm, side: 'sell' })}>卖出</button></div></div>
          <label class="field span-2"><span>基金代码</span><input value={tradeForm.code} onInput={(event) => setTradeForm({ ...tradeForm, code: (event.target as HTMLInputElement).value })} class="input" list="position-funds" aria-label="基金代码" /></label>
          <label class="field"><span>交易金额</span><input value={tradeForm.amount} onInput={(event) => setTradeForm({ ...tradeForm, amount: (event.target as HTMLInputElement).value })} class="input" aria-label="交易金额" type="number" step="any" min="0" /></label>
          <label class="field"><span>成交价（可选）</span><input value={tradeForm.price} onInput={(event) => setTradeForm({ ...tradeForm, price: (event.target as HTMLInputElement).value })} class="input" aria-label="成交价（可选）" type="number" step="any" min="0" /></label>
          <label class="field"><span>手续费</span><input value={tradeForm.fee} onInput={(event) => setTradeForm({ ...tradeForm, fee: (event.target as HTMLInputElement).value })} class="input" aria-label="手续费" type="number" step="any" min="0" /></label>
          <label class="field"><span>日期</span><input value={tradeForm.date} onInput={(event) => setTradeForm({ ...tradeForm, date: (event.target as HTMLInputElement).value })} class="input" aria-label="日期" type="date" /></label>
        </div>
        {editingTradeId && <p class="form-help">修改只更新交易流水，不会自动重算持仓成本。</p>}
        {formError && <p class="form-error" role="alert">{formError}</p>}
      </Drawer>

      <Drawer open={deleteOpen} title="删除持仓" eyebrow="不可撤销操作" side="bottom" onClose={() => setDeleteOpen(false)} footer={<><button class="button button-secondary" type="button" onClick={() => setDeleteOpen(false)}>取消</button><button class="button button-danger" type="button" onClick={() => void confirmDelete()}>确认删除</button></>}>
        <div class="notice notice-danger">删除持仓不会删除历史交易。该操作不可撤销。</div>
        <p class="confirm-copy">确认删除 {deleteCode} 的持仓？</p>
      </Drawer>

      <Drawer open={deleteTradeOpen} title="删除交易" eyebrow="不可撤销操作" side="bottom" onClose={() => setDeleteTradeOpen(false)} footer={<><button class="button button-secondary" type="button" onClick={() => setDeleteTradeOpen(false)}>取消</button><button class="button button-danger" type="button" onClick={() => void confirmDeleteTrade()}>确认删除</button></>}>
        <div class="notice notice-danger">只删除这条交易流水，不修改当前持仓。</div>
        <p class="confirm-copy">确认删除这条交易记录？</p>
      </Drawer>
    </div>
  )
}
