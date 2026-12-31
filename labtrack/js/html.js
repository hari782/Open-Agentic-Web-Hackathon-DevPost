// Small HTML helpers shared by the LabTrack views.

/**
 * Escape text for safe insertion into HTML.
 *
 * :param value: Any value.
 * :return: The escaped string.
 */
export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

/**
 * Build one labelled form field.
 *
 * :param spec: {id, label, key, handrail, value, type, field, hint}.
 * :return: HTML.
 */
export function field(spec) {
  const type = spec.type || "text";
  const hint = spec.hint ? `<span class="hint">${esc(spec.hint)}</span>` : "";
  return `<label class="field" for="${esc(spec.id)}"><span class="label">${esc(spec.label)}</span>
    <input id="${esc(spec.id)}" type="${esc(type)}" value="${esc(spec.value)}" data-draft="${esc(spec.key)}" data-handrail="${esc(spec.handrail)}" data-field="${esc(spec.field || spec.key)}">${hint}</label>`;
}

/**
 * Build one labelled select.
 *
 * :param spec: {id, label, key, handrail, value, field, options: [[value, text]]}.
 * :return: HTML.
 */
export function select(spec) {
  const options = spec.options.map(([value, text]) => `<option value="${esc(value)}"${String(value) === String(spec.value) ? " selected" : ""}>${esc(text)}</option>`).join("");
  return `<label class="field" for="${esc(spec.id)}"><span class="label">${esc(spec.label)}</span>
    <select id="${esc(spec.id)}" data-draft="${esc(spec.key)}" data-handrail="${esc(spec.handrail)}" data-field="${esc(spec.field || spec.key)}">${options}</select></label>`;
}

/**
 * A coloured chip for a run's state.
 *
 * :param state: planned, running or done.
 * :return: HTML.
 */
export function stateChip(state) {
  return `<span class="chip chip-${esc(state)}">${esc(state)}</span>`;
}
