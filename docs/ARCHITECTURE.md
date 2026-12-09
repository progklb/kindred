# Architecture

Kindred is an [Electron](https://www.electronjs.org/) app with a React +
TypeScript interface, built with [electron-vite](https://electron-vite.org/).

```
src/
  shared/     Pure TypeScript used everywhere. No Electron, no React.
    model.ts    The data types (Person, Relationship, FamilyTree).
    ops.ts      Every read/change of a tree. Pure functions, unit tested.
    format.ts   File envelope, validation, repair, schema migrations.
    dates.ts    Partial dates: parsing what people type, formatting.
    media.ts    Supported image types and the kindred-media:// URL helper.
    api.ts      The contract between the window and the app process.
  main/       The app process (Node). Windows, files, dialogs.
    storage.ts  One JSON file + one .media photo folder per tree in <userData>/trees/;
                export/import of photos; tidies unused photo files on load.
    ipc.ts      Implements api.ts: load/save/list/import/export/delete.
  preload/    Exposes api.ts to the window as window.kindred (nothing else).
  renderer/   The interface (React).
    state/      useTreeDoc (undo/redo + autosave), theme.
    tree/       layout.ts (pure positioning) + TreeCanvas (pan/zoom view).
    screens/    TreesScreen ("profiles") and Workspace (one open tree).
    components/ Person form and panel, dialogs, icons.
tests/        Vitest unit tests for shared/ and the layout.
scripts/      smoke.mjs drives the real app with Playwright.
docs/         File format guide, JSON Schema, example file.
```

## Principles

- **Data rules live in `shared/ops.ts`.** Components call `apply(t => op(t, …))`;
  they never edit the tree directly. Ops return a new tree, which is what makes
  undo/redo and autosave trivial.
- **The file on disk is the export format.** There's no database to migrate;
  `format.ts` owns versioning for both.
- **The window has no Node access.** `contextIsolation` + `sandbox` are on and
  the preload exposes only the methods in `api.ts`.
- **Photos never pass through the window as data.** Main copies files into the
  tree's media folder and the window shows them via `kindred-media://media/<tree>/<file>`,
  which refuses anything outside a media folder.
- **Layout is separate from drawing.** `tree/layout.ts` returns boxes and lines;
  a new chart type (fan chart, full pedigree, timeline) is a new layout function
  plus a view.

## Adding things

| To add… | Touch |
|---|---|
| A new field on a person | `model.ts`, `format.ts` (validation), `PersonForm`, `PersonPanel`, `docs/FORMAT.md`, schema. If old files need changing, bump `SCHEMA_VERSION` and add a migration. |
| A new app-process feature (e.g. document scans) | `api.ts`, `main/ipc.ts`, `preload/index.ts` |
| A new view of the tree | a layout function in `renderer/src/tree/` and a component |
| GEDCOM import/export | a `shared/gedcom.ts` converter to/from `FamilyTree`, then two IPC methods |
