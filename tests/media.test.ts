import { describe, expect, it } from 'vitest'
import { FORMAT_ID, mediaFolderFor, parseFile, serialize } from '@shared/format'
import type { MediaItem } from '@shared/model'
import {
  addMedia, addPerson, collectionsForPerson, createCollection, createTree, emptyPersonDraft, mediaForPerson,
  mediaInCollection, portraitOf, portraitsFor, removeCollection, removeMedia, removePerson, setMainPortrait,
  setPortrait, unsortedMedia, updateCollection, updateMedia, updatePerson
} from '@shared/ops'

const photo = (id: string, extra: Partial<MediaItem> = {}): MediaItem => ({
  id, file: `${id}.jpg`, mimeType: 'image/jpeg', personIds: [], collectionIds: [], createdAt: '2026-01-01T00:00:00.000Z', ...extra
})

function setup() {
  const a = addPerson(createTree('t'), emptyPersonDraft({ givenNames: 'Ann' }))
  const b = addPerson(a.tree, emptyPersonDraft({ givenNames: 'Bob' }))
  return { tree: b.tree, ann: a.person, bob: b.person }
}
const person = (t: { people: { id: string }[] }, id: string) => t.people.find((p) => p.id === id) as any

describe('photos and portraits', () => {
  it('tags added photos and makes the first a portrait', () => {
    const { tree, ann } = setup()
    const t = addMedia(tree, [photo('m1'), photo('m2')], { personId: ann.id })
    expect(mediaForPerson(t, ann.id).map((m) => m.id)).toEqual(['m1', 'm2'])
    expect(person(t, ann.id).portraitMediaIds).toEqual(['m1'])
  })

  it('keeps existing portraits when more photos are added', () => {
    const { tree, ann } = setup()
    let t = addMedia(tree, [photo('m1')], { personId: ann.id })
    t = addMedia(t, [photo('m2')], { personId: ann.id })
    expect(person(t, ann.id).portraitMediaIds).toEqual(['m1'])
  })

  it('supports several portraits with a main one', () => {
    const { tree, ann } = setup()
    let t = addMedia(tree, [photo('m1'), photo('m2'), photo('m3')], { personId: ann.id })
    t = setPortrait(t, ann.id, 'm2', true)
    t = setPortrait(t, ann.id, 'm3', true)
    expect(portraitsFor(t, person(t, ann.id)).map((m) => m.id)).toEqual(['m1', 'm2', 'm3'])
    t = setMainPortrait(t, ann.id, 'm3')
    expect(portraitOf(t, person(t, ann.id))?.id).toBe('m3')
    t = setPortrait(t, ann.id, 'm3', false)
    expect(person(t, ann.id).portraitMediaIds).toEqual(['m1', 'm2'])
  })

  it('marking a portrait tags the person; untagging removes the portrait', () => {
    const { tree, ann, bob } = setup()
    let t = addMedia(tree, [photo('m1')], { personId: ann.id })
    t = setPortrait(t, bob.id, 'm1', true)
    expect(t.media[0].personIds.sort()).toEqual([ann.id, bob.id].sort())
    t = updateMedia(t, 'm1', { personIds: [ann.id] })
    expect(person(t, bob.id).portraitMediaIds).toBeUndefined()
  })

  it('removing a photo clears portraits; removing a person untags them', () => {
    const { tree, ann, bob } = setup()
    let t = addMedia(tree, [photo('m1', { personIds: [bob.id] })], { personId: ann.id })
    expect(removeMedia(t, 'm1').people.every((p) => !p.portraitMediaIds)).toBe(true)
    t = removePerson(t, ann.id)
    expect(t.media[0].personIds).toEqual([bob.id])
  })

  it('editing a person keeps their portraits and can clear fields', () => {
    const { tree, ann } = setup()
    let t = addMedia(tree, [photo('m1')], { personId: ann.id })
    t = updatePerson(t, ann.id, emptyPersonDraft({ givenNames: 'Ann', nickname: 'Annie' }))
    t = updatePerson(t, ann.id, emptyPersonDraft({ givenNames: 'Ann' }))
    expect(person(t, ann.id).portraitMediaIds).toEqual(['m1'])
    expect(person(t, ann.id).nickname).toBeUndefined()
  })

  it('clears empty optional fields on update', () => {
    const { tree, ann } = setup()
    let t = addMedia(tree, [photo('m1', { description: 'x' })], { personId: ann.id })
    t = updateMedia(t, 'm1', { description: '' })
    expect('description' in t.media[0]).toBe(false)
  })
})

