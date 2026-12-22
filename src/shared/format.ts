/**
 * The Kindred file format: how a tree is written to disk, exported and imported.
 *
 * A file is a plain JSON "envelope" around one FamilyTree. The envelope says what
 * it is (`format`), which version of the layout it uses (`schemaVersion`) and
 * carries a short plain-English `about` note so a person or an AI reading the
 * file cold can understand it. The full description is in docs/FORMAT.md and a
 * machine-checkable JSON Schema is in docs/kindred-tree.schema.json.
 *
 * Changing the layout? Bump SCHEMA_VERSION and add a step to MIGRATIONS that
 * upgrades the previous version, so old exports keep importing.
 */
import { isValidPartialDate } from './dates'
import type { Collection, DocumentItem, FamilyTree, Note, LifeEvent, MediaItem, Person, Relationship } from './model'

export const FORMAT_ID = 'kindred.family-tree'
export const SCHEMA_VERSION = 5
export const FILE_EXTENSION = '.kindred.json'

export const ABOUT_TEXT =
  'A family tree exported from Kindred. "tree.people" lists individuals; "tree.relationships" links them by id. ' +
  'A relationship is either type "parent-child" (parentId → childId) or type "partnership" (two partnerIds). ' +
  'Dates are partial ISO strings: "YYYY", "YYYY-MM" or "YYYY-MM-DD", with an optional dateQualifier ' +
  '(exact, about, before, after). "tree.media" lists photos: each image file is in the folder named by "mediaFolder" ' +
  '(relative to this file) and is linked to people by "personIds" and to "tree.collections" (named albums) by "collectionIds". ' +
  'A person\'s "portraitMediaIds" lists their portraits, main one first. ' +
  '"tree.notes" holds sticky notes and to-dos, optionally pinned to a person by "personId". ' +
  '"tree.documents" lists attached documents such as PDFs (files in the same "mediaFolder"), each about the people in "personIds". ' +
  'Full spec: docs/FORMAT.md in the Kindred source.'

export interface KindredFile {
  format: typeof FORMAT_ID
  schemaVersion: number
  about: string
  exportedAt: string
  app: { name: string; version: string }
  /** Folder (relative to this JSON file) holding the photo files. Present when the tree has photos. */
  mediaFolder?: string
  tree: FamilyTree
}

/** Photos for "Smith family.kindred.json" go in the folder "Smith family.media" next to it. */
export function mediaFolderFor(jsonFileName: string): string {
  const base = jsonFileName.replace(/[\\/]+$/, '').split(/[\\/]/).pop()!
  return (base.endsWith(FILE_EXTENSION) ? base.slice(0, -FILE_EXTENSION.length) : base.replace(/\.json$/i, '')) + '.media'
}

export function toFile(tree: FamilyTree, appVersion: string, mediaFolder?: string): KindredFile {
  const file: KindredFile = {
    format: FORMAT_ID,
    schemaVersion: SCHEMA_VERSION,
    about: ABOUT_TEXT,
    exportedAt: new Date().toISOString(),
    app: { name: 'Kindred', version: appVersion },
    tree
  }
  if (mediaFolder && (tree.media.length || tree.documents.length)) file.mediaFolder = mediaFolder
  return file
}

export function serialize(tree: FamilyTree, appVersion: string, mediaFolder?: string): string {
  return JSON.stringify(toFile(tree, appVersion, mediaFolder), null, 2) + '\n'
}

// ---------- reading ----------

export class FormatError extends Error {}

export interface ParseResult {
  tree: FamilyTree
  /** Non-fatal problems that were repaired, in plain English. */
  warnings: string[]
  /** The file's mediaFolder, if any (relative to the JSON file). */
  mediaFolder?: string
}

/** Upgrade steps: MIGRATIONS[n] turns a version-n file into version n+1. */
const MIGRATIONS: Record<number, (file: any) => any> = {
  // v2 added photos.
  1: (file) => ({ ...file, schemaVersion: 2, tree: { ...file.tree, media: file.tree?.media ?? [] } }),
  // v3 added collections and allowed several portraits per person.
  2: (file) => ({
    ...file,
    schemaVersion: 3,
    tree: {
      ...file.tree,
      collections: file.tree?.collections ?? [],
      media: (file.tree?.media ?? []).map((m: any) => ({ ...m, collectionIds: m?.collectionIds ?? [] })),
      people: (file.tree?.people ?? []).map((p: any) => {
        if (!p || typeof p !== 'object' || !('portraitMediaId' in p)) return p
        const { portraitMediaId, ...rest } = p
        return portraitMediaId ? { ...rest, portraitMediaIds: [portraitMediaId] } : rest
      })
    }
  }),
  // v4 added sticky notes / to-dos.
  3: (file) => ({ ...file, schemaVersion: 4, tree: { ...file.tree, notes: file.tree?.notes ?? [] } }),
  // v5 added documents (PDFs and other files attached to people).
  4: (file) => ({ ...file, schemaVersion: 5, tree: { ...file.tree, documents: file.tree?.documents ?? [] } })
}

