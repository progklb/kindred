/**
 * Kindred's core data model.
 *
 * These types are the single source of truth for what a family tree looks like,
 * both in memory and on disk. If you change them, bump SCHEMA_VERSION in
 * format.ts and add a migration so older files still open.
 *
 * Design notes:
 * - People and relationships are stored separately. A relationship links people
 *   by id, which keeps the model flexible (single parents, step/adoptive
 *   parents, several partners over a lifetime) and maps cleanly to GEDCOM later.
 * - Dates are partial ISO strings ("1950", "1950-03" or "1950-03-12") plus an
 *   optional qualifier, because family history dates are often uncertain.
 */

export type Id = string

/** How sure we are about a date. "exact" is assumed when absent. */
export type DateQualifier = 'exact' | 'about' | 'before' | 'after'

/** A life event such as a birth or death. Every field is optional. */
export interface LifeEvent {
  /** Partial ISO date: "YYYY", "YYYY-MM" or "YYYY-MM-DD". */
  date?: string
  dateQualifier?: DateQualifier
  /** Free-text place, e.g. "Cardiff, Wales". */
  place?: string
}

export type Sex = 'female' | 'male' | 'other' | 'unknown'

export interface Person {
  id: Id
  /** First and middle names, e.g. "Mary Ellen". */
  givenNames: string
  /** Current or last-known family name. */
  surname: string
  /** Family name at birth, if different (often called maiden name). */
  birthSurname?: string
  nickname?: string
  sex: Sex
  birth?: LifeEvent
  death?: LifeEvent
  /** false means the person has died, even if no death date is known. */
  isLiving: boolean
  notes?: string
  /**
   * Ids of MediaItems that are portraits of this person, in order.
   * The first is their main portrait, shown on the tree. (Schema v3; v2 had a single portraitMediaId.)
   */
  portraitMediaIds?: Id[]
  createdAt: string
  updatedAt: string
}

/**
 * A photo (or scan) kept with the tree. One photo can show several people.
 * The image file itself lives in the tree's media folder (see docs/FORMAT.md);
 * `file` is its name inside that folder.
 */
export interface MediaItem {
  id: Id
  /** File name inside the media folder, e.g. "med_1a2b3c.jpg". */
  file: string
  mimeType: string
  /** The file name it had when it was added, for reference. */
  originalName?: string
  /** What the photo shows, who took it, where it came from… */
  description?: string
  /** When the photo was taken, as a partial date, with optional qualifier. */
  date?: string
  dateQualifier?: DateQualifier
  /** Everyone who appears in (or is linked to) the photo. */
  personIds: Id[]
  /** Collections (albums) this photo belongs to. A photo can be in several. */
  collectionIds: Id[]
  createdAt: string
}

/**
 * A named group of photos, such as "Family photos", "Dad's youth" or
 * "Childhood memories". Photos join a collection via MediaItem.collectionIds.
 */
export interface Collection {
  id: Id
  name: string
  description?: string
  /** Who the collection is about (e.g. Dad for "Dad's youth"). Empty means the whole family. */
  personIds: Id[]
  createdAt: string
}

/**
 * A document attached to people, such as a PDF of a web page about them, a
 * certificate or a report. The file lives in the tree's media folder, beside
 * its photos.
 */
export interface DocumentItem {
  id: Id
  /** File name inside the media folder, e.g. "doc_1a2b3c.pdf". */
  file: string
  mimeType: string
  /** The file name it had when it was added. */
  originalName?: string
  /** A short name, e.g. "RAF service record". Defaults to the original file name. */
  title: string
  /** What it is and why it matters. */
  description?: string
  /** When it was written or published, as a partial date, with optional qualifier. */
  date?: string
  dateQualifier?: DateQualifier
  /** Where it came from, e.g. the web page it was saved from. */
  sourceUrl?: string
  /** The people it's about. */
  personIds: Id[]
  /** Size of the file in bytes. */
  size?: number
  createdAt: string
}

export type NoteColor = 'yellow' | 'pink' | 'green' | 'blue'

/**
 * A sticky note or to-do, such as "find Grandad's army photos". Pinned to a
 * person (shown on their card in the tree) or general (no personId).
 */
export interface Note {
  id: Id
  text: string
  personId?: Id
  /** Ticked off. Done notes are hidden from the tree but kept in the list. */
  done: boolean
  color: NoteColor
  createdAt: string
  /** When it was ticked off. */
  doneAt?: string
}

/** The nature of a parent-child link. */
export type ParentKind = 'biological' | 'adoptive' | 'step' | 'foster' | 'unknown'

export interface ParentChildRelationship {
  id: Id
  type: 'parent-child'
  parentId: Id
  childId: Id
  kind: ParentKind
}

export type PartnershipKind = 'marriage' | 'civil-partnership' | 'partnership' | 'unknown'
export type PartnershipEndReason = 'divorce' | 'separation' | 'death' | 'unknown'

export interface Partnership {
  id: Id
  type: 'partnership'
  /** Always exactly two people. Order carries no meaning. */
  partnerIds: [Id, Id]
  kind: PartnershipKind
  start?: LifeEvent
  end?: LifeEvent
  endReason?: PartnershipEndReason
}

export type Relationship = ParentChildRelationship | Partnership

export interface FamilyTree {
  id: Id
  name: string
  description?: string
  /** The person the tree opens on, usually you. */
  homePersonId?: Id
  people: Person[]
  relationships: Relationship[]
  /** Photos and scans. Added in schema version 2. */
  media: MediaItem[]
  /** Photo collections. Added in schema version 3. */
  collections: Collection[]
  /** Sticky notes and to-dos. Added in schema version 4. */
  notes: Note[]
  /** Documents such as PDFs: saved web pages, certificates, reports. Added in schema version 5. */
  documents: DocumentItem[]
  createdAt: string
  updatedAt: string
}

/** Lightweight info shown on the "My trees" screen. */
export interface TreeSummary {
  id: Id
  name: string
  description?: string
  peopleCount: number
  updatedAt: string
}
