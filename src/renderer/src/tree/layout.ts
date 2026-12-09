/**
 * Computes positions for the "family view" around one focus person:
 *   ancestors above (parents, grandparents, …), the focus with siblings and
 *   partners in the middle, and descendants (with their partners) below.
 *
 * Pure function of the tree, so it can be unit tested and swapped for other
 * chart styles (fan chart, full pedigree) later without touching the UI.
 */
import type { FamilyTree, Id, Person } from '@shared/model'
import { childrenByOtherParent, parentsOf, partnersOf, siblingsOf } from '@shared/ops'

export const CARD_W = 184
export const CARD_H = 64
const H_GAP = 28
const V_GAP = 72
const ROW = CARD_H + V_GAP

export type NodeRole = 'focus' | 'ancestor' | 'sibling' | 'partner' | 'descendant'

export interface LayoutNode {
  key: string
  /** Undefined for "add parent" placeholders. */
  person?: Person
  role: NodeRole | 'placeholder'
  /** Top-left corner. */
  x: number
  y: number
}

export interface Line {
  x1: number
  y1: number
  x2: number
  y2: number
  kind: 'family' | 'partner'
}

export interface Layout {
  nodes: LayoutNode[]
  lines: Line[]
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
  /** Centre of the focus card, for scrolling it into view. */
  focusCenter: { x: number; y: number }
}

export interface LayoutOptions {
  ancestorDepth: number
  descendantDepth: number
}

