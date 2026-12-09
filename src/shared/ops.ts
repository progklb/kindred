/**
 * Pure functions for reading and changing a FamilyTree.
 *
 * Every "change" function returns a new tree and never mutates its input, so the
 * UI can keep undo history and React can detect changes cheaply. Put new tree
 * logic here (not in components) so it stays testable.
 */
import { newId, nowIso } from './ids'
import { yearOf } from './dates'
import type {
  FamilyTree,
  Id,
  MediaItem,
  ParentChildRelationship,
  ParentKind,
  Partnership,
  PartnershipKind,
  Person
} from './model'

// ---------- creating ----------

export function createTree(name: string, description?: string): FamilyTree {
  const now = nowIso()
  return { id: newId('tree'), name: name.trim() || 'My family', description, people: [], relationships: [], media: [], createdAt: now, updatedAt: now }
}

/** The fields a person edits in the form (everything except ids, timestamps and the portrait). */
export type PersonDraft = Omit<Person, 'id' | 'createdAt' | 'updatedAt' | 'portraitMediaId'>

export function emptyPersonDraft(overrides: Partial<PersonDraft> = {}): PersonDraft {
  return { givenNames: '', surname: '', sex: 'unknown', isLiving: true, ...overrides }
}

function touch(tree: FamilyTree, patch: Partial<FamilyTree>): FamilyTree {
  return { ...tree, ...patch, updatedAt: nowIso() }
}

// ---------- people ----------

export function addPerson(tree: FamilyTree, draft: PersonDraft): { tree: FamilyTree; person: Person } {
  const now = nowIso()
  const person: Person = { ...draft, id: newId('per'), createdAt: now, updatedAt: now }
  const next = touch(tree, {
    people: [...tree.people, person],
    homePersonId: tree.homePersonId ?? person.id
  })
  return { tree: next, person }
}

export function updatePerson(tree: FamilyTree, id: Id, draft: PersonDraft): FamilyTree {
  return touch(tree, {
    // The draft replaces all editable fields, so clearing a field in the form removes it.
    people: tree.people.map((p) => {
      if (p.id !== id) return p
      const next: Person = { ...draft, id, createdAt: p.createdAt, updatedAt: nowIso() }
      if (p.portraitMediaId) next.portraitMediaId = p.portraitMediaId
      return next
    })
  })
}

/** Removes a person and every relationship that mentions them. */
export function removePerson(tree: FamilyTree, id: Id): FamilyTree {
  const remaining = tree.people.filter((p) => p.id !== id)
  return touch(tree, {
    people: remaining,
    relationships: tree.relationships.filter((r) =>
      r.type === 'parent-child' ? r.parentId !== id && r.childId !== id : !r.partnerIds.includes(id)
    ),
    homePersonId: tree.homePersonId === id ? remaining[0]?.id : tree.homePersonId,
    // Photos are kept (they may show other people too) but no longer tag this person.
    media: tree.media.map((m) => (m.personIds.includes(id) ? { ...m, personIds: m.personIds.filter((x) => x !== id) } : m))
  })
}

export function setHomePerson(tree: FamilyTree, id: Id): FamilyTree {
  return touch(tree, { homePersonId: id })
}

// ---------- relationships ----------

/** Would linking parent→child create a loop (someone being their own ancestor)? */
export function wouldCreateCycle(tree: FamilyTree, parentId: Id, childId: Id): boolean {
  if (parentId === childId) return true
  // Walk up from the parent; if we meet the child, the child is already an ancestor.
  const seen = new Set<Id>()
  const stack = [parentId]
  while (stack.length) {
    const id = stack.pop()!
    if (id === childId) return true
    if (seen.has(id)) continue
    seen.add(id)
    stack.push(...parentsOf(tree, id).map((p) => p.id))
  }
  return false
}

export function linkParentChild(tree: FamilyTree, parentId: Id, childId: Id, kind: ParentKind = 'biological'): FamilyTree {
  const exists = tree.relationships.some((r) => r.type === 'parent-child' && r.parentId === parentId && r.childId === childId)
  if (exists) return tree
  if (wouldCreateCycle(tree, parentId, childId)) throw new Error('That link would make someone their own ancestor.')
  const rel: ParentChildRelationship = { id: newId('rel'), type: 'parent-child', parentId, childId, kind }
  return touch(tree, { relationships: [...tree.relationships, rel] })
}

