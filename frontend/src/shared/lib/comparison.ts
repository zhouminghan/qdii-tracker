export interface ComparisonInput {
  name: string
  dates: string[]
  values: number[]
}

export interface ComparisonSeries {
  name: string
  dates: string[]
  values: number[]
}

const WINDOW_DAYS = 260

export function normalizeComparisonSeries(inputs: ComparisonInput[]): ComparisonSeries[] {
  const dates = [...new Set(inputs.flatMap((input) => input.dates.slice(-WINDOW_DAYS)))].sort()
  return inputs.map((input) => {
    const firstIndex = Math.max(0, input.dates.length - WINDOW_DAYS)
    const base = input.values.slice(firstIndex).find((value) => Number.isFinite(value) && value > 0)
    let cursor = firstIndex
    const values = dates.map((date) => {
      while (cursor + 1 < input.dates.length && input.dates[cursor + 1] <= date) cursor += 1
      const value = input.values[cursor]
      return base && Number.isFinite(value) && value > 0 ? (value / base - 1) * 100 : 0
    })
    return { name: input.name, dates, values }
  })
}
