import { signal } from '@preact/signals'

export interface ToastMessage {
  id: number
  tone: 'info' | 'success' | 'error'
  message: string
}

export const toasts = signal<ToastMessage[]>([])
export const quickSearch = signal('')

let nextId = 0

export function toast(message: string, tone: ToastMessage['tone'] = 'info'): void {
  const id = ++nextId
  toasts.value = [...toasts.value, { id, tone, message }]
  window.setTimeout(() => dismiss(id), 3600)
}

export function dismiss(id: number): void {
  toasts.value = toasts.value.filter((item) => item.id !== id)
}
