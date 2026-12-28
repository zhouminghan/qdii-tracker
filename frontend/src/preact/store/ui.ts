import { signal } from '@preact/signals'
import { toast as notify } from 'sonner'

export const quickSearch = signal('')

export function toast(message: string, tone: 'info' | 'success' | 'error' = 'info'): void {
  if (tone === 'success') notify.success(message)
  else if (tone === 'error') notify.error(message)
  else notify.info(message)
}
