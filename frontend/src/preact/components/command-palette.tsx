import { useEffect } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { createPortal } from 'preact/compat'
import {
  Command as CmdRoot,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from 'cmdk'
import { allRows } from '../store/data'
import { quickSearch } from '../store/ui'

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
}

const NAV_ITEMS = [
  { to: '#/market', label: '市场' },
  { to: '#/funds', label: '基金' },
  { to: '#/research', label: '笔记' },
  { to: '#/portfolio', label: '账户' },
]

function Root(props: { label: string; children: ComponentChildren }) {
  return <CmdRoot label={props.label} shouldFilter loop>{props.children as never}</CmdRoot>
}

function Input(props: { placeholder: string }) {
  return <CommandInput autoFocus placeholder={props.placeholder} />
}

function List(props: { children: ComponentChildren }) {
  return <CommandList>{props.children as never}</CommandList>
}

function Empty(props: { children: ComponentChildren }) {
  return <CommandEmpty>{props.children as never}</CommandEmpty>
}

function Group(props: { heading: string; children: ComponentChildren }) {
  return <CommandGroup heading={props.heading}>{props.children as never}</CommandGroup>
}

function Item(props: { value: string; keywords?: string[]; onSelect: () => void; children: ComponentChildren }) {
  return (
    <CommandItem value={props.value} keywords={props.keywords} onSelect={props.onSelect}>
      {props.children as never}
    </CommandItem>
  )
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => {
      document.querySelector<HTMLInputElement>('[cmdk-input]')?.focus()
    })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  function openFund(code: string): void {
    quickSearch.value = code
    if (window.location.hash !== '#/funds') window.location.hash = '#/funds'
    onClose()
  }

  function navigate(to: string): void {
    window.location.hash = to
    onClose()
  }

  return createPortal(
    <div class="cmd-overlay" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div class="cmd-panel">
        <Root label="快速搜索与导航">
          <Input placeholder="搜索基金代码、名称或公司，或输入导航命令" />
          <List>
            <Empty>没有匹配的基金</Empty>
            <Group heading="导航">
              {NAV_ITEMS.map((item) => (
                <Item key={item.to} value={item.label} onSelect={() => navigate(item.to)}>
                  <span class="cmd-item-label">{item.label}</span>
                  <span class="cmd-item-hint mono">{item.to.slice(2)}</span>
                </Item>
              ))}
            </Group>
            <Group heading="基金">
              {allRows.value.map((row) => (
                <Item
                  key={row.series_id}
                  value={`${row.default_share_code} ${row.display_name} ${row.company}`}
                  keywords={[row.default_share_code, row.display_name, row.company]}
                  onSelect={() => openFund(row.default_share_code)}
                >
                  <span class="mono cmd-item-code">{row.default_share_code}</span>
                  <span class="cmd-item-label">{row.display_name}</span>
                  <span class="cmd-item-hint muted">{row.company}</span>
                </Item>
              ))}
            </Group>
          </List>
        </Root>
      </div>
    </div>,
    document.body,
  )
}
