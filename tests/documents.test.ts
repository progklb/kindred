import { describe, expect, it } from 'vitest'
import { FORMAT_ID, parseFile, serialize } from '@shared/format'
import { addDocuments, addPerson, peopleWithDocuments, searchDocuments, unlinkedDocuments, createTree, documentsForPerson, emptyPersonDraft, removeDocument, removePerson, sortedDocuments, updateDocument } from '@shared/ops'
import type { DocumentItem } from '@shared/model'

const doc = (id: string, title: string, extra: Partial<DocumentItem> = {}): DocumentItem => ({
  id, file: `${id}.pdf`, mimeType: 'application/pdf', title, personIds: [], createdAt: '2026-12-22T00:00:00.000Z', ...extra
})

function setup() {
  const a = addPerson(createTree('t'), emptyPersonDraft({ givenNames: 'Geoffrey' }))
  const b = addPerson(a.tree, emptyPersonDraft({ givenNames: 'Maud' }))
  return { tree: b.tree, geoff: a.person, maud: b.person }
}

describe('documents', () => {
  it('attaches documents to a person and lists them by date', () => {
    const { tree, geoff } = setup()
    const t = addDocuments(tree, [doc('d1', 'Obituary', { date: '1990' }), doc('d2', 'Service record', { date: '1945' }), doc('d3', 'Article')], { personId: geoff.id })
    expect(documentsForPerson(t, geoff.id).map((d) => d.title)).toEqual(['Service record', 'Obituary', 'Article'])
    expect(sortedDocuments(t)).toHaveLength(3)
  })

  it('edits details, and blank fields are removed', () => {
    const { tree, geoff, maud } = setup()
    let t = addDocuments(tree, [doc('d1', 'x', { originalName: 'scan.pdf', sourceUrl: 'https://a.org' })], { personId: geoff.id })
    t = updateDocument(t, 'd1', { title: '  ', sourceUrl: ' ', description: 'Found online', date: '1943', personIds: [geoff.id, maud.id, maud.id] })
    expect(t.documents[0]).toMatchObject({ title: 'scan.pdf', description: 'Found online', date: '1943', personIds: [geoff.id, maud.id] })
    expect('sourceUrl' in t.documents[0]).toBe(false)
  })

  it('untags people who are deleted, and removes documents', () => {
    const { tree, geoff, maud } = setup()
    let t = addDocuments(tree, [doc('d1', 'x', { personIds: [maud.id] })], { personId: geoff.id })
    t = removePerson(t, geoff.id)
    expect(t.documents[0].personIds).toEqual([maud.id])
    expect(removeDocument(t, 'd1').documents).toEqual([])
  })
})

describe('documents in files', () => {
  it('round-trips documents', () => {
    const { tree, geoff } = setup()
    const t = addDocuments(tree, [doc('d1', 'Record', { size: 1234, sourceUrl: 'https://a.org/x', date: '1943', dateQualifier: 'about', originalName: 'r.pdf' })], { personId: geoff.id })
    const parsed = parseFile(serialize(t, '0.4.0', 't.media'))
    expect(parsed.warnings).toEqual([])
    expect(parsed.tree).toEqual(t)
    expect(parsed.mediaFolder).toBe('t.media')
  })

  it('upgrades version 4 files and skips unsafe documents', () => {
    const v4 = { format: FORMAT_ID, schemaVersion: 4, tree: { id: 't', people: [], relationships: [], media: [], collections: [], notes: [] } }
    expect(parseFile(JSON.stringify(v4)).tree.documents).toEqual([])
    const v5 = {
      format: FORMAT_ID, schemaVersion: 5,
      tree: { id: 't', people: [], relationships: [], documents: [
        { id: 'd1', file: 'd1.pdf', personIds: ['ghost'] },
        { id: 'd2', file: '../etc/passwd' },
        { id: 'd3', file: 'd1.pdf' }
      ] }
    }
    const { tree, warnings } = parseFile(JSON.stringify(v5))
    expect(tree.documents).toEqual([{ id: 'd1', file: 'd1.pdf', mimeType: 'application/octet-stream', title: 'd1.pdf', personIds: [], createdAt: expect.any(String) }])
    expect(warnings).toHaveLength(2)
  })
})

describe('the documents tab', () => {
  it('finds unlinked documents, people with documents, and searches', () => {
    const { tree, geoff, maud } = setup()
    const t = addDocuments(tree, [
      doc('d1', 'RAF service record', { personIds: [geoff.id], sourceUrl: 'https://archive.org/raf' }),
      doc('d2', 'Wedding notice', { personIds: [geoff.id, maud.id], description: 'Gazette, June 1946' }),
      doc('d3', 'Parish register')
    ])
    expect(unlinkedDocuments(t).map((d) => d.id)).toEqual(['d3'])
    expect(peopleWithDocuments(t).map((x) => [x.person.givenNames, x.count])).toEqual([['Geoffrey', 2], ['Maud', 1]])
    expect(searchDocuments(t, t.documents, 'gazette 1946').map((d) => d.id)).toEqual(['d2'])
    expect(searchDocuments(t, t.documents, 'maud').map((d) => d.id)).toEqual(['d2'])
    expect(searchDocuments(t, t.documents, 'archive').map((d) => d.id)).toEqual(['d1'])
    expect(searchDocuments(t, t.documents, '  ')).toHaveLength(3)
  })
})
