// A click and what Chrome does after it: a form goes out, or the page goes on to another one.
globalThis.pageClicks = (() => {
  const { nearest, viewOf } = pageTree;
  const { isField, isTyped } = pageFields;
  const { noted, settled, tell } = pageCursor;

  // What a press led to besides the events. It goes out with the result. leaves: the tab goes on to another page.
  let outcome = {};
  const ledTo = (more) => Object.assign(outcome, more);
  const withOutcome = (act) => async (...given) => {
    const over = new AbortController();
    outcome = {};
    navigation.addEventListener("navigate", ({ destination, downloadRequest }) => { if (!destination.sameDocument && downloadRequest === null && destination.url.startsWith("http")) outcome.leaves = true; }, { signal: over.signal });
    try {
      const done = await act(...given);
      return done.dispatched ? { ...done, ...outcome } : done;
    } finally { over.abort(); }
  };

  // Many links have an empty script beside a handler of their own.
  const isScript = (address) => /^\s*javascript:/i.test(address) && !/^\s*javascript:(?:\s|[;(){}0]|(?:void|undefined|null|false|return)\b|\/\/.*)*$/i.test(address);
  // The worker has it run in the page's own world. The way leads there from the top window, frame by frame.
  function handOver(el, address) {
    const way = [];
    for (let view = viewOf(el); view !== view.parent; view = view.parent) way.unshift(Array.from({ length: view.parent.length }, (_, at) => view.parent[at]).indexOf(view));
    globalThis.junsForbidden = false;
    const hear = ({ blockedURI, disposition }) => { if (blockedURI === "inline" && disposition === "enforce") globalThis.junsForbidden = true; };
    el.ownerDocument.addEventListener("securitypolicyviolation", hear, { signal: AbortSignal.timeout(1000) });
    outcome.scripts = [...(outcome.scripts || []), { address, way }];
  }

  // Why Chrome did not send a form. About a wrong address or step Chrome repeats what stands in the field.
  function lackOf(el) {
    const { validity, validationMessage: said, value, type } = el, repeats = isField(el) && value && said.includes(value);
    const why = validity.typeMismatch || validity.stepMismatch ? `The value is not a valid ${type}.` : repeats ? "The value is not valid." : hidePrivate(shorten(said, 200));
    return `Chrome did not send the form. "${hidePrivate(shorten(pageName(el), 60))}": ${why}`;
  }
  // Does what sends a form and remembers what became of it.
  function sending(form, button, act) {
    const seen = {}, over = new AbortController();
    const note = (event) => { if ([event.target, event.target.form].includes(form)) seen[event.type] ??= event; };
    for (const one of [viewOf(form), form.getRootNode()]) for (const type of ["submit", "invalid"]) one.addEventListener(type, note, { capture: true, signal: over.signal });
    act();
    over.abort();
    const { submit, invalid } = seen, address = button?.getAttribute("formaction") ?? form.getAttribute("action") ?? "";
    if (invalid && !submit) outcome.unsent = lackOf(invalid.target);
    if (!submit || submit.defaultPrevented) return;
    const setting = (name) => button?.getAttribute("form" + name) ?? form.getAttribute(name) ?? "";
    if (isScript(address)) handOver(form, address);
    // Chrome sends a form only after this script is through.
    else if (viewOf(form) === top && /^(_self|_top)?$/i.test(setting("target")) && !/^dialog$/i.test(setting("method"))) outcome.leaves = true;
  }

  // The page hears nothing of another link to the same place. A copy would bring the handlers along.
  function travel(link) {
    const other = link.ownerDocument.createElement("a");
    for (const name of ["href", "target", "rel", "download", "ping", "referrerpolicy"]) if (link.hasAttribute(name)) other.setAttribute(name, link.getAttribute(name));
    other.click();
  }

  // Chrome lets a framework draw between a click and what follows from it, which is a form that goes out or
  // another address. Where a script clicks, that follows at once. So it is kept back until the page has drawn.
  // An image button is left alone, because it also sends where it was pressed.
  async function click(el, fire = () => el.click()) {
    const near = nearest(el, "button,input,label,summary,a[href]"), around = nearest(el, "a[href]"), view = viewOf(el), over = new AbortController();
    // Where someone writes, a link is only text.
    const link = around?.isContentEditable ? null : around;
    const image = near?.type === "image" && near.form, button = near?.type === "submit" ? near : null;
    const listen = (one, type, hear, capture = true) => one.addEventListener(type, hear, { capture, signal: over.signal });
    let clicked = null, form = null, kept = false;
    const hold = (event) => {
      // While the click is still on its way, a handler of the page sends the form.
      if (clicked?.eventPhase || (event.type === "submit" ? event.submitter !== button : event.target.form !== button.form)) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      form = button.form;
    };
    const stay = (event) => {
      if (event !== clicked || event.defaultPrevented || !(event.cancelBubble || event.currentTarget === view)) return;
      event.preventDefault();
      kept = true;
    };
    listen(view, "click", (event) => {
      if (clicked) return;
      clicked = event;
      // Behind every listener of the page, also where one ends the way of the event. Routers ask to be heard last as well.
      if (link && link === near && link.click) for (const one of event.composedPath()) listen(one, "click", stay, false);
    });
    // Inside a component nothing outside hears of a form.
    if (button) for (const one of [view, button.getRootNode()]) for (const type of ["submit", "invalid"]) listen(one, type, hold);
    if (image) sending(image, near, fire);
    else fire();
    over.abort();
    await settled();
    if (form && button.form === form && button.type === "submit" && !button.matches(":disabled")) sending(form, button, () => form.requestSubmit(button));
    if (image || form || !clicked || (clicked.defaultPrevented && !kept) || !link?.hasAttribute("href")) return;
    if (isScript(link.href)) handOver(link, link.href);
    else if (kept && link.protocol !== "javascript:") travel(link);
  }

  // The list of a form leaves its image buttons out.
  const submitter = (form) => form && Array.from(form.getRootNode().querySelectorAll("button,input")).find((el) => el.form === form && ["submit", "image"].includes(el.type));

  // Chrome does not learn that the page heard about a change. It would tell it again when the focus leaves the
  // field. If the page took the text away meanwhile, the same text is another change.
  function reportChange(el) {
    const { value } = el, over = new AbortController();
    const listen = (type, hear) => el.getRootNode().addEventListener(type, (event) => { if (event.target === el) hear(event); }, { capture: true, signal: over.signal });
    listen("change", (event) => {
      if (!event.isTrusted) return;
      over.abort();
      if (el.value === value) event.stopImmediatePropagation();
    });
    for (const type of ["keydown", "beforeinput"]) listen(type, () => { if (el.value !== value) over.abort(); });
    tell(el, "change");
  }

  async function submit(el) {
    const known = globalThis.junsFocus;
    if (known?.el === el && known.value !== el.value) {
      noted(el);
      reportChange(el);
      await settled();
    }
    const button = submitter(el.form);
    if (button) await click(button);
    // Without a button only a single field for text sends. Dates do not count.
    else if (el.form && isTyped(el) && Array.from(el.form.elements).filter(isTyped).length === 1) sending(el.form, null, () => el.form.requestSubmit());
    if (el.type === "search") tell(el, "search");
  }

  return { click, ledTo, reportChange, submit, submitter, withOutcome };
})();
