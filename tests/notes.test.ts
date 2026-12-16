import { describe, expect, it } from 'vitest'
import { FORMAT_ID, parseFile, serialize } from '@shared/format'
import { addNote, addPerson, createTree, emptyPersonDraft, notesForPerson, openNotes, removeNote, removePerson, sortedNotes, updateNote } from '@shared/ops'

function setup() {
  const { tree, person } = addPerson(createTree('t'), emptyPersonDraft({ givenNames: 'Ann' }))
  return { tree, ann: person }
}

describe('notes and to-dos', () => {
  it('adds pinned and general notes', () => {
    const { tree, ann } = setup()
    const a = addNote(tree, '  Find her wedding photos ', { personId: ann.id })
    const b = addNote(a.tree, 'Ask Mum about the Whitakers', { color: 'pink' })
    expect(a.note).toMatchObject({ text: 'Find her wedding photos', personId: ann.id, done: false, color: 'yellow' })
    expect('personId' in b.note).toBe(false)
    expect(notesForPerson(b.tree, ann.id)).toHaveLength(1)
    expect(openNotes(b.tree)).toHaveLength(2)
  })

  it('ticks notes off and back on', () => {
    const { tree } = setup()
    const { tree: t1, note } = addNote(tree, 'x')
    const done = updateNote(t1, note.id, { done: true })
    expect(done.notes[0].done).toBe(true)
    expect(done.notes[0].doneAt).toBeTruthy()
    expect(openNotes(done)).toHaveLength(0)
    const undone = updateNote(done, note.id, { done: false })
    expect('doneAt' in undone.notes[0]).toBe(false)
  })

  it('moves a note between a person and general', () => {
    const { tree, ann } = setup()
    const { tree: t1, note } = addNote(tree, 'x')
    const pinned = updateNote(t1, note.id, { personId: ann.id })
    expect(pinned.notes[0].personId).toBe(ann.id)
    expect('personId' in updateNote(pinned, note.id, { personId: null }).notes[0]).toBe(false)
  })

  it('keeps notes as general when their person is deleted', () => {
    const { tree, ann } = setup()
    const { tree: t1 } = addNote(tree, 'x', { personId: ann.id })
    const t2 = removePerson(t1, ann.id)
    expect(t2.notes).toHaveLength(1)
    expect(t2.notes[0].personId).toBeUndefined()
  })

  it('lists open notes before done ones, and deletes', () => {
    const { tree } = setup()
    let t = addNote(tree, 'first').tree
    const second = addNote(t, 'second')
    t = updateNote(second.tree, t.notes[0].id, { done: true })
    expect(sortedNotes(t).map((n) => n.text)).toEqual(['second', 'first'])
    expect(removeNote(t, second.note.id).notes).toHaveLength(1)
  })
})

describe('notes in files', () => {
  it('round-trips notes', () => {
    const { tree, ann } = setup()
    const added = addNote(tree, 'x', { personId: ann.id, color: 'green' })
    const t = updateNote(added.tree, added.note.id, { done: true })
    const parsed = parseFile(serialize(t, '0.2.0'))
    expect(parsed.warnings).toEqual([])
    expect(parsed.tree).toEqual(t)
  })

  it('upgrades version 3 files and drops bad notes', () => {
    const v3 = { format: FORMAT_ID, schemaVersion: 3, tree: { id: 't', people: [], relationships: [], media: [], collections: [] } }
    expect(parseFile(JSON.stringify(v3)).tree.notes).toEqual([])
    const v4 = {
      format: FORMAT_ID, schemaVersion: 4,
      tree: { id: 't', people: [], relationships: [], notes: [{ id: 'n1', text: 'ok', personId: 'ghost', color: 'purple' }, { id: 'n2' }] }
    }
    const { tree, warnings } = parseFile(JSON.stringify(v4))
    expect(tree.notes).toEqual([{ id: 'n1', text: 'ok', done: false, color: 'yellow', createdAt: expect.any(String) }])
    expect(warnings).toHaveLength(1)
  })
})
