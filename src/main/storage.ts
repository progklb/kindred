/**
 * Stores each tree ("profile") as its own human-readable JSON file, with its
 * photos in a folder beside it:
 *   <user data folder>/trees/<tree id>.kindred.json
 *   <user data folder>/trees/<tree id>.media/<photo and document files>
 * The on-disk layout is the same as an export, so a user can copy a tree file
 * and its .media folder out of this folder and they are already a valid export.
 */
import { promises as fs } from 'node:fs'
import { basename, dirname, extname, isAbsolute, join, normalize } from 'node:path'
import { FILE_EXTENSION, SAFE_FILE_NAME, mediaFolderFor, parseFile, serialize, type ParseResult } from '@shared/format'
import { newId, nowIso } from '@shared/ids'
import { DOCUMENT_TYPES, IMAGE_TYPES } from '@shared/media'
import type { DocumentItem, FamilyTree, Id, MediaItem, TreeSummary } from '@shared/model'

const exists = (p: string) => fs.access(p).then(() => true, () => false)
const SAFE_ID = /^[\w-]+$/

export class TreeStore {
  constructor(
    readonly dir: string,
    private readonly appVersion: string
  ) {}

  private pathFor(id: Id): string {
    if (!SAFE_ID.test(id)) throw new Error(`Invalid tree id: ${id}`)
    return join(this.dir, id + FILE_EXTENSION)
  }

  mediaDir(id: Id): string {
    if (!SAFE_ID.test(id)) throw new Error(`Invalid tree id: ${id}`)
    return join(this.dir, id + '.media')
  }

  /** Absolute path of a stored photo, or null if the names aren't safe. */
  mediaPath(treeId: string, file: string): string | null {
    if (!SAFE_ID.test(treeId) || !SAFE_FILE_NAME.test(file)) return null
    return join(this.mediaDir(treeId), file)
  }

