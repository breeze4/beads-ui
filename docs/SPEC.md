# beads-ui Spec

## Overview

beads-ui is a local web UI for the `bd` CLI issue tracker. It's a single-page
app using lit-html, Express, and WebSocket. All data flows through WebSocket
subscriptions that invoke `bd` CLI commands server-side.

## Existing Views

- **Issues list** — filterable table of all issues
- **Board** — Kanban columns (ready, in-progress, blocked, closed)
- **Epics** — expandable epic groups with progress bars and child issue tables
- **Detail** — issue detail dialog with inline editing

## Formulas, Molecules & Enhanced Epics

### Concepts

**Formulas** are YAML/JSON workflow templates stored in `.beads/formulas/` or
`~/.beads/formulas/`. They define reusable work patterns with variables, steps,
composition rules, and inheritance. The lifecycle: Rig (compose) -> Cook
(compile/resolve) -> Run (pour/wisp).

**Molecules (mols)** are instantiated formulas. Two phases:

- **Pour** (liquid) — persistent, synced with git, for feature work
- **Wisp** (vapor) — ephemeral, auto-cleans up, for operational workflows

Mol operations: pour, wisp, bond (combine), squash (compress to digest), burn
(discard), distill (extract formula from epic).

**Gates** are async wait conditions blocking workflow steps. Types: human,
timer, gh:run, gh:pr, bead.

**Swarms** are structured epics with DAG-based parallel coordination.

### Feature: Formulas View

A new top-level nav tab showing available formulas and their structure.

**Data source:** `bd formula list --json`, `bd formula show <name> --json`

**UI:**

- List of formulas from all search paths (project, user, orchestrator)
- Expandable formula detail showing: name, description, variables (with
  defaults), steps, composition rules, extends chain
- "Cook" action: preview compiled output (dry-run)
- "Pour" / "Wisp" actions: instantiate with variable input form

**Server additions:**

- New subscription type `formulas` mapping to `bd formula list --json`
- New WS message type `formula-show` for detail view
- New WS message types `formula-pour` and `formula-wisp` for instantiation
- Variable input collection before pour/wisp

### Feature: Molecules View

A new top-level nav tab showing active molecules and their execution state.

**Data sources:**

- `bd mol show <id> --json` — structure and steps
- `bd mol progress <id> --json` — completion stats (completed/total, rate, ETA)
- `bd mol current <id> --json` — step status indicators
  (done/current/ready/blocked/pending)
- `bd mol stale --json` — complete-but-unclosed molecules
- `bd mol ready --gated --json` — gate-ready molecules

**UI:**

- List of active molecules with progress bars and phase indicators
  (liquid/vapor)
- Molecule detail: DAG visualization of steps with status indicators
- Step status: done, current, ready, blocked, pending (color-coded)
- Progress stats: completed/total, rate (steps/hour), ETA
- Actions: squash, burn (for wisps), bond (attach another proto)
- Stale molecule alerts — complete but unclosed
- Gate-ready indicators — molecules with resolved gates ready to resume

**Server additions:**

- New subscription types: `molecules`, `molecule-detail`, `molecule-progress`
- New WS message types for mol operations: `mol-squash`, `mol-burn`, `mol-bond`
- Molecule list derived from epics with `mol-` prefix or molecule label

### Feature: Gates Panel

Show gate status within molecule detail views.

**Data source:** `bd gate list --json`, `bd gate show <id> --json`

**UI:**

- Gates shown inline within molecule step view
- Status: open (waiting), closed (resolved)
- Gate type indicator (human, timer, gh:run, gh:pr, bead)
- "Resolve" action for human gates
- Countdown/status for timer and GH gates

**Server additions:**

- New WS message type `gate-list` mapping to `bd gate list --json`
- New WS message type `gate-resolve` mapping to `bd gate resolve <id>`

### Feature: Enhanced Epics View

Upgrade the existing epics view with richer epic management.

**Data sources:**

- `bd epic status --json` (already integrated)
- `bd epic close-eligible --json` — epics ready to close
- `bd swarm status --json` — swarm coordination status
- `bd children <id> --json` — direct children

**UI additions:**

- "Close eligible" bulk action for complete epics
- Swarm status indicators on swarm-type epics
- Parallel step highlighting from `bd mol show --parallel`
- Dependency graph mini-view (which children block which)

**Server additions:**

- New WS message type `epic-close-eligible` mapping to `bd epic close-eligible`
- New subscription type `swarm-status` mapping to `bd swarm status --json`

### Implementation Priority

1. **Enhanced Epics** — lowest effort, builds on existing view
2. **Molecules View** — highest value, shows execution state of active work
3. **Formulas View** — enables creating new work from templates
4. **Gates Panel** — complements molecules view, can be deferred
