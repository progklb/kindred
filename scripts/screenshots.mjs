// Captures the README and release screenshots from the real app, using an
// invented family and drawn (not photographed) pictures. Your own trees are never touched.
// Usage: npm run build && npm run screenshots
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, 'docs/screenshots')
const dataDir = mkdtempSync(join(tmpdir(), 'kindred-demo-'))
const trees = join(dataDir, 'trees')
const media = join(trees, 'tree_demo.media')
mkdirSync(media, { recursive: true })
mkdirSync(out, { recursive: true })

// ---------- the invented family ----------
const at = (daysAgo) => new Date(Date.now() - daysAgo * 86400e3).toISOString()
const person = (id, givenNames, surname, sex, birth, extra = {}) => ({
  id, givenNames, surname, sex, isLiving: !extra.death, birth: { date: birth, ...(extra.place && { place: extra.place }) },
  createdAt: at(30), updatedAt: at(1),
  ...(extra.death && { death: { date: extra.death } }),
  ...(extra.birthSurname && { birthSurname: extra.birthSurname }),
  ...(extra.notes && { notes: extra.notes }),
  ...(extra.portraits && { portraitMediaIds: extra.portraits })
})
const people = [
  person('clara', 'Clara Rose', 'Ashworth', 'female', '1986-05-14', { place: 'York, England', portraits: ['p_clara', 'p_clara2'], notes: 'Named after both of her grandmothers’ favourite flowers. Started this tree after finding Grandad’s letters in the attic.' }),
  person('daniel', 'Daniel', 'Reyes', 'male', '1984-11-02', { portraits: ['p_daniel'] }),
  person('isla', 'Isla', 'Reyes', 'female', '2014-03-09', { portraits: ['p_isla'] }),
  person('theo', 'Theo', 'Reyes', 'male', '2017-08-21', { portraits: ['p_theo'] }),
  person('james', 'James', 'Ashworth', 'male', '1983-01-30', { portraits: ['p_james'] }),
  person('helen', 'Helen', 'Ashworth', 'female', '1958-07-19', { birthSurname: 'Whitaker', portraits: ['p_helen'] }),
  person('michael', 'Michael', 'Ashworth', 'male', '1955-02-11', { portraits: ['p_michael'] }),
  person('rose', 'Rose', 'Whitaker', 'female', '1932', { death: '2015', portraits: ['p_rose'] }),
  person('arthur', 'Arthur', 'Whitaker', 'male', '1926', { death: '1998', portraits: ['p_arthur'] }),
  person('dorothy', 'Dorothy', 'Ashworth', 'female', '1931', { death: '2011', portraits: ['p_dorothy'] }),
  person('george', 'George', 'Ashworth', 'male', '1928', { death: '2004', notes: 'George Ashworth was a signalman, gardener and tireless letter-writer who spent most of his life within a mile of Mill Lane. Much of what we know comes from the letters Clara found in the attic: https://example.org/ashworth-letters\n\nEarly life\n\n• Born in 1928, the youngest of four, above his father\'s bakery on Church Street.\n• Left school at fourteen to work on the railway, first as a porter and then in the signal box at Thornbury Junction.\n• Remembered by his sister as "the one who always had a pencil behind his ear".\n\n---\n\nThe railway years\n\nGeorge worked the signal box for thirty-one years. His logbooks survive, and they record snowstorms, late trains and, in 1963, the night the line flooded and he walked four miles to warn the next station.\n\nHe met Dorothy at a dance at the Railway Institute in 1950. They married two years later at St Mary\'s and moved into the house on Mill Lane, where they stayed for the rest of their lives.\n\nLater life\n\n• Retired in 1990 and turned the back garden into an allotment that won the village show three years running.\n• Wrote to each of his grandchildren every month, always with a drawing in the corner.\n• Kept bees, badly, by his own account.\n\nSources\n\nThe family Bible, George\'s logbooks (1959–1990), and letters held by Clara. See also [the village history society](https://example.org/thornbury-history).' })
]
let n = 0
const child = (childId, ...parents) => parents.map((parentId) => ({ id: `rel_${++n}`, type: 'parent-child', parentId, childId, kind: 'biological' }))
const couple = (a, b) => ({ id: `rel_${++n}`, type: 'partnership', partnerIds: [a, b], kind: 'marriage' })
const relationships = [
  ...child('clara', 'helen', 'michael'), ...child('james', 'helen', 'michael'),
  ...child('helen', 'rose', 'arthur'), ...child('michael', 'dorothy', 'george'),
  ...child('isla', 'clara', 'daniel'), ...child('theo', 'clara', 'daniel'),
  couple('clara', 'daniel'), couple('helen', 'michael'), couple('rose', 'arthur'), couple('dorothy', 'george')
]
const note = (id, text, personId, color = 'yellow', done = false) => ({ id, text, ...(personId && { personId }), done, color, createdAt: at(10 - id.length), ...(done && { doneAt: at(1) }) })
const notes = [
  note('n_1', 'Scan the photos in Grandad’s army album', 'arthur'),
  note('n_2', 'Find Nan Rose’s brothers and sisters: 1939 register?', 'rose', 'pink'),
  note('n_3', 'Ask Mum which church she and Dad married in', 'helen', 'green'),
  note('n_4', 'Add Theo’s school photos', 'theo', 'blue'),
  note('n_5', 'Look for the Ashworths in the 1921 census'),
  note('n_6', 'Add Isla’s birth details', 'isla', 'yellow', true)
]
const collections = [
  { id: 'col_family', name: 'Family photos', personIds: [], createdAt: at(20) },
  { id: 'col_youth', name: "Dad's youth", description: 'Michael growing up on the Yorkshire coast, 1955 to 1975.', personIds: ['michael'], createdAt: at(20) },
  { id: 'col_child', name: 'Childhood memories', description: 'Clara and James as children.', personIds: ['clara', 'james'], createdAt: at(20) }
]

