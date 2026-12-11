# ADR 0001: Client-only app, immutable plan data, Konva canvas

Status: accepted

## Context

HomeSketch is a drawing tool whose value is in the editor. Users need it to work without an account, to keep working offline once loaded, and to never lose a plan. Plans are small (tens of KB).

## Decisions

**No backend.** Plans live in `localStorage`; JSON, PDF, DXF and share links are the ways out. This removes auth, hosting cost and privacy review. Cost: plans are per-browser, so the app nudges users to export (`exportReminder.ts`) and lists stored plans (`My plans`). A sync layer can be added later behind `storage/persistence.ts` without touching the editor.

**One immutable `Project` in a Zustand store.** Every edit creates new objects; nothing mutates. Consequences: undo is a stack of references (cheap, 50 deep), React re-renders only items whose object changed (items are `memo`), and bugs show up as wrong output, not corrupted state. Settings (unit, grid, layers) are deliberately outside history; floors and the compass angle are inside it.

**Pure geometry.** Placement, snapping, guides, alignment, rotation and joined resize are functions of a `FloorPlan` in `lib/geometry`. They are unit-tested without a browser. Components only translate pointer input into calls to them.

**Konva on a canvas** rather than SVG or DOM. A plan can hold hundreds of symbols with rotation and live resize; canvas keeps pan and zoom smooth. The price is accessibility, handled by an `OutlineList` that exposes every item to the keyboard and screen readers, and by the status bar for typed edits.

**Zoom and pan bypass React.** `viewport.ts` moves the Konva stage directly and commits to the store once per animation frame, and hit-testing is suspended while the wheel is moving. This took zoom from visibly laggy to one frame per event on a furnished 3 BHK.

**All input is pointer events.** Mouse, touch and pen share one code path. Two-finger pinch is handled on the host element in the capture phase so the stage never mistakes the second finger for a draw.

**Trust boundary at `sanitizeProject`.** Stored data, imported files and share links are validated and repaired there, so the rest of the code can assume a well-formed plan. Stored plans carry `schemaVersion`.

## Not done, and why

- **Polygon rooms and rooms-from-walls.** Rooms are rotated rectangles and walls are separate lines. Detecting enclosed areas needs a planar-graph pass and a new room model; it is the largest remaining gap and should be its own project.
- **Real-time collaboration, accounts, cloud sync.** Need a backend and a product decision on identity.
- **Trace-over background images.** Images do not fit `localStorage` limits; needs IndexedDB or a server.
- **Label collision avoidance.** Dimension labels can overlap on dense plans; the Dimension labels layer toggle is the workaround.
