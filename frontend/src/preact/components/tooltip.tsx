import { cloneElement } from 'preact'
import { useState } from 'preact/hooks'
import type { ComponentChildren, CSSProperties, JSX } from 'preact'
import { createPortal } from 'preact/compat'
import {
  autoUpdate,
  flip,
  offset,
  safePolygon,
  shift,
  useDismiss,
  useFloating,
  useFocus,
  useHover,
  useInteractions,
  useRole,
  type Placement,
} from '@floating-ui/react'

interface TooltipProps {
  content: ComponentChildren
  side?: Placement
  className?: string
  interactive?: boolean
  openDelay?: number
  closeDelay?: number
  children: JSX.Element
}

export function Tooltip(props: TooltipProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: props.side ?? 'top',
    middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })],
    whileElementsMounted: autoUpdate,
  })
  const hover = useHover(context, {
    move: false,
    delay: { open: props.openDelay ?? 220, close: props.closeDelay ?? 120 },
    handleClose: props.interactive ? safePolygon() : undefined,
  })
  const focus = useFocus(context)
  const dismiss = useDismiss(context, { bubbles: { escapeKey: true } })
  const role = useRole(context, { role: 'tooltip' })
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, focus, dismiss, role])

  const trigger = cloneElement(props.children, {
    ref: refs.setReference,
    ...getReferenceProps(),
  } as never)

  return (
    <>
      {trigger}
      {open && createPortal(
        <div ref={refs.setFloating} style={floatingStyles as CSSProperties} class={props.className ?? 'floating-popover'} {...getFloatingProps()}>
          {props.content}
        </div>,
        document.body,
      )}
    </>
  )
}
