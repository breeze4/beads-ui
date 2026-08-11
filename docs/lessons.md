# Lessons

- 2026-08-11 · plan 2026-08-11-01-merge-upstream-v0.12.6 · worked-well —
  Before planning the upstream merge, a `git merge-tree --write-tree` dry run
  gave the exact conflict surface (2 files, 5 hunks, all union-style) without
  touching the working tree. The plan could name each hunk and its resolution
  in advance, and the real merge held no surprises. Use this on every
  fork-sync plan.

- 2026-08-11 · plan 2026-08-11-01-merge-upstream-v0.12.6 · friction —
  The fork's 8 local commits were developed without ever running the repo's
  own `all` gate: tsc had 9 latent errors (view-name unions missing
  formulas/molecules at sites typed `'issues'|'epics'|'board'`) and
  nav.test.js still asserted 3 tabs against the fork's 5. The upstream merge
  surfaced all of it at once. Run the repo's full gate on fork commits, not
  just the code paths the feature touches.

- 2026-08-11 · plan 2026-08-11-01-merge-upstream-v0.12.6 · friction —
  The `bd` CLI is not installed on this machine, so the post-merge smoke test
  could only verify frontend wiring (view routing, empty states, zero console
  errors via agent-browser) — not data-backed flows like gate-resolve or the
  closeable-epic badge. Those still need a pass on a machine with `bd` on the
  PATH; the UI repo has no seeded-fixture mode to fill this gap.
