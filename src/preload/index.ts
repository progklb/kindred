import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC, type KindredApi } from '@shared/api'

const api: KindredApi = {
  appVersion: () => ipcRenderer.invoke(IPC.appVersion),
  listTrees: () => ipcRenderer.invoke(IPC.listTrees),
  loadTree: (id) => ipcRenderer.invoke(IPC.loadTree, id),
  saveTree: (tree) => ipcRenderer.invoke(IPC.saveTree, tree),
  deleteTree: (id) => ipcRenderer.invoke(IPC.deleteTree, id),
  exportTree: (tree) => ipcRenderer.invoke(IPC.exportTree, tree),
  importTree: () => ipcRenderer.invoke(IPC.importTree),
  revealDataFolder: () => ipcRenderer.invoke(IPC.revealDataFolder),
  setThemeSource: (source) => ipcRenderer.invoke(IPC.setThemeSource, source),
  choosePhotos: (treeId) => ipcRenderer.invoke(IPC.choosePhotos, treeId),
  addPhotoFiles: (treeId, paths) => ipcRenderer.invoke(IPC.addPhotoFiles, treeId, paths),
  chooseDocuments: (treeId) => ipcRenderer.invoke(IPC.chooseDocuments, treeId),
  addDocumentFiles: (treeId, paths) => ipcRenderer.invoke(IPC.addDocumentFiles, treeId, paths),
  openDocument: (treeId, file) => ipcRenderer.invoke(IPC.openDocument, treeId, file),
  saveDocumentCopy: (treeId, file, name) => ipcRenderer.invoke(IPC.saveDocumentCopy, treeId, file, name),
  pathForFile: (file) => webUtils.getPathForFile(file)
}

contextBridge.exposeInMainWorld('kindred', api)
