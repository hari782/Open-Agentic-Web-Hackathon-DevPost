/**
 * The step trail: the numbered list of what to do, with the current step marked and any
 * refusal shown in plain sight. It is built with textContent only, so nothing a model
 * says can inject markup.
 */
export class Trail {
  /**
   * :param container: The element the trail draws into.
   * :param doc: The Document.
   */
  constructor(container, doc) {
    this.box = container;
    this.doc = doc;
    this.handler = null;
    container.addEventListener("click", (event) => this.onClick(event));
    container.addEventListener("submit", (event) => this.onSubmit(event));
    container.addEventListener("change", (event) => this.onField(event));
  }

  /**
   * Say who handles the trail's buttons. The trail only reports which button was pressed.
   *
   * :param handler: A function (act, values) called for every button.
   */
  onAction(handler) {
    this.handler = handler;
  }

  /**
   * Pass a button press on. A press never needs a trusted click: every trail button only
   * moves the guide or proposes a plan, and a plan still needs its own card's approval.
   *
   * :param event: The click event.
   */
  onClick(event) {
    const button = event.target.closest("button[data-hr-act]");
    if (!button || button.type === "submit" || !this.handler) {
      return;
    }
    this.handler(button.dataset.hrAct, this.values(), { ...button.dataset });
  }

  /**
   * Pass the form's submit on.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    const form = event.target.closest("form[data-hr-form]");
    if (!form) {
      return;
    }
    event.preventDefault();
    this.handler?.("plan", this.values());
  }

  /**
   * A field that changes what the other fields offer asks for a redraw that keeps the values.
   *
   * :param event: The change event.
   */
  onField(event) {
    if (event.target.dataset && event.target.dataset.hrRefresh) {
      this.handler?.("refresh", this.values());
    }
  }

  /**
   * Read the form's fields.
   *
   * :return: {name: value}.
   */
  values() {
    const values = {};
    for (const control of this.box.querySelectorAll("form[data-hr-form] [name]")) {
      values[control.name] = control.value;
    }
    return values;
  }

  /**
   * Build the row of buttons under a message.
   *
   * :param actions: [{act, label, primary}].
   * :return: The row element, or null when there are none.
   */
  actionBar(actions) {
    if (!actions || actions.length === 0) {
      return null;
    }
    const row = this.doc.createElement("div");
    row.className = "hr-actions";
    for (const action of actions) {
      const button = this.doc.createElement("button");
      button.type = "button";
      button.className = action.primary ? "btn small primary" : "btn small ghost";
      button.dataset.hrAct = action.act;
      if (action.key) {
        button.dataset.hrKey = action.key;
      }
      button.textContent = action.label;
      row.append(button);
    }
    return row;
  }

  /**
   * Remember which trail control has the keyboard focus, so a redraw can give it back.
   * Without this, pressing Next with the keyboard would drop focus to the page every time.
   */
  rememberFocus() {
    const active = this.doc.activeElement;
    if (!active || !this.box.contains(active)) {
      this.focusKey = null;
      return;
    }
    this.focusKey = active.dataset.hrAct ? `[data-hr-act="${active.dataset.hrAct}"]` : active.name ? `[name="${active.name}"]` : null;
  }

  /**
   * Give the focus back after a redraw.
   */
  restoreFocus() {
    if (!this.focusKey) {
      return;
    }
    this.box.querySelector(this.focusKey)?.focus();
    this.focusKey = null;
  }

  /**
   * Draw a procedure with its current step.
   *
   * :param view: {title, steps: [{say, effect}], current (1-based), note, actions}.
   */
  showProcedure(view) {
    this.clear();
    this.box.hidden = false;
    this.box.append(this.heading(view.title));
    const list = this.doc.createElement("ol");
    list.className = "hr-steps";
    view.steps.forEach((step, index) => {
      const item = this.doc.createElement("li");
      item.textContent = step.say;
      item.dataset.step = String(index + 1);
      if (step.effect === "irreversible") {
        item.dataset.effect = "irreversible";
      }
      if (index + 1 < view.current) {
        item.className = "done";
      } else if (index + 1 === view.current) {
        item.className = "now";
        item.setAttribute("aria-current", "step");
      }
      list.append(item);
    });
    this.box.append(list);
    if (view.note) {
      this.box.append(this.paragraph(view.note, "hr-note"));
    }
    this.box.append(...[this.actionBar(view.actions)].filter(Boolean));
  }

  /**
   * Draw the end of a walkthrough.
   *
   * :param title: The procedure's title.
   * :param text: What to say.
   * :param actions: [{act, label}].
   */
  showDone(title, text, actions) {
    this.clear();
    this.box.hidden = false;
    this.box.append(this.heading(title), this.paragraph(text, "hr-note"));
    this.box.append(...[this.actionBar(actions)].filter(Boolean));
  }

