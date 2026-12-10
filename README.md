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
- Forgiving dates: type `1950`, `Mar 1950`, `12/03/1950` or `about 1925`.
- **Undo/redo**, automatic saving, search, and light/dark themes (or follow the system).
- **Export/import** as readable JSON (plus a folder of photos) that's documented for people and AI tools
  ([docs/FORMAT.md](docs/FORMAT.md)).

## Screenshots

The family and pictures shown here are invented.

| | |
|---|---|
| **Dark theme**<br>![Family view in the dark theme](docs/screenshots/family-tree-dark.png) | **Separate trees**<br>![Home screen listing three separate trees](docs/screenshots/my-trees.png) |
| **Photo library**<br>![All photos in a tree, with collections listed at the side](docs/screenshots/photo-library.png) | **Photo details**<br>![A photo with its description, date, tagged people and collections](docs/screenshots/photo-viewer.png) |
| **Collections**<br>![A photo collection called Dad's youth, in the dark theme](docs/screenshots/photo-collection-dark.png) | **Editing a person**<br>![The form for editing a person's details](docs/screenshots/edit-person.png) |

## Running it

You need [Node.js](https://nodejs.org/) 22 or newer.

```bash
git clone https://github.com/progklb/kindred.git
cd kindred
npm install
npm run dev
```

`npm run dev` opens the app with live reloading while you change the code.

## Building an installer

```bash
npm run dist:mac
```

```bash
npm run dist:win
```

Installers land in `release/`. Build the Windows installer on a Windows PC; it
hasn't been tested there yet. The builds aren't code-signed, so macOS and
Windows may warn about or block a copy downloaded onto another computer.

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

- [Release notes for v0.1](docs/releases/v0.1.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the code is organised and how to extend it
- [docs/FORMAT.md](docs/FORMAT.md): the file format
- [docs/example.kindred.json](docs/example.kindred.json): a sample tree to import
