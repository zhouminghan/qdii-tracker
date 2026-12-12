import { computed, signal, type Signal } from '@preact/signals'
import type { CatalogEnvelope, FundCategory, MarketSnapshot } from '@/types/data'
import { fetchJson } from '@/shared/infrastructure/http'
import { loadScriptJsonp } from '@/shared/infrastructure/jsonp'
import { getDefaultShare, type FundRow } from '@/shared/lib/funds'
import { parseTencentQuote, TENCENT_INDEX_SYMBOLS, tencentEtfSymbol } from '@/shared/lib/realtime'
import { isFavorite } from './settings'

interface EtfQuote {
  price: number
  changePct: number | null
  nav: number | null
  premium: number | null
}

interface IndexQuote {
  price: number
  changePct: number | null
  asOf: string | null
  updatedAt: string | null
}

export const catalog = signal<CatalogEnvelope | null>(null)
export const market = signal<MarketSnapshot | null>(null)
export const loading = signal(false)
export const error = signal('')
export const loadedAt = signal('')
export const liveQuotes = signal<Record<string, EtfQuote>>({})
export const liveIndices = signal<Record<string, IndexQuote>>({})
export const etfLiveError = signal('')
export const indexLiveError = signal('')
export const etfLiveLoading = signal(false)
export const indexLiveLoading = signal(false)

let loadPromise: Promise<void> | null = null
let etfLivePromise: Promise<void> | null = null
let indexLivePromise: Promise<void> | null = null

async function runLiveRequest<T>(
  symbols: string[],
  readPayload: () => Record<string, T>,
  target: {
    loading: Signal<boolean>
    error: Signal<string>
    store: Signal<Record<string, T>>
    emptyMessage: string
    errorMessage: string
  },
): Promise<void> {
  target.loading.value = true
  target.error.value = ''
  try {
    const payload = await loadScriptJsonp(
      `https://qt.gtimg.cn/q=${symbols.join(',')}&t=${Date.now()}`,
      readPayload,
    )
    if (!Object.keys(payload).length) throw new Error(target.emptyMessage)
    target.store.value = payload
  } catch (reason) {
    target.store.value = {}
    target.error.value = reason instanceof Error ? reason.message : target.errorMessage
  } finally {
    target.loading.value = false
  }
}

const categories = computed(() => catalog.value?.data.categories ?? null)
export const generatedAt = computed(() => catalog.value?.generated_at ?? '')
export const quality = computed(() => catalog.value?.quality ?? null)

export const allRows = computed<FundRow[]>(() => {
  const cats = categories.value
  if (!cats) return []
  const rows: FundRow[] = []
  for (const [category, value] of Object.entries(cats)) {
    for (const series of value.series) {
      const defaultShare = getDefaultShare(series)
      const live = liveQuotes.value[defaultShare.code]
      rows.push({
        ...series,
        category: category as FundCategory,
        defaultShare: live
          ? { ...defaultShare, etf_price: live.price, etf_change_pct: live.changePct, etf_premium: live.premium }
          : defaultShare,
        starred: isFavorite(defaultShare.code),
      })
    }
  }
  return rows
})

export const fundByCode = computed(() => {
  const index = new Map<string, { row: FundRow; share: FundRow['defaultShare'] }>()
  for (const row of allRows.value) {
    for (const share of row.shares) index.set(share.code, { row, share })
  }
  return index
})

export function load(): Promise<void> {
  if (catalog.value && market.value) return Promise.resolve()
  if (loadPromise) return loadPromise
  loading.value = true
  error.value = ''
  loadPromise = Promise.all([
    fetchJson<CatalogEnvelope>('data/catalog.json'),
    fetchJson<MarketSnapshot>('data/market-snapshot.json'),
  ])
    .then(([catalogData, marketData]) => {
      catalog.value = catalogData
      market.value = marketData
      loadedAt.value = new Date().toISOString()
    })
    .catch((reason: unknown) => {
      catalog.value = null
      market.value = null
      error.value = reason instanceof Error ? reason.message : '公共数据加载失败'
      throw reason
    })
    .finally(() => {
      loading.value = false
      loadPromise = null
    })
  return loadPromise
}

export async function refreshEtfQuotes(): Promise<void> {
  if (etfLivePromise) return etfLivePromise
  if (!catalog.value) return
  const etfs = catalog.value.data.categories.etf.series.flatMap((series) => series.shares)
  const symbols = etfs.map((share) => tencentEtfSymbol(share.code))
  if (!symbols.length) return
  etfLivePromise = runLiveRequest(
    symbols,
    () => {
      const result: Record<string, EtfQuote> = {}
      for (const symbol of symbols) {
        const raw = (window as unknown as Record<string, unknown>)[`v_${symbol}`]
        if (typeof raw !== 'string') continue
        const quote = parseTencentQuote(raw)
        if (quote) result[symbol.slice(2)] = quote
      }
      return result
    },
    {
      loading: etfLiveLoading,
      error: etfLiveError,
      store: liveQuotes,
      emptyMessage: '实时行情暂无有效报价',
      errorMessage: '实时行情刷新失败',
    },
  ).finally(() => { etfLivePromise = null })
  return etfLivePromise
}

export async function refreshIndexQuotes(): Promise<void> {
  if (indexLivePromise) return indexLivePromise
  const symbols = Object.keys(TENCENT_INDEX_SYMBOLS)
  indexLivePromise = runLiveRequest(
    symbols,
    () => {
      const result: Record<string, IndexQuote> = {}
      for (const symbol of symbols) {
        const raw = (window as unknown as Record<string, unknown>)[`v_${symbol}`]
        if (typeof raw !== 'string') continue
        const quote = parseTencentQuote(raw)
        if (!quote) continue
        result[TENCENT_INDEX_SYMBOLS[symbol]] = {
          price: quote.price,
          changePct: quote.changePct,
          asOf: quote.asOf,
          updatedAt: quote.updatedAt,
        }
      }
      return result
    },
    {
      loading: indexLiveLoading,
      error: indexLiveError,
      store: liveIndices,
      emptyMessage: '实时指数暂无有效报价',
      errorMessage: '实时指数刷新失败',
    },
  ).finally(() => { indexLivePromise = null })
  return indexLivePromise
}