// ---------- drawn pictures ----------
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`
const face = ({ bg, skin, hair, top, long, beard, glasses }) => svg(600, 600, `
  <rect width="600" height="600" fill="${bg}"/><circle cx="300" cy="290" r="245" fill="#fff" opacity=".13"/>
  ${long ? `<path d="M150 270a150 160 0 0 1 300 0v190H150z" fill="${hair}"/>` : ''}
  <path d="M70 620c0-130 100-180 230-180s230 50 230 180z" fill="${top}"/>
  <path d="M250 370h100v85a50 45 0 0 1-100 0z" fill="${skin}"/><path d="M250 400q50 45 100 0v22q-50 40-100 0z" opacity=".12"/>
  <ellipse cx="300" cy="290" rx="118" ry="140" fill="${skin}"/>
  ${beard ? `<path d="M184 310q10 125 116 125t116-125q-30 50-116 50t-116-50z" fill="${hair}"/>` : ''}
  <path d="M176 280q-8-150 124-155t124 155q-25-75-85-95-75 45-163 95z" fill="${hair}"/>
  <circle cx="255" cy="295" r="10" fill="#2b2620"/><circle cx="345" cy="295" r="10" fill="#2b2620"/>
  ${glasses ? '<g fill="none" stroke="#3a3530" stroke-width="7"><circle cx="255" cy="295" r="35"/><circle cx="345" cy="295" r="35"/><path d="M290 295h20"/></g>' : ''}
  <path d="M262 362q38 32 76 0" fill="none" stroke="#8d4a3f" stroke-width="8" stroke-linecap="round"/>`)
const fig = (x, y, s, top, hair, skin) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-34 150V45q0-40 34-40t34 40v105z" fill="${top}"/><circle cy="-28" r="29" fill="${skin}"/><path d="M-30-28a30 32 0 0 1 60 0q-30-22-60 0z" fill="${hair}"/></g>`
const S1 = '#f0c9a6', S2 = '#c98f62'
const sea = (sky, people, tint = '') => svg(900, 640, `<rect width="900" height="640" fill="${sky}"/><circle cx="710" cy="130" r="62" fill="#ffe3a3"/>
  <rect y="290" width="900" height="130" fill="#4f93a8"/><path d="M0 420q225-30 450 0t450 0v220H0z" fill="#e8cf9c"/><path d="M0 300l190-90 140 80v10H0z" fill="#6f8f6b"/>${people}${tint}`)
const garden = (people, tint = '') => svg(900, 640, `<rect width="900" height="640" fill="#cfe3e6"/><path d="M0 400q450-70 900 0v240H0z" fill="#7da36b"/>
  <path d="M560 400V230l120-95 120 95v170z" fill="#b5674f"/><path d="M535 240l145-118 145 118z" fill="#5c463b"/><rect x="650" y="310" width="60" height="85" fill="#f3e5c8"/>
  <rect x="148" y="250" width="34" height="170" fill="#6b4c35"/><circle cx="165" cy="200" r="112" fill="#4f7f55"/>${people}${tint}`)
