import { describe, expect, it } from 'vitest'
import { extent, linePath, niceTicks } from '@/preact/charts'

describe('chart math', () => {
  it('computes extents and handles flat series', () => {
    expect(extent([1, 2, 3])).toEqual([1, 3])
    expect(extent([5])).toEqual([4, 6])
    expect(extent([])).toEqual([0, 0])
  })

  it('produces ascending nice ticks', () => {
    const ticks = niceTicks([0, 100], 4)
    expect(ticks.length).toBeGreaterThan(1)
    expect([...ticks].sort((a, b) => a - b)).toEqual(ticks)
  })

  it('builds a monotonic line path', () => {
    const path = linePath([
      { x: 'a', y: 1 },
      { x: 'b', y: 2 },
      { x: 'c', y: 1.5 },
    ], 600, 180)
    expect(path.startsWith('M')).toBe(true)
    expect(path).toContain('L')
  })
})
