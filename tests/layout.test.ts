import { describe, expect, it } from 'vitest'
import { addPerson, addRelative, createTree, emptyPersonDraft } from '@shared/ops'
import { CARD_W, layoutFamily } from '../src/renderer/src/tree/layout'

const d = (n: string) => emptyPersonDraft({ givenNames: n })

function overlaps(nodes: { x: number; y: number }[]) {
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++)
      if (nodes[i].y === nodes[j].y && Math.abs(nodes[i].x - nodes[j].x) < CARD_W) return true
  return false
}

describe('family layout', () => {
  it('shows two add-parent placeholders for a lone person', () => {
    const { tree, person } = addPerson(createTree('t'), d('Me'))
    const l = layoutFamily(tree, person.id)
    expect(l.nodes.filter((n) => n.role === 'placeholder')).toHaveLength(2)
    expect(l.nodes.find((n) => n.role === 'focus')?.x).toBe(-CARD_W / 2)
    expect(l.focusCenter.x).toBe(0)
  })

  it('lays out a three-generation family without overlapping cards', () => {
    let { tree, person: me } = addPerson(createTree('t'), d('Me'))
    const mum = addRelative(tree, me.id, 'parent', d('Mum')); tree = mum.tree
    const dad = addRelative(tree, me.id, 'parent', d('Dad')); tree = dad.tree
    tree = addRelative(tree, mum.person.id, 'parent', d('Gran')).tree
    tree = addRelative(tree, mum.person.id, 'parent', d('Grandad')).tree
    tree = addRelative(tree, dad.person.id, 'parent', d('Nan')).tree
    tree = addRelative(tree, me.id, 'sibling', d('Sis')).tree
    tree = addRelative(tree, me.id, 'sibling', d('Bro')).tree
    const partner = addRelative(tree, me.id, 'partner', d('Partner')); tree = partner.tree
    tree = addRelative(tree, me.id, 'child', d('Kid1'), { otherParentId: partner.person.id }).tree
    const k2 = addRelative(tree, me.id, 'child', d('Kid2')); tree = k2.tree
    tree = addRelative(tree, k2.person.id, 'partner', d('InLaw')).tree
    tree = addRelative(tree, k2.person.id, 'child', d('Grandkid')).tree

    const l = layoutFamily(tree, me.id)
    expect(l.nodes.filter((n) => n.person)).toHaveLength(tree.people.length)
    expect(overlaps(l.nodes)).toBe(false)
    expect(l.nodes.filter((n) => n.role === 'placeholder')).toHaveLength(0)
  })
})
