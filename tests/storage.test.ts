import { mkdtempSync, existsSync, readdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TreeStore } from '../src/main/storage'
import { addMedia, addPerson, createTree, emptyPersonDraft, removeMedia } from '@shared/ops'

const tmp = () => mkdtempSync(join(tmpdir(), 'kindred-test-'))

function photoFile(dir: string, name: string, bytes = 'fake image bytes'): string {
  const p = join(dir, name)
  writeFileSync(p, bytes)
  return p
}

async function treeWithPhotos(store: TreeStore, srcDir: string) {
  const { tree, person } = addPerson(createTree('Photo family'), emptyPersonDraft({ givenNames: 'Ann' }))
  const { items, skipped } = await store.addMediaFiles(tree.id, [photoFile(srcDir, 'Wedding.JPEG'), photoFile(srcDir, 'scan.png'), photoFile(srcDir, 'notes.txt')])
  const withPhotos = addMedia(tree, items, { personId: person.id })
  await store.save(withPhotos)
  return { tree: withPhotos, person, items, skipped }
}

describe('tree storage', () => {
  it('copies supported images into the media folder and skips others', async () => {
    const store = new TreeStore(tmp(), 'test')
    const { tree, items, skipped } = await treeWithPhotos(store, tmp())
    expect(skipped).toEqual(['notes.txt'])
    expect(items.map((m) => m.mimeType)).toEqual(['image/jpeg', 'image/png'])
    expect(items[0].file).toMatch(/^med_\w+\.jpg$/)
    expect(items[0].originalName).toBe('Wedding.JPEG')
    expect(readdirSync(store.mediaDir(tree.id)).sort()).toEqual(items.map((m) => m.file).sort())
  })

  it('removes unused photo files when a tree is opened', async () => {
    const store = new TreeStore(tmp(), 'test')
    const { tree, items } = await treeWithPhotos(store, tmp())
    await store.save(removeMedia(tree, items[0].id))
    await store.load(tree.id)
    expect(readdirSync(store.mediaDir(tree.id))).toEqual([items[1].file])
  })

  it('exports and re-imports a tree with its photos', async () => {
    const store = new TreeStore(tmp(), 'test')
    const { tree, items } = await treeWithPhotos(store, tmp())
    const out = join(tmp(), 'Photo family.kindred.json')
    await store.exportTo(tree, out)
    const json = JSON.parse(readFileSync(out, 'utf8'))
    expect(json.mediaFolder).toBe('Photo family.media')
    expect(readdirSync(join(out, '..', 'Photo family.media')).sort()).toEqual(items.map((m) => m.file).sort())

    const other = new TreeStore(tmp(), 'test')
    const imported = await other.importFrom(out)
    expect(imported.warnings).toEqual([])
    expect(imported.tree.media).toHaveLength(2)
    expect(readFileSync(join(other.mediaDir(imported.tree.id), items[0].file), 'utf8')).toBe('fake image bytes')

    // Importing again into the same store makes a separate copy with its own photos.
    const again = await other.importFrom(out)
    expect(again.renamedId).toBe(true)
    expect(readdirSync(other.mediaDir(again.tree.id))).toHaveLength(2)
  })

  it('drops photos whose files are missing on import, with a warning', async () => {
    const store = new TreeStore(tmp(), 'test')
    const { tree, person } = await treeWithPhotos(store, tmp())
    const out = join(tmp(), 'x.kindred.json')
    await store.exportTo(tree, out)
    const { rmSync } = await import('node:fs')
    rmSync(join(out, '..', 'x.media', tree.media[0].file))
    const imported = await new TreeStore(tmp(), 'test').importFrom(out)
    expect(imported.tree.media).toHaveLength(1)
    expect(imported.warnings[0]).toMatch(/missing/)
    expect(imported.tree.people.find((p) => p.id === person.id)?.portraitMediaIds).toBeUndefined()
  })

  it('refuses media paths that escape the media folder', () => {
    const store = new TreeStore(tmp(), 'test')
    expect(store.mediaPath('tree_1', '../secret.json')).toBeNull()
    expect(store.mediaPath('../x', 'a.jpg')).toBeNull()
    expect(store.mediaPath('tree_1', 'med_1.jpg')).toMatch(/tree_1\.media/)
  })

  it('lists the media folder among files to trash', async () => {
    const store = new TreeStore(tmp(), 'test')
    const { tree } = await treeWithPhotos(store, tmp())
    expect(store.filesFor(tree.id).some((p) => p.endsWith('.media') && existsSync(p))).toBe(true)
  })
})
