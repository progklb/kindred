import { contextBridge, ipcRenderer } from 'electron'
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
  setThemeSource: (source) => ipcRenderer.invoke(IPC.setThemeSource, source)
}

contextBridge.exposeInMainWorld('kindred', api)
