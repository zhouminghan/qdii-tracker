import { useEffect, useRef } from 'preact/hooks'
import 'number-flow'
import type { Format, Value } from 'number-flow/lite'

const DEFAULT_FORMAT: Format = { minimumFractionDigits: 2, maximumFractionDigits: 2 }

interface AnimatedNumberProps {
  value: number
  locales?: Intl.LocalesArgument
  format?: Format
  prefix?: string
  suffix?: string
  className?: string
}

type NumberFlowHost = HTMLElement & {
  update: (value?: Value) => void
  format?: Format
  locales?: Intl.LocalesArgument
  numberPrefix?: string
  numberSuffix?: string
}

export function AnimatedNumber({ value, locales = 'zh-CN', format = DEFAULT_FORMAT, prefix, suffix, className }: AnimatedNumberProps) {
  const ref = useRef<NumberFlowHost | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.locales = locales
    el.format = format
    el.numberPrefix = prefix
    el.numberSuffix = suffix
    el.update(value)
  }, [value, locales, format, prefix, suffix])

  return <number-flow ref={ref} class={className} />
}
