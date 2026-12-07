const ITEMS = [
  { to: '/market', label: '市场' },
  { to: '/funds', label: '基金' },
  { to: '/research', label: '笔记' },
  { to: '/portfolio', label: '账户' },
]

export function BottomNav(props: { route: string }) {
  return (
    <nav class="bottom-nav" aria-label="移动端主导航">
      {ITEMS.map((item) => (
        <a key={item.to} href={`#${item.to}`} class={`bottom-nav-link ${props.route === item.to.slice(1) ? 'active' : ''}`} aria-current={props.route === item.to.slice(1) ? 'page' : undefined}>
          <span>{item.label}</span>
        </a>
      ))}
    </nav>
  )
}
