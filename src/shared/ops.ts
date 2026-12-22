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
  DocumentItem,
  Note,
  NoteColor,
  Collection,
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
  return { id: newId('tree'), name: name.trim() || 'My family', description, people: [], relationships: [], media: [], collections: [], notes: [], documents: [], createdAt: now, updatedAt: now }
}

/** The fields a person edits in the form (everything except ids, timestamps and the portrait). */
export type PersonDraft = Omit<Person, 'id' | 'createdAt' | 'updatedAt' | 'portraitMediaIds'>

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
      if (p.portraitMediaIds?.length) next.portraitMediaIds = p.portraitMediaIds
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
    media: tree.media.map((m) => (m.personIds.includes(id) ? { ...m, personIds: m.personIds.filter((x) => x !== id) } : m)),
    collections: tree.collections.map((c) => (c.personIds.includes(id) ? { ...c, personIds: c.personIds.filter((x) => x !== id) } : c)),
    // Their notes are kept as general notes rather than lost.
    notes: tree.notes.map((n) => (n.personId === id ? unpin(n) : n)),
    documents: tree.documents.map((d) => (d.personIds.includes(id) ? { ...d, personIds: d.personIds.filter((x) => x !== id) } : d))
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

const portraitsOf = (p: Person) => p.portraitMediaIds ?? []

function withPortraits(p: Person, ids: Id[]): Person {
  const next = { ...p, updatedAt: nowIso() }
  if (ids.length) next.portraitMediaIds = ids
  else delete next.portraitMediaIds
  return next
}

/**
 * Adds newly stored photos, optionally tagged with a person and/or put in a collection.
 * If the person has no portrait yet, the first photo becomes their portrait.
 */
export function addMedia(tree: FamilyTree, items: MediaItem[], opts: { personId?: Id; collectionId?: Id } = {}): FamilyTree {
  if (!items.length) return tree
  const { personId, collectionId } = opts
  const added = items.map((m) => ({
    ...m,
    personIds: personId && !m.personIds.includes(personId) ? [...m.personIds, personId] : m.personIds,
    collectionIds: collectionId && !m.collectionIds.includes(collectionId) ? [...m.collectionIds, collectionId] : m.collectionIds
  }))
  const people = personId
    ? tree.people.map((p) => (p.id === personId && !portraitsOf(p).length ? withPortraits(p, [added[0].id]) : p))
    : tree.people
  return touch(tree, { media: [...tree.media, ...added], people })
}

export type MediaPatch = Partial<Pick<MediaItem, 'description' | 'date' | 'dateQualifier' | 'personIds' | 'collectionIds'>>

export function updateMedia(tree: FamilyTree, id: Id, patch: MediaPatch): FamilyTree {
  const media = tree.media.map((m) => {
    if (m.id !== id) return m
    const next: MediaItem = { ...m, ...patch }
    // Drop empty optional fields so files stay tidy.
    for (const k of ['description', 'date', 'dateQualifier'] as const) if (!next[k]) delete next[k]
    return next
  })
  // Someone untagged from a photo can't keep it as a portrait.
  const tagged = new Set(media.find((m) => m.id === id)?.personIds ?? [])
  const people = tree.people.map((p) =>
    portraitsOf(p).includes(id) && !tagged.has(p.id) ? withPortraits(p, portraitsOf(p).filter((x) => x !== id)) : p
  )
  return touch(tree, { media, people })
}

/** Removes a photo from the tree (its file is cleaned up the next time the tree is opened). */
export function removeMedia(tree: FamilyTree, id: Id): FamilyTree {
  return touch(tree, {
    media: tree.media.filter((m) => m.id !== id),
    people: tree.people.map((p) => (portraitsOf(p).includes(id) ? withPortraits(p, portraitsOf(p).filter((x) => x !== id)) : p))
  })
}

/** Marks or unmarks a photo as one of a person's portraits. Marking also tags them in it. */
export function setPortrait(tree: FamilyTree, personId: Id, mediaId: Id, isPortrait: boolean): FamilyTree {
  return touch(tree, {
    people: tree.people.map((p) => {
      if (p.id !== personId) return p
      const ids = portraitsOf(p).filter((x) => x !== mediaId)
      return withPortraits(p, isPortrait ? [...ids, mediaId] : ids)
    }),
    media: isPortrait
      ? tree.media.map((m) => (m.id === mediaId && !m.personIds.includes(personId) ? { ...m, personIds: [...m.personIds, personId] } : m))
      : tree.media
  })
}

