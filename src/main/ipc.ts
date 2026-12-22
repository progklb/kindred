import { BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
import { promises as fs } from 'node:fs'
import { IPC, type ImportResult, type ThemeSource } from '@shared/api'
import { FILE_EXTENSION } from '@shared/format'
import { DOCUMENT_EXTENSIONS, IMAGE_EXTENSIONS } from '@shared/media'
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
    await store.exportTo(tree, filePath)
    return filePath
  })

  ipcMain.handle(IPC.importTree, async (): Promise<ImportResult | null> => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win(), {
      title: 'Import family tree',
      properties: ['openFile'],
      filters: [{ name: 'Kindred tree (JSON)', extensions: ['json'] }]
    })
    if (canceled || !filePaths[0]) return null
    // Importing the same tree twice never overwrites the existing copy: it gets a new id.
    const { tree, warnings, renamedId } = await store.importFrom(filePaths[0])
    return { tree, warnings, renamedId }
  })

  ipcMain.handle(IPC.choosePhotos, async (_e, treeId: string) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win(), {
      title: 'Add photos',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: IMAGE_EXTENSIONS }]
    })
    if (canceled) return { items: [], skipped: [] }
    return store.addMediaFiles(treeId, filePaths)
  })

  ipcMain.handle(IPC.addPhotoFiles, (_e, treeId: string, paths: string[]) => store.addMediaFiles(treeId, paths))

  ipcMain.handle(IPC.chooseDocuments, async (_e, treeId: string) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win(), {
      title: 'Add documents',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Documents', extensions: DOCUMENT_EXTENSIONS }, { name: 'PDF', extensions: ['pdf'] }]
    })
    if (canceled) return { items: [], skipped: [] }
    return store.addDocumentFiles(treeId, filePaths)
  })

  ipcMain.handle(IPC.addDocumentFiles, (_e, treeId: string, paths: string[]) => store.addDocumentFiles(treeId, paths))

  // Opens a stored document in the computer's own app for it (Preview, Word…).
  ipcMain.handle(IPC.openDocument, async (_e, treeId: string, file: string) => {
    const path = store.mediaPath(treeId, file)
    if (!path) throw new Error('Not a stored document')
    const error = await shell.openPath(path)
    if (error) throw new Error(error)
  })

  // Saves a copy of a stored document wherever the user picks.
  ipcMain.handle(IPC.saveDocumentCopy, async (_e, treeId: string, file: string, suggestedName: string) => {
    const path = store.mediaPath(treeId, file)
    if (!path) throw new Error('Not a stored document')
    const { canceled, filePath } = await dialog.showSaveDialog(win(), { title: 'Save a copy', defaultPath: safeFileName(suggestedName) })
    if (canceled || !filePath) return null
    await fs.copyFile(path, filePath)
    return filePath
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
