# Contributing

## Before you push

```bash
npm run check          # lint, typecheck, unit tests, build
npm run e2e            # when you touched anything the user can click
```

CI runs the same, plus `npm audit --audit-level=high` and the coverage floor. A dependency with a high or critical advisory fails the build.

## Where things go

| Change                              | Put it in                                                             | Test it with                         |
| ----------------------------------- | --------------------------------------------------------------------- | ------------------------------------ |
| Geometry, snapping, transforms      | `src/lib/geometry/` as a **pure function** of a `FloorPlan`           | `src/lib/__tests__/geometry.test.ts` |
| A new editing action                | `src/lib/store/plannerStore.ts`, using `editFloor` and `editable()`   | `store.test.ts`                      |
| New field on a plan item            | `types.ts`, then `sanitizeProject` in `storage/persistence.ts`        | `persistence.test.ts`                |
| New template                        | `src/lib/plans/templateData.ts`: rooms in feet; doors, windows and furniture are generated | `templates.test.ts` checks sizes, overlaps, door reachability, furniture |
| New symbol                          | SVG in `public/symbols/india/` (12 units per foot), entry in `catalog/objectCatalog.ts` | the catalog duplicate-id test |
| New export format                   | `src/lib/export/`, wire in `components/editor/fileActions.ts`         | `features.test.ts` + an e2e download |
| A new gesture on the canvas         | `components/canvas/`, never in the store                              | `e2e/editor.spec.ts`                 |

## Rules that keep the app correct

1. **Plan data is immutable.** Never mutate a room, wall or floor; return new objects. Undo snapshots are references, so one mutation corrupts history.
2. **Everything external goes through `sanitizeProject`.** localStorage, imported files and share links are untrusted. If you add a field, add it there or it will be dropped on load.
3. **Edits go through `editFloor`.** It pushes history once and respects locked items. A drag or resize that updates many times calls `pushHistory()` once at the start.
4. **Bump `PROJECT_SCHEMA_VERSION`** and add a migration in `sanitizeProject` if you change the stored shape in a way old files cannot satisfy.
5. **Canvas handlers use pointer events** (`onPointerDown`, `onPointerClick`, ...) so mouse, touch and pen behave the same. DOM elements use ordinary `onClick`.
6. **No native `alert`, `confirm` or `prompt`.** Use `confirmDialog` and `promptDialog` from `components/ui/dialogs`.
7. **Keep text readable:** `text-slate-600` or darker on light backgrounds; icon-only buttons need an `aria-label`.

## Commit style

Imperative subject, under 72 characters, a body explaining why when it is not obvious.