const hills = (people, tint = '') => svg(900, 640, `<rect width="900" height="640" fill="#f2d2ad"/><path d="M0 400L220 180l180 200 190-240 310 290v210H0z" fill="#8793a8"/>
  <path d="M0 450q240-110 480-20t420-30v240H0z" fill="#5f8064"/>${people}${tint}`)
const sepia = '<rect width="900" height="640" fill="#8a5a24" opacity=".42" style="mix-blend-mode:color"/><rect width="900" height="640" fill="#f3dcae" opacity=".22"/>'

const art = []
const add = (id, pic, personIds = [], extra = {}) => art.push({ id, pic, item: { id, file: `${id}.png`, mimeType: 'image/png', personIds, collectionIds: [], createdAt: at(15), ...extra } })
add('p_clara', face({ bg: '#8fb3a1', skin: S1, hair: '#7a3f22', top: '#2f6b4f', long: true }), ['clara'], { date: '2023', description: 'Clara at home' })
add('p_clara2', face({ bg: '#d9b48a', skin: S1, hair: '#8a4a29', top: '#b4463c', long: true, glasses: true }), ['clara'], { date: '2008', description: 'Graduation summer' })
add('p_daniel', face({ bg: '#c9b79a', skin: S2, hair: '#2b2220', top: '#3c5a7d', beard: true }), ['daniel'])
add('p_isla', face({ bg: '#e2b7bd', skin: '#dcae83', hair: '#4a2c1d', top: '#d18a3c', long: true }), ['isla'])
add('p_theo', face({ bg: '#9dc0d6', skin: '#dcae83', hair: '#3b251a', top: '#c65f4a' }), ['theo'])
add('p_james', face({ bg: '#b3bfa0', skin: S1, hair: '#6b4128', top: '#52606b', glasses: true }), ['james'])
add('p_helen', face({ bg: '#c8a9b5', skin: S1, hair: '#b9aa98', top: '#6d4c73', long: true }), ['helen'])
add('p_michael', face({ bg: '#93a7bb', skin: S1, hair: '#9b9890', top: '#30475e', glasses: true }), ['michael'])
add('p_rose', face({ bg: '#b8a98f', skin: '#e3c3a3', hair: '#e0dcd2', top: '#877b68' }), ['rose'])
add('p_arthur', face({ bg: '#a89a82', skin: '#dfbf9f', hair: '#75695a', top: '#51483d', beard: true }), ['arthur'])
add('p_dorothy', face({ bg: '#bcae95', skin: '#e3c3a3', hair: '#8d8172', top: '#6f6656', long: true, glasses: true }), ['dorothy'])
add('m_beach', sea('#bfe0ea', fig(340, 430, .95, '#2f6b4f', '#7a3f22', S1) + fig(440, 420, 1, '#3c5a7d', '#2b2220', S2) + fig(525, 475, .65, '#d18a3c', '#4a2c1d', '#dcae83') + fig(590, 490, .52, '#c65f4a', '#3b251a', '#dcae83')),
  ['clara', 'daniel', 'isla', 'theo'], { date: '2022-08', description: 'Whitby beach with the children\nThe one warm day of the holiday. Theo refused to leave without his bucket of crabs.', collectionIds: ['col_family'] })
add('m_wed', garden(fig(360, 400, 1.15, '#ffffff', '#7a3f22', S1) + fig(455, 395, 1.2, '#31363d', '#2b2220', S2)), ['clara', 'daniel'], { date: '2011-06-18', description: 'Our wedding day, in Mum and Dad’s garden', collectionIds: ['col_family'] })
add('m_kids', garden(fig(330, 470, .7, '#b4463c', '#8a4a29', S1) + fig(430, 455, .8, '#52606b', '#6b4128', S1)), ['clara', 'james'], { date: '1993', dateQualifier: 'about', description: 'Me and James outside the old house', collectionIds: ['col_child'] })
add('m_hike', hills(fig(400, 440, .95, '#6d4c73', '#7b5a42', S1) + fig(500, 435, 1, '#30475e', '#4e3a2c', S1) + fig(330, 500, .6, '#b4463c', '#8a4a29', S1)), ['helen', 'michael', 'clara'], { date: '1992-07', description: 'Climbing Roseberry Topping', collectionIds: ['col_child', 'col_family'] })
add('m_dad1', sea('#d8cfb8', fig(450, 430, .75, '#6a5c48', '#3c2f25', S1), sepia), ['michael'], { date: '1963', description: 'Dad at Scarborough, aged eight', collectionIds: ['col_youth'] })
add('m_dad2', hills(fig(420, 430, 1, '#57503f', '#3c2f25', S1) + fig(530, 440, .95, '#776a52', '#54463a', S1), sepia), ['michael', 'george'], { date: '1971', dateQualifier: 'about', description: 'Walking the moors with Grandad', collectionIds: ['col_youth'] })
add('m_dad3', garden(fig(350, 410, 1, '#6a5c48', '#75695a', S1) + fig(445, 415, .95, '#8b7c62', '#8d8172', S1) + fig(520, 470, .6, '#57503f', '#3c2f25', S1), sepia), ['michael', 'dorothy', 'george'], { date: '1959', description: 'Outside the house on Mill Lane', collectionIds: ['col_youth', 'col_family'] })

