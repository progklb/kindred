/**
 * Turns a person's free-text notes (often a pasted biography) into simple
 * blocks for display: paragraphs, headings and bullet lists, with links found
 * inline. Nothing here changes what is saved; it only affects how notes look.
 *
 * Understood:
 * - Blank lines separate paragraphs.
 * - `# Heading` / `## Heading`, or a short line on its own with no closing
 *   punctuation in a longer story (as in "Early Life & Military Career").
 * - Lines starting with `•`, `-`, `*` or `–` are bullet points.
 * - A line of three or more `-`, `*`, `_` or `—` (e.g. `---`) is a divider.
 * - `**bold**`, `[text](https://…)` and bare `https://…` links.
 */

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'link'; text: string; url: string }

export type Block =
  | { type: 'heading'; content: Inline[] }
  | { type: 'paragraph'; lines: Inline[][] }
  | { type: 'list'; items: Inline[][] }
  | { type: 'rule' }

const BULLET = /^\s*(?:[•*–-])\s+/
const HEADING_MARK = /^\s*#{1,3}\s+/
const RULE = /^\s*(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,}|(?:[—–]\s*){2,})$/

export function parseRichText(text: string): Block[] {
  const paragraphs = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim()))
    .filter((p) => p.length)
  const long = paragraphs.length >= 3
  const blocks: Block[] = []
  paragraphs.forEach((lines, i) => {
    let para: string[] = []
    let list: string[] = []
    const flushPara = () => { if (para.length) blocks.push({ type: 'paragraph', lines: para.map(parseInline) }); para = [] }
    const flushList = () => { if (list.length) blocks.push({ type: 'list', items: list.map(parseInline) }); list = [] }
    for (const line of lines) {
      if (RULE.test(line)) {
        flushPara(); flushList()
        blocks.push({ type: 'rule' })
      } else if (HEADING_MARK.test(line)) {
        flushPara(); flushList()
        blocks.push({ type: 'heading', content: parseInline(line.replace(HEADING_MARK, '').trim()) })
      } else if (BULLET.test(line)) {
        flushPara()
        list.push(line.replace(BULLET, '').trim())
      } else if (list.length && /^\s+/.test(line)) {
        list[list.length - 1] += ' ' + line.trim()
      } else {
        flushList()
        para.push(line.trim())
      }
    }
    // A short line standing alone in a longer story reads as a heading (unless a divider follows it).
    if (long && i < paragraphs.length - 1 && !paragraphs[i + 1].every((l) => RULE.test(l)) && !list.length && para.length === 1 && looksLikeHeading(para[0])) {
      blocks.push({ type: 'heading', content: parseInline(para[0]) })
      para = []
    }
    flushPara(); flushList()
  })
  return blocks
}

function looksLikeHeading(line: string): boolean {
  return line.length <= 60 && !/[.,;:!?)\]"”]$/.test(line) && !/https?:\/\//.test(line) && /^[\p{Lu}\d]/u.test(line)
}

const INLINE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"”])/g

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push({ type: 'text', text: text.slice(last, m.index) })
    if (m[1]) out.push({ type: 'link', text: m[1], url: m[2] })
    else if (m[3]) out.push({ type: 'bold', text: m[3] })
    else out.push({ type: 'link', text: shortUrl(m[4]), url: m[4] })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) })
  return out
}

/** "https://www.bbm.org.uk/airmen/Baynham.htm" → "bbm.org.uk" */
export function shortUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Roughly how long the notes take to read, for the "Read full story" button. */
export function readingMinutes(text: string): number {
  return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 220))
}
