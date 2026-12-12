import { downloadBlob } from './format'

function escapeCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const content = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n')
  downloadBlob(filename, new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' }))
}
