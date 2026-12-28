import { useEffect, useState } from 'preact/hooks'
import { lazy, Suspense } from 'preact/compat'
import { Toaster } from 'sonner'
import { applyTheme, resolvedTheme, syncSystemTheme } from './store/settings'
import { PortfolioPage } from './pages/portfolio'
import { ResearchPage } from './pages/research'
import { MarketPage } from './pages/market'
import { FundsPage } from './pages/funds'
import { load as loadData } from './store/data'
import { AppHeader } from './widgets/app-header'
import { BottomNav } from './widgets/bottom-nav'
import { SettingsDrawer } from './widgets/settings-drawer'

const CommandPalette = lazy(async () => ({ default: (await import('./components/command-palette')).CommandPalette }))

const ROUTES = ['funds', 'market', 'portfolio', 'research'] as const
type Route = (typeof ROUTES)[number]

function currentRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '')
  return (ROUTES as readonly string[]).includes(hash) ? (hash as Route) : 'funds'
}

export function App() {
  const [route, setRoute] = useState<Route>(currentRoute)
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    applyTheme()
    syncSystemTheme()
    void loadData()
    if (!window.location.hash) window.history.replaceState(null, '', '#/funds')
    const onHash = () => setRoute(currentRoute())
    window.addEventListener('hashchange', onHash)
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    requestAnimationFrame(() => document.getElementById('main-content')?.focus())
  }, [route])

  function focusMain(): void {
    document.getElementById('main-content')?.focus()
  }

  return (
    <>
      <a class="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); focusMain() }}>跳到主内容</a>
      <AppHeader route={route} />
      <main id="main-content" class="app-main" tabindex={-1}>
        {route === 'portfolio'
          ? <PortfolioPage />
          : route === 'research'
            ? <ResearchPage />
            : route === 'market'
              ? <MarketPage />
              : <FundsPage />}
      </main>
      <BottomNav route={route} />
      <SettingsDrawer />
      <Suspense fallback={null}>
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      </Suspense>
      <Toaster
        position="bottom-right"
        theme={resolvedTheme.value}
        richColors
        closeButton
        gap={8}
        visibleToasts={4}
        duration={3600}
        offset={{ right: 'max(16px, env(safe-area-inset-right))', bottom: 'max(18px, env(safe-area-inset-bottom))' }}
        mobileOffset={{ right: '16px', left: '16px', bottom: 'calc(72px + env(safe-area-inset-bottom))' }}
      />
    </>
  )
}
