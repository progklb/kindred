import { BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
import { promises as fs } from 'node:fs'
import { IPC, type ImportResult, type ThemeSource } from '@shared/api'
import { FILE_EXTENSION, parseFile, serialize } from '@shared/format'
import { newId } from '@shared/ids'
import type { FamilyTree } from '@shared/model'
import type { TreeStore } from './storage'

function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'family-tree'
}

export function registerIpc(store: TreeStore, appVersion: string): void {
  const win = () => BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]

  ipcMain.handle(IPC.appVersion, () => appVersion)
  ipcMain.handle(IPC.listTrees, () => store.list())
  ipcMain.handle(IPC.loadTree, (_e, id: string) => store.load(id))
  ipcMain.handle(IPC.saveTree, (_e, tree: FamilyTree) => store.save(tree))

  ipcMain.handle(IPC.deleteTree, async (_e, id: string) => {
    for (const file of store.filesFor(id)) {
      const exists = await fs.access(file).then(() => true, () => false)
      if (exists) await shell.trashItem(file)
    }
  })

  ipcMain.handle(IPC.exportTree, async (_e, tree: FamilyTree) => {
    const { canceled, filePath } = await dialog.showSaveDialog(win(), {
      title: 'Export family tree',
      defaultPath: safeFileName(tree.name) + FILE_EXTENSION,
      filters: [{ name: 'Kindred tree (JSON)', extensions: ['json'] }]
    })
    if (canceled || !filePath) return null
    await fs.writeFile(filePath, serialize(tree, appVersion), 'utf8')
    return filePath
  })

  ipcMain.handle(IPC.importTree, async (): Promise<ImportResult | null> => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win(), {
      title: 'Import family tree',
      properties: ['openFile'],
      filters: [{ name: 'Kindred tree (JSON)', extensions: ['json'] }]
    })
    if (canceled || !filePaths[0]) return null
    const { tree, warnings } = parseFile(await fs.readFile(filePaths[0], 'utf8'))
    // Importing the same tree twice must never overwrite the existing copy.
    const renamedId = await store.exists(tree.id)
    if (renamedId) tree.id = newId('tree')
    await store.save(tree)
    return { tree, warnings, renamedId }
  })

  ipcMain.handle(IPC.revealDataFolder, async () => {
    await store.ensureDir()
    await shell.openPath(store.dir)
  })

  ipcMain.handle(IPC.setThemeSource, (_e, source: ThemeSource) => {
    nativeTheme.themeSource = source
    // Keep the Windows caption buttons readable in both themes.
    const w = win()
    if (process.platform === 'win32' && w) {
      w.setTitleBarOverlay({ color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors ? '#e8e2d4' : '#3a3530', height: 44 })
    }
  })
}
