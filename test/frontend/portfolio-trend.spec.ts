import { describe, expect, it } from 'vitest'
import { buildPortfolioTrend } from '@/shared/lib/portfolio-trend'
import type { Position } from '@/types/local'

function position(code: string, shares: number, avgCost: number): Position {
  return { code, shares, avgCost, platform: '', updatedAt: '2026-01-01T00:00:00.000Z' }
}

describe('portfolio trend', () => {
  it('aligns sparse histories and sums value and pnl across positions', () => {
    const points = buildPortfolioTrend([
      {
        position: position('A', 2, 5),
        payload: { code: 'A', dates: ['2026-01-01', '2026-01-02'], close: [10, 12], updated_at: '' },
      },
      {
        position: position('B', 3, 4),
        payload: { code: 'B', dates: ['2026-01-02'], close: [8], updated_at: '' },
      },
    ])

    expect(points.map((point) => point.date)).toEqual(['2026-01-01', '2026-01-02'])
    expect(points[0]).toEqual({ date: '2026-01-01', pnl: 10, value: 20 })
    expect(points[1].value).toBe(48)
    expect(points[1].pnl).toBe(26)
  })

  it('keeps only the most recent 60 points', () => {
    const dates: string[] = []
    const close: number[] = []
    for (let index = 0; index < 61; index += 1) {
      dates.push(new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10))
      close.push(10 + index)
    }
    const points = buildPortfolioTrend([
      { position: position('A', 1, 5), payload: { code: 'A', dates, close, updated_at: '' } },
    ])

    expect(points).toHaveLength(60)
    expect(points[0].date).toBe(dates[1])
  })
})
