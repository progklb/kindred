// End-to-end smoke test: launches the built app with a throwaway data folder,
// builds a small family through the UI and saves screenshots.
// Usage: npm run build && npm run smoke [-- <screenshot folder>]
import { _electron as electron } from 'playwright-core'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const root = new URL('..', import.meta.url).pathname
const shots = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'kindred-shots-'))
const dataDir = mkdtempSync(join(tmpdir(), 'kindred-'))
const app = await electron.launch({ args: [root], cwd: root, env: { ...process.env, KINDRED_DATA_DIR: dataDir } })
const win = await app.firstWindow()
const errors = []
win.on('pageerror', (e) => errors.push(e.message))
win.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await win.setViewportSize({ width: 1280, height: 800 })
await win.waitForSelector('text=Welcome to Kindred')
await win.screenshot({ path: `${shots}/1-welcome.png` })
await win.click('text=Start my first tree')
await win.fill('input[placeholder="e.g. The Baker family"]', 'The Baynham family')
await win.click('text=Create tree')
await win.click('text=Add the first person')
await win.fill('.person-form input >> nth=0', 'Kevin')
await win.fill('.person-form input >> nth=1', 'Smith')
await win.click('.segmented button:text-is("Male")')
await win.fill('input[placeholder^="e.g. 1950"]', '14/7/1980')
await win.click('.modal-footer .btn-primary')
const add = async (label, given, surname, sex, birth, deceased) => {
  await win.click(`.panel .add-link:has-text("${label}")`)
  await win.fill('.person-form input >> nth=0', given)
  await win.fill('.person-form input >> nth=1', surname)
  await win.click(`.segmented button:text-is("${sex}")`)
  if (deceased) await win.click('.segmented button:has-text("Deceased")')
  if (birth) await win.fill('input[placeholder^="e.g. 1950"] >> nth=0', birth)
  await win.click('text=Add to tree')
}
await add('Add parent', 'Margaret', 'Smith', 'Female', '1952')
await add('Add parent', 'Robert', 'Smith', 'Male', 'Mar 1949', true)
await add('Add sibling', 'Claire', 'Smith', 'Female', '1983')
await add('Add partner', 'Sarah', 'Jones', 'Female', '1982')
await add('Add child', 'Oliver', 'Smith', 'Male', '2010')
await add('Add child', 'Emma', 'Smith', 'Female', '2013')
await win.click('.chip-main:has-text("Margaret")')
await add('Add parent', 'Edith', 'Brown', 'Female', 'about 1925', true)
await win.click('.chip-main:has-text("Kevin")')
await win.waitForTimeout(600)
await win.screenshot({ path: `${shots}/2-tree-light.png` })
await win.click('.theme-toggle button[title="Dark"]')
await win.waitForTimeout(300)
await win.screenshot({ path: `${shots}/3-tree-dark.png` })
await win.click('.panel .btn-primary:has-text("Edit")')
await win.waitForTimeout(200)
await win.screenshot({ path: `${shots}/4-edit-dark.png` })
await win.keyboard.press('Escape')
await win.click('text=My trees')
await win.waitForTimeout(500)
await win.screenshot({ path: `${shots}/5-trees-dark.png` })
// Import the documented example and export it again (file dialogs are stubbed).
const example = join(root, 'docs/example.kindred.json')
const exported = join(dataDir, 'exported.kindred.json')
await app.evaluate(({ dialog }, [open, save]) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [open] })
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: save })
}, [example, exported])
await win.click('.trees-head button:has-text("Import")')
await win.waitForSelector('.tree-card:has-text("Example family")')
await win.click('.tree-card:has-text("Example family")')
await win.waitForSelector('.person-card:has-text("Gwen Hughes")')
await win.waitForTimeout(500)
await win.screenshot({ path: `${shots}/6-imported-dark.png` })
await win.click('.topbar button:has-text("Export")')
await win.waitForSelector('.toast:has-text("Exported")')
const { readFileSync } = await import('node:fs')
const out = JSON.parse(readFileSync(exported, 'utf8'))
if (out.format !== 'kindred.family-tree' || out.tree.people.length !== 5) errors.push('Exported file looks wrong')

await app.close()
console.log(`Screenshots: ${shots}`)
if (errors.length) {
  console.error('Errors in the app window:', errors)
  process.exit(1)
}
console.log('Smoke test passed.')