export function findPartnership(tree: FamilyTree, a: Id, b: Id): Partnership | undefined {
  return tree.relationships.find(
    (r): r is Partnership => r.type === 'partnership' && r.partnerIds.includes(a) && r.partnerIds.includes(b)
  )
}

export function linkPartners(tree: FamilyTree, a: Id, b: Id, kind: PartnershipKind = 'unknown'): FamilyTree {
  if (a === b) throw new Error('Someone cannot be their own partner.')
  if (findPartnership(tree, a, b)) return tree
  const rel: Partnership = { id: newId('rel'), type: 'partnership', partnerIds: [a, b], kind }
  return touch(tree, { relationships: [...tree.relationships, rel] })
}

export function updatePartnership(tree: FamilyTree, id: Id, patch: Partial<Omit<Partnership, 'id' | 'type' | 'partnerIds'>>): FamilyTree {
  return touch(tree, {
    relationships: tree.relationships.map((r) => (r.id === id && r.type === 'partnership' ? { ...r, ...patch } : r))
  })
}

export function removeRelationship(tree: FamilyTree, id: Id): FamilyTree {
  return touch(tree, { relationships: tree.relationships.filter((r) => r.id !== id) })
}

/**
 * Adds a new person as a relative of an existing one in a single step.
 * When adding a child, `otherParentId` makes them the child of a couple.
 */
export type RelativeRole = 'parent' | 'child' | 'partner' | 'sibling'

export function addRelative(
  tree: FamilyTree,
  anchorId: Id,
  role: RelativeRole,
  draft: PersonDraft,
  opts: { otherParentId?: Id } = {}
): { tree: FamilyTree; person: Person } {
  let { tree: next, person } = addPerson(tree, draft)
  switch (role) {
    case 'parent': {
      const existing = parentsOf(next, anchorId)
      next = linkParentChild(next, person.id, anchorId)
      // A second parent is assumed to be the first parent's partner.
      if (existing.length === 1) next = linkPartners(next, existing[0].id, person.id)
      break
    }
    case 'child':
      next = linkParentChild(next, anchorId, person.id)
      if (opts.otherParentId) next = linkParentChild(next, opts.otherParentId, person.id)
      break
    case 'partner':
      next = linkPartners(next, anchorId, person.id)
      break
    case 'sibling': {
      const parents = parentsOf(next, anchorId)
      if (parents.length === 0) throw new Error('Add a parent first, so the sibling has someone to share.')
      for (const p of parents) next = linkParentChild(next, p.id, person.id)
      break
    }
  }
  return { tree: next, person }
}

// ---------- photos ----------

/** Adds newly stored photos, tagged with `personId`. The first becomes their portrait if they have none. */
export function addMedia(tree: FamilyTree, items: MediaItem[], personId?: Id): FamilyTree {
  if (!items.length) return tree
  const tagged = items.map((m) => ({ ...m, personIds: personId && !m.personIds.includes(personId) ? [...m.personIds, personId] : m.personIds }))
  let people = tree.people
  if (personId) {
    people = people.map((p) => (p.id === personId && !p.portraitMediaId ? { ...p, portraitMediaId: tagged[0].id, updatedAt: nowIso() } : p))
  }
  return touch(tree, { media: [...tree.media, ...tagged], people })
}

export type MediaPatch = Partial<Pick<MediaItem, 'description' | 'date' | 'dateQualifier' | 'personIds'>>

export function updateMedia(tree: FamilyTree, id: Id, patch: MediaPatch): FamilyTree {
  const media = tree.media.map((m) => {
    if (m.id !== id) return m
    const next: MediaItem = { ...m, ...patch }
    // Drop empty optional fields so files stay tidy.
    for (const k of ['description', 'date', 'dateQualifier'] as const) if (!next[k]) delete next[k]
    return next
  })
  // Someone untagged from a photo can't keep it as their portrait.
  const tagged = new Set(media.find((m) => m.id === id)?.personIds ?? [])
  const people = tree.people.map((p) => (p.portraitMediaId === id && !tagged.has(p.id) ? { ...p, portraitMediaId: undefined } : p))
  return touch(tree, { media, people })
}

/** Removes a photo from the tree (its file is cleaned up the next time the tree is opened). */
export function removeMedia(tree: FamilyTree, id: Id): FamilyTree {
  return touch(tree, {
    media: tree.media.filter((m) => m.id !== id),
    people: tree.people.map((p) => (p.portraitMediaId === id ? { ...p, portraitMediaId: undefined } : p))
  })
}

