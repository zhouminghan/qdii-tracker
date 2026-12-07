import { beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_FAVORITES,
  isFavorite,
  resetSettings,
  toggleFavorite,
} from '@/preact/store/settings'

describe('preact settings store', () => {
  beforeEach(() => {
    localStorage.clear()
    resetSettings()
  })

  it('restores default favorites and pins them', () => {
    expect(DEFAULT_FAVORITES.every((code) => isFavorite(code))).toBe(true)

    toggleFavorite('050025')
    expect(isFavorite('050025')).toBe(false)
    toggleFavorite('050025')
    expect(isFavorite('050025')).toBe(true)
  })

  it('adds and removes a non-default favorite', () => {
    toggleFavorite('018043')
    expect(isFavorite('018043')).toBe(true)
    toggleFavorite('018043')
    expect(isFavorite('018043')).toBe(false)
  })
})