/** Makes a portrait the main one (shown on the tree), adding it as a portrait if needed. */
export function setMainPortrait(tree: FamilyTree, personId: Id, mediaId: Id): FamilyTree {
  const t = setPortrait(tree, personId, mediaId, true)
  return touch(t, {
    people: t.people.map((p) => (p.id === personId ? withPortraits(p, [mediaId, ...portraitsOf(p).filter((x) => x !== mediaId)]) : p))
  })
}

const byDate = (a: MediaItem, b: MediaItem) =>
  (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.createdAt.localeCompare(b.createdAt)

export function mediaForPerson(tree: FamilyTree, personId: Id): MediaItem[] {
  return tree.media.filter((m) => m.personIds.includes(personId)).sort(byDate)
}

/** A person's portraits in order (main first). */
export function portraitsFor(tree: FamilyTree, person: Person): MediaItem[] {
  return portraitsOf(person).map((id) => tree.media.find((m) => m.id === id)).filter((m): m is MediaItem => !!m)
}

/** The main portrait, shown on the tree. */
export function portraitOf(tree: FamilyTree, person: Person): MediaItem | undefined {
  return portraitsFor(tree, person)[0]
}

// ---------- photo collections ----------

export function createCollection(
  tree: FamilyTree,
  name: string,
  opts: { description?: string; personIds?: Id[] } = {}
): { tree: FamilyTree; collection: Collection } {
  const collection: Collection = { id: newId('col'), name: name.trim() || 'Untitled collection', personIds: opts.personIds ?? [], createdAt: nowIso() }
  if (opts.description?.trim()) collection.description = opts.description.trim()
  return { tree: touch(tree, { collections: [...tree.collections, collection] }), collection }
}

export function updateCollection(tree: FamilyTree, id: Id, patch: Partial<Pick<Collection, 'name' | 'description' | 'personIds'>>): FamilyTree {
  return touch(tree, {
    collections: tree.collections.map((c) => {
      if (c.id !== id) return c
      const next = { ...c, ...patch }
      next.name = next.name.trim() || c.name
      if (!next.description?.trim()) delete next.description
      return next
    })
  })
}

/** Deletes a collection. Its photos stay in the tree; they just leave the collection. */
export function removeCollection(tree: FamilyTree, id: Id): FamilyTree {
  return touch(tree, {
    collections: tree.collections.filter((c) => c.id !== id),
    media: tree.media.map((m) => (m.collectionIds.includes(id) ? { ...m, collectionIds: m.collectionIds.filter((x) => x !== id) } : m))
  })
}

export function mediaInCollection(tree: FamilyTree, collectionId: Id): MediaItem[] {
  return tree.media.filter((m) => m.collectionIds.includes(collectionId)).sort(byDate)
}

export function unsortedMedia(tree: FamilyTree): MediaItem[] {
  return tree.media.filter((m) => !m.collectionIds.length).sort(byDate)
}

export function allMedia(tree: FamilyTree): MediaItem[] {
  return [...tree.media].sort(byDate)
}

/** Collections about this person, plus any that contain photos of them. */
export function collectionsForPerson(tree: FamilyTree, personId: Id): Collection[] {
  const viaPhotos = new Set(mediaForPerson(tree, personId).flatMap((m) => m.collectionIds))
  return tree.collections.filter((c) => c.personIds.includes(personId) || viaPhotos.has(c.id))
}

// ---------- documents ----------

/** Adds stored documents (from api.chooseDocuments / addDocumentFiles) to the tree, optionally about a person. */
export function addDocuments(tree: FamilyTree, items: DocumentItem[], opts: { personId?: Id } = {}): FamilyTree {
  if (!items.length) return tree
  const added = items.map((d) => (opts.personId && !d.personIds.includes(opts.personId) ? { ...d, personIds: [...d.personIds, opts.personId] } : d))
  return touch(tree, { documents: [...tree.documents, ...added] })
}

export type DocumentPatch = Partial<Pick<DocumentItem, 'title' | 'description' | 'date' | 'dateQualifier' | 'sourceUrl' | 'personIds'>>

export function updateDocument(tree: FamilyTree, id: Id, patch: DocumentPatch): FamilyTree {
  return touch(tree, {
    documents: tree.documents.map((d) => {
      if (d.id !== id) return d
      const next: DocumentItem = { ...d, ...patch }
      if (patch.title !== undefined) next.title = patch.title.trim() || d.originalName || d.title
      for (const k of ['description', 'date', 'sourceUrl'] as const) {
        if (patch[k] !== undefined && !patch[k]!.trim()) delete next[k]
      }
      if (!next.date || 'dateQualifier' in patch && !patch.dateQualifier) delete next.dateQualifier
      if (patch.personIds) next.personIds = [...new Set(patch.personIds)]
      return next
    })
  })
}

export function removeDocument(tree: FamilyTree, id: Id): FamilyTree {
  return touch(tree, { documents: tree.documents.filter((d) => d.id !== id) })
}

/** Dated documents in date order, then undated ones by title. */
function byDocDate(a: DocumentItem, b: DocumentItem): number {
  if (a.date && b.date) return a.date.localeCompare(b.date) || a.title.localeCompare(b.title)
  if (a.date || b.date) return a.date ? -1 : 1
  return a.title.localeCompare(b.title)
}

export function documentsForPerson(tree: FamilyTree, personId: Id): DocumentItem[] {
  return tree.documents.filter((d) => d.personIds.includes(personId)).sort(byDocDate)
}

export function sortedDocuments(tree: FamilyTree): DocumentItem[] {
  return [...tree.documents].sort(byDocDate)
}

/** Documents not linked to anyone. */
export function unlinkedDocuments(tree: FamilyTree): DocumentItem[] {
  return sortedDocuments(tree).filter((d) => !d.personIds.length)
}

/** Documents whose title, notes, source, file name or people match every word of the query. */
export function searchDocuments(tree: FamilyTree, docs: DocumentItem[], query: string): DocumentItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return docs
  return docs.filter((d) => {
    const people = d.personIds.map((id) => personById(tree, id)).filter(Boolean).map((p) => displayName(p!))
    const text = [d.title, d.description, d.sourceUrl, d.originalName, ...people].filter(Boolean).join(' ').toLowerCase()
    return words.every((w) => text.includes(w))
  })
}

