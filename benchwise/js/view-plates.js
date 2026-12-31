import { esc } from "./html.js";

/**
 * The plates screen: every plate with its well groups and samples. This is where the
 * plate metadata the assistant cites comes from.
 */
export class PlatesView {
  /**
   * Build the plates screen.
   *
   * :param plates: The full plate records.
   * :return: HTML.
   */
  static html(plates) {
    return `<div class="cards">${plates.map((plate) => PlatesView.plate(plate)).join("")}</div>`;
  }

  /**
   * Build one plate card.
   *
   * :param plate: A plate record.
   * :return: HTML.
   */
  static plate(plate) {
    const groups = plate.wellGroups.map((group) => `
      <details class="group"><summary>${esc(group.label)} <span class="meta">${esc(group.wells)}</span></summary>
        <ul>${group.samples.map((sample) => `<li><strong>${esc(sample.id)}</strong> ${esc(sample.compound)} · ${esc(sample.role)}
          <span class="meta">${esc(sample.metadata.concentrationUm)} µM · ${esc(sample.metadata.buffer)} · ${esc(sample.metadata.temperatureC)} °C</span></li>`).join("")}</ul>
      </details>`).join("");
    return `
    <article class="card tilt" data-plate="${esc(plate.id)}">
      <div class="card-top"><span class="chip">Plate ${esc(plate.id)}</span><span class="meta">${esc(plate.barcode)}</span></div>
      <h3>${esc(plate.assay)}</h3>
      ${groups}
    </article>`;
  }
}
