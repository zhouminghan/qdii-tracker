import { useEffect, useState } from 'preact/hooks'
import { resolvedTheme, toggleTheme, applyTheme, syncSystemTheme } from './store/settings'

const ROUTES = ['funds', 'market', 'portfolio', 'research'] as const
type Route = (typeof ROUTES)[number]

const LABELS: Record<Route, string> = {
  funds: '基金',
  market: '市场',
  portfolio: '账户',
  research: '笔记',
}

function currentRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '')
  return (ROUTES as readonly string[]).includes(hash) ? (hash as Route) : 'funds'
}

export function App() {
  const [route, setRoute] = useState<Route>(currentRoute)

  useEffect(() => {
    applyTheme()
    syncSystemTheme()
    const onHash = () => setRoute(currentRoute())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <div class="app-shell">
      <header class="app-header">
        <a class="app-brand" href="#/funds">
          <strong>QDII Tracker</strong>
          <span>个人基金与笔记终端</span>
        </a>
        <nav class="main-nav" aria-label="主导航">
          {ROUTES.map((key) => (
            <a key={key} href={`#/${key}`} class={key === route ? 'nav-link active' : 'nav-link'}>
              {LABELS[key]}
            </a>
          ))}
        </nav>
        <button class="icon-button" type="button" onClick={toggleTheme} aria-label="切换主题">
          {resolvedTheme.value === 'dark' ? '☀' : '☾'}
        </button>
      </header>
      <main id="main-content" class="app-main">
        <section class="page-placeholder">
          <h1>{LABELS[route]}</h1>
          <p>迁移中：{route} 页面将由 Preact 实现。</p>
        </section>
      </main>
    </div>
  )
}
