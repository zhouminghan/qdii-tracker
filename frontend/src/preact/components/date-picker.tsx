import { useState } from 'preact/hooks'
import type { CSSProperties } from 'preact'
import { createPortal } from 'preact/compat'
import { DayPicker } from 'react-day-picker'
import { zhCN } from 'react-day-picker/locale'
import {
  flip,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from '@floating-ui/react'
import 'react-day-picker/style.css'

function parseIso(iso: string): Date | undefined {
  if (!iso) return undefined
  const date = new Date(`${iso}T00:00:00`)
  return Number.isNaN(date.getTime()) ? undefined : date
}

function toIso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

interface DatePickerProps {
  value: string
  onChange: (iso: string) => void
  ariaLabel?: string
}

export function DatePicker({ value, onChange, ariaLabel = '选择日期' }: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const selected = parseIso(value)

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-start',
    middleware: [offset(6), flip(), shift({ padding: 12 })],
  })
  const click = useClick(context)
  const dismiss = useDismiss(context, { bubbles: { escapeKey: true } })
  const role = useRole(context, { role: 'dialog' })
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role])

  return (
    <>
      <button
        type="button"
        class="input date-field-trigger"
        aria-label={ariaLabel}
        ref={refs.setReference}
        {...(getReferenceProps() as Record<string, unknown>)}
      >
        {value ? value.replaceAll('-', '/') : '选择日期'}
      </button>
      {open && createPortal(
        <div
          class="date-picker-popover"
          ref={refs.setFloating}
          style={floatingStyles as CSSProperties}
          {...(getFloatingProps() as Record<string, unknown>)}
        >
          <DayPicker
            mode="single"
            required
            locale={zhCN}
            weekStartsOn={1}
            selected={selected}
            defaultMonth={selected ?? new Date()}
            onSelect={(date) => {
              if (date) {
                onChange(toIso(date))
                setOpen(false)
              }
            }}
          />
        </div>,
        document.body,
      )}
    </>
  )
}
