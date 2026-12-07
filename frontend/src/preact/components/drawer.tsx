import type { ComponentChildren } from 'preact'
import { useEffect } from 'preact/hooks'

export function Drawer(props: {
  open: boolean
  title: string
  eyebrow?: string
  width?: string
  side?: 'right' | 'left' | 'bottom' | 'responsive'
  footer?: ComponentChildren
  onClose: () => void
  children: ComponentChildren
}) {
  useEffect(() => {
    if (!props.open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') props.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [props.open])

  if (!props.open) return null
  return (
    <div class="drawer-layer" onClick={(event) => {
      if (event.target === event.currentTarget) props.onClose()
    }}>
      <section
        class={`drawer-panel drawer-${props.side ?? 'right'}`}
        style={{ '--drawer-width': props.width ?? 'min(520px, 100vw)' }}
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        tabindex={-1}
      >
        <header class="drawer-header">
          <div>
            {props.eyebrow && <div class="eyebrow">{props.eyebrow}</div>}
            <h2>{props.title}</h2>
          </div>
          <button class="icon-button" type="button" aria-label="关闭" onClick={props.onClose}>×</button>
        </header>
        <div class="drawer-body">{props.children}</div>
        {props.footer && <footer class="drawer-footer">{props.footer}</footer>}
      </section>
    </div>
  )
}
