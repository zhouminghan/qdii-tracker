import { describe, expect, it } from 'vitest'
import { derivePositionAmounts } from '@/shared/lib/portfolio-forms'

describe('position amount derivation', () => {
  it('fills the missing gain from principal and total', () => {
    expect(derivePositionAmounts({ principal: '100', total: '130', gain: '' }))
      .toEqual({ principal: '100', total: '130', gain: '30.00' })
  })

  it('fills the missing total from principal and gain', () => {
    expect(derivePositionAmounts({ principal: '100', gain: '30', total: '' }))
      .toEqual({ principal: '100', gain: '30', total: '130.00' })
  })

  it('fills the missing principal from total and gain', () => {
    expect(derivePositionAmounts({ principal: '', total: '130', gain: '30' }))
      .toEqual({ principal: '100.00', total: '130', gain: '30' })
  })

  it('keeps the form untouched when fewer than two fields are present', () => {
    expect(derivePositionAmounts({ principal: '100', total: '', gain: '' }))
      .toEqual({ principal: '100', total: '', gain: '' })
  })
})
