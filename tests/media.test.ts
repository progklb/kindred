import { describe, expect, it } from 'vitest'
import { FORMAT_ID, mediaFolderFor, parseFile, serialize } from '@shared/format'
import type { MediaItem } from '@shared/model'
import {
  addMedia, addPerson, createTree, emptyPersonDraft, mediaForPerson, removeMedia, removePerson,
  setPortrait, updateMedia, updatePerson
} from '@shared/ops'

const photo = (id: string, extra: Partial<MediaItem> = {}): MediaItem => ({
  id, file: `${id}.jpg`, mimeType: 'image/jpeg', personIds: [], createdAt: '2026-01-01T00:00:00.000Z', ...extra
})

function setup() {
  const a = addPerson(createTree('t'), emptyPersonDraft({ givenNames: 'Ann' }))
  const b = addPerson(a.tree, emptyPersonDraft({ givenNames: 'Bob' }))
  return { tree: b.tree, ann: a.person, bob: b.person }
}

describe('photos', () => {
  it('tags added photos and makes the first a portrait', () => {
    const { tree, ann } = setup()
    const t = addMedia(tree, [photo('m1'), photo('m2')], ann.id)
    expect(mediaForPerson(t, ann.id).map((m) => m.id)).toEqual(['m1', 'm2'])
    expect(t.people.find((p) => p.id === ann.id)?.portraitMediaId).toBe('m1')
  })

  it('keeps an existing portrait when more photos are added', () => {
    const { tree, ann } = setup()
    let t = addMedia(tree, [photo('m1')], ann.id)
    t = addMedia(t, [photo('m2')], ann.id)
    expect(t.people.find((p) => p.id === ann.id)?.portraitMediaId).toBe('m1')
  })

  it('setting a portrait tags the person; untagging clears it', () => {
    const { tree, ann, bob } = setup()
    let t = addMedia(tree, [photo('m1')], ann.id)
    t = setPortrait(t, bob.id, 'm1')
    expect(t.media[0].personIds.sort()).toEqual([ann.id, bob.id].sort())
    t = updateMedia(t, 'm1', { personIds: [ann.id] })
    expect(t.people.find((p) => p.id === bob.id)?.portraitMediaId).toBeUndefined()
  })

  it('removing a photo clears portraits; removing a person untags them', () => {
    const { tree, ann, bob } = setup()
    let t = addMedia(tree, [photo('m1', { personIds: [bob.id] })], ann.id)
    expect(removeMedia(t, 'm1').people.every((p) => !p.portraitMediaId)).toBe(true)
    t = removePerson(t, ann.id)
    expect(t.media[0].personIds).toEqual([bob.id])
  })

  it('editing a person keeps their portrait and can clear fields', () => {
    const { tree, ann } = setup()
    let t = addMedia(tree, [photo('m1')], ann.id)
    t = updatePerson(t, ann.id, emptyPersonDraft({ givenNames: 'Ann', nickname: 'Annie' }))
    t = updatePerson(t, ann.id, emptyPersonDraft({ givenNames: 'Ann' }))
    const p = t.people.find((x) => x.id === ann.id)!
    expect(p.portraitMediaId).toBe('m1')
    expect(p.nickname).toBeUndefined()
  })

  it('clears empty optional fields on update', () => {
    const { tree, ann } = setup()
    let t = addMedia(tree, [photo('m1', { description: 'x' })], ann.id)
    t = updateMedia(t, 'm1', { description: '' })
    expect('description' in t.media[0]).toBe(false)
  })
})

describe('photos in files', () => {
  it('round-trips media and names the media folder', () => {
    const { tree, ann } = setup()
    const t = addMedia(tree, [photo('m1', { description: 'Wedding day', date: '1975-06', dateQualifier: 'about' })], ann.id)
    const text = serialize(t, '0.2.0', 'Smith family.media')
    const parsed = parseFile(text)
    expect(parsed.tree).toEqual(t)
    expect(parsed.mediaFolder).toBe('Smith family.media')
  })

  it('upgrades version 1 files', () => {
    const v1 = { format: FORMAT_ID, schemaVersion: 1, tree: { id: 't', people: [], relationships: [] } }
    expect(parseFile(JSON.stringify(v1)).tree.media).toEqual([])
  })

  it('rejects unsafe media file names and dangling references', () => {
    const file = {
      format: FORMAT_ID, schemaVersion: 2,
      tree: {
        id: 't', relationships: [],
        people: [{ id: 'p', givenNames: 'A', surname: '', sex: 'unknown', isLiving: true, portraitMediaId: 'bad' }],
        media: [
          { id: 'bad', file: '../../etc/passwd', mimeType: 'image/jpeg', personIds: ['p'] },
          { id: 'ok', file: 'ok.png', mimeType: 'image/png', personIds: ['p', 'ghost'] }
        ]
      }
    }
    const { tree, warnings } = parseFile(JSON.stringify(file))
    expect(tree.media.map((m) => m.id)).toEqual(['ok'])
    expect(tree.media[0].personIds).toEqual(['p'])
    expect(tree.people[0].portraitMediaId).toBeUndefined()
    expect(warnings).toHaveLength(1)
  })

  it('derives the media folder name from the export file name', () => {
    expect(mediaFolderFor('/Users/me/Smith family.kindred.json')).toBe('Smith family.media')
    expect(mediaFolderFor('C:\\Users\\me\\tree.json')).toBe('tree.media')
  })
})
