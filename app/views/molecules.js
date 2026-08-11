import { html, render } from 'lit-html';
import { createListSelectors } from '../data/list-selectors.js';
import { createIssueIdRenderer } from '../utils/issue-id-renderer.js';
import { statusLabel } from '../utils/status.js';

/**
 * Molecules view: shows active molecules (poured mols and wisps) with progress
 * and expandable step DAGs.
 *
 * @param {HTMLElement} mount_element
 * @param {(id: string) => void} goto_issue
 * @param {{ subscribeList: (client_id: string, spec: any) => Promise<() => Promise<void>> }} subscriptions
 * @param {{ snapshotFor?: (client_id: string) => any[], subscribe?: (fn: () => void) => () => void, register?: (id: string, spec: any) => void, unregister?: (id: string) => void }} issue_stores
 * @param {(type: string, payload: unknown) => Promise<any>} transport
 */
export function createMoleculesView(
  mount_element,
  goto_issue,
  subscriptions,
  issue_stores,
  transport
) {
  /** @type {any[]} */
  let molecules = [];
  /** @type {Set<string>} */
  const expanded = new Set();
  /** @type {Map<string, any>} */
  const mol_details = new Map();
  /** @type {Map<string, () => Promise<void>>} */
  const detail_unsubs = new Map();

  const selectors = issue_stores ? createListSelectors(issue_stores) : null;

  if (selectors) {
    selectors.subscribe(() => {
      molecules = buildFromSnapshot();
      // Update expanded details
      for (const id of expanded) {
        const detail_snap = issue_stores.snapshotFor
          ? issue_stores.snapshotFor(`mol:${id}`)
          : [];
        if (detail_snap && detail_snap.length > 0) {
          mol_details.set(id, detail_snap[0]);
        }
      }
      doRender();
    });
  }

  function doRender() {
    render(template(), mount_element);
  }

  function buildFromSnapshot() {
    const all_epics =
      issue_stores && issue_stores.snapshotFor
        ? /** @type {any[]} */ (issue_stores.snapshotFor('tab:molecules') || [])
        : [];
    // Filter to only mol- and wisp- prefixed IDs
    return all_epics.filter((e) => {
      const id = String(e.id || '');
      return id.includes('-mol-') || id.includes('-wisp-');
    });
  }

  /**
   * @param {string} id
   * @returns {'liquid' | 'vapor'}
   */
  function getPhase(id) {
    return String(id).includes('-wisp-') ? 'vapor' : 'liquid';
  }

  function template() {
    if (!molecules.length) {
      return html`<div class="panel__header muted">No active molecules.</div>`;
    }
    return html`<div class="molecules-list">
      ${molecules.map((m) => molCard(m))}
    </div>`;
  }

  /**
   * @param {any} m
   */
  function molCard(m) {
    const id = String(m.id || '');
    const is_open = expanded.has(id);
    const phase = getPhase(id);
    const total = Number(m.total_children || 0);
    const closed = Number(m.closed_children || 0);
    const detail = mol_details.get(id);

    return html`
      <div class="mol-card" data-mol-id=${id}>
        <div
          class="mol-header"
          @click=${() => toggle(id)}
          role="button"
          tabindex="0"
          aria-expanded=${is_open}
        >
          ${createIssueIdRenderer(id, { class_name: 'mono' })}
          <span class="badge badge--phase-${phase}">${phase}</span>
          <span class="mol-title text-truncate" style="margin-left:8px"
            >${m.title || '(untitled)'}</span
          >
          <span class="mol-status">
            <span class="status-badge is-${m.status || 'open'}"
              >${statusLabel(String(m.status || 'open'))}</span
            >
          </span>
          ${total > 0
            ? html`
                <span
                  class="mol-progress"
                  style="margin-left:auto; display:flex; align-items:center; gap:8px;"
                >
                  <progress
                    value=${closed}
                    max=${Math.max(1, total)}
                  ></progress>
                  <span class="muted mono">${closed}/${total}</span>
                </span>
              `
            : html`<span
                class="muted"
                style="margin-left:auto; font-size:0.85em"
                >root only</span
              >`}
        </div>
        ${is_open ? molDetail(id, detail) : null}
      </div>
    `;
  }

  /**
   * @param {string} mol_id
   * @param {any} detail
   */
  function molDetail(mol_id, detail) {
    if (!detail) {
      return html`<div class="mol-detail muted">Loading…</div>`;
    }

    const issues = Array.isArray(detail.issues) ? detail.issues : [];
    const deps = Array.isArray(detail.dependencies) ? detail.dependencies : [];
    const root_id = detail.root?.id || mol_id;

    // Build dependency map: issue_id -> depends_on_ids (blocks type only)
    /** @type {Map<string, string[]>} */
    const depends_on_map = new Map();
    for (const dep of deps) {
      if (dep.type === 'blocks') {
        const arr = depends_on_map.get(dep.issue_id) || [];
        arr.push(dep.depends_on_id);
        depends_on_map.set(dep.issue_id, arr);
      }
    }

    // Determine step status
    const steps = issues
      .filter((/** @type {any} */ i) => i.id !== root_id)
      .map((/** @type {any} */ issue) => {
        const blocked_by = depends_on_map.get(issue.id) || [];
        // Filter to only block deps that are within this mol (not parent-child)
        const real_blockers = blocked_by.filter((b) => b !== root_id);
        const all_blockers_closed = real_blockers.every((b_id) => {
          const blocker = issues.find(
            (/** @type {any} */ bi) => bi.id === b_id
          );
          return blocker && blocker.status === 'closed';
        });

        let step_status = 'pending';
        if (issue.status === 'closed') {
          step_status = 'done';
        } else if (issue.status === 'in_progress') {
          step_status = 'current';
        } else if (issue.issue_type === 'gate') {
          step_status = issue.status === 'closed' ? 'done' : 'gate';
        } else if (issue.status === 'hooked') {
          // Held by bd's gate/formula engine until its gate opens — not ready,
          // regardless of blocker state.
          step_status = 'pending';
        } else if (real_blockers.length === 0 || all_blockers_closed) {
          step_status = 'ready';
        } else {
          step_status = 'blocked';
        }
        return { ...issue, step_status, blocked_by: real_blockers };
      });

    return html`
      <div class="mol-detail">
        <div class="step-dag">
          ${steps.map(
            (/** @type {any} */ step) => html`
              <div class="step-node step-node--${step.step_status}">
                <span class="step-status-dot"></span>
                <span
                  class="step-id mono clickable"
                  @click=${() => goto_issue(step.id)}
                  >${step.id}</span
                >
                <span class="badge badge--type"
                  >${step.issue_type || 'task'}</span
                >
                <span class="step-title">${step.title || ''}</span>
                <span class="badge badge--step-${step.step_status}"
                  >${step.step_status}</span
                >
                ${step.issue_type === 'gate' && step.status !== 'closed'
                  ? html`<button
                      class="btn btn--sm btn--gate-resolve"
                      @click=${(/** @type {Event} */ e) => {
                        e.stopPropagation();
                        resolveGate(step.id);
                      }}
                    >
                      Resolve
                    </button>`
                  : null}
                ${step.blocked_by.length > 0
                  ? html`<span class="step-deps muted"
                      >blocked by:
                      ${step.blocked_by
                        .filter((/** @type {string} */ b) => b !== root_id)
                        .join(', ')}</span
                    >`
                  : null}
              </div>
            `
          )}
        </div>
      </div>
    `;
  }

  /**
   * @param {string} gate_id
   */
  async function resolveGate(gate_id) {
    try {
      await transport('gate-resolve', { id: gate_id });
    } catch {
      // ignore
    }
  }

  /**
   * @param {string} mol_id
   */
  async function toggle(mol_id) {
    if (!expanded.has(mol_id)) {
      expanded.add(mol_id);
      doRender();
      if (subscriptions && typeof subscriptions.subscribeList === 'function') {
        try {
          const client_id = `mol:${mol_id}`;
          if (issue_stores && issue_stores.register) {
            issue_stores.register(client_id, {
              type: 'molecule-detail',
              params: { id: mol_id }
            });
          }
          const u = await subscriptions.subscribeList(client_id, {
            type: 'molecule-detail',
            params: { id: mol_id }
          });
          detail_unsubs.set(mol_id, u);
        } catch {
          // ignore
        }
      }
    } else {
      expanded.delete(mol_id);
      mol_details.delete(mol_id);
      if (detail_unsubs.has(mol_id)) {
        try {
          const u = detail_unsubs.get(mol_id);
          if (u) await u();
        } catch {
          // ignore
        }
        detail_unsubs.delete(mol_id);
        try {
          if (issue_stores && issue_stores.unregister) {
            issue_stores.unregister(`mol:${mol_id}`);
          }
        } catch {
          // ignore
        }
      }
    }
    doRender();
  }

  return {
    async load() {
      molecules = buildFromSnapshot();
      doRender();
    },
    async unload() {
      for (const [id, unsub] of detail_unsubs) {
        try {
          await unsub();
        } catch {
          // ignore
        }
        try {
          if (issue_stores && issue_stores.unregister) {
            issue_stores.unregister(`mol:${id}`);
          }
        } catch {
          // ignore
        }
      }
      detail_unsubs.clear();
      expanded.clear();
      mol_details.clear();
    }
  };
}
