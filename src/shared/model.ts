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
  createdAt: string
  updatedAt: string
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
