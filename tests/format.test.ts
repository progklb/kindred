import { describe, expect, it } from 'vitest'
import { FORMAT_ID, FormatError, SCHEMA_VERSION, parseFile, serialize } from '@shared/format'
import { addPerson, addRelative, createTree, emptyPersonDraft } from '@shared/ops'
import { isValidPartialDate, parseDateInput, formatEventDate } from '@shared/dates'

describe('file format', () => {
  it('round-trips a tree exactly', () => {
    const a = addPerson(createTree('Round trip'), emptyPersonDraft({ givenNames: 'Kev', birth: { date: '1980-05', place: 'Leeds' } }))
    const b = addRelative(a.tree, a.person.id, 'parent', emptyPersonDraft({ givenNames: 'Mum', isLiving: false }))
    const text = serialize(b.tree, '0.1.0')
    const parsed = parseFile(text)
    expect(parsed.warnings).toEqual([])
    expect(parsed.tree).toEqual(b.tree)
    const json = JSON.parse(text)
    expect(json.format).toBe(FORMAT_ID)
    expect(json.schemaVersion).toBe(SCHEMA_VERSION)
    expect(json.about).toMatch(/parent-child/)
  })

  it('rejects files that are not Kindred trees', () => {
    expect(() => parseFile('not json')).toThrow(FormatError)
    expect(() => parseFile('{"hello":1}')).toThrow(/doesn't look like/)
    expect(() => parseFile(JSON.stringify({ format: FORMAT_ID, schemaVersion: 99, tree: {} }))).toThrow(/newer version/)
  })

  it('repairs small problems and reports them', () => {
    const file = {
      format: FORMAT_ID,
      schemaVersion: 1,
      tree: {
        id: 't1',
        people: [{ id: 'p1', givenNames: 'A', sex: 'robot', birth: { date: '31/02/1900' } }],
        relationships: [{ id: 'r1', type: 'parent-child', parentId: 'p1', childId: 'ghost' }]
      }
    }
    const { tree, warnings } = parseFile(JSON.stringify(file))
    expect(tree.people[0].sex).toBe('unknown')
    expect(tree.people[0].birth).toBeUndefined()
    expect(tree.relationships).toEqual([])
    expect(tree.homePersonId).toBe('p1')
    expect(warnings).toHaveLength(2)
  })

  it('rejects duplicate person ids', () => {
    const file = { format: FORMAT_ID, schemaVersion: 1, tree: { id: 't', people: [{ id: 'a' }, { id: 'a' }], relationships: [] } }
    expect(() => parseFile(JSON.stringify(file))).toThrow(/share the id/)
  })
})

describe('dates', () => {
  it('validates partial dates', () => {
    expect(isValidPartialDate('1950')).toBe(true)
    expect(isValidPartialDate('1950-02-29')).toBe(false)
    expect(isValidPartialDate('1952-02-29')).toBe(true)
    expect(isValidPartialDate('1950-13')).toBe(false)
  })

  it('understands what people type', () => {
    expect(parseDateInput('1950')).toBe('1950')
    expect(parseDateInput('12/3/1950')).toBe('1950-03-12')
    expect(parseDateInput('3/1950')).toBe('1950-03')
    expect(parseDateInput('12 March 1950')).toBe('1950-03-12')
    expect(parseDateInput('Mar 1950')).toBe('1950-03')
    expect(parseDateInput('soon')).toBeUndefined()
  })

  it('formats dates with qualifiers', () => {
    expect(formatEventDate({ date: '1950-03-12' })).toBe('12 Mar 1950')
    expect(formatEventDate({ date: '1950', dateQualifier: 'about' })).toBe('c. 1950')
  })
})

describe('dates with qualifiers', async () => {
  const { parseDateWithQualifier } = await import('@shared/dates')
  it('reads leading qualifier words', () => {
    expect(parseDateWithQualifier('about 1925')).toEqual({ date: '1925', qualifier: 'about' })
    expect(parseDateWithQualifier('c. 1925')).toEqual({ date: '1925', qualifier: 'about' })
    expect(parseDateWithQualifier('bef. Mar 1900')).toEqual({ date: '1900-03', qualifier: 'before' })
    expect(parseDateWithQualifier('1900')).toEqual({ date: '1900', qualifier: undefined })
  })
})

describe('documented example file', () => {
  it('imports cleanly', async () => {
    const { readFileSync } = await import('node:fs')
    const text = readFileSync(new URL('../docs/example.kindred.json', import.meta.url), 'utf8')
    const { tree, warnings } = parseFile(text)
    expect(warnings).toEqual([])
    expect(tree.people).toHaveLength(5)
    expect(tree.relationships).toHaveLength(5)
  })
})