// Invented documents, printed to PDF by the app once it's running.
const page = (title, kicker, body) => `<html><head><title>${title}</title></head><body style="font-family: Georgia, serif; margin: 56px 64px; color: #222">
  <div style="font: 600 11px Helvetica, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #8a6d3b">${kicker}</div>
  <h1 style="font-size: 30px; margin: 8px 0 18px">${title}</h1>${body}</body></html>`
const para = (t) => `<p style="font-size: 15px; line-height: 1.6; margin: 0 0 14px">${t}</p>`
const docs = [
  { id: 'd_signal', title: 'Thornbury Junction signal box, 1963', personIds: ['george'], date: '1963-02', sourceUrl: 'https://example.org/thornbury/signal-box',
    description: 'Local history society page about the night of the flood. Mentions George by name.',
    html: page('The night the line flooded', 'Thornbury Local History Society', para('On the night of 14 February 1963, heavy rain brought the river over the embankment north of Thornbury Junction.') + para('Signalman George Ashworth, finding the telephone line dead, walked four miles along the track to warn the next station. No train was lost.') + para('This account was collected from railway staff in 1988. Every name and place here is invented for the Kindred screenshots.')) },
  { id: 'd_logbook', title: 'Signal box logbook, winter 1962–63', personIds: ['george'], date: '1963', dateQualifier: 'about',
    description: 'Scanned pages from George’s logbook.',
    html: page('Logbook extracts', 'Thornbury Junction', para('Snow on the line from 6 a.m. Up goods held 40 minutes.') + para('Points frozen; cleared with hot ashes. Down passenger away 7:52.')) },
  { id: 'd_obit', title: 'Obituary, Thornbury Gazette', personIds: ['george', 'dorothy'], date: '2004-10', sourceUrl: 'https://example.org/gazette/obituaries/ashworth',
    html: page('George Ashworth, 1928–2004', 'Thornbury Gazette', para('Signalman, gardener and letter-writer, George Ashworth has died at home on Mill Lane, aged 76.') + para('He is survived by his son Michael, his grandchildren Clara and James, and two great-grandchildren.')) }
]
docs.push(
  { id: 'd_wedding', title: 'Wedding notice, Whitaker and Holt', personIds: ['arthur', 'rose'], date: '1951-06', sourceUrl: 'https://example.org/gazette/1951/notices',
    description: 'Newspaper notice of Arthur and Rose’s wedding at St Mary’s.', html: page('Marriages', 'Thornbury Gazette, June 1951', para('Whitaker–Holt. At St Mary’s, Arthur Whitaker to Rose Holt. Invented for the Kindred screenshots.')) },
  { id: 'd_census', title: '1921 census search notes', personIds: [], description: 'Ashworth households to check.',
    html: page('1921 census: Ashworths to check', 'Research notes', para('Church Street bakery household; Mill Lane cottages. Invented for the Kindred screenshots.')) }
)
const docItems = docs.map(({ html, ...d }) => ({ ...d, file: `${d.id}.pdf`, mimeType: 'application/pdf', originalName: `${d.title}.pdf`, size: 48000, createdAt: at(4) }))

const writeTree = (tree, folder) => writeFileSync(join(trees, `${tree.id}.kindred.json`), JSON.stringify({
  format: 'kindred.family-tree', schemaVersion: 5, mediaFolder: folder, tree: { relationships: [], media: [], collections: [], notes: [], documents: [], createdAt: at(30), ...tree }
}))
writeTree({ id: 'tree_demo', name: 'The Ashworth family', description: 'My side, back to the 1920s', homePersonId: 'clara', people, relationships, collections, notes, documents: docItems, media: art.map((a) => a.item), updatedAt: at(0) }, 'tree_demo.media')
writeTree({ id: 'tree_reyes', name: 'The Reyes family', description: 'Daniel’s side', people: people.slice(1, 4), updatedAt: at(2) })
writeTree({ id: 'tree_friend', name: 'Okafor family history', description: 'Helping Ada with hers', people: people.slice(0, 2), updatedAt: at(5) })

