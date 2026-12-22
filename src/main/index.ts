import { app, BrowserWindow, nativeTheme, net, protocol, shell } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { MEDIA_SCHEME } from '@shared/media'
import { TreeStore } from './storage'
import { registerIpc } from './ipc'

app.setName('Kindred')
// Lets tests (and power users) keep trees in a different folder.
if (process.env['KINDRED_DATA_DIR']) app.setPath('userData', process.env['KINDRED_DATA_DIR'])

// Photos are shown through kindred-media://media/<treeId>/<file>, which only serves
// files inside a tree's media folder.
protocol.registerSchemesAsPrivileged([{ scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }])

function createWindow(): void {
  const isMac = process.platform === 'darwin'
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'Kindred',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#14171a' : '#f6f1e7',
    // A clean, frameless-looking title bar that keeps native window controls.
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    titleBarOverlay: isMac ? undefined : { color: '#00000000', symbolColor: '#888888', height: 44 },
    trafficLightPosition: { x: 16, y: 15 },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Lets attached PDFs show in the app's built-in PDF viewer.
      plugins: true
    }
  })

  win.once('ready-to-show', () => win.show())

  // Links open in the user's browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e) => e.preventDefault())

  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  const store = new TreeStore(join(app.getPath('userData'), 'trees'), app.getVersion())
  registerIpc(store, app.getVersion())
  protocol.handle(MEDIA_SCHEME, (req) => {
    const [, treeId, file] = new URL(req.url).pathname.split('/').map(decodeURIComponent)
    const path = treeId && file ? store.mediaPath(treeId, file) : null
    if (!path) return new Response('Not found', { status: 404 })
    return net.fetch(pathToFileURL(path).toString())
  })
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
