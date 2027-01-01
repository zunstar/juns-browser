// Where the cursor is, and what the page has heard about it.
globalThis.pageCursor = (() => {
  const { viewOf } = pageTree;
  const { CHANGED, FOCUSABLE, isEditor, isField, isTyped } = pageFields;

  const RECENT = 15000;
  // From outside a component its selection looks like one of the whole component.
  const selectionOf = (el) => (el.getRootNode().getSelection ? el.getRootNode() : viewOf(el)).getSelection();
  const tell = (el, ...types) => { for (const type of types) el.dispatchEvent(new Event(type, { bubbles: true, composed: type === "input" })); };
  // Chrome crashes if an element without a window, as from a frame that is gone, is named as the other side.
  const signal = (el, other, ...types) => { for (const type of types) el.dispatchEvent(new FocusEvent(type, { bubbles: /(in|out)$/.test(type), composed: true, relatedTarget: other && viewOf(other) ? other : null })); };

  // Where keys go on when nothing has the focus: the last place that had it or was pressed. Ranges stay there even if
  // the element goes away, alone or with its component or frame. goals are the parts of the pages that their addresses
  // led to by then.
  const isNowhere = (el) => ["HTML", "BODY", "FRAMESET"].includes(el.tagName) && !el.isContentEditable;
  const goalIn = (doc) => doc.querySelector(":target");
  function rangesAround(el) {
    const ranges = [];
    for (let one = el; one; one = one.getRootNode().host || viewOf(one)?.frameElement) {
      ranges.push(document.createRange());
      ranges.at(-1).selectNode(one);
    }
    return ranges;
  }
  function remember(el, ranges = rangesAround(el)) {
    const docs = new Set([document, ...ranges.map(({ startContainer: one }) => one.ownerDocument || one)]);
    globalThis.junsPlace = { ranges, goals: Array.from(docs, goalIn) };
  }
  // The innermost one that is still in the page.
  const rangeLeft = () => globalThis.junsPlace?.ranges.find(({ startContainer: { isConnected, ownerDocument } }) => isConnected && ownerDocument?.defaultView);
  function placeOf(el) {
    const range = isNowhere(el) && rangeLeft();
    return range && !range.collapsed ? range.startContainer.childNodes[range.startOffset] : el;
  }

  // The page and its frames have the focus where nothing else does. In some frames the page is an editor.
  const holder = (el) => el.isConnected && (el.isContentEditable || !["HTML", "BODY", "FRAMESET", "IFRAME", "FRAME"].includes(el.tagName)) ? el : null;
  // In a window that is not in front Chrome moves the focus without telling the page, also when the
  // page itself does it a moment later. This remembers what the page knows and tells it the rest.
  // True if there was something to tell.
  function follow() {
    const known = globalThis.junsFocus, el = pageFocus(), before = known?.el, time = Date.now();
    globalThis.junsFocus = before === el ? { ...known, time } : { el, value: el.value, time };
    if (before !== el && !isNowhere(el)) remember(el);
    if (!known || before === el || time - known.time > RECENT || document.hasFocus()) return false;
    const [from, to] = [before, el].map(holder);
    if (from) signal(from, to, "blur", "focusout");
    if (to) signal(to, from, "focus", "focusin");
    return true;
  }
  function keepFollowing() {
    if (!document.hasFocus()) for (const later of [0, 20, 100, 300]) setTimeout(follow, later);
  }
  // The page has heard of what the field holds now.
  function noted(el) {
    if (globalThis.junsFocus?.el === el) globalThis.junsFocus.value = el.value;
  }
  function focus(el) {
    globalThis.junsVisited = null;
    follow();
    el.focus({ preventScroll: true });
  }

  // Frameworks draw in microtasks, and Chrome runs those after every event of a person. The next event
  // here waits for them as well, or it would meet the page as it was before.
  const drawn = async () => { for (let n = 0; n < 20; n++) await null; };
  async function settled() {
    await drawn();
    if (follow()) await drawn();
  }
  // For what a page puts off a little longer. Not where it may be leaving, because Chrome never answers
  // for a script that still waits then.
  const moment = () => new Promise((go) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => { port1.close(); go(); };
    port2.postMessage(0);
  });

  // The control that a person would put the cursor in to press a key there.
  function keyed(el) {
    const near = el.closest("label," + FOCUSABLE);
    return near?.tagName === "LABEL" ? near.control : near;
  }
  // Behind the last character, where a click would put the cursor. Focus alone leaves it in front.
  const toEnd = (el) => selectionOf(el).modify("move", "forward", "documentboundary");
  // True if the page itself chose a text there, as many fields for amounts do when the cursor comes.
  async function enter(el) {
    globalThis.junsWaiting = globalThis.junsVisited = null;
    if (pageFocus() === el) return false;
    const selection = selectionOf(el), chose = () => (isEditor(el) || isTyped(el)) && String(selection) !== "";
    // Chrome brings back what was chosen there the last time. A click would do away with it.
    if (isField(el) && el.selectionStart !== el.selectionEnd) el.setSelectionRange(el.selectionEnd, el.selectionEnd);
    else if (el.isContentEditable && el.contains(selection.anchorNode)) selection.collapseToEnd();
    focus(el);
    if ((isEditor(el) || isTyped(el)) && !chose()) toEnd(el);
    await settled();
    return chose();
  }
  // Some pages open a window when the cursor comes. A step that waits here is tried again and again.
  async function enterOnce(el) {
    const { el: last, time } = globalThis.junsWaiting || {};
    if (last !== el || Date.now() - time > 1000) await enter(el);
    globalThis.junsWaiting = { el, time: Date.now() };
  }
  // A frame keeps the cursor until the page around it takes it away.
  async function leave(el) {
    globalThis.junsVisited = null;
    pageFocus().blur();
    el.ownerDocument.activeElement?.blur();
    await settled();
  }
  const markAll = (el) => el.isContentEditable ? selectionOf(el).selectAllChildren(el) : el.select();
  // Editors with a text of their own hear of it a moment later.
  async function takeAll(el) {
    markAll(el);
    await moment();
  }
  // A page that clears its selection also takes the cursor out of the field in use.
  function regain(el) {
    markAll(el);
    toEnd(el);
  }

  // Leaves the keyboard focus alone but tells the page what it would hear from a person.
  async function visit(el, change) {
    const before = pageFocus(), away = before !== el, other = holder(before);
    if (away) { signal(el, other, "focus", "focusin"); await settled(); }
    if (!el.isConnected) return { retry: CHANGED };
    const done = await change(away);
    if (away) { signal(el, other, "blur", "focusout"); await settled(); }
    globalThis.junsVisited = away ? { el, before } : null;
    return done;
  }
  // Where a person would have the cursor now. After a visit that is the field, unless something else got the focus. If
  // the field is gone or hidden, the cursor is nowhere.
  function cursorAt() {
    const { el, before } = globalThis.junsVisited || {};
    if (!el || pageFocus() !== before) return pageFocus();
    return el.checkVisibility() ? el : document.body;
  }

  return { cursorAt, enter, enterOnce, focus, follow, goalIn, isNowhere, keepFollowing, keyed, leave, markAll, moment, noted, placeOf, rangeLeft, rangesAround, regain, remember, selectionOf, settled, takeAll, tell, visit };
})();
