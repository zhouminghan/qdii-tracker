import { describe, expect, it } from 'vitest'
import { applySell } from '@/shared/lib/portfolio-math'
import type { Position } from '@/types/local'

const position: Position = {
  code: '513500',
  shares: 10,
  avgCost: 1.5,
  platform: '测试',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

describe('portfolio sell math', () => {
  it('reduces shares on a partial sell', () => {
    const next = applySell(position, 4)
    expect(next?.shares).toBe(6)
    expect(next?.avgCost).toBe(1.5)
  })

  it('returns null when the whole position is sold', () => {
    expect(applySell(position, 10)).toBeNull()
  })

  it('rejects selling more than held instead of silently clamping', () => {
    expect(() => applySell(position, 10.00000001)).toThrow('卖出份额超过当前持仓')
    expect(() => applySell(position, 11)).toThrow('卖出份额超过当前持仓')
  })
})
