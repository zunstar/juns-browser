// Ways through a page: from an element outwards and from a page into everything, through components, slots and
// frames.
globalThis.pageTree = (() => {
  const viewOf = (el) => el.ownerDocument.defaultView;
  const above = (el) => el.parentElement || el.getRootNode().host;

  // From the outermost element to this one, through components as well.
  function pathTo(el) {
    const path = [];
    for (; el; el = above(el)) path.unshift(el);
    return path;
  }
  const nearest = (el, selector) => pathTo(el).findLast((one) => one.matches(selector));
  // Outwards the way it is shown, through slots, components and frames.
  const beyond = (el) => el.assignedSlot || above(el) || viewOf(el)?.frameElement;
  function* outward(el) {
    for (; el; el = beyond(el)) yield el;
  }
  // The page with the insides of its components and its frames from the same site.
  function* rootsIn(root = document) {
    yield root;
    for (const el of root.querySelectorAll("*")) {
      const inner = pageInside(el);
      if (inner) yield* rootsIn(inner);
    }
  }
  const everywhere = (selector, root) => Array.from(rootsIn(root)).flatMap((one) => Array.from(one.querySelectorAll(selector)));

  return { above, beyond, everywhere, nearest, outward, pathTo, rootsIn, viewOf };
})();
