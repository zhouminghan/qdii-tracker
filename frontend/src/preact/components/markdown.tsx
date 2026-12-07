import type { JSX } from 'preact'
import { parseMarkdown, type MarkdownToken } from '@/shared/lib/markdown'

function Inline(props: { tokens: MarkdownToken[] }): JSX.Element {
  return (
    <>
      {props.tokens.map((token, index) => {
        if (token.type === 'link') return <a key={index} href={token.href} target="_blank" rel="noreferrer">{token.text}</a>
        if (token.type === 'strong') return <strong key={index}>{token.text}</strong>
        if (token.type === 'image') return (
          <a key={index} class="markdown-image-link" href={token.href} target="_blank" rel="noreferrer">
            <img src={token.href} alt={token.text} loading="lazy" referrerpolicy="no-referrer" />
          </a>
        )
        return <span key={index}>{token.text}</span>
      })}
    </>
  )
}

export function MarkdownNote(props: { text: string }): JSX.Element {
  const blocks = parseMarkdown(props.text)
  return (
    <div class="markdown-note">
      {blocks.map((block, index) => {
        if (block.type === 'heading' && block.level === 1) return <h1 key={index}><Inline tokens={block.tokens} /></h1>
        if (block.type === 'heading' && block.level === 2) return <h2 key={index}><Inline tokens={block.tokens} /></h2>
        if (block.type === 'heading') return <h3 key={index}><Inline tokens={block.tokens} /></h3>
        if (block.type === 'list') return <ul key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}><Inline tokens={item} /></li>)}</ul>
        return <p key={index}><Inline tokens={block.tokens} /></p>
      })}
    </div>
  )
}
