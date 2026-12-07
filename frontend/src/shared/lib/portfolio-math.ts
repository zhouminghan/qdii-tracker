import type { Position } from '@/types/local'

export const POSITION_EPSILON = 1e-9

export function applySell(existing: Position, qty: number): Position | null {
  if (qty > existing.shares + POSITION_EPSILON) {
    throw new Error('卖出份额超过当前持仓')
  }
  const nextShares = existing.shares - qty
  if (nextShares <= POSITION_EPSILON) return null
  return { ...existing, shares: nextShares, updatedAt: new Date().toISOString() }
}