export function setPortrait(tree: FamilyTree, personId: Id, mediaId: Id | undefined): FamilyTree {
  return touch(tree, {
    people: tree.people.map((p) => (p.id === personId ? { ...p, portraitMediaId: mediaId, updatedAt: nowIso() } : p)),
    // Using a photo as someone's portrait also tags them in it.
    media: mediaId
      ? tree.media.map((m) => (m.id === mediaId && !m.personIds.includes(personId) ? { ...m, personIds: [...m.personIds, personId] } : m))
      : tree.media
  })
}

export function mediaForPerson(tree: FamilyTree, personId: Id): MediaItem[] {
  return tree.media
    .filter((m) => m.personIds.includes(personId))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.createdAt.localeCompare(b.createdAt))
}

export function portraitOf(tree: FamilyTree, person: Person): MediaItem | undefined {
  return person.portraitMediaId ? tree.media.find((m) => m.id === person.portraitMediaId) : undefined
}

// ---------- queries ----------

export function personById(tree: FamilyTree, id: Id | undefined): Person | undefined {
  return id ? tree.people.find((p) => p.id === id) : undefined
}

function byIds(tree: FamilyTree, ids: Id[]): Person[] {
  const map = new Map(tree.people.map((p) => [p.id, p]))
  return [...new Set(ids)].map((id) => map.get(id)).filter((p): p is Person => !!p)
}

export function parentsOf(tree: FamilyTree, id: Id): Person[] {
  return byIds(tree, tree.relationships.flatMap((r) => (r.type === 'parent-child' && r.childId === id ? [r.parentId] : [])))
}

export function childrenOf(tree: FamilyTree, id: Id): Person[] {
  const kids = byIds(tree, tree.relationships.flatMap((r) => (r.type === 'parent-child' && r.parentId === id ? [r.childId] : [])))
  return kids.sort(byBirth)
}

export function partnersOf(tree: FamilyTree, id: Id): Person[] {
  return byIds(tree, tree.relationships.flatMap((r) => (r.type === 'partnership' && r.partnerIds.includes(id) ? r.partnerIds.filter((x) => x !== id) : [])))
}

/** People who share at least one parent with this person. */
export function siblingsOf(tree: FamilyTree, id: Id): Person[] {
  const ids = parentsOf(tree, id).flatMap((p) => childrenOf(tree, p.id).map((c) => c.id))
  return byIds(tree, ids.filter((x) => x !== id)).sort(byBirth)
}

/** Children of `id` grouped by their other parent (undefined = unknown other parent). */
export function childrenByOtherParent(tree: FamilyTree, id: Id): Map<Id | undefined, Person[]> {
  const groups = new Map<Id | undefined, Person[]>()
  for (const child of childrenOf(tree, id)) {
    const other = parentsOf(tree, child.id).find((p) => p.id !== id)?.id
    groups.set(other, [...(groups.get(other) ?? []), child])
  }
  return groups
}

function byBirth(a: Person, b: Person): number {
  return (a.birth?.date ?? '9999').localeCompare(b.birth?.date ?? '9999')
}

// ---------- display ----------

export function displayName(p: Pick<Person, 'givenNames' | 'surname' | 'nickname'> | undefined): string {
  if (!p) return 'Unknown'
  const name = [p.givenNames, p.surname].map((s) => s.trim()).filter(Boolean).join(' ')
  return name || p.nickname?.trim() || 'Unnamed person'
}

/** "1950 – 2012", "b. 1950", "1950 – ?" etc. */
export function lifespan(p: Person): string {
  const b = yearOf(p.birth)
  const d = yearOf(p.death)
  if (p.isLiving) return b ? `b. ${b}` : ''
  if (!b && !d) return 'Deceased'
  return `${b || '?'} – ${d || '?'}`
}

export function searchPeople(tree: FamilyTree, query: string): Person[] {
  const q = query.trim().toLowerCase()
  const sorted = [...tree.people].sort((a, b) => (a.surname + a.givenNames).localeCompare(b.surname + b.givenNames))
  if (!q) return sorted
  return sorted.filter((p) =>
    [p.givenNames, p.surname, p.birthSurname, p.nickname, p.birth?.place, p.death?.place]
      .filter(Boolean)
      .some((s) => s!.toLowerCase().includes(q))
  )
}