  async ensureDir(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true })
  }

  async list(): Promise<TreeSummary[]> {
    await this.ensureDir()
    const files = (await fs.readdir(this.dir)).filter((f) => f.endsWith(FILE_EXTENSION))
    const summaries: TreeSummary[] = []
    for (const file of files) {
      try {
        const { tree } = parseFile(await fs.readFile(join(this.dir, file), 'utf8'))
        summaries.push({ id: tree.id, name: tree.name, description: tree.description, peopleCount: tree.people.length, updatedAt: tree.updatedAt })
      } catch (err) {
        console.warn(`Skipping unreadable tree file ${file}:`, err)
      }
    }
    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async exists(id: Id): Promise<boolean> {
    return exists(this.pathFor(id))
  }

  /** Loads a tree and tidies away photo files nothing refers to any more (e.g. photos deleted last session). */
  async load(id: Id): Promise<FamilyTree> {
    const { tree } = parseFile(await fs.readFile(this.pathFor(id), 'utf8'))
    await this.removeUnusedMedia(tree).catch((err) => console.warn('Media cleanup failed:', err))
    return tree
  }

  private async removeUnusedMedia(tree: FamilyTree): Promise<void> {
    const dir = this.mediaDir(tree.id)
    if (!(await exists(dir))) return
    const used = new Set([...tree.media.map((m) => m.file), ...tree.documents.map((d) => d.file)])
    for (const f of await fs.readdir(dir)) {
      if (!used.has(f)) await fs.rm(join(dir, f), { force: true })
    }
  }

  /** Writes atomically (temp file + rename) and keeps the previous version as .bak. */
  async save(tree: FamilyTree): Promise<void> {
    await this.ensureDir()
    const target = this.pathFor(tree.id)
    const tmp = target + '.tmp'
    await fs.writeFile(tmp, serialize(tree, this.appVersion, `${tree.id}.media`), 'utf8')
    await fs.copyFile(target, target + '.bak').catch(() => undefined)
    await fs.rename(tmp, target)
  }

  /** Copies image files into the tree's media folder. Unsupported files are skipped and reported. */
  async addMediaFiles(treeId: Id, paths: string[]): Promise<{ items: MediaItem[]; skipped: string[] }> {
    const dir = this.mediaDir(treeId)
    await fs.mkdir(dir, { recursive: true })
    const items: MediaItem[] = []
    const skipped: string[] = []
    for (const src of paths) {
      const ext = extname(src).toLowerCase()
      const mimeType = IMAGE_TYPES[ext]
      const stat = await fs.stat(src).catch(() => null)
      if (!mimeType || !stat?.isFile()) {
        skipped.push(basename(src))
        continue
      }
      const id = newId('med')
      const file = id + (ext === '.jpeg' ? '.jpg' : ext)
      await fs.copyFile(src, join(dir, file))
      items.push({ id, file, mimeType, originalName: basename(src), personIds: [], collectionIds: [], createdAt: nowIso() })
    }
    return { items, skipped }
  }

  /** Copies document files (mainly PDFs) into the tree's media folder. Unsupported files are skipped and reported. */
  async addDocumentFiles(treeId: Id, paths: string[]): Promise<{ items: DocumentItem[]; skipped: string[] }> {
    const dir = this.mediaDir(treeId)
    await fs.mkdir(dir, { recursive: true })
    const items: DocumentItem[] = []
    const skipped: string[] = []
    for (const src of paths) {
      const ext = extname(src).toLowerCase()
      const mimeType = DOCUMENT_TYPES[ext]
      const stat = await fs.stat(src).catch(() => null)
      if (!mimeType || !stat?.isFile()) {
        skipped.push(basename(src))
        continue
      }
      const id = newId('doc')
      const file = id + ext
      await fs.copyFile(src, join(dir, file))
      const originalName = basename(src)
      const title = basename(src, extname(src)).replace(/[_]+/g, ' ').trim() || originalName
      items.push({ id, file, mimeType, originalName, title, personIds: [], size: stat.size, createdAt: nowIso() })
    }
    return { items, skipped }
  }

  /** Writes the tree to `filePath` and copies its photos into a ".media" folder beside it. */
  async exportTo(tree: FamilyTree, filePath: string): Promise<void> {
    const folder = mediaFolderFor(filePath)
    const files = [...tree.media, ...tree.documents]
    if (files.length) {
      const outDir = join(dirname(filePath), folder)
      await fs.mkdir(outDir, { recursive: true })
      for (const m of files) {
        const src = join(this.mediaDir(tree.id), m.file)
        if (await exists(src)) await fs.copyFile(src, join(outDir, m.file))
      }
    }
    await fs.writeFile(filePath, serialize(tree, this.appVersion, folder), 'utf8')
  }

  /**
   * Reads an exported file, copies its photos into storage and saves it as a new tree.
   * Photos whose files can't be found are dropped with a warning.
   */
  async importFrom(filePath: string): Promise<ParseResult & { renamedId: boolean }> {
    const result = parseFile(await fs.readFile(filePath, 'utf8'))
    const { tree, warnings } = result
    const renamedId = await this.exists(tree.id)
    if (renamedId) tree.id = newId('tree')

    if (tree.media.length || tree.documents.length) {
      const folder = result.mediaFolder ? normalize(result.mediaFolder) : null
      const srcDir = folder && !isAbsolute(folder) && !folder.split(/[\\/]/).includes('..') ? join(dirname(filePath), folder) : null
      if (!srcDir) warnings.push('The file lists photos or documents but no usable "mediaFolder", so they were not imported.')
      const destDir = this.mediaDir(tree.id)
      await fs.mkdir(destDir, { recursive: true })
      const kept: MediaItem[] = []
      for (const m of tree.media) {
        const src = srcDir ? join(srcDir, m.file) : null
        if (src && (await exists(src))) {
          await fs.copyFile(src, join(destDir, m.file))
          kept.push(m)
        } else if (srcDir) {
          warnings.push(`Photo "${m.originalName ?? m.file}" was missing from ${result.mediaFolder}, so it was skipped.`)
        }
      }
      const keptDocs: DocumentItem[] = []
      for (const d of tree.documents) {
        const src = srcDir ? join(srcDir, d.file) : null
        if (src && (await exists(src))) {
          await fs.copyFile(src, join(destDir, d.file))
          keptDocs.push(d)
        } else if (srcDir) {
          warnings.push(`Document "${d.title}" was missing from ${result.mediaFolder}, so it was skipped.`)
        }
      }
      tree.documents = keptDocs
      const keptIds = new Set(kept.map((m) => m.id))
      tree.media = kept
      for (const p of tree.people) {
        if (!p.portraitMediaIds) continue
        p.portraitMediaIds = p.portraitMediaIds.filter((id) => keptIds.has(id))
        if (!p.portraitMediaIds.length) delete p.portraitMediaIds
      }
    }
    await this.save(tree)
    return { ...result, tree, warnings, renamedId }
  }

  /** Paths to move to the Trash when a tree is deleted. */
  filesFor(id: Id): string[] {
    const p = this.pathFor(id)
    return [p, p + '.bak', this.mediaDir(id)]
  }
}
