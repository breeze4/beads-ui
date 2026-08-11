# Plan: Formulas, Molecules & Enhanced Epics Views

## Context

beads-ui currently shows Issues, Epics, and Board views. The `bd` CLI has rich
formula/molecule/gate functionality that isn't surfaced in the UI. We've created
sample data (4 formulas, 3 poured mols, 2 wisps, 2 gates, 1 manual epic) to
build against. This plan adds two new top-level views (Formulas, Molecules) and
enhances the existing Epics view.

## Architecture Pattern

Every view follows the same pattern:

1. **Server**: Add subscription type in `server/list-adapters.js` (maps spec ->
   bd CLI args)
2. **Server**: Add WS message handlers in `server/ws.js` (for mutations/actions)
3. **Client**: Add view file in `app/views/` (lit-html template, factory
   function returning `{ load() }`)
4. **Client**: Add route/nav tab in `app/main.js`, `app/views/nav.js`,
   `app/router.js`, `app/state.js`

## Files to Modify

- `app/state.js` — Add `'formulas' | 'molecules'` to `ViewName` union
- `app/router.js` — Add `formulas` and `molecules` to `parseView()`, update
  `gotoView()` type
- `app/views/nav.js` — Add Formulas and Molecules tabs
- `app/main.js` — Add route sections, subscription management, view mounting
- `server/list-adapters.js` — Add `formulas`, `formula-detail`,
  `molecule-detail`, `gates` subscription types
- `server/ws.js` — Add `gate-resolve`, `epic-close-eligible` mutation handlers
- `app/styles.css` — Styles for new views

## Files to Create

- `app/views/formulas.js` — Formulas list view
- `app/views/molecules.js` — Molecules view

## Implementation Steps

### Step 1: Extend routing and state for new views

**Files**: `app/state.js`, `app/router.js`, `app/views/nav.js`

- Add `'formulas' | 'molecules'` to `ViewName` typedef
- Add hash parsing for `#/formulas` and `#/molecules` in `parseView()`
- Update `gotoView()` type annotation
- Add two nav tabs (Formulas, Molecules) in `nav.js`
- Add `'formulas'` and `'molecules'` to localStorage view persistence validation
  in `main.js`

### Step 2: Add server-side subscription types

**File**: `server/list-adapters.js`

Add cases to `mapSubscriptionToBdArgs`:

- `'formulas'` -> `['formula', 'list', '--json']`
- `'formula-detail'` -> `['formula', 'show', spec.params.name, '--json']`
  (returns single object)
- `'molecule-detail'` -> `['mol', 'show', spec.params.id, '--json']`
- `'molecule-progress'` -> `['mol', 'progress', spec.params.id, '--json']`
- `'gates'` -> `['gate', 'list', '--json']`

Note: `formulas` output is not issue-shaped (no `id` field). Use `name` as `id`
in normalization. `molecule-detail` output has a different shape (root, issues,
dependencies arrays) — pass through without normalizeIssueList.

Special normalization in `fetchListForSubscription`:

- For `formulas`: map each item to have `id: item.name` so registry can track
  them
- For `molecule-detail`: wrap raw response as single-item array with
  `id: root.id`

### Step 3: Add server-side mutation handlers

**File**: `server/ws.js`

Add message handlers:

- `'gate-resolve'` -> `runBd(['gate', 'resolve', payload.id])` + trigger refresh
- `'epic-close-eligible'` -> `runBd(['epic', 'close-eligible'])` + trigger
  refresh

### Step 4: Create Formulas view

**File**: `app/views/formulas.js`

- Factory: `createFormulasView(mount, subscriptions, issue_stores)`
- Subscribe to `tab:formulas` with spec `{ type: 'formulas' }`
- List: cards showing name, description, step count, var count, phase, source
  path
- Expandable detail: on click, subscribe to formula-detail to show steps with
  depends_on, variables, gates
- Step visualization: indented list showing the DAG (step name, type, depends_on
  references)
- Read-only view (no mutations)

### Step 5: Wire Formulas view into main.js

**File**: `app/main.js`

- Add `<section id="formulas-root">` to shell
- Add `formulas_root` element reference
- Create `formulas_view` via `createFormulasView()`
- Add `unsub_formulas_tab` subscription tracking
- Add formulas case to `ensureTabSubscriptions()`
- Add formulas case to `onRouteChange()`
- Add to `clearAndResubscribe()`

### Step 6: Create Molecules view

**File**: `app/views/molecules.js`

- Factory:
  `createMoleculesView(mount, data, goto_issue, subscriptions, issue_stores, transport)`
- Derives molecule list from epics subscription (filter for mol-/wisp- prefixed
  IDs)
- Each molecule card shows:
  - ID, title, phase indicator (liquid/vapor based on ID prefix)
  - Progress bar (closed_children / total_children from epic status)
  - Status (open/in_progress)
- Expandable detail: subscribe to `molecule-detail` to show step DAG
  - Steps with status indicators: done, current, ready, blocked, pending
    (color-coded)
  - Dependencies shown as indentation
- Gate indicators inline with gated steps
- Actions: "Resolve Gate" button for human gates (sends `gate-resolve`)

### Step 7: Wire Molecules view into main.js

**File**: `app/main.js`

- Add `<section id="molecules-root">` to shell
- Create and mount `molecules_view`
- Add subscription management (reuse epics subscription type filtered
  client-side for mol-/wisp- IDs)
- Add to route change handler and clearAndResubscribe

### Step 8: Enhance Epics view

**File**: `app/views/epics.js`

- Add "Close Eligible" badge on epics where `eligible_for_close === true`
- Add a "Close All Eligible" button that sends `epic-close-eligible` message

### Step 9: Add styles

**File**: `app/styles.css`

- Formula cards/list styling
- Molecule progress bars and phase indicators
- Step DAG visualization (status colors, indentation)
- Gate indicator badges

## Verification

1. Start the dev server or use the already-running instance at
   http://127.0.0.1:3000
2. Verify all 5 nav tabs render (Issues, Epics, Board, Formulas, Molecules)
3. **Formulas tab**: Should show 4 formulas (feature, bug-triage, release,
   patrol). Expanding should show steps with dependencies.
4. **Molecules tab**: Should show 3 poured mols + 2 wisps with progress.
   Expanding should show step DAG with status indicators.
5. **Epics tab**: Should show eligible-for-close indicators where applicable.
6. Use agent-browser to screenshot each view for visual verification.
