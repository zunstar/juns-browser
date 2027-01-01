// What a page announces for a moment while steps run.
globalThis.pageNotices = (() => {
  const { briefly } = pageReading;
  const LISTENS = 15000;
  const NOTICE = "[role=status],[role=alert],[aria-live=polite],[aria-live=assertive]";

  // Short notices are gone before anyone can ask for them. The list outlives this script, which is loaded again for
  // every request, but not a run that broke off. A page that came since the run began may show one already, for
  // example what became of a form.
  function attend(began) {
    if (globalThis.junsNotices?.until > Date.now()) return;
    release();
    const heard = [];
    const hear = (el) => {
      const text = el ? hidePrivate(briefly(el, 1000)).slice(0, 200) : "";
      if (text && heard.at(-1) !== text) heard.push(text);
    };
    const watcher = new MutationObserver((records) => {
      if (Date.now() > globalThis.junsNotices.until) return release();
      const found = new Set();
      for (const { target, addedNodes } of records) {
        found.add((target.nodeType === 1 ? target : target.parentElement)?.closest(NOTICE));
        for (const node of addedNodes) if (node.nodeType === 1) for (const el of [node, ...node.querySelectorAll(NOTICE)]) if (el.matches(NOTICE)) found.add(el);
      }
      found.forEach(hear);
    });
    watcher.observe(document, { childList: true, subtree: true, characterData: true });
    globalThis.junsNotices = { heard, watcher, until: Date.now() + LISTENS };
    if (performance.timeOrigin > began) for (const el of document.querySelectorAll(NOTICE)) if (!el.parentElement?.closest(NOTICE)) hear(el);
  }
  function notices() {
    const kept = globalThis.junsNotices;
    if (!kept) return [];
    if (Date.now() > kept.until) return release(), [];
    kept.until = Date.now() + LISTENS;
    return kept.heard.splice(0);
  }

  function release() {
    globalThis.junsNotices?.watcher.disconnect();
    globalThis.junsNotices = null;
    return { dispatched: true };
  }

  return { attend, notices, release };
})();
