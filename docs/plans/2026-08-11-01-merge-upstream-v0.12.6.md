# Merge upstream v0.12.6 into fork

Merge `upstream/main` (mantoni/beads-ui, v0.11.3 through v0.12.6, 28 commits)
into our fork's `main` (8 local commits: formulas/molecules/gates views,
closeable-epic badge, ID-column fix).

Strategy: a true merge, not a rebase. Our 8 commits are already published on
`origin/main`; a rebase rewrites published history for no gain.

Fork point: `c56b336` (right after v0.11.2). A `git merge-tree` dry run shows
exactly two conflicted files (`app/main.js`, `app/protocol.js`), nine total
files touched on both sides. All conflict hunks are union-style: each side
added parallel items to the same lists.

## Steps

### 1. Prepare

- [ ] Confirm a clean working tree (only `.vscode/` is untracked; it stays
      untracked).
- [ ] Create branch `merge-upstream-v0.12.6` from `main`.

### 2. Merge and resolve conflicts

- [ ] Run the merge of `upstream/main`. Expect conflicts only in
      `app/protocol.js` and `app/main.js`.
- [ ] Resolve `app/protocol.js` (1 hunk, the `MessageType` typedef): take the
      union. Keep upstream's `update-type` and its new `Status` /
      `SettableStatus` typedefs, `STATUSES`, `SETTABLE_STATUSES`, and
      `isSettableStatus` exports. Keep our `gate-resolve` and
      `epic-close-eligible` message types.
- [ ] Resolve `app/main.js` (4 hunks, all unions):
  - Workspace-change teardown: keep our `unsub_formulas_tab` and
    `unsub_molecules_tab` blocks and upstream's `unsub_board_status_blocked`
    block.
  - `storeIds` list: keep `tab:formulas`, `tab:molecules`, and upstream's
    `tab:board:status-blocked`.
  - Unsub variable declarations: keep all three new variables.
  - `onRouteChange`: keep our formulas/molecules view `load()` calls and adopt
    upstream's `persisted_view_value` guard for the localStorage write. Drop
    our unconditional `setItem` (superseded by the guard).

### 3. Reconcile auto-merged files (both sides changed them; git merged them
   textually, the semantics need eyes)

- [ ] `server/ws.js`: confirm our `gate-resolve` and `epic-close-eligible`
      handlers survived and that gate mutations still trigger
      `triggerMutationRefreshOnce`, which now also clears upstream's new
      issue-detail and comments caches. Stale-cache bugs after a gate resolve
      are the failure mode to check for.
- [ ] `server/list-adapters.js`: our four spec types (`formulas`,
      `formula-detail`, `molecule-detail`, `gates`) sit beside upstream's
      `--limit 0` and `priority` plumbing. Decision: our new spec types keep
      the default (background) priority in this merge — upstream reserves
      `interactive` for issue-detail reads and the merge should not widen that
      policy.
- [ ] Statuses: upstream adds `pinned` and `hooked` (owned by bd's gate/formula
      engine — directly relevant to our molecules view). Verify the molecules
      step-status mapping does something sane for issues in those statuses and
      that status badges render (upstream added badge CSS for all statuses;
      our styles.css additions auto-merged next to it).
- [ ] `app/views/epics.js`: our closeable-badge rendering merged next to
      upstream's epic changes — eyeball the merged file.
- [ ] `app/views/list.js`: upstream made the Type column editable and added
      inline edits; our auto-width ID column change sits nearby — eyeball the
      merged file.

### 4. Validate

- [ ] `npm run all` (eslint, tsc, vitest, prettier check). Expect possible
      fallout in upstream's new test files that enumerate stores or message
      types; fix forward.
- [ ] Manual smoke test via `npm start`: Issues, Epics (closeable badge),
      Board (including the new status-blocked lane), Formulas, Molecules,
      gate-resolve action, and a workspace switch (exercises the hand-merged
      teardown code).
- [ ] Confirm `package.json` is at 0.12.6 and CHANGES.md carries the upstream
      entries.

### 5. Land it

- [ ] Commit the merge on the branch, merge to `main`, push to `origin`.

## Done when

- `main` contains the full upstream v0.12.6 history (merge commit, no rewritten
  local commits).
- `npm run all` passes clean.
- The smoke test shows formulas, molecules, gates, the closeable-epic badge,
  and upstream's new features (editable Type column, dates card, all statuses)
  working in one build.
- No conflict markers or dropped handlers remain in the nine dual-touched
  files.
