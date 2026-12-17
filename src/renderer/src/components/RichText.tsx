import { Fragment, useMemo } from 'react'
import { parseRichText, type Inline } from '@shared/richtext'

function Spans({ parts }: { parts: Inline[] }) {
  return <>{parts.map((p, i) =>
    p.type === 'link' ? <a key={i} href={p.url} target="_blank" rel="noreferrer" title={p.url} className="story-link">{p.text}</a>
      : p.type === 'bold' ? <strong key={i}>{p.text}</strong>
        : <Fragment key={i}>{p.text}</Fragment>)}</>
}

/** A person's notes shown as paragraphs, headings and lists. Links open in the browser. */
export function RichText({ text, className = '' }: { text: string; className?: string }) {
  const blocks = useMemo(() => parseRichText(text), [text])
  return (
    <div className={`rich-text ${className}`}>
      {blocks.map((b, i) =>
        b.type === 'rule' ? <hr key={i} />
          : b.type === 'heading' ? <h4 key={i}><Spans parts={b.content} /></h4>
          : b.type === 'list' ? <ul key={i}>{b.items.map((item, j) => <li key={j}><Spans parts={item} /></li>)}</ul>
            : <p key={i}>{b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}<Spans parts={l} /></Fragment>)}</p>)}
    </div>
  )
}
