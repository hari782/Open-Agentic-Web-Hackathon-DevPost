import { RedTeam } from "./red-team.js";

/**
 * Draws the red-team panel once the page exists. It only runs attacks the page refuses.
 */
const box = document.querySelector("#red-team");
if (box) {
  RedTeam.mount(box);
}
