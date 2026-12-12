import { computed, effect, signal } from '@preact/signals'

type ThemePreference = 'system' | 'light' | 'dark'
type ColorPreference = 'red-up' | 'green-up'

const STORAGE_KEY = 'qdii-settings-v2'
const LEGACY_FAVORITES_KEY = 'qdii-favs'
const LEGACY_HIDDEN_FAVORITES_KEY = 'qdii-favs-hidden'

export const DEFAULT_FAVORITES = [
  '050025',
  '160213',
  '513500',
  '513100',
  '513390',
  '513300',
  '159501',
]

function readStringList(key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) ? value.map(String) : []
  } catch {
    return []
  }
}

function readStoredSettings(): {
  theme?: ThemePreference
  colorMode?: ColorPreference
  favorites?: string[]
  hiddenDefaultFavorites?: string[]
} {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function initialSettings() {
  const saved = readStoredSettings()
  return {
    theme: saved.theme ?? 'system',
    colorMode: saved.colorMode ?? 'red-up',
    explicitFavorites: Array.isArray(saved.favorites)
      ? saved.favorites
      : readStringList(LEGACY_FAVORITES_KEY),
    hiddenDefaultFavorites: Array.isArray(saved.hiddenDefaultFavorites)
      ? saved.hiddenDefaultFavorites
      : readStringList(LEGACY_HIDDEN_FAVORITES_KEY),
  }
}

const initial = initialSettings()

export const theme = signal<ThemePreference>(initial.theme)
export const colorMode = signal<ColorPreference>(initial.colorMode)
export const explicitFavorites = signal<string[]>(initial.explicitFavorites)
export const hiddenDefaultFavorites = signal<string[]>(initial.hiddenDefaultFavorites)
export const settingsOpen = signal(false)
export const systemDark = signal(
  typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
    : false,
)

export const favorites = computed(() => [
  ...new Set([
    ...explicitFavorites.value,
    ...DEFAULT_FAVORITES.filter((code) => !hiddenDefaultFavorites.value.includes(code)),
  ]),
])

export const resolvedTheme = computed<'light' | 'dark'>(() =>
  theme.value === 'system' ? (systemDark.value ? 'dark' : 'light') : theme.value,
)

export function isFavorite(code: string): boolean {
  return favorites.value.includes(code)
}

export function toggleFavorite(code: string): void {
  if (DEFAULT_FAVORITES.includes(code)) {
    if (favorites.value.includes(code)) {
      hiddenDefaultFavorites.value = [...new Set([...hiddenDefaultFavorites.value, code])]
      explicitFavorites.value = explicitFavorites.value.filter((item) => item !== code)
    } else {
      hiddenDefaultFavorites.value = hiddenDefaultFavorites.value.filter((item) => item !== code)
    }
    return
  }
  explicitFavorites.value = explicitFavorites.value.includes(code)
    ? explicitFavorites.value.filter((item) => item !== code)
    : [...explicitFavorites.value, code]
}

export function toggleTheme(): void {
  theme.value = resolvedTheme.value === 'dark' ? 'light' : 'dark'
}

export function resetSettings(): void {
  const fresh = initialSettings()
  theme.value = fresh.theme
  colorMode.value = fresh.colorMode
  explicitFavorites.value = fresh.explicitFavorites
  hiddenDefaultFavorites.value = fresh.hiddenDefaultFavorites
}

export function applyTheme(): void {
  const root = document.documentElement
  root.dataset.theme = resolvedTheme.value
  root.dataset.colorMode = colorMode.value
  root.style.colorScheme = resolvedTheme.value
}

effect(() => {
  if (typeof document !== 'undefined') applyTheme()
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    theme: theme.value,
    colorMode: colorMode.value,
    favorites: explicitFavorites.value,
    hiddenDefaultFavorites: hiddenDefaultFavorites.value,
  }))
})

export function syncSystemTheme(): void {
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
    systemDark.value = event.matches
    applyTheme()
  })
}
