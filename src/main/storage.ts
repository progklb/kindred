/**
 * Stores each tree ("profile") as its own human-readable JSON file:
 *   <user data folder>/trees/<tree id>.kindred.json
 * The on-disk file uses exactly the same format as an export, so a user can
 * copy a file out of this folder and it is already a valid export.
 */
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { FILE_EXTENSION, parseFile, serialize } from '@shared/format'
import type { FamilyTree, Id, TreeSummary } from '@shared/model'

export class TreeStore {
  constructor(
    readonly dir: string,
    private readonly appVersion: string
  ) {}

  private pathFor(id: Id): string {
    if (!/^[\w-]+$/.test(id)) throw new Error(`Invalid tree id: ${id}`)
    return join(this.dir, id + FILE_EXTENSION)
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
    return fs.access(this.pathFor(id)).then(() => true, () => false)
  }

  async load(id: Id): Promise<FamilyTree> {
    return parseFile(await fs.readFile(this.pathFor(id), 'utf8')).tree
  }

  /** Writes atomically (temp file + rename) and keeps the previous version as .bak. */
  async save(tree: FamilyTree): Promise<void> {
    await this.ensureDir()
    const target = this.pathFor(tree.id)
    const tmp = target + '.tmp'
    await fs.writeFile(tmp, serialize(tree, this.appVersion), 'utf8')
    await fs.copyFile(target, target + '.bak').catch(() => undefined)
    await fs.rename(tmp, target)
  }

  /** Returns the paths of the tree's files so the caller can move them to the Trash. */
  filesFor(id: Id): string[] {
    const p = this.pathFor(id)
    return [p, p + '.bak']
  }
}
