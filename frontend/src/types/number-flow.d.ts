import type { JSX as PreactJSX } from 'preact'

declare module 'preact' {
  namespace JSX {
    interface IntrinsicElements {
      'number-flow': PreactJSX.HTMLAttributes<HTMLElement>
    }
  }
}
