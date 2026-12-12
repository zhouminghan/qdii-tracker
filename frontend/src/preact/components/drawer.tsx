import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { createPortal } from 'preact/compat'

export function Drawer(props: {
  open: boolean
  title: string
  eyebrow?: string
  width?: string
  side?: 'right' | 'left' | 'bottom' | 'responsive' | 'center'
  footer?: ComponentChildren
  onClose: () => void
  children: ComponentChildren
}) {
  const dialogRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    if (!props.open) {
      const app = document.getElementById('app')
      if (app) app.inert = false
      document.body.style.overflow = ''
      return
    }
    const trigger = document.activeElement as HTMLElement | null
    const app = document.getElementById('app')
    if (app) app.inert = true
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        props.onClose()
        return
      }
      if (event.key !== 'Tab') return
      const dialog = dialogRef.current
      if (!dialog) return
      const focusable = [...dialog.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
        .filter((item) => item.getClientRects().length > 0)
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      const app = document.getElementById('app')
      if (app) app.inert = false
      document.body.style.overflow = ''
      trigger?.focus()
    }
  }, [props.open])

  if (!props.open) return null
  return createPortal((
    <div class="drawer-layer" onClick={(event) => {
      if (event.target === event.currentTarget) props.onClose()
    }}>
      <section
        ref={dialogRef}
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
        <div class="drawer-body" tabindex={0}>{props.children}</div>
        {props.footer && <footer class="drawer-footer">{props.footer}</footer>}
      </section>
    </div>
  ), document.body)
}
