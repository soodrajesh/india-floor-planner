# GharSketch India

Browser-based floor planner for Indian apartments and villas. Everything runs client-side; plans are stored in the browser's `localStorage`. There is no backend.

## Features

- Rooms, walls, doors, windows and a library of ~190 top-view symbols (including Indian household items such as mandir, chowki, jhula)
- BHK starter templates (File menu) and a furnished 3 BHK sample
- Feet / inches or metres; sq ft or sq m; type a size into any blue dimension
- Joined resize: walls, doors and furniture follow when a room or wall changes length
- Multiple floors (Ground, First, …), undo / redo (50 steps), copy / paste, marquee select, straighten
- Optional Vastu hints: compass overlay with adjustable north, and per-room ideal direction (Design menu)
- JSON import / export and PNG export of the whole plan

## Develop

Requires Node 20.9+ (`.nvmrc` pins 22).

```bash
npm install
npm run dev        # http://localhost:3000
```

| Script              | What it does                                    |
| ------------------- | ----------------------------------------------- |
| `npm run lint`      | ESLint (Next core-web-vitals + TypeScript)      |
| `npm run typecheck` | `tsc --noEmit`                                  |
| `npm test`          | Vitest unit tests for `src/lib`                 |
| `npm run check`     | lint, typecheck, test and build, as CI does     |

## Layout

```
src/
  app/                    Next.js app router: layout, page, error boundary
  components/
    editor/               Shell: menus, ribbon, tool panel, symbol palette, status bar, floor tabs
    canvas/               Konva stage and the items drawn on it
    symbols/              Symbol previews for the palette
  lib/
    types.ts constants.ts units.ts id.ts
    store/                Zustand store (plannerStore) and pure selection operations
    storage/              localStorage persistence, input sanitising, debounced autosave
    geometry/             Placement, joined resize, straighten, fit-to-view, hit tests
    catalog/              Symbol catalog and palette libraries
    plans/                Templates, sample 3 BHK, Vastu rules
public/symbols/           SVG symbols (cc0/ is CC0 1.0, india/ is drawn for this app)
```

Design notes:

- The store holds the project as immutable data; every edit creates new objects. Undo snapshots are therefore cheap references, and they cover floors only, so changing units or toggling the grid is not undone.
- Persistence is a store subscription (`storage/autosave.ts`). Edits never write storage directly; bursts such as a drag are coalesced and flushed when the tab hides.
- All external data (localStorage, imported files) passes through `sanitizeProject`, which repairs or rejects it. The canvas can assume a well-formed plan.
- Stored plans carry a `schemaVersion`. Bump `PROJECT_SCHEMA_VERSION` and add a migration in `sanitizeProject` when the shape changes.

## Deploy

Static-friendly Next.js app. `npm run build`, then host with `next start` or any platform that supports Next.js (for example Vercel). Security headers are set in `next.config.ts`.
