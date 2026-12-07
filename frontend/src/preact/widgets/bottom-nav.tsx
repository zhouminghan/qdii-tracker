import { Icon } from '../components/icon'

const ITEMS = [
  { to: '/market', label: '市场', icon: 'market' },
  { to: '/funds', label: '基金', icon: 'funds' },
  { to: '/research', label: '笔记', icon: 'notes' },
  { to: '/portfolio', label: '账户', icon: 'account' },
]

export function BottomNav(props: { route: string }) {
  return (
    <nav class="bottom-nav" aria-label="移动端主导航">
      {ITEMS.map((item) => (
        <a key={item.to} href={`#${item.to}`} class={`bottom-nav-link ${props.route === item.to.slice(1) ? 'active' : ''}`} aria-current={props.route === item.to.slice(1) ? 'page' : undefined}>
          <Icon name={item.icon} size={20} strokeWidth={1.9} />
          <span>{item.label}</span>
        </a>
      ))}
    </nav>
  )
}