// ---------- capture ----------
const errors = []
let app
try {
  app = await electron.launch({ args: ['--force-device-scale-factor=2', root], cwd: root, env: { ...process.env, KINDRED_DATA_DIR: dataDir } })
  const win = await app.firstWindow()
  win.on('pageerror', (e) => errors.push(e.message))
  win.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await win.setViewportSize({ width: 1440, height: 900 })
  for (const d of docs) {
    const pdf = await app.evaluate(async ({ BrowserWindow }, html) => {
      const w = new BrowserWindow({ show: false })
      await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
      const out = await w.webContents.printToPDF({ pageSize: 'A4' })
      w.destroy()
      return out.toString('base64')
    }, d.html)
    writeFileSync(join(media, `${d.id}.pdf`), Buffer.from(pdf, 'base64'))
  }
  for (const { id, pic } of art) {
    const url = await win.evaluate(async (src) => {
      const img = new Image()
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src)
      await img.decode()
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
      c.getContext('2d').drawImage(img, 0, 0)
      return c.toDataURL('image/png')
    }, pic)
    writeFileSync(join(media, `${id}.png`), Buffer.from(url.split(',')[1], 'base64'))
  }
  const shot = async (name) => {
    await win.mouse.move(720, 899)
    await win.waitForTimeout(700)
    const broken = await win.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth).length)
    if (broken) errors.push(`${name}: ${broken} broken image(s)`)
    await win.screenshot({ path: join(out, `${name}.png`) })
  }
  const theme = (t) => win.click(`.theme-toggle button[title="${t}"]`)
  await theme('Light')
  await win.waitForSelector('.tree-card >> nth=2')
  await shot('my-trees')
  await win.click('.tree-card:has-text("Ashworth")')
  await win.waitForSelector('.person-card.role-focus .avatar img')
  await win.waitForTimeout(600)
  await win.click('.canvas-controls button:has-text("Fit")')
  await shot('family-tree-light')
  const card = win.locator('.person-card:has-text("Helen")').first()
  const box = await card.boundingBox()
  await card.click({ button: 'right', position: { x: box.width - 40, y: box.height - 14 } })
  await win.waitForSelector('.context-menu')
  await shot('notes-and-todos')
  await win.keyboard.press('Escape')
  await theme('Dark')
  await shot('family-tree-dark')
  await win.click('.people-list button:has-text("George")')
  // Widen the panel the way a person would: drag its left edge.
  const edge = await win.locator('.panel-resize').boundingBox()
  await win.mouse.move(edge.x, edge.y + 400)
  await win.mouse.down()
  await win.mouse.move(edge.x - 140, edge.y + 400, { steps: 5 })
  await win.mouse.up()
  await shot('life-story-panel')
  await win.click('.panel .read-more')
  await shot('life-story-dark')
  await win.keyboard.press('Escape')
  await shot('documents-panel')
  await win.click('.panel .doc-row:has-text("signal box, 1963")')
  await win.waitForSelector('.doc-frame')
  await win.waitForTimeout(1500)
  await shot('document-viewer')
  await win.keyboard.press('Escape')
  await win.click('.mode-switch button:has-text("Documents")')
  await win.waitForSelector('.doc-card')
  await shot('documents-tab')
  await win.click('.mode-switch button:has-text("Family tree")')
  await win.mouse.dblclick(edge.x - 140, edge.y + 400)
  await theme('Light')
  await win.click('.people-list button:has-text("Clara")')
  await win.click('.panel .btn-primary:has-text("Edit")')
  await win.evaluate(() => document.activeElement.blur())
  await shot('edit-person')
  await win.keyboard.press('Escape')
  await win.click('.mode-switch button:has-text("Photos")')
  await shot('photo-library')
  await win.click('.library-main .photo-grid button[title^="Whitby"]')
  await shot('photo-viewer')
  await win.keyboard.press('Escape')
  await theme('Dark')
  await win.click('.lib-list button:has-text("Dad\'s youth")')
  await shot('photo-collection-dark')
} finally {
  await app?.close()
  rmSync(dataDir, { recursive: true, force: true })
}
if (errors.length) {
  console.error(errors)
  process.exit(1)
}
console.log(`Saved screenshots to ${out}`)