export function layoutFamily(tree: FamilyTree, focusId: Id, opts: LayoutOptions = { ancestorDepth: 3, descendantDepth: 2 }): Layout {
  const nodes: LayoutNode[] = []
  const lines: Line[] = []
  const focus = tree.people.find((p) => p.id === focusId)
  if (!focus) return { nodes, lines, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 }, focusCenter: { x: 0, y: 0 } }

  const parents = (id: Id) => parentsOf(tree, id).slice(0, 2)
  // Stable keys (person id, plus a suffix if someone appears twice) let cards animate between layouts.
  const seen = new Map<string, number>()
  const key = (id: string) => {
    const n = seen.get(id) ?? 0
    seen.set(id, n + 1)
    return n ? `${id}#${n}` : id
  }

  // ----- ancestors -----
  const ancWidth = (id: Id, depth: number): number => {
    if (depth <= 0) return CARD_W
    const ps = parents(id)
    if (!ps.length) return CARD_W
    const total = ps.reduce((sum, p) => sum + ancWidth(p.id, depth - 1), 0) + H_GAP * (ps.length - 1)
    return Math.max(CARD_W, total)
  }

  /** Places the parents of a person (or group) whose connector meets at `childTopX`. */
  const placeParents = (ps: (Person | undefined)[], centerX: number, childY: number, childXs: number[], depth: number) => {
    const widths = ps.map((p) => (p ? ancWidth(p.id, depth - 1) : CARD_W))
    const total = widths.reduce((a, b) => a + b, 0) + H_GAP * (ps.length - 1)
    let left = centerX - total / 2
    const y = childY - ROW
    const parentXs: number[] = []
    ps.forEach((p, i) => {
      const cx = left + widths[i] / 2
      parentXs.push(cx)
      nodes.push({ key: p ? key(p.id) : `add-parent-${i}`, person: p, role: p ? 'ancestor' : 'placeholder', x: cx - CARD_W / 2, y })
      if (p && depth > 1) {
        const gp = parents(p.id)
        if (gp.length) placeParents(gp, cx, y, [cx], depth - 1)
      }
      left += widths[i] + H_GAP
    })
    // Connectors: parents down to a bar, bar down to each child.
    const realXs = parentXs.filter((_, i) => ps[i])
    if (!realXs.length) return
    const barY = y + CARD_H + V_GAP / 2
    const allXs = [...realXs, ...childXs]
    realXs.forEach((x) => lines.push({ x1: x, y1: y + CARD_H, x2: x, y2: barY, kind: 'family' }))
    lines.push({ x1: Math.min(...allXs), y1: barY, x2: Math.max(...allXs), y2: barY, kind: 'family' })
    childXs.forEach((x) => lines.push({ x1: x, y1: barY, x2: x, y2: childY, kind: 'family' }))
  }

  // ----- descendants -----
  const unitWidth = (id: Id) => {
    const n = partnersOf(tree, id).length
    return CARD_W * (1 + n) + H_GAP * n
  }
  const kids = (id: Id) => [...childrenByOtherParent(tree, id).values()].flat()
  const descWidth = (id: Id, depth: number): number => {
    const own = unitWidth(id)
    if (depth <= 0) return own
    const cs = kids(id)
    if (!cs.length) return own
    const total = cs.reduce((s, c) => s + descWidth(c.id, depth - 1), 0) + H_GAP * (cs.length - 1)
    return Math.max(own, total)
  }

  /** Places a person + partners at (left, y) and their descendants underneath. Returns the person's card centre x. */
  const placeUnit = (person: Person, centerX: number, y: number, depth: number, role: NodeRole): number => {
    const ps = partnersOf(tree, person.id)
    const uw = unitWidth(person.id)
    const left = centerX - uw / 2
    const personX = left
    nodes.push({ key: key(person.id), person, role, x: personX, y })
    const partnerXs = new Map<Id, number>()
    ps.forEach((p, i) => {
      const x = left + (i + 1) * (CARD_W + H_GAP)
      partnerXs.set(p.id, x)
      nodes.push({ key: key(p.id), person: p, role: role === 'focus' ? 'partner' : role, x, y })
    })
    if (ps.length) {
      const lastX = left + ps.length * (CARD_W + H_GAP)
      lines.push({ x1: personX + CARD_W, y1: y + CARD_H / 2, x2: lastX, y2: y + CARD_H / 2, kind: 'partner' })
    }
    if (depth <= 0) return personX + CARD_W / 2

    const groups = childrenByOtherParent(tree, person.id)
    const allKids = [...groups.values()].flat()
    if (!allKids.length) return personX + CARD_W / 2
    const widths = allKids.map((c) => descWidth(c.id, depth - 1))
    const total = widths.reduce((a, b) => a + b, 0) + H_GAP * (allKids.length - 1)
    let cursor = centerX - total / 2
    const childY = y + ROW
    const childCenter = new Map<Id, number>()
    allKids.forEach((c, i) => {
      childCenter.set(c.id, placeUnit(c, cursor + widths[i] / 2, childY, depth - 1, 'descendant'))
      cursor += widths[i] + H_GAP
    })
    let g = 0
    for (const [otherId, group] of groups) {
      const otherX = otherId ? partnerXs.get(otherId) : undefined
      // Drop from the gap between the couple, or from the single parent's card.
      const dropX = otherX !== undefined ? otherX - H_GAP / 2 : personX + CARD_W / 2
      const dropY = otherX !== undefined ? y + CARD_H / 2 : y + CARD_H
      const busY = y + CARD_H + V_GAP / 2 + g * 6
      const xs = group.map((c) => childCenter.get(c.id)!)
      lines.push({ x1: dropX, y1: dropY, x2: dropX, y2: busY, kind: 'family' })
      lines.push({ x1: Math.min(dropX, ...xs), y1: busY, x2: Math.max(dropX, ...xs), y2: busY, kind: 'family' })
      xs.forEach((x) => lines.push({ x1: x, y1: busY, x2: x, y2: childY, kind: 'family' }))
      g++
    }
    return personX + CARD_W / 2
  }

  // ----- focus row -----
  const sibs = siblingsOf(tree, focus.id)
  const focusCenterX = placeUnit(focus, descWidthCenter(), 0, opts.descendantDepth, 'focus')
  function descWidthCenter() {
    // Centre the focus unit at x so the focus card itself sits at 0.
    return unitWidth(focus!.id) / 2 - CARD_W / 2
  }
  const sibXs: number[] = []
  sibs.forEach((s, i) => {
    const x = focusCenterX - (sibs.length - i) * (CARD_W + H_GAP)
    // Leave room for descendants that spread left of the focus.
    nodes.push({ key: key(s.id), person: s, role: 'sibling', x: x - CARD_W / 2, y: 0 })
    sibXs.push(x)
  })

  const ps: (Person | undefined)[] = parents(focus.id)
  while (ps.length < 2) ps.push(undefined)
  if (opts.ancestorDepth > 0) {
    const childXs = [...sibXs, focusCenterX]
    const groupCenter = (Math.min(...childXs) + Math.max(...childXs)) / 2
    placeParents(ps, groupCenter, 0, childXs, opts.ancestorDepth)
  }

  // ----- bounds -----
  const xs = nodes.map((n) => n.x)
  const ys = nodes.map((n) => n.y)
  const bounds = {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs) + CARD_W,
    maxY: Math.max(...ys) + CARD_H
  }
  return { nodes, lines, bounds, focusCenter: { x: focusCenterX, y: CARD_H / 2 } }
}
