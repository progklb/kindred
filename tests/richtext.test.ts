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

  it('turns --- lines into dividers', () => {
    expect(parseRichText('One\n\n---\n\nTwo').map((b) => b.type)).toEqual(['paragraph', 'rule', 'paragraph'])
    expect(parseRichText('One\n---\nTwo').map((b) => b.type)).toEqual(['paragraph', 'rule', 'paragraph'])
    expect(parseRichText('***\n\n- - -\n\n___\n\n———').every((b) => b.type === 'rule')).toBe(true)
    expect(parseRichText('-- not a rule').map((b) => b.type)).toEqual(['paragraph'])
    expect(parseRichText('- item\n---').map((b) => b.type)).toEqual(['list', 'rule'])
  })

  it('keeps a short line just before a divider as text, and finds headings after it', () => {
    const blocks = parseRichText('Intro text here.\n\nThe end of part one\n\n---\n\nWar years\n\nHe flew.')
    expect(blocks.map((b) => b.type)).toEqual(['paragraph', 'paragraph', 'rule', 'heading', 'paragraph'])
  })
})
