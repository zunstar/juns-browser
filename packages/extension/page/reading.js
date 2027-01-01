// How a person sees the texts of a page: which of them show, which stand on one line, and what each line says.
globalThis.pageReading = (() => {
  const { above } = pageTree;
  // Code editors draw what is typed as plain lines beside a tiny field.
  const UNREAD = "script,style,noscript,template,textarea,select,video,audio,canvas,progress,meter,.CodeMirror,.ace_editor,.monaco-editor";

  const words = (text) => text.normalize("NFC").replace(/\s+/g, " ").trim();
  function isWithin(el, outer) {
    while (el && el !== outer) el = above(el);
    return Boolean(el);
  }
  // The child of this place that leads to the element.
  function branchOf(el, place) {
    while (el !== place && above(el) !== place) el = above(el);
    return el;
  }
  // Frameworks wrap parts of a page in elements without a box. The next element around shows their text.
  const isBoxless = (el) => getComputedStyle(el).display === "contents";
  function boxAround(el, slot) {
    for (; isBoxless(el); slot = null) el = slot || el.assignedSlot || above(el);
    return el;
  }
  // These show without what they hold.
  const isShut = (el) => el.tagName === "IFRAME" || (el.tagName === "DETAILS" && !el.open) || (el.tagName === "SLOT" && el.assignedNodes().length > 0) || getComputedStyle(el).contentVisibility === "hidden";

  // No room for anything to show, as in a folded answer or around words for screen readers alone.
  function isFolded(el) {
    if (el.clientWidth > 1 && el.clientHeight > 1) return false;
    const { overflow, display } = getComputedStyle(el);
    return overflow !== "visible" && display !== "inline";
  }
  // The window without its scroll bars. In pages of the old kind the body says how large it is.
  const paneOf = (doc) => doc.scrollingElement || doc.documentElement;
  // Menus and messages wait beside the window until they slide in, and no scrolling brings them there. In a tab
  // behind others they never arrive, because Chrome stops the movement.
  function isAside(el) {
    if (getComputedStyle(el).position !== "fixed") return false;
    const { width, height, left, right, top, bottom } = el.getBoundingClientRect(), { clientWidth, clientHeight } = paneOf(el.ownerDocument);
    return width > 0 && height > 0 && (right <= 0 || left >= clientWidth || bottom <= 0 || top >= clientHeight) && !(document.hidden && el.getAnimations().length);
  }
  // Some libraries put a caption there twice, once unseen to make room for it.
  const isFaint = (el) => !el.checkVisibility({ opacityProperty: true });

  // Drafts and typed values never leave the page, and what others hold shows only where they do not work.
  const isDraft = (el) => el.isContentEditable || (typeof el.matches === "function" && el.matches(UNREAD));
  function* texts(root) {
    if (root.nodeType === 1) {
      if (isDraft(root) || pageDrafted(root)) return;
      yield* inside(root);
    }
    const shows = (el) => el.checkVisibility() || (isBoxless(el) && !(el.parentElement && isShut(el.parentElement)));
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) =>
      node.nodeType === 3 || (!isDraft(node) && shows(node) && !isFolded(node) && !(node.offsetParent === null && isAside(node))) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT);
    while (walker.nextNode()) {
      const node = walker.currentNode, text = node.nodeType === 3 ? node.data : node.tagName === "BR" ? " " : undefined;
      if (text === undefined) {
        yield* inside(node);
        continue;
      }
      const holder = above(node);
      if (isShut(holder) || (holder.shadowRoot && !node.assignedSlot && node.getRootNode() !== holder.shadowRoot) || getComputedStyle(holder).visibility !== "visible") continue;
      const el = boxAround(holder, node.assignedSlot);
      if (el.checkVisibility() && !(el.closest("[aria-hidden=true]") && isFaint(el))) yield { el, text, node };
    }
  }
  // What an element shows besides its children.
  function* inside(el) {
    if (el.shadowRoot) yield* texts(el.shadowRoot);
    else if (!el.checkVisibility({ visibilityProperty: true })) return;
    else if (pageInside(el)?.body) yield* texts(pageInside(el).body);
    else if (el.tagName === "INPUT" && pageCaption(el)) yield { el, text: pageCaption(el), node: el };
  }

  // Whether an element holds one line of text and such things, and no lines of its own. Pictures are no text.
  const isRow = (el) => /(?:flex|grid)$/.test(getComputedStyle(el).display);
  function isSlim(el) {
    const row = isRow(el), inside = Array.from(el.children).filter((one) => {
      const { display, position } = getComputedStyle(one);
      return one.tagName !== "svg" && display !== "none" && !/absolute|fixed/.test(position);
    });
    return inside.every((one) => (row || /^(inline|contents)/.test(getComputedStyle(one).display)) && isSlim(one)) && !(row && inside.some((one) => !spacing(inside[0], one).level));
  }
  // The block that a text stands in, and the box within its line, such as a button. Boxes side by side in a flex or
  // grid box stand on one line, although each is a block to Chrome.
  const CELLS = "td,th,[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]";
  function placeOf(el, known = new Map()) {
    if (!known.has(el)) {
      const { display, position } = getComputedStyle(el), outer = above(el) && boxAround(above(el)), flows = /^(inline|contents)/.test(display);
      const isPart = !flows && outer && isRow(outer) && !/absolute|fixed/.test(position) && !el.matches(CELLS) && isSlim(el);
      const place = flows || isPart ? placeOf(isPart ? outer : above(el), known) : { block: el, box: el };
      known.set(el, /^inline-/.test(display) || isPart ? { ...place, box: el, isPart: isPart || place.isPart } : place);
    }
    return known.get(el);
  }
  function edges(node) {
    if (node.nodeType === 1) return node.getBoundingClientRect();
    const range = node.ownerDocument.createRange();
    range.selectNode(node);
    return range.getBoundingClientRect();
  }
  // Whether two things stand at the same height, and whether a person sees a gap between them.
  function spacing(one, other) {
    const [a, b] = [one, other].map(edges);
    return { level: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2,
      apart: Math.max(b.left - a.right, a.left - b.right) > 2 || Math.abs(a.top - b.top) > a.height / 2 };
  }
  // Buttons and tags often stand side by side without a blank in the page's code. breaks says that a new line
  // begins, as in the text of a log.
  function* pieces(root) {
    const known = new Map();
    let last;
    for (const { el, text, node } of texts(root)) {
      const place = placeOf(el, known), { level, apart } = last?.block === place.block && last.box !== place.box ? spacing(last.node, node) : { level: true };
      const breaks = !level && Boolean(last.isPart || place.isPart), gap = !breaks && apart;
      const [first, ...rest] = text.includes("\n") && /^(?:pre|break)/.test(getComputedStyle(el).whiteSpace) ? text.split("\n") : [text];
      yield last = { el, node, ...place, text: first, gap, breaks };
      for (const line of rest) yield { ...last, text: line, gap: false, breaks: true };
    }
  }
  const joined = (parts) => words(parts.map(({ text, gap }) => (gap ? " " : "") + text).join(""));

  function briefly(el, most = 200) {
    let brief = "", last;
    for (const { text, block, gap, breaks } of pieces(el)) {
      brief = (brief + (last !== block || gap || breaks ? " " : "") + text).replace(/\s+/g, " ");
      last = block;
      if (brief.length > 2 * most) break;
    }
    return shorten(words(brief), most);
  }

  // One line per block and one per table row, the way a person reads them. Old pages lay out all of their
  // text in the cells of a table.
  function lines(root = document.body) {
    const found = [], rows = new Map();
    const rowOf = (block) => {
      const row = block.closest("tr,[role=row]");
      if (row && !rows.has(row)) rows.set(row, row.querySelector("table,h1,h2,h3,h4,p ~ p,article,section,form") ? null : row);
      return rows.get(row);
    };
    let ended = false;
    for (const { el, text, node, block, gap, breaks } of pieces(root)) {
      const whole = rowOf(block) || block, last = found.at(-1), empty = !text.trim();
      ended ||= breaks;
      if (last?.whole === whole && !ended) {
        last.parts.push({ el, node, gap, text: last.block === block || empty ? text : " | " + text });
        if (!empty) last.block = block;
      } else if (!empty) {
        found.push({ whole, block, parts: [{ el, node, text }] });
        ended = false;
      }
    }
    return found.map(({ whole, parts }) => ({ whole, parts, text: joined(parts) }));
  }
  // The gap between a number and its unit may be a blank or not. Two numbers never become one.
  const unspaced = (parts) => joined(parts.map((part, at) => ({ ...part, gap: part.gap && /\d$/.test(parts[at - 1].text) && /^\d/.test(part.text) })));
  const saysLine = ({ parts, text }, wanted, times = timesIn) => Math.max(Number(times(text, wanted)), parts.some(({ gap }) => gap) ? Number(times(unspaced(parts), wanted)) : 0);

  // A page may spread a number or an address over several elements. None of them gives its part away.
  function givesAway(el, text, known = new Map()) {
    const { block } = placeOf(el);
    if (block === el) return false;
    if (!known.has(block)) known.set(block, lines(block).filter((line) => hidePrivate(line.text) !== line.text));
    return known.get(block).some((line) => isPiece(line.text, text) && line.parts.some((part) => isWithin(part.el, el)));
  }
  // The controls of a list the way clients get them. One that was looked for by such a part was not found.
  function veiled(found, wanted, known = new Map()) {
    const rows = found.map(({ el, item }) => ({ item, gives: givesAway(el, item.name, known) }));
    return rows.filter(({ gives }) => !(gives && wanted)).map(({ item, gives }) => pageShown(gives ? { ...item, name: "[hidden]" } : item));
  }

  // Every element that says it itself. Frameworks put one sentence into several text nodes. Of those
  // it is the smallest element that holds all of them.
  function holding(whole, parts, text, times) {
    const inner = Array.from(Map.groupBy(parts, ({ el }) => branchOf(el, whole)))
      .filter(([el, some]) => el !== whole && times(joined(some), text));
    const own = !inner.length || parts.some((part) => part.el === whole && times(part.text, text));
    return [...(own ? [whole] : []), ...inner.flatMap(([el, some]) => holding(el, some, text, times))];
  }

  return { boxAround, branchOf, briefly, givesAway, holding, isAside, isBoxless, isFaint, isWithin, lines, paneOf, pieces, saysLine, texts, veiled, words };
})();
