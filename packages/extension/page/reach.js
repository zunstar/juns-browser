// Which control an element belongs to, its state, and where a hand meets it.
globalThis.pageReach = (() => {
  const { above, nearest, pathTo } = pageTree;
  const { TICKED } = pageFields;
  const { isAside, isWithin, paneOf } = pageReading;
  // After it woke a page that slept.
  const SIZELESS = "Chrome gives this page no size before its tab comes to the front. Use show in browser_run, or read its text.";
  const BUTTONS = "button,a,input,[role=button],[role^=menuitem]";
  const PRESSABLE = "label," + BUTTONS;
  const DRAWN = "[role=checkbox],[role=radio],[role=switch],[role=menuitemcheckbox],[role=menuitemradio]";
  const BOXES = DRAWN + ",[aria-checked],[aria-pressed]";
  const ITEMS = "[role=tab],[role=option],[role=treeitem],[role=row],[role=gridcell],[aria-selected],[aria-current]";
  const STATED = `label,summary,${BUTTONS},${BOXES},${ITEMS},[role=combobox],[aria-expanded]`;

  // A component reacts to a press on what it shows inside, not on the component itself.
  function shown(el) {
    for (let root = el.shadowRoot; root; root = el.shadowRoot) {
      const box = pageBox(el), hits = box ? root.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2) : [], controls = root.querySelectorAll(PRESSABLE);
      const brought = hits.map((hit) => hit.closest(PRESSABLE)).find((near) => near !== el && el.contains(near));
      const inside = brought || hits.find((hit) => root.contains(hit)) || (controls.length === 1 && controls[0]);
      if (!inside) break;
      el = inside;
    }
    return el;
  }
  const isOff = (el) => [el, shown(el), controlOf(el)].some((one) => pageDisabled(one) || pageInert(one));

  // A press on a label goes to its control, unless it lands on a button inside.
  function controlOf(el) {
    const near = nearest(el, "label,[onclick]," + BUTTONS);
    return near?.tagName === "LABEL" && near.control || el;
  }
  // A text says the state of the nearest control around it.
  const stated = (el) => controlOf(nearest(el, STATED) || el);

  const states = {
    disabled: (el) => isOff(el),
    // A box for a list that is chosen in part is neither.
    checked: (el) => {
      const said = TICKED.has(el.type) ? [el.indeterminate ? "mixed" : String(el.checked)] : [el.getAttribute("aria-checked"), el.getAttribute("aria-pressed")];
      return said.includes("true") || (said.includes("mixed") ? null : false);
    },
    selected: (el) => el.getAttribute("aria-selected") === "true" || !["", "false"].includes(el.getAttribute("aria-current") ?? ""),
    expanded: (el) => (el.tagName === "SUMMARY" ? el.parentElement : el).open ?? el.getAttribute("aria-expanded") === "true",
  };

  // Some libraries draw a box or a chosen value over a field that nobody sees. What is pressed there counts for the field.
  const CONTROLS = "a,button,input,select,textarea";
  function isDrawnFor(el, hit) {
    const wrapper = TICKED.has(el.type) ? el.parentElement : el.matches("input[role=combobox]") ? el.parentElement?.parentElement : null;
    return Boolean(wrapper?.contains(hit)) && (!TICKED.has(el.type) || wrapper.querySelectorAll(CONTROLS).length === 1);
  }
  // What a hand meets in the middle of a control, and what of it lies over the control, up through its frames.
  // A control without a place counts as covered.
  function meet(el) {
    const box = pageBox(el);
    if (!box) return { cover: el };
    let x = box.x + box.width / 2, y = box.y + box.height / 2, top;
    for (let target = el; ;) {
      // What stands in the slots of a component belongs to the element that shows it there.
      const root = target.getRootNode(), hit = root.elementsFromPoint(x, y).find((one) => !root.host?.contains(one));
      top ??= hit;
      if (!(target.contains(hit) || Array.from(target.labels || []).some((one) => one.contains(hit)) || isDrawnFor(target, hit))) return { cover: hit || el };
      const frame = target.ownerDocument.defaultView.frameElement;
      if (!frame) return { top };
      const outer = frame.getBoundingClientRect();
      x += outer.x + frame.clientLeft;
      y += outer.y + frame.clientTop;
      target = frame;
    }
  }
  const coverOf = (el) => meet(el).cover;
  const reachable = (el) => !coverOf(el);
  // The box that a person ticks may be a drawing over an input that does not react itself.
  const touched = (el) => TICKED.has(el.type) && meet(el).top || el;
  // Words may let the pointer through, or stand there for screen readers alone. Then what lies around them is pressed.
  function solid(el) {
    const cover = coverOf(el);
    return cover && cover !== el && isWithin(el, cover) && !el.matches(PRESSABLE) && !cover.matches("html,body") ? cover : el;
  }

  function middleOf(el) {
    const box = pageBox(el);
    return box && [box.x + box.width / 2, box.y + box.height / 2];
  }
  // Scrolled out of the window.
  const isAway = (el) => Boolean(middleOf(el)) && !el.ownerDocument.elementFromPoint(...middleOf(el));
  // A layer over the whole window, as many pages draw it behind a dialog of their own.
  function veilOf(doc) {
    const { clientWidth, clientHeight } = paneOf(doc), one = doc.elementFromPoint(1, 1), other = doc.elementFromPoint(clientWidth - 2, clientHeight - 2);
    return one && one === other && getComputedStyle(one).position === "fixed" ? one : null;
  }
  // The one of several matches that an open window leaves free. What the window covers cannot be meant.
  // Whatever is only scrolled away, or lies under a header or a message, still can.
  const BARS = "header,nav,footer,[role=banner],[role=navigation],[role=contentinfo]";
  function inFront(all) {
    const floats = (el) => pathTo(el).some((one) => getComputedStyle(one).position === "fixed");
    // Windows of their own float as well, also those that Chrome opens for a page. What a page opens over its
    // window often hangs beside it in the page.
    const isShutOff = (el) => Boolean(el.closest("[aria-hidden=true],[inert]")) || (veilOf(el.ownerDocument) && !floats(el) && !reachable(el));
    const isFree = (el) => !isShutOff(el) && (reachable(el) || (isAway(el) && !isCutOff(el)));
    const isUnder = (el, front) => {
      const { innerWidth, innerHeight } = el.ownerDocument.defaultView;
      const fills = ({ width, height }) => width >= innerWidth * 0.9 && height >= innerHeight * 0.9;
      if (isShutOff(el) || !middleOf(el) || getComputedStyle(el).pointerEvents === "none" || isCutOff(el)) return true;
      for (let node = el.getRootNode().elementFromPoint(...middleOf(el)); node && !isWithin(el, node) && !node.matches(BARS); node = above(node))
        if (isWithin(front, node) || fills(node.getBoundingClientRect())) return true;
      return false;
    };
    const free = all.filter(({ el }) => isFree(el));
    return free.length === 1 && all.every((one) => one === free[0] || isUnder(one.el, free[0].el)) ? free : all;
  }
  // No scrolling of a person brings it into view: a menu that waits beside the window, or a picture that a box
  // hides until its page moves it.
  function isCutOff(el) {
    const [x, y] = middleOf(el) || [], isOut = (at, from, to) => at < from || at > to, hides = (value) => /hidden|clip/.test(value);
    for (let node = el; node && !node.matches("html,body"); node = above(node)) {
      const box = node.getBoundingClientRect(), { overflowX, overflowY } = getComputedStyle(node);
      if (isAside(node) || (node !== el && ((hides(overflowX) && isOut(x, box.left, box.right)) || (hides(overflowY) && isOut(y, box.top, box.bottom))))) return true;
    }
    return false;
  }

  return { BOXES, BUTTONS, DRAWN, ITEMS, SIZELESS, STATED, controlOf, coverOf, inFront, isAway, isOff, reachable, shown, solid, stated, states, touched };
})();
