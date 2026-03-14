import { html, render } from 'lit-html';
import { createListSelectors } from '../data/list-selectors.js';

/**
 * Formulas view: lists available workflow formulas with expandable detail.
 *
 * @param {HTMLElement} mount_element
 * @param {{ subscribeList: (client_id: string, spec: { type: string, params?: Record<string, string|number|boolean> }) => Promise<() => Promise<void>> }} subscriptions
 * @param {{ snapshotFor?: (client_id: string) => any[], subscribe?: (fn: () => void) => () => void, register?: (id: string, spec: any) => void, unregister?: (id: string) => void }} issue_stores
 */
export function createFormulasView(mount_element, subscriptions, issue_stores) {
  /** @type {any[]} */
  let formulas = [];
  /** @type {Set<string>} */
  const expanded = new Set();
  /** @type {Map<string, any>} */
  const details = new Map();
  /** @type {Map<string, () => Promise<void>>} */
  const detail_unsubs = new Map();

  const selectors = issue_stores ? createListSelectors(issue_stores) : null;

  if (selectors) {
    selectors.subscribe(() => {
      formulas = buildFromSnapshot();
      // Update expanded details from their stores
      for (const name of expanded) {
        const detail_snap = issue_stores.snapshotFor
          ? issue_stores.snapshotFor(`formula:${name}`)
          : [];
        if (detail_snap && detail_snap.length > 0) {
          details.set(name, detail_snap[0]);
        }
      }
      doRender();
    });
  }

  function doRender() {
    render(template(), mount_element);
  }

  function buildFromSnapshot() {
    return issue_stores && issue_stores.snapshotFor
      ? /** @type {any[]} */ (issue_stores.snapshotFor('tab:formulas') || [])
      : [];
  }

  function template() {
    if (!formulas.length) {
      return html`<div class="panel__header muted">No formulas found.</div>`;
    }
    return html`<div class="formulas-list">
      ${formulas.map((f) => formulaCard(f))}
    </div>`;
  }

  /**
   * @param {any} f
   */
  function formulaCard(f) {
    const name = String(f.name || f.id || '');
    const is_open = expanded.has(name);
    const detail = details.get(name);
    return html`
      <div class="formula-card" data-formula=${name}>
        <div
          class="formula-header"
          @click=${() => toggle(name)}
          role="button"
          tabindex="0"
          aria-expanded=${is_open}
        >
          <span class="formula-name mono">${name}</span>
          <span class="formula-meta">
            <span class="badge badge--type">${f.type || 'workflow'}</span>
            <span class="muted">${f.steps || 0} steps</span>
            ${f.vars
              ? html`<span class="muted">${f.vars} vars</span>`
              : null}
          </span>
          <span class="formula-desc text-truncate"
            >${f.description || ''}</span
          >
        </div>
        ${is_open ? formulaDetail(name, detail) : null}
      </div>
    `;
  }

  /**
   * @param {string} name
   * @param {any} detail
   */
  function formulaDetail(name, detail) {
    if (!detail) {
      return html`<div class="formula-detail muted">Loading…</div>`;
    }
    const steps = Array.isArray(detail.steps) ? detail.steps : [];
    const phase = detail.phase || 'liquid';
    const vars = detail.variables || {};
    const var_keys = Object.keys(vars);

    return html`
      <div class="formula-detail">
        <div class="formula-detail__meta">
          <span class="badge badge--phase-${phase}">${phase}</span>
          ${detail.source
            ? html`<span class="muted mono" style="font-size: 0.8em"
                >${detail.source}</span
              >`
            : null}
        </div>
        ${var_keys.length > 0
          ? html`
              <div class="formula-detail__vars">
                <strong>Variables:</strong>
                ${var_keys.map(
                  (k) => html`
                    <div class="formula-var">
                      <code>{{${k}}}</code>
                      ${vars[k].description
                        ? html`<span class="muted"
                            > — ${vars[k].description}</span
                          >`
                        : null}
                      ${vars[k].default !== undefined
                        ? html`<span class="muted"
                            > (default: ${String(vars[k].default)})</span
                          >`
                        : null}
                      ${vars[k].required
                        ? html`<span class="badge badge--required"
                            >required</span
                          >`
                        : null}
                    </div>
                  `
                )}
              </div>
            `
          : null}
        <div class="formula-detail__steps">
          <strong>Steps:</strong>
          <div class="step-dag">
            ${steps.map(
              (/** @type {any} */ step) => html`
                <div class="step-node">
                  <span class="step-id mono">${step.id}</span>
                  <span class="badge badge--type">${step.type || 'task'}</span>
                  <span class="step-title">${step.title || ''}</span>
                  ${step.depends_on && step.depends_on.length > 0
                    ? html`<span class="step-deps muted"
                        >depends on:
                        ${step.depends_on
                          .map((/** @type {string} */ d) => d)
                          .join(', ')}</span
                      >`
                    : null}
                  ${step.gate
                    ? html`<span class="badge badge--gate"
                        >gate: ${step.gate.type}</span
                      >`
                    : null}
                </div>
              `
            )}
          </div>
        </div>
      </div>
    `;
  }

  /**
   * @param {string} name
   */
  async function toggle(name) {
    if (!expanded.has(name)) {
      expanded.add(name);
      doRender();
      // Subscribe to formula detail
      if (subscriptions && typeof subscriptions.subscribeList === 'function') {
        try {
          const client_id = `formula:${name}`;
          if (issue_stores && issue_stores.register) {
            issue_stores.register(client_id, {
              type: 'formula-detail',
              params: { name }
            });
          }
          const u = await subscriptions.subscribeList(client_id, {
            type: 'formula-detail',
            params: { name }
          });
          detail_unsubs.set(name, u);
        } catch {
          // ignore
        }
      }
    } else {
      expanded.delete(name);
      details.delete(name);
      // Unsubscribe
      if (detail_unsubs.has(name)) {
        try {
          const u = detail_unsubs.get(name);
          if (u) await u();
        } catch {
          // ignore
        }
        detail_unsubs.delete(name);
        try {
          if (issue_stores && issue_stores.unregister) {
            issue_stores.unregister(`formula:${name}`);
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
      formulas = buildFromSnapshot();
      doRender();
    },
    async unload() {
      for (const [name, unsub] of detail_unsubs) {
        try {
          await unsub();
        } catch {
          // ignore
        }
        try {
          if (issue_stores && issue_stores.unregister) {
            issue_stores.unregister(`formula:${name}`);
          }
        } catch {
          // ignore
        }
      }
      detail_unsubs.clear();
      expanded.clear();
      details.clear();
    }
  };
}
