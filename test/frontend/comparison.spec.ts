import { describe, expect, it } from 'vitest'
import { normalizeComparisonSeries } from '@/shared/lib/comparison'

function dailySeries(days: number) {
  const dates: string[] = []
  const values: number[] = []
  for (let index = 0; index < days; index += 1) {
    dates.push(new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10))
    values.push(index + 1)
  }
  return { dates, values }
}

describe('comparison normalization', () => {
  it('merges dates, forward-fills sparse series, and normalizes to percent', () => {
    const normalized = normalizeComparisonSeries([
      { name: 'A', dates: ['2026-01-01', '2026-01-02', '2026-01-03'], values: [1, 2, 4] },
      { name: 'B', dates: ['2026-01-02', '2026-01-03'], values: [10, 20] },
    ])

    expect(normalized[0].dates).toEqual(['2026-01-01', '2026-01-02', '2026-01-03'])
    expect(normalized[0].values).toEqual([0, 100, 300])
    expect(normalized[1].values).toEqual([0, 0, 100])
  })

  it('anchors the base to the last 260 points', () => {
    const { dates, values } = dailySeries(261)
    const normalized = normalizeComparisonSeries([{ name: 'X', dates, values }])

    expect(normalized[0].dates).toEqual(dates.slice(-260))
    expect(normalized[0].values[0]).toBe(0)
    expect(normalized[0].values[1]).toBe(50)
  })
})
