import { describe, expect, it } from 'vitest'
import { parseInline, parseRichText, shortUrl } from '@shared/richtext'

const story = `Flight Lieutenant Geoffrey Baynham was a pilot. https://www.bbm.org.uk/airmen/Baynham.htm

Early Life & Military Career

• Background. Born in Kent.
• Battle of Britain. One of "The Few". [1] (https://example.org/a)

Later Life

He settled in Cape Town.`

describe('rich text notes', () => {
  it('finds paragraphs, headings, lists and links', () => {
    const blocks = parseRichText(story)
    expect(blocks.map((b) => b.type)).toEqual(['paragraph', 'heading', 'list', 'heading', 'paragraph'])
    const first = blocks[0] as any
    expect(first.lines[0].at(-1)).toEqual({ type: 'link', text: 'bbm.org.uk', url: 'https://www.bbm.org.uk/airmen/Baynham.htm' })
    const list = blocks[2] as any
    expect(list.items).toHaveLength(2)
    expect(list.items[1].at(-2)).toEqual({ type: 'link', text: 'example.org', url: 'https://example.org/a' })
  })

  it('leaves short notes alone', () => {
    expect(parseRichText('Worked as a miner').map((b) => b.type)).toEqual(['paragraph'])
    expect(parseRichText('Miner\n\nLived in Wales').map((b) => b.type)).toEqual(['paragraph', 'paragraph'])
  })

  it('understands markdown headings, bold and links', () => {
    expect(parseRichText('## War years\nFlew Spitfires').map((b) => b.type)).toEqual(['heading', 'paragraph'])
    expect(parseInline('A **DFC** from [the Gazette](https://thegazette.co.uk/x).')).toEqual([
      { type: 'text', text: 'A ' }, { type: 'bold', text: 'DFC' }, { type: 'text', text: ' from ' },
      { type: 'link', text: 'the Gazette', url: 'https://thegazette.co.uk/x' }, { type: 'text', text: '.' }
    ])
  })

  it('does not swallow trailing punctuation into links', () => {
    expect(parseInline('See https://a.org/b.').at(-1)).toEqual({ type: 'text', text: '.' })
    expect(shortUrl('not a url')).toBe('not a url')
  })
})
