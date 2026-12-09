/**
 * The bridge between the window (renderer) and the app process (main).
 * The preload script exposes an object of this shape as `window.kindred`.
 * Add a method here, implement it in src/main/ipc.ts, and expose it in src/preload.
 */
import type { FamilyTree, Id, TreeSummary } from './model'

export type ThemeSource = 'system' | 'light' | 'dark'

export interface ImportResult {
  tree: FamilyTree
  warnings: string[]
  /** True when the imported tree's id clashed with an existing tree and was given a new one. */
  renamedId: boolean
}

export interface KindredApi {
  appVersion: () => Promise<string>
  listTrees: () => Promise<TreeSummary[]>
  loadTree: (id: Id) => Promise<FamilyTree>
  saveTree: (tree: FamilyTree) => Promise<void>
  /** Moves the tree's file to the system Trash/Recycle Bin. */
  deleteTree: (id: Id) => Promise<void>
  /** Shows a Save dialog. Resolves to the saved path, or null if cancelled. */
  exportTree: (tree: FamilyTree) => Promise<string | null>
  /** Shows an Open dialog and adds the chosen file as a new tree. Null if cancelled. */
  importTree: () => Promise<ImportResult | null>
  revealDataFolder: () => Promise<void>
  setThemeSource: (source: ThemeSource) => Promise<void>
}

export const IPC = {
  appVersion: 'app:version',
  listTrees: 'trees:list',
  loadTree: 'trees:load',
  saveTree: 'trees:save',
  deleteTree: 'trees:delete',
  exportTree: 'trees:export',
  importTree: 'trees:import',
  revealDataFolder: 'app:reveal-data',
  setThemeSource: 'app:theme'
} as const satisfies Record<keyof KindredApi, string>
