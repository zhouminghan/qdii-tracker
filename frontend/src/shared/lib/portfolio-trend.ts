import type { KlineData } from '@/types/data'
import type { Position } from '@/types/local'

export interface PortfolioTrendHistory {
  position: Position
  payload: KlineData
}

export interface PortfolioTrendPoint {
  date: string
  pnl: number
  value: number
}

export function buildPortfolioTrend(histories: PortfolioTrendHistory[]): PortfolioTrendPoint[] {
  if (!histories.length) return []
  const dateSet = new Set<string>()
  for (const { payload } of histories) {
    payload.dates.slice(-90).forEach((date) => dateSet.add(date))
  }
  const dates = [...dateSet].sort()
  const result: PortfolioTrendPoint[] = []
  for (const date of dates) {
    let totalValue = 0
    let totalCost = 0
    for (const { position, payload } of histories) {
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
  return result.slice(-60)
}
