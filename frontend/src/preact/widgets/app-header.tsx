import { resolvedTheme, settingsOpen, toggleTheme } from '../store/settings'
import { quickSearch } from '../store/ui'
import { Icon } from '../components/icon'

const ITEMS = [
  { to: '/market', label: '📊 市场' },
  { to: '/funds', label: '🏦 基金' },
  { to: '/research', label: '📚 笔记' },
  { to: '/portfolio', label: '🧺 账户' },
]

export function AppHeader(props: { route: string }) {
  function applySearch(event: Event): void {
    event.preventDefault()
    quickSearch.value = quickSearch.value.trim()
    if (props.route !== 'funds') window.location.hash = '#/funds'
  }

  return (
    <header class="app-header">
      <div class="header-inner">
        <a class="brand-block" href="#/funds" aria-label="QDII Tracker 首页">
          <span class="brand-mark" aria-hidden="true">美</span>
          <span class="brand-copy"><strong>QDII Tracker</strong><small>个人基金与笔记终端</small></span>
        </a>
        <nav class="desktop-nav" aria-label="主导航">
          {ITEMS.map((item) => (
            <a key={item.to} href={`#${item.to}`} class={`nav-link ${props.route === item.to.slice(1) ? 'active' : ''}`}>{item.label}</a>
          ))}
        </nav>
        <form class="header-search" role="search" onSubmit={applySearch}>
          <input id="header-fund-search" name="fund-search" type="search" aria-label="搜索基金代码、名称或公司" placeholder="搜索基金" autocomplete="off" value={quickSearch.value} onInput={(event) => { quickSearch.value = (event.target as HTMLInputElement).value }} onKeyDown={(event) => { if ((event as KeyboardEvent).key === 'Escape') quickSearch.value = '' }} />
          {quickSearch.value && <button class="header-search-clear" type="button" aria-label="清空基金搜索" onClick={() => { quickSearch.value = '' }}><Icon name="x" size={13} /></button>}
        </form>
        <div class="header-actions">
          <a class="icon-button" href="https://github.com/zhouminghan/qdii-tracker" target="_blank" rel="noreferrer" aria-label="打开 GitHub 仓库" title="GitHub 仓库"><Icon name="github" size={17} /></a>
          <button class="icon-button" type="button" aria-label={resolvedTheme.value === 'dark' ? '切换到浅色主题' : '切换到深色主题'} title={resolvedTheme.value === 'dark' ? '浅色主题' : '深色主题'} onClick={toggleTheme}><Icon name={resolvedTheme.value === 'dark' ? 'sun' : 'moon'} size={17} /></button>
          <button class="icon-button" type="button" aria-label="打开设置" title="设置" onClick={() => { settingsOpen.value = true }}><Icon name="settings" size={17} /></button>
        </div>
      </div>
    </header>
  )
}
