# Kindred

A friendly personal family tree app for Mac and Windows.

![The family view, centred on one person, with their details and photos alongside](docs/screenshots/family-tree-light.png)

- Keep several **separate trees** (for example one per side of the family).
- Build the tree by clicking **Add parent / partner / child / sibling** on anyone.
- A **family view** centred on one person: ancestors above, partners and
  siblings alongside, children and grandchildren below. Click anyone to centre on them.
- **Photos**: give each person one or more portraits, describe and date
  every photo, tag who's in it, and group photos into collections such as
  "Family photos" or "Dad's youth". Browse everything in the Photos view.
- **Documents**: attach PDFs and other files to anyone, such as saved web
  pages, certificates or reports, each with a title, date, source link and
  notes. PDFs open right inside Kindred. Drag files onto a person to attach them,
  and find everything in the Documents tab.
- **Sticky notes and to-dos**: right-click anyone to leave yourself a note
  ("scan Grandad's army album"). It sticks to their card in the tree and shows in a
  to-do list you can tick off. Right-click empty space for a general note.
- **Life stories**: paste in a long biography and Kindred lays it out with
  paragraphs, headings, lists and clickable links. Long stories open in a
  wide reading view, and you can drag the person panel wider.
- Forgiving dates: type `1950`, `Mar 1950`, `12/03/1950` or `about 1925`.
- **Undo/redo**, automatic saving, search, and light/dark themes (or follow the system).
- **Export/import** as readable JSON (plus a folder of photos) that's documented for people and AI tools
  ([docs/FORMAT.md](docs/FORMAT.md)).

## Screenshots

The family and pictures shown here are invented.

| | |
|---|---|
| **Sticky notes and to-dos**<br>![Notes stuck to people's cards, a to-do list and the right-click menu](docs/screenshots/notes-and-todos.png) | **Dark theme**<br>![Family view in the dark theme](docs/screenshots/family-tree-dark.png) |
| **Photo library**<br>![All photos in a tree, with collections listed at the side](docs/screenshots/photo-library.png) | **Photo details**<br>![A photo with its description, date, tagged people and collections](docs/screenshots/photo-viewer.png) |
| **Collections**<br>![A photo collection called Dad's youth, in the dark theme](docs/screenshots/photo-collection-dark.png) | **Separate trees**<br>![Home screen listing three separate trees](docs/screenshots/my-trees.png) |
| **Documents**<br>![A PDF open beside its title, date, source and the people it's about](docs/screenshots/document-viewer.png) | **The Documents tab**<br>![Every document in the tree, by person, with search](docs/screenshots/documents-tab.png) |
| **Editing a person**<br>![The form for editing a person's details](docs/screenshots/edit-person.png) |  |

## Running it

You need [Node.js](https://nodejs.org/) 22 or newer.

```bash
git clone https://github.com/progklb/kindred.git
cd kindred
npm install
npm run dev
```

`npm run dev` opens the app with live reloading while you change the code.

## Installing

Download the installer for your computer from the
[releases page](https://github.com/progklb/kindred/releases):

- **Mac with Apple Silicon (M1 or later):** `Kindred-…-mac-arm64.dmg`
- **Intel Mac:** `Kindred-…-mac-x64.dmg`
- **Windows:** `Kindred-…-windows-setup.exe` (or the `windows-x64.zip`: unzip it and run `Kindred.exe`)

Kindred isn't signed with a paid Apple or Microsoft certificate yet, so the
first launch shows a warning:

- **Mac:** open the `.dmg`, drag Kindred to Applications and open it. When
  macOS says it can't verify the app, open **System Settings → Privacy &
  Security**, scroll down and click **Open Anyway**.
- **Windows:** if SmartScreen appears, click **More info → Run anyway**.

## Building the installers

```bash
npm run dist:mac
```

```bash
npm run dist:win
```

Installers land in `release/`. The Windows installer needs a Windows PC (or
an Intel Mac); on an Apple Silicon Mac, `npm run dist:win:zip` makes the zip
version instead. Pushing a version tag such as `v0.2` to GitHub builds both
installers on GitHub's machines and attaches them to that release
([workflow](.github/workflows/installers.yml)).

## Checks

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run build && npm run smoke
```

`smoke` launches the real app with a throwaway data folder, builds a small
family through the interface and saves screenshots.

```bash
npm run build && npm run screenshots
```

`screenshots` retakes the pictures in this README with the invented family.

## Where your trees live

Each tree is one file named `<id>.kindred.json`, with its photos in a
`<id>.media` folder beside it, in the app's data folder (the
"Show where trees are stored" button on the home screen opens it). The previous
save is kept alongside as `.bak`. Deleting a tree moves it to the Trash /
Recycle Bin.

## More

- Release notes: [v0.4](docs/releases/v0.4.md), [v0.3.1](docs/releases/v0.3.1.md), [v0.3](docs/releases/v0.3.md), [v0.2](docs/releases/v0.2.md), [v0.1](docs/releases/v0.1.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the code is organised and how to extend it
- [docs/FORMAT.md](docs/FORMAT.md): the file format
- [docs/example.kindred.json](docs/example.kindred.json): a sample tree to import
