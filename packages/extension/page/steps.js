// Reads and checks the page and carries out what a step names. The worker calls these tools.
globalThis.pageTools = (() => {
  const { CHANGED, obstacle, writable } = pageFields;
  const { cursorAt, enter, keyed } = pageCursor;
  const { reveal, scroll } = pagePanes;
  const { choose } = pageLists;
  const { press } = pagePointer;
  const { strike } = pageTyping;
  const { pressKey } = pageKeys;
  const { clear, write } = pageFilling;
  const { boxAround, briefly, isFaint, lines, saysLine, veiled, words } = pageReading;
  const { attend, notices, release } = pageNotices;
  const { BOXES, ITEMS, SIZELESS, STATED, controlOf, coverOf, isAway, isOff, reachable, shown, solid, stated, states, touched } = pageReach;
  const { forbidden, warning } = pageGuards;
  const { around, boxOf, describe, inPart, isAimed, isHiddenList, isKind, label, list, locate, match, sought } = pageFinding;
  const SHOWN = 150;
  // What can have such a state at all. About anything else a check says nothing.
  const ABLE = { checked: "input[type=checkbox],input[type=radio]," + BOXES, selected: "a[href]," + ITEMS, expanded: "details,summary,dialog,[role=combobox],[role=treeitem],[role=row],[aria-expanded]",
    disabled: STATED + ",select,textarea,option,[role],[tabindex],[onclick],[contenteditable]" };
  const UNREADABLE = "What a password or code field holds is never compared. Ask the user.";

  function mark(el, color, duration) {
    if (!duration || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ outline: `3px solid ${color}`, outlineOffset: "2px" }, { outline: "3px solid transparent", outlineOffset: "5px" }], { duration, easing: "ease-in" });
  }

  // Lines come whole, also where the part is smaller, because a piece of a number would give it away.
  function read({ find = "", from = 0, most = 4000, ...req }, options) {
    return inPart(req, options, (isIn) => {
      const text = lines().filter((line) => line.parts.some(({ node }) => isIn(node)) && showsText(line.text, find)).map((line) => hidePrivate(line.text)).join("\n");
      const part = text.slice(from, from + most);
      if (text.length <= from + most) return { text: part };
      // An emoji is two signs long. One that does not fit goes to the next part as a whole.
      const whole = part.replace(/[\uD800-\uDBFF]$/, "");
      return { text: whole, next: from + whole.length };
    });
  }

  function controls({ kind, name = "", within, ...req }, options) {
    return inPart(req, options, (isIn) => {
      const found = list({ kind }, { ...options, looking: true }, { find: name }).filter((one) => (!kind || isKind(one, kind)) && isIn(one.el));
      const all = within === undefined ? found : around(found, within);
      return { items: veiled(all.slice(0, SHOWN), name), truncated: all.length > SHOWN };
    });
  }

  const opposite = { enabled: "disabled", unchecked: "checked", unselected: "selected", collapsed: "expanded" };
  const holds = (el, state) => state in opposite ? states[opposite[state]](el) === false : states[state](el) === true;

  // Compared here, so that a typed value never leaves the page. Lists and sliders of a library only show
  // or state theirs.
  function valueOf(el) {
    if (el.tagName === "SELECT") return el.selectedOptions[0]?.label;
    if (el.isContentEditable) return el.innerText;
    // Some lists show what was chosen beside an empty field.
    if (el.matches("input[role=combobox]") && !el.value) return asSeen(briefly(el.parentElement?.parentElement || el));
    if (el.matches("input,textarea")) return el.value;
    if (el.matches("[role=combobox]")) return asSeen(briefly(el));
    return el.getAttribute("aria-valuetext") ?? el.getAttribute("aria-valuenow");
  }
  // A message that faded out is gone, although it is still there. In a tab behind others nothing fades, so there
  // it has to let the pointer through as well. What is further down may only wait to be scrolled to.
  const isFaded = (el) => isFaint(el) && (!document.hidden || getComputedStyle(el).pointerEvents === "none") && !isAway(el);
  const count = (wanted) => lines().map((line) => [saysLine(line, wanted), line.parts]).reduce((sum, [times, parts]) => times && !parts.every(({ el }) => isFaded(el)) ? sum + times : sum, 0);

  // Many pages show the current link by its looks alone. It says that it is not the current one only where another says so.
  const isAble = (el, kind) => (el.matches(ABLE[kind]) || (kind === "disabled" && getComputedStyle(el).cursor === "pointer")) &&
    !(kind === "selected" && !el.matches(ITEMS) && !el.closest("nav,ul,ol,menu,[role=navigation]")?.querySelector("[aria-current]:not([aria-current=false])"));

  const isAnywhere = ({ css, name, kind }) => (css ?? name ?? kind) === undefined;

  function check(req, { local }) {
    if (req.gone !== undefined) return count(req.gone) ? { retry: `"${req.gone}" is still shown.`, shown: true } : { ok: true };
    if (req.state !== undefined) {
      const one = locate(req, { local, looking: true });
      if (!one.el) return one;
      const kind = opposite[req.state] ?? req.state, near = isAnywhere(req) ? (kind === "selected" && one.el.closest(ITEMS)) || stated(one.el) : one.el;
      const el = kind === "checked" ? controlOf(near) : near;
      if (!isAble(el, kind)) return { retry: `${label(one)} has no such state. Name the control itself.` };
      return holds(el, req.state) ? { ok: true } : { retry: `${label(one)} is not ${req.state}.` };
    }
    if (req.value !== undefined) {
      const one = locate(req, { local, looking: true });
      if (!one.el) return one;
      if (pageSecret(one.el, local)) return { error: UNREADABLE };
      const value = valueOf(one.el);
      if (value == null) return { retry: `${label(one)} has no value. To check what it shows, set text.` };
      return words(value) === words(req.value) ? { ok: true } : { retry: `${label(one)} has another value.` };
    }
    const { found, error } = isAnywhere(req) && req.within === undefined ? { found: { length: count(req.text) } } : match(req, { local, looking: true });
    if (error) return { error };
    const number = Array.isArray(found) ? found.filter(({ el }) => !isFaded(boxAround(el))).length : found.length, { nth = 1 } = req;
    if (req.count === undefined ? number >= nth : number === req.count) return { ok: true };
    if (req.count !== undefined) return { retry: `Found ${number}, expected ${req.count}.` };
    return { retry: `${sought(req)} is ` + (number ? `shown ${number} times, not ${nth}.` : "not shown.") };
  }

  function target(req, options) {
    if (!isAimed(req)) return describe(cursorAt());
    const one = locate(req, options), { el } = one;
    if (!el) return one;
    if (["check", "uncheck"].includes(req.do)) return boxOf(el) ? { ...one, el: boxOf(el) } : { error: `${label(one)} is not a checkbox. Use click.` };
    if (req.do === "press") return { ...one, el: keyed(shown(el)) || el };
    const error = req.do === "type" && !pageSecret(el, options.local) && obstacle(el, req.value);
    return error ? { error } : one;
  }

  // A key goes to what has the cursor, whatever lies over it.
  const actual = ({ el }, req) => req.do === "press" ? el : solid(el);

  // Whether the text came that a repeated step goes on for. Then nothing is pressed any more.
  const isMet = ({ unless }) => unless !== undefined && count(unless) > 0;

  // Finds the control, shows the user where, and reports where it stands.
  function aim(req, options) {
    globalThis.junsOutcome = { idle: true };
    if (isMet(req)) return { met: true };
    const found = target(req, options), { item, retry, error, brief, absent } = found;
    if (!found.el) return { retry, error, brief, absent };
    if (isAimed(req) && !innerWidth) return { error: SIZELESS };
    if (req.do === "scroll") return { at: [0, 0] };
    if (req.do !== "press" || isAimed(req)) {
      if (req.do !== "hover" && isOff(found.el)) return { retry: `${label(found)} is disabled.`, absent: true };
      // Beside a column that stays in place the nearest edge is not enough.
      for (const inline of ["nearest", "center"]) if (!reachable(actual(found, req))) found.el.scrollIntoView({ block: "center", inline, behavior: "instant" });
      const one = actual(found, req), cover = isHiddenList(one, req) ? null : coverOf(one), over = cover && describe(cover);
      if (cover) return { retry: `${label(found)} is covered by ${cover !== one && over.item.name ? label(over) : "something else"}.` };
    }
    const el = actual(found, req);
    const risky = forbidden(el, req, options.local) || warning(el, item, req, options.local);
    mark(el, risky ? "#ff5252" : ["fill", "type", "select"].includes(req.do) ? "#4285ff" : "#ffca28", options.outline);
    if (risky) return { error: risky };
    globalThis.junsAimed = el;
    const box = pageBox(el);
    return { at: [box?.x ?? 0, box?.y ?? 0], link: shown(el).closest("a[href]")?.href };
  }

  // Reports which of the checks to come held before, because those prove nothing afterwards. A text that has to
  // go away may have come with the action.
  async function perform(req, options) {
    const checks = req.before || [], holds = (one) => one.url === undefined && check(one, options).ok === true;
    const already = checks.filter(holds);
    globalThis.junsOutcome = { begun: true };
    // An earlier box that never changed says nothing about this step.
    globalThis.junsPressed = null;
    const done = await carryOut(req, options);
    // What was listed before may mean something else now.
    if (!done.retry) globalThis.junsBrowserState = null;
    return globalThis.junsOutcome = { ...done, already: already.filter((one) => one.gone === undefined || holds(one)).map((one) => checks.indexOf(one)) };
  }
  // For a client that has to ask again, because a dialog held the answer back. A page that came after the press
  // knows nothing.
  const outcome = () => globalThis.junsOutcome || {};

  async function carryOut(req, options) {
    if (isMet(req)) return { met: true };
    const found = target(req, options), { item, retry, error, brief } = found;
    if (!found.el) return { retry, error, brief };
    if (req.do === "scroll") return req.delta === undefined ? reveal(found.el) : scroll(isAimed(req) ? found.el : null, req.delta);
    const el = actual(found, req), aimed = globalThis.junsAimed;
    // The user saw another one marked. It is still there, only somewhere else.
    if (isAimed(req) && aimed !== el && aimed?.isConnected) return { retry: CHANGED };
    const riskOf = (one, now = describe(one).item) => forbidden(one, req, options.local) || warning(one, now, req, options.local);
    if (riskOf(el, item)) return { retry: CHANGED };
    const risk = () => riskOf(el);
    if (req.do === "press") {
      await enter(el);
      if (writable(el) && pageFocus() !== el) return { error: "The page moved the cursor out of this field." };
      return pressKey(el, req.key, options.local, riskOf);
    }
    const box = pageBox(el);
    if (Math.hypot(box.x - options.at[0], box.y - options.at[1]) > 2) return { retry: "The control is still moving." };
    if ((req.do !== "hover" && isOff(el)) || !(reachable(el) || isHiddenList(el, req))) return { retry: "The control is not ready." };
    if (req.do === "fill") return write(el, req.value, { local: options.local });
    if (req.do === "select") return choose(el, req.value);
    if (req.do === "type") return clear(el, req.value);
    if (req.do === "check" || req.do === "uncheck") return tick(el, req.do === "check", risk);
    return press(touched(shown(el)), req.do, risk);
  }

  // Many pages ask their server first and show the new state later.
  async function tick(el, on, risk) {
    if (states.checked(el) === on) return { dispatched: true };
    const mixed = states.checked(el) === null;
    let done = await press(touched(shown(el)), "click", risk);
    // A box for a list that is ticked in part ticks all of it first.
    if (mixed && done.dispatched && states.checked(el) === !on) done = await press(touched(shown(el)), "click", risk);
    if (!done.dispatched) return done;
    globalThis.junsPressed = awaited(el, on);
    return { ...done, ...unsettled() };
  }
  // Nothing to wait for where a box does not tell its state.
  const awaited = (el, on) => el.matches("input,[aria-checked],[aria-pressed]") ? { el, on } : null;
  // A page may draw a new box in the place of the one that was pressed, or load again. The new one counts then.
  function unsettled(req, options) {
    // Whoever asks this has run them.
    delete globalThis.junsOutcome?.scripts;
    const known = globalThis.junsPressed;
    if (known !== null && !known?.el.isConnected) {
      if (!req) return { unsettled: true };
      const { el } = target(req, options);
      if (!el) return { gone: true };
      globalThis.junsPressed = awaited(el, req.do === "check");
    }
    const { el, on } = globalThis.junsPressed || {};
    if (el && states.checked(el) !== on) return { unsettled: true };
    globalThis.junsPressed = null;
    return globalThis.junsKey ? { held: true } : {};
  }

  return { aim, attend, check, controls, mark, notices, outcome, perform, read, release, strike, unsettled };
})();