export function parseFile(text: string): ParseResult {
  let data: any
  try {
    data = JSON.parse(text)
  } catch {
    throw new FormatError('This file is not valid JSON, so it cannot be a Kindred tree.')
  }
  if (!data || typeof data !== 'object' || data.format !== FORMAT_ID) {
    throw new FormatError(`This doesn't look like a Kindred tree file (expected "format": "${FORMAT_ID}").`)
  }
  let version = data.schemaVersion
  if (!Number.isInteger(version) || version < 1) throw new FormatError('The file has no valid schemaVersion.')
  if (version > SCHEMA_VERSION) {
    throw new FormatError(`This file was made by a newer version of Kindred (schema ${version}). Please update the app.`)
  }
  while (version < SCHEMA_VERSION) {
    data = MIGRATIONS[version](data)
    version++
  }
  const result = validateTree(data.tree)
  if (str(data.mediaFolder) && data.mediaFolder.trim()) result.mediaFolder = data.mediaFolder
  return result
}

// ---------- validation ----------

const SEXES = ['female', 'male', 'other', 'unknown']
const QUALIFIERS = ['exact', 'about', 'before', 'after']
const PARENT_KINDS = ['biological', 'adoptive', 'step', 'foster', 'unknown']
const PARTNER_KINDS = ['marriage', 'civil-partnership', 'partnership', 'unknown']
const NOTE_COLORS = ['yellow', 'pink', 'green', 'blue']
const END_REASONS = ['divorce', 'separation', 'death', 'unknown']

/** Media file names are plain names with no folders, so a file can never point outside its media folder. */
export const SAFE_FILE_NAME = /^[\w-]+(\.[\w-]+)*$/

const str = (v: unknown): v is string => typeof v === 'string'
const optStr = (v: unknown) => (str(v) && v.trim() ? v : undefined)

function cleanEvent(raw: any, where: string, warnings: string[]): LifeEvent | undefined {
  if (raw == null) return undefined
  if (typeof raw !== 'object') {
    warnings.push(`${where}: ignored an event that wasn't an object.`)
    return undefined
  }
  const ev: LifeEvent = {}
  if (raw.date != null) {
    if (str(raw.date) && isValidPartialDate(raw.date)) ev.date = raw.date
    else warnings.push(`${where}: dropped unreadable date ${JSON.stringify(raw.date)}.`)
  }
  if (QUALIFIERS.includes(raw.dateQualifier)) ev.dateQualifier = raw.dateQualifier
  if (optStr(raw.place)) ev.place = raw.place
  return Object.keys(ev).length ? ev : undefined
}

/**
 * Checks a tree object field by field. Structural problems (missing ids, wrong
 * types) are fatal; small problems are repaired and reported as warnings.
 */
