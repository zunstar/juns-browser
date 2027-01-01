// What scrolls on a page, and what the page hears of it.
globalThis.pagePanes = (() => {
  const { above, beyond, everywhere, outward, viewOf } = pageTree;

  const isPage = (el) => el === el.ownerDocument.scrollingElement;
  // The window goes by what html says, or body if html says nothing. That one does not scroll by itself then. A page
  // that forbids it, for example behind an open window, does not move under a person's hand.
  function overflowOf(el, way) {
    const { documentElement: html, body } = el.ownerDocument, said = (one) => viewOf(one).getComputedStyle(one)["overflow" + way];
    const lender = body && said(html) === "visible" ? body : html;
    if (isPage(el)) return /hidden|clip/.test(said(lender)) ? "hidden" : "auto";
    return el === lender ? "visible" : said(el);
  }
  const isFull = (el, side = "Height") => el["scroll" + side] > el["client" + side] + 1;
  const scrolls = (el, [side, way] = ["Height", "Y"]) => isFull(el, side) && /auto|scroll|overlay/.test(overflowOf(el, way));
  // What floats does not move with the pane that it is written in.
  const floats = (el, how) => how.test(viewOf(el).getComputedStyle(el).position);
  function* panesAround(el) {
    while (el) {
      if (scrolls(el)) yield el;
      el = above(el) && !isPage(el) && floats(el, /fixed|absolute/) ? el.offsetParent || el.ownerDocument.scrollingElement : beyond(el);
    }
  }
  // Chrome tells a page about scrolling when it draws the next picture, and draws none for a tab behind others.
  function report(pane) {
    if (document.hidden) (isPage(pane) ? pane.ownerDocument : pane).dispatchEvent(new Event("scroll", { bubbles: isPage(pane) }));
  }
  // True if something moved around the element.
  function scrolling(el, act) {
    const panes = Array.from(panesAround(el), (pane) => [pane, pane.scrollTop, pane.scrollLeft]);
    act();
    const moved = panes.filter(([pane, top, left]) => pane.scrollTop !== top || pane.scrollLeft !== left);
    for (const [pane] of moved) report(pane);
    return moved.length > 0;
  }

  function reveal(el) {
    scrolling(el, () => el.scrollIntoView({ block: "center", behavior: "instant" }));
    return { dispatched: true };
  }

  // What shows at the middle of the window, also inside components and frames.
  function central() {
    let x = innerWidth / 2, y = innerHeight / 2, el = document.elementFromPoint(x, y) || document.documentElement;
    for (let inner = pageInside(el); inner; inner = pageInside(el)) {
      if (!el.shadowRoot) {
        const box = el.getBoundingClientRect();
        [x, y] = [x - box.x - el.clientLeft, y - box.y - el.clientTop];
      }
      const hit = inner.elementFromPoint(x, y);
      if (!inner.contains(hit)) break;
      el = hit;
    }
    return el;
  }
  // Not behind an open window.
  function isFree(pane) {
    const el = isPage(pane) ? viewOf(pane).frameElement : pane, box = el?.getBoundingClientRect();
    return !el || Array.from(outward(el.getRootNode().elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))).includes(el);
  }

  // What a person would move, and where to point the wheel: the pane around the target, or else that of the window
  // that is open in the middle or of the page, or else the largest one.
  function movable(from) {
    const near = from || central(), around = Array.from(panesAround(near)), page = document.scrollingElement || document.documentElement;
    const own = Array.from(outward(near)).some((one) => floats(one, /fixed/)) ? around.filter((pane) => pane !== page) : [];
    if (around.length) return { el: near, pane: from ? around[0] : own.at(-1) || around.at(-1) };
    const others = everywhere("*").filter((el) => scrolls(el)).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight), pane = others.find(isFree);
    return { el: from || pane || near, pane, locked: others.length > 0 || isFull(page) };
  }
  // Some pages take the wheel and move things themselves. Those that glide need pictures for it, and a tab behind
  // others has none.
  function scroll(from, delta) {
    const { el, pane, locked } = movable(from), box = el.getBoundingClientRect();
    const wheel = { deltaY: delta, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, view: viewOf(el), bubbles: true, cancelable: true, composed: true };
    if (!el.dispatchEvent(new WheelEvent("wheel", wheel)) && !(document.hidden && pane)) return { dispatched: true };
    if (!pane) return { dispatched: true, scrolled: 0, locked };
    const before = pane.scrollTop;
    scrolling(pane, () => pane.scrollBy({ top: delta, behavior: "instant" }));
    return { dispatched: true, scrolled: Math.round(pane.scrollTop - before) };
  }

  return { isPage, panesAround, reveal, scroll, scrolling, scrolls };
})();
