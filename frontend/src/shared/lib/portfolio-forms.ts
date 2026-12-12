export interface PositionAmountInput {
  principal: string
  total: string
  gain: string
}

export function derivePositionAmounts<T extends PositionAmountInput>(input: T): T {
  const principal = input.principal === '' ? null : Number(input.principal)
  const total = input.total === '' ? null : Number(input.total)
  const gain = input.gain === '' ? null : Number(input.gain)
  const next = { ...input }
  if (principal !== null && total !== null && gain === null) next.gain = (total - principal).toFixed(2)
  else if (principal !== null && gain !== null && total === null) next.total = (principal + gain).toFixed(2)
  else if (total !== null && gain !== null && principal === null) next.principal = (total - gain).toFixed(2)
  return next
}