export function validateTree(raw: any): ParseResult {
  const warnings: string[] = []
  if (!raw || typeof raw !== 'object') throw new FormatError('The file has no "tree" object.')
  if (!str(raw.id) || !raw.id) throw new FormatError('The tree has no id.')
  if (!Array.isArray(raw.people)) throw new FormatError('"tree.people" must be a list.')
  if (!Array.isArray(raw.relationships)) throw new FormatError('"tree.relationships" must be a list.')
  const now = new Date().toISOString()

  const people: Person[] = []
  const ids = new Set<string>()
  raw.people.forEach((p: any, i: number) => {
    const where = `Person #${i + 1}`
    if (!p || typeof p !== 'object' || !str(p.id) || !p.id) throw new FormatError(`${where} has no id.`)
    if (ids.has(p.id)) throw new FormatError(`Two people share the id "${p.id}".`)
    ids.add(p.id)
    const person: Person = {
      id: p.id,
      givenNames: str(p.givenNames) ? p.givenNames : '',
      surname: str(p.surname) ? p.surname : '',
      sex: SEXES.includes(p.sex) ? p.sex : 'unknown',
      isLiving: typeof p.isLiving === 'boolean' ? p.isLiving : p.death == null,
      createdAt: str(p.createdAt) ? p.createdAt : now,
      updatedAt: str(p.updatedAt) ? p.updatedAt : now
    }
    if (optStr(p.birthSurname)) person.birthSurname = p.birthSurname
    if (optStr(p.nickname)) person.nickname = p.nickname
    if (optStr(p.notes)) person.notes = p.notes
    if (Array.isArray(p.portraitMediaIds)) {
      const ids = [...new Set<string>(p.portraitMediaIds.filter((x: unknown) => str(x) && x))]
      if (ids.length) person.portraitMediaIds = ids
    }
    const birth = cleanEvent(p.birth, `${where} birth`, warnings)
    const death = cleanEvent(p.death, `${where} death`, warnings)
    if (birth) person.birth = birth
    if (death) person.death = death
    people.push(person)
  })

  const relationships: Relationship[] = []
  const relIds = new Set<string>()
  raw.relationships.forEach((r: any, i: number) => {
    const where = `Relationship #${i + 1}`
    if (!r || typeof r !== 'object' || !str(r.id) || !r.id || relIds.has(r.id)) {
      warnings.push(`${where}: skipped because its id is missing or repeated.`)
      return
    }
    if (r.type === 'parent-child') {
      if (!ids.has(r.parentId) || !ids.has(r.childId) || r.parentId === r.childId) {
        warnings.push(`${where}: skipped a parent-child link to someone who isn't in the tree.`)
        return
      }
      relationships.push({ id: r.id, type: 'parent-child', parentId: r.parentId, childId: r.childId, kind: PARENT_KINDS.includes(r.kind) ? r.kind : 'unknown' })
    } else if (r.type === 'partnership') {
      const pair = r.partnerIds
      if (!Array.isArray(pair) || pair.length !== 2 || !ids.has(pair[0]) || !ids.has(pair[1]) || pair[0] === pair[1]) {
        warnings.push(`${where}: skipped a partnership that doesn't name two people in the tree.`)
        return
      }
      const rel: Relationship = { id: r.id, type: 'partnership', partnerIds: [pair[0], pair[1]], kind: PARTNER_KINDS.includes(r.kind) ? r.kind : 'unknown' }
      const start = cleanEvent(r.start, `${where} start`, warnings)
      const end = cleanEvent(r.end, `${where} end`, warnings)
      if (start) rel.start = start
      if (end) rel.end = end
      if (END_REASONS.includes(r.endReason)) rel.endReason = r.endReason
      relationships.push(rel)
    } else {
      warnings.push(`${where}: skipped unknown type ${JSON.stringify(r.type)}.`)
      return
    }
    relIds.add(r.id)
  })

  const collections: Collection[] = []
  const collectionIds = new Set<string>()
  ;(Array.isArray(raw.collections) ? raw.collections : []).forEach((c: any, i: number) => {
    const where = `Collection #${i + 1}`
    if (!c || typeof c !== 'object' || !str(c.id) || !c.id || collectionIds.has(c.id)) {
      warnings.push(`${where}: skipped because its id is missing or repeated.`)
      return
    }
    const col: Collection = {
      id: c.id,
      name: optStr(c.name) ?? 'Untitled collection',
      personIds: Array.isArray(c.personIds) ? [...new Set<string>(c.personIds.filter((x: unknown) => str(x) && ids.has(x)))] : [],
      createdAt: str(c.createdAt) ? c.createdAt : now
    }
    if (optStr(c.description)) col.description = c.description
    collectionIds.add(c.id)
    collections.push(col)
  })

  const media: MediaItem[] = []
  const mediaIds = new Set<string>()
  ;(Array.isArray(raw.media) ? raw.media : []).forEach((m: any, i: number) => {
    const where = `Photo #${i + 1}`
    if (!m || typeof m !== 'object' || !str(m.id) || !m.id || mediaIds.has(m.id)) {
      warnings.push(`${where}: skipped because its id is missing or repeated.`)
      return
    }
    if (!str(m.file) || !SAFE_FILE_NAME.test(m.file)) {
      warnings.push(`${where}: skipped because its file name ${JSON.stringify(m.file)} isn't a plain file name.`)
      return
    }
    const item: MediaItem = {
      id: m.id,
      file: m.file,
      mimeType: str(m.mimeType) ? m.mimeType : 'image/jpeg',
      personIds: Array.isArray(m.personIds) ? [...new Set<string>(m.personIds.filter((x: unknown) => str(x) && ids.has(x)))] : [],
      collectionIds: Array.isArray(m.collectionIds) ? [...new Set<string>(m.collectionIds.filter((x: unknown) => str(x) && collectionIds.has(x)))] : [],
      createdAt: str(m.createdAt) ? m.createdAt : now
    }
    if (optStr(m.originalName)) item.originalName = m.originalName
    if (optStr(m.description)) item.description = m.description
    if (m.date != null) {
      if (str(m.date) && isValidPartialDate(m.date)) item.date = m.date
      else warnings.push(`${where}: dropped unreadable date ${JSON.stringify(m.date)}.`)
    }
    if (item.date && QUALIFIERS.includes(m.dateQualifier) && m.dateQualifier !== 'exact') item.dateQualifier = m.dateQualifier
    mediaIds.add(m.id)
    media.push(item)
  })
  // Portraits must be photos in the tree that the person is tagged in.
  for (const p of people) {
    if (!p.portraitMediaIds) continue
    const ok = p.portraitMediaIds.filter((id) => media.some((m) => m.id === id && m.personIds.includes(p.id)))
    if (ok.length) p.portraitMediaIds = ok
    else delete p.portraitMediaIds
  }

  const documents: DocumentItem[] = []
  const docIds = new Set<string>()
  ;(Array.isArray(raw.documents) ? raw.documents : []).forEach((d: any, i: number) => {
    const where = `Document #${i + 1}`
    if (!d || typeof d !== 'object' || !str(d.id) || !d.id || docIds.has(d.id) || mediaIds.has(d.id)) {
      warnings.push(`${where}: skipped because its id is missing or repeated.`)
      return
    }
    if (!str(d.file) || !SAFE_FILE_NAME.test(d.file) || media.some((m) => m.file === d.file) || documents.some((x) => x.file === d.file)) {
      warnings.push(`${where}: skipped because its file name ${JSON.stringify(d.file)} isn't a plain, unique file name.`)
      return
    }
    const doc: DocumentItem = {
      id: d.id,
      file: d.file,
      mimeType: str(d.mimeType) && d.mimeType ? d.mimeType : 'application/octet-stream',
      title: optStr(d.title) ? d.title : optStr(d.originalName) ? d.originalName : d.file,
      personIds: Array.isArray(d.personIds) ? [...new Set<string>(d.personIds.filter((x: unknown) => str(x) && ids.has(x)))] : [],
      createdAt: str(d.createdAt) ? d.createdAt : now
    }
    if (optStr(d.originalName)) doc.originalName = d.originalName
    if (optStr(d.description)) doc.description = d.description
    if (optStr(d.sourceUrl)) doc.sourceUrl = d.sourceUrl
    if (typeof d.size === 'number' && d.size >= 0) doc.size = d.size
    if (d.date != null) {
      if (str(d.date) && isValidPartialDate(d.date)) doc.date = d.date
      else warnings.push(`${where}: dropped unreadable date ${JSON.stringify(d.date)}.`)
    }
    if (doc.date && QUALIFIERS.includes(d.dateQualifier) && d.dateQualifier !== 'exact') doc.dateQualifier = d.dateQualifier
    docIds.add(d.id)
    documents.push(doc)
  })

  const notes: Note[] = []
  const noteIds = new Set<string>()
  ;(Array.isArray(raw.notes) ? raw.notes : []).forEach((n: any, i: number) => {
    if (!n || typeof n !== 'object' || !str(n.id) || !n.id || noteIds.has(n.id) || !str(n.text)) {
      warnings.push(`Note #${i + 1}: skipped because its id or text is missing.`)
      return
    }
    const note: Note = {
      id: n.id,
      text: n.text,
      done: n.done === true,
      color: NOTE_COLORS.includes(n.color) ? n.color : 'yellow',
      createdAt: str(n.createdAt) ? n.createdAt : now
    }
    if (str(n.personId) && ids.has(n.personId)) note.personId = n.personId
    if (note.done && str(n.doneAt)) note.doneAt = n.doneAt
    noteIds.add(n.id)
    notes.push(note)
  })

  const tree: FamilyTree = {
    id: raw.id,
    name: optStr(raw.name) ?? 'Imported tree',
    people,
    relationships,
    media,
    collections,
    notes,
    documents,
    createdAt: str(raw.createdAt) ? raw.createdAt : now,
    updatedAt: str(raw.updatedAt) ? raw.updatedAt : now
  }
  if (optStr(raw.description)) tree.description = raw.description
  if (str(raw.homePersonId) && ids.has(raw.homePersonId)) tree.homePersonId = raw.homePersonId
  else if (people.length) tree.homePersonId = people[0].id
  return { tree, warnings }
}