describe('collections', () => {
  it('creates collections and adds photos straight into one', () => {
    const { tree, ann } = setup()
    const { tree: t1, collection } = createCollection(tree, "  Dad's youth ", { personIds: [ann.id], description: 'Before 1970' })
    expect(collection.name).toBe("Dad's youth")
    const t2 = addMedia(t1, [photo('m1'), photo('m2')], { collectionId: collection.id })
    expect(mediaInCollection(t2, collection.id)).toHaveLength(2)
    expect(t2.people.every((p) => !p.portraitMediaIds)).toBe(true)
    expect(collectionsForPerson(t2, ann.id).map((c) => c.id)).toEqual([collection.id])
  })

  it('finds collections that contain photos of a person', () => {
    const { tree, bob } = setup()
    const { tree: t1, collection } = createCollection(tree, 'Family photos')
    const t2 = addMedia(t1, [photo('m1', { personIds: [bob.id] })], { collectionId: collection.id })
    expect(collectionsForPerson(t2, bob.id).map((c) => c.name)).toEqual(['Family photos'])
  })

  it('deleting a collection keeps its photos', () => {
    const { tree } = setup()
    const { tree: t1, collection } = createCollection(tree, 'Holidays')
    let t = addMedia(t1, [photo('m1')], { collectionId: collection.id })
    expect(unsortedMedia(t)).toHaveLength(0)
    t = removeCollection(t, collection.id)
    expect(t.media).toHaveLength(1)
    expect(unsortedMedia(t)).toHaveLength(1)
  })

  it('renames and removes people from collections', () => {
    const { tree, ann } = setup()
    const { tree: t1, collection } = createCollection(tree, 'A', { personIds: [ann.id] })
    let t = updateCollection(t1, collection.id, { name: 'B', description: '' })
    expect(t.collections[0]).toMatchObject({ name: 'B' })
    expect('description' in t.collections[0]).toBe(false)
    t = removePerson(t, ann.id)
    expect(t.collections[0].personIds).toEqual([])
  })
})

describe('photos in files', () => {
  it('round-trips media, collections and the media folder name', () => {
    const { tree, ann } = setup()
    const { tree: t1, collection } = createCollection(tree, 'Wedding')
    const t = addMedia(t1, [photo('m1', { description: 'Wedding day', date: '1975-06', dateQualifier: 'about' })], { personId: ann.id, collectionId: collection.id })
    const parsed = parseFile(serialize(t, '0.3.0', 'Smith family.media'))
    expect(parsed.warnings).toEqual([])
    expect(parsed.tree).toEqual(t)
    expect(parsed.mediaFolder).toBe('Smith family.media')
  })

  it('upgrades version 1 files', () => {
    const v1 = { format: FORMAT_ID, schemaVersion: 1, tree: { id: 't', people: [], relationships: [] } }
    const { tree } = parseFile(JSON.stringify(v1))
    expect(tree.media).toEqual([])
    expect(tree.collections).toEqual([])
  })

  it('upgrades version 2 portraits to a list', () => {
    const v2 = {
      format: FORMAT_ID, schemaVersion: 2,
      tree: {
        id: 't', relationships: [],
        people: [{ id: 'p', givenNames: 'A', surname: '', sex: 'unknown', isLiving: true, portraitMediaId: 'm1' }],
        media: [{ id: 'm1', file: 'm1.jpg', mimeType: 'image/jpeg', personIds: ['p'] }]
      }
    }
    const { tree, warnings } = parseFile(JSON.stringify(v2))
    expect(warnings).toEqual([])
    expect(tree.people[0].portraitMediaIds).toEqual(['m1'])
    expect(tree.media[0].collectionIds).toEqual([])
  })

  it('rejects unsafe file names and drops dangling references', () => {
    const file = {
      format: FORMAT_ID, schemaVersion: 3,
      tree: {
        id: 't', relationships: [],
        people: [{ id: 'p', givenNames: 'A', surname: '', sex: 'unknown', isLiving: true, portraitMediaIds: ['bad', 'ok', 'ghost'] }],
        collections: [{ id: 'c1', name: 'Album', personIds: ['p', 'ghost'] }],
        media: [
          { id: 'bad', file: '../../etc/passwd', mimeType: 'image/jpeg', personIds: ['p'] },
          { id: 'ok', file: 'ok.png', mimeType: 'image/png', personIds: ['p', 'ghost'], collectionIds: ['c1', 'nope'] }
        ]
      }
    }
    const { tree, warnings } = parseFile(JSON.stringify(file))
    expect(tree.media.map((m) => m.id)).toEqual(['ok'])
    expect(tree.media[0]).toMatchObject({ personIds: ['p'], collectionIds: ['c1'] })
    expect(tree.collections[0].personIds).toEqual(['p'])
    expect(tree.people[0].portraitMediaIds).toEqual(['ok'])
    expect(warnings).toHaveLength(1)
  })

  it('derives the media folder name from the export file name', () => {
    expect(mediaFolderFor('/Users/me/Smith family.kindred.json')).toBe('Smith family.media')
    expect(mediaFolderFor('C:\\Users\\me\\tree.json')).toBe('tree.media')
  })
})
