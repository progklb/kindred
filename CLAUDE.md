# Kindred

Personal family tree desktop app (Electron + React + TypeScript, electron-vite).
Read docs/ARCHITECTURE.md before changing structure, and docs/FORMAT.md before
changing the data model.

- Tree logic goes in `src/shared/ops.ts` as pure functions with tests in `tests/`.
- Any change to the saved data shape: update `model.ts`, `format.ts` validation,
  the JSON Schema and FORMAT.md; bump `SCHEMA_VERSION` with a migration if old files change.
- Checks: `npm test`, `npm run typecheck`, `npm run build && npm run smoke`.
- Kev likes frequent, clearly described commits.
