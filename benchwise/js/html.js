// Small HTML helpers shared by the view modules (kept separate to avoid import cycles).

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
 * Format an ISO time for display.
 *
 * :param iso: An ISO timestamp.
 * :return: "YYYY-MM-DD HH:MM".
 */
export function when(iso) {
  return String(iso).slice(0, 16).replace("T", " ");
}

/**
 * A coloured chip for an experiment status.
 *
 * :param status: draft, awaiting_witness or signed.
 * :return: HTML.
 */
export function statusChip(status) {
  const label = { draft: "Draft", awaiting_witness: "Awaiting witness", signed: "Signed" }[status] || status;
  return `<span class="chip chip-${esc(status)}">${esc(label)}</span>`;
}

/**
 * A chip that shows whether a person or the assistant made a change.
 *
 * :param via: "person" or "agent".
 * :return: HTML.
 */
export function viaChip(via) {
  return via === "agent" ? `<span class="chip chip-agent">via assistant</span>` : "";
}

/**
 * Build one labelled form field.
 *
 * :param spec: {id, label, key, handrail, value, type, field, hint, attrs}.
 * :return: HTML.
 */
export function field(spec) {
  const type = spec.type || "text";
  const hint = spec.hint ? `<span class="hint">${esc(spec.hint)}</span>` : "";
  return `<label class="field" for="${esc(spec.id)}"><span class="label">${esc(spec.label)}</span>
    <input id="${esc(spec.id)}" type="${esc(type)}" value="${esc(spec.value)}" data-draft="${esc(spec.key)}" data-handrail="${esc(spec.handrail)}" data-field="${esc(spec.field || spec.key)}" ${spec.attrs || ""}>${hint}</label>`;
}

/**
 * Build one labelled select.
 *
 * :param spec: {id, label, key, handrail, value, field, options: [[value, text]], rerender}.
 * :return: HTML.
 */
export function select(spec) {
  const options = spec.options.map(([value, text]) => `<option value="${esc(value)}"${String(value) === String(spec.value) ? " selected" : ""}>${esc(text)}</option>`).join("");
  return `<label class="field" for="${esc(spec.id)}"><span class="label">${esc(spec.label)}</span>
    <select id="${esc(spec.id)}" data-draft="${esc(spec.key)}" data-handrail="${esc(spec.handrail)}" data-field="${esc(spec.field || spec.key)}"${spec.rerender ? " data-rerender" : ""}>${options}</select></label>`;
}