/** People with at least one document, with how many, in name order. */
export function peopleWithDocuments(tree: FamilyTree): { person: Person; count: number }[] {
  const counts = new Map<Id, number>()
  for (const d of tree.documents) for (const id of d.personIds) counts.set(id, (counts.get(id) ?? 0) + 1)
  return searchPeople(tree, '').filter((p) => counts.has(p.id)).map((person) => ({ person, count: counts.get(person.id)! }))
}

// ---------- notes and to-dos ----------

function unpin(n: Note): Note {
  const { personId: _p, ...rest } = n
  return rest
}

export function addNote(tree: FamilyTree, text: string, opts: { personId?: Id; color?: NoteColor } = {}): { tree: FamilyTree; note: Note } {
  const note: Note = { id: newId('note'), text: text.trim(), done: false, color: opts.color ?? 'yellow', createdAt: nowIso() }
  if (opts.personId) note.personId = opts.personId
  return { tree: touch(tree, { notes: [...tree.notes, note] }), note }
}

export type NotePatch = Partial<Pick<Note, 'text' | 'color' | 'done'>> & { personId?: Id | null }

export function updateNote(tree: FamilyTree, id: Id, patch: NotePatch): FamilyTree {
  return touch(tree, {
    notes: tree.notes.map((n) => {
      if (n.id !== id) return n
      const { personId, ...rest } = patch
      let next: Note = { ...n, ...rest }
      if (rest.text !== undefined) next.text = rest.text.trim()
      if (personId === null) next = unpin(next)
      else if (personId) next.personId = personId
      if (rest.done !== undefined && rest.done !== n.done) {
        if (rest.done) next.doneAt = nowIso()
        else delete next.doneAt
      }
      return next
    })
  })
}

export function removeNote(tree: FamilyTree, id: Id): FamilyTree {
  return touch(tree, { notes: tree.notes.filter((n) => n.id !== id) })
}

/** Open notes first (oldest first), then done ones (most recently done first). */
function noteOrder(a: Note, b: Note): number {
  if (a.done !== b.done) return a.done ? 1 : -1
  return a.done ? (b.doneAt ?? '').localeCompare(a.doneAt ?? '') : a.createdAt.localeCompare(b.createdAt)
}

export function notesForPerson(tree: FamilyTree, personId: Id, includeDone = true): Note[] {
  return tree.notes.filter((n) => n.personId === personId && (includeDone || !n.done)).sort(noteOrder)
}

export function openNotes(tree: FamilyTree): Note[] {
  return tree.notes.filter((n) => !n.done).sort(noteOrder)
}

export function sortedNotes(tree: FamilyTree): Note[] {
  return [...tree.notes].sort(noteOrder)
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
