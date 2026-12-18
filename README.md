# HomeSketch India

Browser-based floor planner for Indian apartments and villas. Everything runs client-side; plans are stored in the browser's `localStorage`. There is no backend. Press `?` in the app for the shortcut list.

## Features

- **Drawing:** rooms, walls, doors, windows, measurements, and ~280 top-view symbols: Indian household items (mandir, chowki, jhula, tulsi, rangoli, gas cylinder, water tank) and modern ones (modular kitchen, island, home theatre, work-from-home desks, walk-in wardrobe, EV charger, solar water heater, rainwater tank, smart panel)
- **Smart editing:** drag-select, group move / rotate / align / distribute, live alignment guides, lock, doors that seat themselves on walls and room edges, joined resize (walls, doors and furniture follow a room), straighten
- **Templates:** a top-level Templates menu and a preview gallery with 20 Indian layouts: flats from 1 RK to 4 BHK, and independent houses (ground floor, G+1, G+2) in 2, 3 and 4 BHK, plus narrow 20×40 row houses. Each comes furnished, with passages, doors on shared walls, windows on outside walls, and the staircase aligned on every floor
- **Plan-level:** multiple floors, rotate the whole plan to face north, layers (furniture, doors and windows, measurements, dimension labels)
- **Units:** feet and inches or metres, sq ft or sq m, scale bar, type any size (`12' 6"`, `78"`, `3.5` in metres)
- **Wiring:** 21 electrical point symbols in Indian convention (light, fan, exhaust, switch board, 6 A and 16 A sockets, dedicated AC, geyser, induction hob, washing machine, EV charger and pump, plus chimney, fridge, TV, data/CAT6, CCTV / video door phone, inverter, DB and call bell). "Add typical points" wires every room from its size and type, placing points clear of doors, windows and tall furniture, switch boards beside the door, 6 A sockets spread round the room and near beds, kitchen sockets at the counter, AC and exhaust on outside walls. It works for any rooms, rotated plans included, and a second run adds nothing. A Wiring check lists points per room, flags gaps, and builds a whole-home DB schedule (circuit ways, breakers, wire sizes, DB size) with CSV. Dotted arcs join each switch board to the lights and fans it controls. Wiring has its own layer, its own DXF layer, and a symbol legend on the PDF sheet. Counts, ratings and heights are typical Indian practice, not a code; the electrician confirms them
- **3D preview:** the 3D button builds your plan into a walkable-around model: walls with door and window cuts, glass, balcony rails, stacked floors. Orbit 360° by drag or touch, auto-spin, Front/Right/Back/Left/Top views, hide the roof or upper floors to look inside, save a PNG. The roof is a design choice (also under Design): flat with a parapet, or sloped tin in green, terracotta, brown, grey or blue with an adjustable slope. Roofs follow any footprint, rotated plans included. Walls can be Full, Cut-away (low walls to see rooms) or Floor plan. Furniture and fixtures stand on the floor with plan-symbol decals, and wiring (points and switch-to-light runs) can be shown or hidden. Columns and beams have their own switches.
- **Structure (indicative):** View → Structure draws columns and beams on the plan and in 3D, sized by storeys (G, G+1, G+2). View → Structure check lists counts and sizes per floor. These are thumb-rule figures, not a design: your structural engineer must design the frame (IS 456, IS 1893, IS 13920).
- **Room detection:** Design → Detect rooms from walls turns wall-only enclosures into rooms, typed from their name and furniture, so 3D and wiring work on custom plans.
- **Reports:** room schedule with CSV, Vastu check (per room and entrance) with score
- **Export and share:** JSON, PNG, A4 PDF with title block and north arrow, DXF for CAD, and a share link that carries the whole plan in the URL (nothing uploaded)
- **Input:** mouse, trackpad, touch (tap, two-finger pinch and pan) and pen; phone layout with a tools drawer; keyboard access to every item through the item list
- **Safety:** autosave, undo/redo (50 steps), saved plans list (10), import validation, backup reminder

## Develop

Requires Node 20.9+ (`.nvmrc` pins 22).

```bash
npm install
npm run dev        # http://localhost:3000
```

| Script                  | What it does                                                          |
| ----------------------- | --------------------------------------------------------------------- |
| `npm run lint`          | ESLint (Next core-web-vitals + TypeScript)                            |
| `npm run typecheck`     | `tsc --noEmit`                                                        |
| `npm test`              | Vitest unit tests for `src/lib`                                       |
| `npm run test:coverage` | Same, with a coverage floor enforced (see `vitest.config.mts`)        |
| `npm run e2e`           | Playwright: builds, serves, drives real mouse and touch input         |
| `npm run check`         | lint, typecheck, test and build, as CI does                           |

Locally Playwright uses your installed Chrome. On a fresh machine or CI run `npx playwright install chromium`.

## Layout

```
src/
  app/                    Next.js app router: layout, page, error boundary
  components/
    editor/               Shell: menus, ribbon, tool panel, symbol palette, status bar, floor tabs, dialogs
    canvas/               Konva stage, items drawn on it, interaction hooks, overlays
    ui/                   Modal and the confirm / prompt dialog service
    symbols/              Symbol previews for the palette
  lib/
    types.ts constants.ts units.ts id.ts telemetry.ts
    store/                Zustand store, its state type, pure helpers, selection operations
    storage/              localStorage persistence, input sanitising, debounced autosave
    geometry/             Placement, snapping, guides, transforms, joined resize, straighten, fit-to-view
    catalog/              Symbol catalog and palette libraries
    plans/                Template data, the layout engine (doors, windows, furniture), sample 3 BHK, Vastu rules
    electrical/           Point kinds, per-room recipes, placement engine, wiring report, DB schedule, control lines
    export/               Schedule + CSV, DXF, PDF sheet, share link codec
e2e/                      Playwright specs (desktop and phone)
docs/adr/                 Architecture decision records
public/symbols/           SVG symbols (cc0/ is CC0 1.0, india/ is drawn for this app)
```

See [docs/adr/0001-architecture.md](docs/adr/0001-architecture.md) for why it is built this way and [CONTRIBUTING.md](CONTRIBUTING.md) for how to change it.

## Configuration

| Variable                       | Effect                                                                                       |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_ERROR_ENDPOINT`   | HTTPS URL that receives uncaught errors as JSON (message, stack, path; never plan contents). Also added to the CSP `connect-src`. Unset = nothing is sent. |

## Deploy

A Next.js app with no server state. `npm run build`, then `next start` or any platform that supports Next.js (for example Vercel). `next.config.ts` sets a Content-Security-Policy and other security headers. The CSP allows inline scripts because Next inlines its bootstrap; moving to per-request nonces would make every page dynamic.
