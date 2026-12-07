import { useState } from 'preact/hooks'
import type { JSX } from 'preact'

export interface SeriesPoint {
  x: string
  y: number
}

export function extent(values: number[]): [number, number] {
  if (!values.length) return [0, 0]
  let lo = Infinity
  let hi = -Infinity
  for (const value of values) {
    if (value < lo) lo = value
    if (value > hi) hi = value
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 0]
  if (lo === hi) return [lo - 1, hi + 1]
  return [lo, hi]
}

export function niceTicks([lo, hi]: [number, number], count = 4): number[] {
  const span = hi - lo
  if (span <= 0) return [lo]
  const step = span / count
  const magnitude = 10 ** Math.floor(Math.log10(step))
  const residual = step / magnitude
  const niceStep = residual >= 5 ? 10 : residual >= 2 ? 5 : residual >= 1 ? 2 : 1
  const unit = niceStep * magnitude
  const start = Math.ceil(lo / unit) * unit
  const ticks: number[] = []
  for (let value = start; value <= hi + unit / 2; value += unit) {
    ticks.push(Number(value.toFixed(10)))
  }
  return ticks
}

export function linePath(points: SeriesPoint[], w: number, h: number, pad = 4): string {
  if (!points.length) return ''
  const ys = points.map((p) => p.y)
  const [x0, x1] = points.length > 1 ? [0, points.length - 1] : [0, 1]
  const [y0, y1] = extent(ys)
  const sx = (index: number) => pad + (index - x0) * ((w - pad * 2) / (x1 - x0 || 1))
  const sy = (y: number) => h - pad - ((y - y0) / (y1 - y0 || 1)) * (h - pad * 2)
  return points.map((p, index) => `${index === 0 ? 'M' : 'L'}${sx(index).toFixed(2)},${sy(p.y).toFixed(2)}`).join(' ')
}

const AXIS_STYLE = { fill: 'currentColor', opacity: 0.55, fontSize: 9 } as const

export function LineChart(props: {
  points: SeriesPoint[]
  height?: number
  color?: string
  formatY?: (value: number) => string
  label?: string
}): JSX.Element {
  const height = props.height ?? 180
  const width = 600
  const color = props.color ?? 'var(--color-accent)'
  const ys = props.points.map((p) => p.y)
  const [y0, y1] = extent(ys)
  const ticks = niceTicks([y0, y1])
  const path = linePath(props.points, width, height)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)

  function onMove(event: MouseEvent): void {
    if (!props.points.length) return
    const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
    const ratio = (event.clientX - rect.left) / rect.width
    setHoverIndex(Math.max(0, Math.min(props.points.length - 1, Math.floor(ratio * props.points.length))))
  }

  function tooltipRows(): JSX.Element {
    if (hoverIndex === null) return <></>
    const value = props.points[hoverIndex].y
    const previous = props.points[hoverIndex - 1]?.y
    const daily = previous && previous !== 0 ? (value / previous - 1) * 100 : null
    const first = props.points.find((p) => Number.isFinite(p.y) && p.y > 0)?.y
    const range = first && first !== 0 ? (value / first - 1) * 100 : null
    const fmt = props.formatY ?? ((v: number) => v.toFixed(2))
    return (
      <div class="chart-tooltip">
        <div class="chart-tooltip-date">{props.points[hoverIndex].x}</div>
        <div class="chart-tooltip-row"><span>数值</span><strong>{fmt(value)}</strong></div>
        {daily !== null && <div class="chart-tooltip-row"><span>日涨幅</span><strong class={daily > 0 ? 'is-up' : 'is-down'}>{daily > 0 ? '+' : ''}{daily.toFixed(2)}%</strong></div>}
        {range !== null && <div class="chart-tooltip-row"><span>区间涨幅</span><strong class={range > 0 ? 'is-up' : 'is-down'}>{range > 0 ? '+' : ''}{range.toFixed(2)}%</strong></div>}
      </div>
    )
  }

  return (
    <div class="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} class="chart-svg" role="img" aria-label={props.label} preserveAspectRatio="none" onMouseMove={onMove} onMouseLeave={() => setHoverIndex(null)}>
        <title>{props.label ?? '折线图'}</title>
        {ticks.map((tick) => {
          const y = height - 4 - ((tick - y0) / (y1 - y0 || 1)) * (height - 8)
          return (
            <g key={tick}>
              <line x1="0" x2={width} y1={y} y2={y} class="chart-grid" />
              <text x="2" y={y - 2} style={AXIS_STYLE}>{props.formatY ? props.formatY(tick) : tick}</text>
            </g>
          )
        })}
        <path d={path} fill="none" stroke={color} stroke-width="1.5" vector-effect="non-scaling-stroke" />
      </svg>
      {tooltipRows()}
    </div>
  )
}

