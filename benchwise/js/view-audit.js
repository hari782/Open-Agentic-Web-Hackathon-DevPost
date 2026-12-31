import { esc, when, viaChip } from "./html.js";

/**
 * The audit trail screen: every change, who made it, and whether the assistant did.
 */
export class AuditView {
  /**
   * Build the audit screen.
   *
   * :param audit: The audit trail, oldest first.
   * :return: HTML.
   */
  static html(audit) {
    const rows = audit.slice().reverse().map((line) => `
      <li><span class="when">${esc(when(line.at))}</span>
        <strong>${esc(line.actor)}</strong> ${viaChip(line.via)}
        <span class="code">${esc(line.action)}</span> ${esc(line.detail)}</li>`).join("");
    return `<ol class="feed audit-full" data-handrail="audit_list">${rows}</ol>
    <button type="button" class="btn ghost" data-action="reset-demo" data-handrail="btn_reset_demo">Reset demo data</button>`;
  }
}
