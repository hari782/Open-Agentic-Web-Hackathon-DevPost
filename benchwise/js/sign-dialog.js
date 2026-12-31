/**
 * The page's own sign-off confirmation: a focus-trapped, keyboard-safe dialog.
 *
 * It uses the native <dialog> element opened with showModal(), so focus is trapped and
 * Escape means No. It starts on the heading, which Enter cannot activate, so a stray Enter
 * never signs. It shows the same facts the assistant's dialog shows, from the same
 * read-only check, so a person and the assistant meet the same confirmation.
 */
export class SignDialog {
  /**
   * Close the sign-off dialog as "Don't sign", if one is open. Used by the scripted tour,
   * which never signs: it only shows the question and then answers No.
   *
   * :param doc: The Document.
   */
  static dismiss(doc) {
    const dialog = doc.querySelector("dialog.hr-sign");
    if (dialog && typeof dialog.close === "function") {
      dialog.close("decline");
    }
  }

  /**
   * Ask the person to confirm a sign-off.
   *
   * :param doc: The Document.
   * :param facts: {id, title, version, entryCount, signer} from page.checkSignOff().
   * :return: A promise of true only when the person presses the confirm button.
   */
  static ask(doc, facts) {
    return new Promise((resolve) => {
      const dialog = doc.createElement("dialog");
      dialog.className = "assistant-review hr-sign";
      dialog.setAttribute("aria-labelledby", "hr-sign-title");
      const heading = doc.createElement("h2");
      heading.id = "hr-sign-title";
      heading.textContent = "Sign this experiment as the witness?";
      heading.tabIndex = -1;
      heading.autofocus = true;
      const sentence = doc.createElement("p");
      sentence.textContent = "This cannot be undone. Your signature is recorded in the audit trail.";
      const list = doc.createElement("dl");
      for (const [label, value] of [["Experiment", `${facts.id}: ${facts.title}`], ["Version", facts.version], ["Entries", facts.entryCount], ["Signing as", facts.signer]]) {
        const term = doc.createElement("dt");
        term.textContent = label;
        const description = doc.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      const confirm = doc.createElement("button");
      confirm.type = "button";
      confirm.textContent = "Sign the experiment";
      confirm.addEventListener("click", () => dialog.close("confirm"));
      const decline = doc.createElement("button");
      decline.type = "button";
      decline.className = "assistant-decline";
      decline.textContent = "Don't sign";
      decline.addEventListener("click", () => dialog.close("decline"));
      dialog.addEventListener("close", () => {
        dialog.remove();
        resolve(dialog.returnValue === "confirm");
      });
      dialog.append(heading, sentence, list, confirm, decline);
      doc.body.append(dialog);
      dialog.showModal();
    });
  }
}