export function BarChart(props: {
  items: Array<{ label: string; value: number; color?: string }>
  height?: number
  formatY?: (value: number) => string
}): JSX.Element {
  const height = props.height ?? 160
  const width = 600
  const values = props.items.map((item) => item.value)
  const [lo, hi] = extent([0, ...values])
  const ticks = niceTicks([lo, hi])
  const band = width / (props.items.length || 1)
  const barWidth = Math.min(24, band * 0.6)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} class="chart-svg" role="img" preserveAspectRatio="none">
      <title>柱状图</title>
      {ticks.map((tick) => {
        const y = height - 4 - ((tick - lo) / (hi - lo || 1)) * (height - 8)
        return (
          <g key={tick}>
            <line x1="0" x2={width} y1={y} y2={y} class="chart-grid" />
            <text x="2" y={y - 2} style={AXIS_STYLE}>{props.formatY ? props.formatY(tick) : tick}</text>
          </g>
        )
      })}
      {props.items.map((item, index) => {
        const x = band * index + (band - barWidth) / 2
        const y = height - 4 - ((item.value - lo) / (hi - lo || 1)) * (height - 8)
        return (
          <rect
            key={item.label + index}
            x={x}
            y={Math.min(y, height - 4)}
            width={barWidth}
            height={Math.max(0, height - 4 - y)}
            fill={item.color ?? 'var(--color-accent)'}
          >
            <title>{`${item.label}: ${props.formatY ? props.formatY(item.value) : item.value}`}</title>
          </rect>
        )
      })}
    </svg>
  )
}

export function Heatmap(props: {
  rows: Array<Array<number | null>>
  xLabels: string[]
  yLabels: string[]
  color?: (value: number) => string
}): JSX.Element {
  const cell = 18
  const gap = 2
  const width = props.xLabels.length * (cell + gap) + 30
  const height = props.rows.length * (cell + gap) + 20
  const color = props.color ?? ((value: number) => (
    value > 0 ? 'var(--color-up)' : value < 0 ? 'var(--color-down)' : 'var(--color-border)'
  ))

  return (
    <svg viewBox={`0 0 ${width} ${height}`} class="chart-svg" role="img">
      <title>热力图</title>
      {props.yLabels.map((label, row) => (
        <text key={label} x="0" y={row * (cell + gap) + cell / 2 + 4} style={AXIS_STYLE}>{label}</text>
      ))}
      {props.rows.map((row, y) => row.map((value, x) => (
        <rect
          key={`${y}-${x}`}
          x={30 + x * (cell + gap)}
          y={y * (cell + gap)}
          width={cell}
          height={cell}
          fill={value === null ? 'transparent' : color(value)}
          opacity={value === null ? 0 : Math.min(1, 0.25 + Math.abs(value) / 12)}
        >
          <title>{`${props.yLabels[y]} ${props.xLabels[x]}: ${value ?? '--'}`}</title>
        </rect>
      )))}
    </svg>
  )
}

export function PieChart(props: {
  items: Array<{ name: string; value: number }>
  height?: number
}): JSX.Element {
  const height = props.height ?? 220
  const size = 140
  const center = size / 2
  const total = props.items.reduce((sum, item) => sum + item.value, 0) || 1
  let angle = -Math.PI / 2
  const colors = ['#0b63ce', '#d97706', '#7c3aed', '#0e8a6d', '#c2410c', '#475569', '#6d28d9']

  return (
    <svg viewBox={`0 0 ${size} ${size}`} height={height} class="chart-svg" role="img">
      <title>饼图</title>
      {props.items.map((item, index) => {
        const sweep = (item.value / total) * Math.PI * 2
        const x0 = center + Math.cos(angle) * center * 0.72
        const y0 = center + Math.sin(angle) * center * 0.72
        const x1 = center + Math.cos(angle + sweep) * center * 0.72
        const y1 = center + Math.sin(angle + sweep) * center * 0.72
        const large = sweep > Math.PI ? 1 : 0
        const slice = (
          <path
            key={item.name}
            d={`M${center},${center} L${x0.toFixed(2)},${y0.toFixed(2)} A${center * 0.72},${center * 0.72} 0 ${large},1 ${x1.toFixed(2)},${y1.toFixed(2)} Z`}
            fill={colors[index % colors.length]}
            opacity="0.88"
          >
            <title>{`${item.name}: ¥${item.value.toFixed(2)}`}</title>
          </path>
        )
        angle += sweep
        return slice
      })}
      <circle cx={center} cy={center} r={center * 0.46} fill="var(--color-surface)" />
    </svg>
  )
}
