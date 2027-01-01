// The stops of the Tab key.
globalThis.pageStops = (() => {
  const { nearest, outward } = pageTree;
  const { FOCUSABLE, isTyped } = pageFields;
  const { focus, goalIn, isNowhere, placeOf, rangeLeft, rangesAround, remember } = pageCursor;
  const { isPage, scrolling, scrolls } = pagePanes;
  const { commanded, openersOf } = pageLayers;

  // Radio buttons with the same name are one stop.
  const siblings = (el) => Array.from(el.getRootNode().querySelectorAll("input[type=radio]"))
    .filter((one) => one === el || (el.name && one.name === el.name && one.form === el.form && !one.matches(":disabled")));
  // An editor is a stop although it says no.
  const orderOf = (el) => el.isContentEditable && !el.hasAttribute("tabindex") ? 0 : el.tabIndex;
  // Whether an element takes the focus, also when it hands it on at once, as the edge of a layer does, or leaves the
  // page then.
  function reach(el) {
    const ranges = rangesAround(el);
    let came = false;
    const hear = ({ target }) => { came ||= target === el; };
    el.addEventListener("focus", hear, true);
    focus(el);
    el.removeEventListener("focus", hear, true);
    const took = came || el.getRootNode().activeElement === el;
    if (took) remember(el, ranges);
    return took;
  }

  // Tab goes on from the focus or else from the last place, unless the page has gone to a part of itself since then,
  // as after a link to its content.
  function startOf(from, back) {
    if (!isNowhere(from)) return from;
    const doc = from.ownerDocument, now = goalIn(doc), last = placeOf(from), range = rangeLeft();
    if (now && (!globalThis.junsPlace?.goals.includes(now) || nearest(last, "a[href]")?.hash === doc.location.hash)) return now;
    return last !== from ? last : range && startNear(range, back);
  }
  // All nodes in the order of the page, with the inside of a component or a frame right behind its element.
  const nodesIn = (node) => [node, ...[pageInside(node), ...node.childNodes].filter(Boolean).flatMap(nodesIn)];
  // The element is gone. Chrome takes the one before its place, or on the way back the one behind it. An element that
  // is empty now stands for itself, and if nothing at all comes behind the place, Tab begins again.
  function startNear({ startContainer: holder, startOffset: at }, back) {
    const isElement = ({ nodeType }) => nodeType === 1;
    let behind = holder.childNodes[at] || (at ? null : holder);
    if (behind === holder && isElement(holder)) return holder;
    for (let one = holder; one && !behind; one = one.parentNode) behind = one.nextSibling;
    if (!behind) return null;
    const nodes = nodesIn(document), place = nodes.indexOf(behind);
    return back ? nodes.slice(place).find(isElement) : nodes.slice(0, place).findLast(isElement);
  }

  // All stops of the Tab key as Chrome orders them, and the element to start from. Components, slots, frames and
  // open menus have an order of their own, and a menu comes behind its button.
  function stopsFrom(start, back) {
    const stops = new Set(), around = new Set(outward(start)), openers = openersOf(), been = globalThis.junsBeen ??= new WeakSet();
    const isAble = (el) => orderOf(el) >= 0 && el.matches(FOCUSABLE) && !el.matches(":disabled") && !el.shadowRoot?.delegatesFocus && el.checkVisibility({ visibilityProperty: true });
    // A group of radio buttons is one stop: the chosen one, or the one that had the focus last.
    const isStop = (el) => {
      if (!isAble(el)) return false;
      if (el.type !== "radio") return true;
      const group = siblings(el).filter(isAble);
      return (group.find((one) => one.checked) || (!group.includes(start) && (group.find((one) => been.has(one)) || group.at(back ? -1 : 0)))) === el;
    };
    const isFrame = (el) => /^I?FRAME$/.test(el.tagName) && el.checkVisibility({ visibilityProperty: true });
    // A box that scrolls is a stop if there is none in it.
    const isBox = (el) => !el.hasAttribute("tabindex") && el.tagName !== "BODY" && !isPage(el) && (scrolls(el) || scrolls(el, ["Width", "X"]));
    function order(tops, menu) {
      const rows = [];
      const visit = (el) => {
        const row = { rank: el.tabIndex > 0 ? el.tabIndex : Infinity, all: [] }, before = stops.size, inner = pageInside(el);
        // Chrome passes over the inside of a component or a frame that takes no part itself.
        const isShut = el.getAttribute("tabindex") < 0 && !around.has(el);
        rows.push(row);
        if (isStop(el)) stops.add(el);
        if (el.shadowRoot || isFrame(el)) {
          if (inner && !isShut) row.all.push(...order(el.shadowRoot ? inner.children : [inner.documentElement]));
          if (isFrame(el) && !isShut && !row.all.length) stops.add(el);
        } else if (el.assignedElements?.().length) row.all.push(...order(el.assignedElements()));
        else {
          for (const child of el.children) if (!openers.has(child)) visit(child);
          if (stops.size === before && isBox(el)) stops.add(el);
        }
        if (openers.get(commanded(el)) === el) row.all.push(...order([commanded(el)], commanded(el)));
        if (stops.has(el) || el === start) row.all.unshift(el);
      };
      for (const el of tops) if (el === menu || !openers.has(el)) visit(el);
      // From a place that is no stop Chrome goes on as the page is written.
      const written = start && !stops.has(start) && rows.some(({ all }) => all[0] === start);
      return (written ? rows : rows.sort((a, b) => a.rank - b.rank)).flatMap(({ all }) => all);
    }
    return order([document.documentElement]);
  }

  function moveFocus(from, back) {
    const start = startOf(from, back), all = stopsFrom(start, back), at = all.indexOf(start);
    // Chrome passes over what cannot take the focus, like all that is behind an open window.
    const next = (back ? all.slice(0, at < 0 ? undefined : at).reverse() : all.slice(at + 1)).find(reach);
    // Behind the last stop the focus leaves the page. The next Tab begins again.
    if (!next) {
      remember(null);
      return document.activeElement?.blur();
    }
    if (next.type === "radio" && !next.checked) globalThis.junsBeen.add(next);
    if (pageFocus() !== next) return;
    if (isTyped(next)) next.select();
    scrolling(next, () => {
      next.scrollIntoViewIfNeeded();
      // Where a page glides, nothing moves in a tab behind others.
      if (document.hidden) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    });
  }

  return { moveFocus, reach, siblings };
})();
