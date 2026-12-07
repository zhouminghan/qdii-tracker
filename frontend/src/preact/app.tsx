import { useEffect, useState } from 'preact/hooks'
import { applyTheme, syncSystemTheme } from './store/settings'
import { toasts, dismiss } from './store/ui'
import { PortfolioPage } from './pages/portfolio'
import { ResearchPage } from './pages/research'
import { MarketPage } from './pages/market'
import { FundsPage } from './pages/funds'
import { load as loadData } from './store/data'
import { AppHeader } from './widgets/app-header'
import { BottomNav } from './widgets/bottom-nav'
import { SettingsDrawer } from './widgets/settings-drawer'

const ROUTES = ['funds', 'market', 'portfolio', 'research'] as const
type Route = (typeof ROUTES)[number]

function currentRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '')
  return (ROUTES as readonly string[]).includes(hash) ? (hash as Route) : 'funds'
}

export function App() {
  const [route, setRoute] = useState<Route>(currentRoute)

  useEffect(() => {
    applyTheme()
    syncSystemTheme()
    void loadData()
    if (!window.location.hash) window.history.replaceState(null, '', '#/funds')
    const onHash = () => setRoute(currentRoute())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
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
      <div class="toast-region" aria-live="polite">
        {toasts.value.map((item) => (
          <div key={item.id} class={`toast toast-${item.tone}`} role="status">
            {item.message}
            <button class="toast-close" type="button" aria-label="关闭提示" onClick={() => dismiss(item.id)}>×</button>
          </div>
        ))}
      </div>
    </>
  )
}
