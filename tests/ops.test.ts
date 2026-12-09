import { describe, expect, it } from 'vitest'
import {
  addPerson, addRelative, childrenOf, createTree, emptyPersonDraft, linkParentChild,
  parentsOf, partnersOf, removePerson, searchPeople, siblingsOf, wouldCreateCycle, lifespan
} from '@shared/ops'

const draft = (givenNames: string, surname = 'Smith') => emptyPersonDraft({ givenNames, surname })

function family() {
  let tree = createTree('Test')
  const me = addPerson(tree, draft('Kev'))
  tree = me.tree
  const mum = addRelative(tree, me.person.id, 'parent', draft('Ann', 'Jones'))
  const dad = addRelative(mum.tree, me.person.id, 'parent', draft('Bob'))
  const sis = addRelative(dad.tree, me.person.id, 'sibling', draft('Sue'))
  return { tree: sis.tree, me: me.person, mum: mum.person, dad: dad.person, sis: sis.person }
}

describe('tree operations', () => {
  it('first person becomes the home person', () => {
    const { tree, me } = family()
    expect(tree.homePersonId).toBe(me.id)
  })

  it('adding a second parent partners them with the first', () => {
    const { tree, mum, dad, me } = family()
    expect(parentsOf(tree, me.id).map((p) => p.id).sort()).toEqual([mum.id, dad.id].sort())
    expect(partnersOf(tree, mum.id).map((p) => p.id)).toEqual([dad.id])
  })

  it('siblings share both parents', () => {
    const { tree, me, sis, mum } = family()
    expect(siblingsOf(tree, me.id).map((p) => p.id)).toEqual([sis.id])
    expect(childrenOf(tree, mum.id)).toHaveLength(2)
  })

  it('cannot add a sibling without a parent', () => {
    const t = addPerson(createTree('x'), draft('Solo'))
    expect(() => addRelative(t.tree, t.person.id, 'sibling', draft('Nope'))).toThrow()
  })

  it('refuses to create ancestry loops', () => {
    const { tree, me, mum } = family()
    expect(wouldCreateCycle(tree, me.id, mum.id)).toBe(true)
    expect(() => linkParentChild(tree, me.id, mum.id)).toThrow()
  })

  it('removing a person removes their relationships and moves home', () => {
    const { tree, me } = family()
    const next = removePerson(tree, me.id)
    expect(next.people).toHaveLength(3)
    expect(next.relationships.every((r) => (r.type === 'parent-child' ? r.childId !== me.id : true))).toBe(true)
    expect(next.homePersonId).not.toBe(me.id)
  })

  it('does not mutate the original tree', () => {
    const { tree, me } = family()
    const before = JSON.stringify(tree)
    removePerson(tree, me.id)
    expect(JSON.stringify(tree)).toBe(before)
  })

  it('searches names and maiden names', () => {
    const { tree } = family()
    expect(searchPeople(tree, 'jones').map((p) => p.givenNames)).toEqual(['Ann'])
    expect(searchPeople(tree, '')).toHaveLength(4)
  })

  it('formats lifespans', () => {
    const p = { ...draft('A'), id: 'x', createdAt: '', updatedAt: '' }
    expect(lifespan({ ...p, birth: { date: '1950-01-02' } })).toBe('b. 1950')
    expect(lifespan({ ...p, isLiving: false, birth: { date: '1900' }, death: { date: '1970', dateQualifier: 'about' } })).toBe('1900 – c.1970')
    expect(lifespan({ ...p, isLiving: false })).toBe('Deceased')
  })
})