  /**
   * Draw the "Do it for me" form: only the inputs the page cannot work out itself.
   *
   * :param view: {title, intro, fields: [{name, label, type, options, value, refresh}],
   *   submitLabel, error, actions}.
   */
  showForm(view) {
    this.clear();
    this.box.hidden = false;
    this.box.append(this.heading(view.title), this.paragraph(view.intro, "hr-note"));
    const form = this.doc.createElement("form");
    form.className = "hr-form";
    form.dataset.hrForm = "1";
    for (const spec of view.fields) {
      form.append(this.control(spec));
    }
    if (view.error) {
      const error = this.paragraph(view.error, "hr-error");
      error.setAttribute("role", "alert");
      form.append(error);
    }
    const row = this.doc.createElement("div");
    row.className = "hr-actions";
    const submit = this.doc.createElement("button");
    submit.type = "submit";
    submit.className = "btn small primary";
    submit.dataset.hrAct = "plan";
    submit.textContent = view.submitLabel;
    row.append(submit);
    form.append(row);
    this.box.append(form);
    this.box.append(...[this.actionBar(view.actions)].filter(Boolean));
  }

  /**
   * Build one labelled form control. Every value is set as text, never as markup.
   *
   * :param spec: {name, label, type, options, value, refresh}.
   * :return: The label element.
   */
  control(spec) {
    const label = this.doc.createElement("label");
    label.className = "field";
    const caption = this.doc.createElement("span");
    caption.className = "label";
    caption.textContent = spec.label;
    let input = null;
    if (spec.type === "select") {
      input = this.doc.createElement("select");
      for (const [value, text] of spec.options) {
        const option = this.doc.createElement("option");
        option.value = String(value);
        option.textContent = text;
        input.append(option);
      }
    } else {
      input = this.doc.createElement("input");
      input.type = spec.type === "number" ? "number" : "text";
      if (spec.type === "number") {
        input.step = "any";
        input.min = "0";
      }
    }
    input.name = spec.name;
    const wanted = String(spec.value ?? "");
    // A remembered value that is no longer offered (a sample from another plate) is dropped,
    // so the select shows its first real option and never sits empty.
    if (spec.type !== "select" || spec.options.some(([value]) => String(value) === wanted)) {
      input.value = wanted;
    }
    if (spec.refresh) {
      input.dataset.hrRefresh = "1";
    }
    label.append(caption, input);
    return label;
  }

  /**
   * Draw a refusal: the reason code and the sentence, so it is visible and checkable.
   *
   * :param refusal: {code, detail, hint: optional, list: optional [string]}.
   * :param actions: Optional [{act, label}] buttons, shown when the person can still carry on.
   */
  showRefusal(refusal, actions = []) {
    this.clear();
    this.box.hidden = false;
    this.box.classList.add("refused");
    const head = this.doc.createElement("p");
    head.className = "hr-refusal-head";
    const badge = this.doc.createElement("span");
    badge.className = "hr-code";
    badge.textContent = refusal.code;
    head.append(badge, this.doc.createTextNode(" Refused. No step was invented."));
    this.box.append(head, this.paragraph(refusal.detail, "hr-note"));
    if (refusal.hint) {
      this.box.append(this.paragraph(refusal.hint, "hr-note"));
    }
    this.box.append(...[this.actionBar(actions)].filter(Boolean));
    if (refusal.list && refusal.list.length) {
      const list = this.doc.createElement("ul");
      list.className = "hr-can";
      for (const text of refusal.list) {
        const item = this.doc.createElement("li");
        item.textContent = text;
        list.append(item);
      }
      this.box.append(this.paragraph(`What ${refusal.site || "this site"} can do:`, "hr-note"), list);
    }
  }

  /**
   * Draw a plain message line (the tour's captions).
   *
   * :param text: The sentence.
   */
  showMessage(text) {
    this.clear();
    this.box.hidden = false;
    this.box.append(this.paragraph(text, "hr-note"));
  }

  /**
   * Empty and hide the trail.
   */
  clear() {
    this.box.replaceChildren();
    this.box.classList.remove("refused");
    this.box.hidden = true;
  }

  /**
   * Build a heading element.
   *
   * :param text: The heading text.
   * :return: The element.
   */
  heading(text) {
    const node = this.doc.createElement("h3");
    node.className = "hr-title";
    node.textContent = text;
    return node;
  }

  /**
   * Build a paragraph element.
   *
   * :param text: The text.
   * :param className: The class.
   * :return: The element.
   */
  paragraph(text, className) {
    const node = this.doc.createElement("p");
    node.className = className;
    node.textContent = text;
    return node;
  }
}
