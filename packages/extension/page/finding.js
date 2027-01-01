// Which controls and texts fit what a step names.
globalThis.pageFinding = (() => {
  const { above, nearest, pathTo, rootsIn } = pageTree;
  const { TICKED } = pageFields;
  const { keyed } = pageCursor;
  const { turnsBack } = pageRisk;
  const { branchOf, briefly, givesAway, holding, isBoxless, isWithin, lines, pieces, saysLine, texts, words } = pageReading;
  const { asksValue, careful, spells } = pageSelectors;
  const { BOXES, BUTTONS, STATED, inFront, reachable, shown, stated } = pageReach;
  const { isElsewhere, isScripted } = pageGuards;
  const LISTED = 5000;
  const NOT_CONTROLS = new Set(["heading", "dialog", "alert"]);

  const describe = (el) => ({ el, item: { kind: el.tagName.toLowerCase().slice(0, 40), name: briefly(el) } });
  const label = ({ el, item }) => `${item.kind} "${givesAway(el, item.name) ? "[hidden]" : hidePrivate(item.name).slice(0, 60)}"`;
  const sought = ({ kind, css, name, text, within }) => (kind ? kind + " " : "") + [css, name, text].filter((one) => one !== undefined).map((one) => `"${one}"`).join(" with ") + (within === undefined ? "" : ` within "${within}"`);
  const isAimed = (req) => ["name", "text", "css", "within"].some((key) => req[key] !== undefined);

  // The same words win over a longer text that only contains them, also where more stands beside them.
  function byText(text, times = timesIn) {
    const found = new Map();
    for (const { whole, parts } of lines().filter((line) => saysLine(line, text, times)))
      for (const el of holding(whole, parts, text, times)) found.set(el, found.get(el) || parts.some((part) => part.el === el && sameText(part.text, text)));
    found.delete(document.body);
    const known = Array.from(found, ([el, exact]) => ({ ...describe(el), exact })), called = known.filter((one) => isCalled(one, text));
    return called.length ? called : known;
  }
  const isCalled = ({ item, exact }, text) => exact || sameText(item.name, text);

  const KINDS = new Map([["input", /^input:/], ["button", /^input:(button|submit|reset|image)$/], ["combobox", /^select$/],
    ["textbox", /^(textarea|input:(text|search|email|url|tel|number|password))$/]]);
  const isKind = ({ item }, kind) => item.kind === kind || item.kind === "input:" + kind || KINDS.get(kind)?.test(item.kind) === true;

  function list({ kind }, { local, looking }, filter) {
    const nodes = [], { items } = listPageElements(LISTED, nodes, { whole: true, loose: true, local, ...filter });
    return nodes.map((el, index) => ({ el, item: items[index] })).filter(({ item }) => looking || kind || !NOT_CONTROLS.has(item.kind));
  }
  // What a step looks through also has the fields that only the user may fill in. If one of them is meant, no other is.
  const everything = (req, options, filter) => list(req, options, { secrets: true, ...filter });

  function bySelector(css, req, options) {
    const all = Array.from(rootsIn()), asked = careful(css, all, options.local);
    const shows = (el) => pageBox(el)?.width >= 1 || (isBoxless(el) && (Array.from(el.children).some(shows) || !texts(el).next().done));
    const chosen = all.flatMap((root) => Array.from(root.querySelectorAll(asked))).filter((el) => shows(el) && !(asksValue(css) && pageSecret(el, options.local)));
    const listed = new Map(everything(req, options, { only: new Set(chosen) }).map((one) => [one.el, one]));
    return chosen.map((el) => listed.get(el) || { ...describe(el), plain: true });
  }

  // A check takes the words wherever they stand as a whole. A step acts only on what is called so.
  const matcher = ({ looking }) => looking ? timesIn : namesIt;

  function fitting(found, wanted, wordsOf, { looking }) {
    const known = found.map((one) => ({ one, all: wordsOf(one) })), blocks = new Map(), times = matcher({ looking }), isName = wordsOf === nameIn;
    const those = (fits) => known.filter(({ one, all }) => fits(all, one) && !givesAway(one.el, wanted, blocks)).map(({ one }) => one);
    // Nobody sees what only the code calls a field, so that wins over no other name.
    const exact = those((all, one) => sameText(all.join(" "), wanted) && (!isName || pageName(one.el, false)));
    // A row says the names of the buttons in it, but is not called so.
    return exact.length ? exact : those((all, one) => !(one.plain && isName) && all.some((text) => times(text, wanted) && (looking || !isName || !turnsBack(text, wanted))));
  }
  const nameIn = ({ item }) => [item.name], textIn = ({ el }) => lines(el).map((line) => line.text);

  // Of an element and one inside it the inner one is meant. That does not hold if the outer one says the
  // words itself and pressing it does something else, as with a card "Project A" around its button
  // "Delete Project A".
  function innermost(found, wanted) {
    const controls = new Map(found.map(({ el }) => [el, nearest(el, STATED + ",[onclick]")])), inside = new Map(found.map(({ el }) => [el, []]));
    for (const { el } of found) for (let node = el.parentElement; node; node = node.parentElement) inside.get(node)?.push(controls.get(el));
    const isOwn = (el, part) => { while (part && !controls.has(part)) part = above(part); return part === el; };
    const says = (el) => showsText(Array.from(pieces(el)).filter((part) => isOwn(el, part.el)).map((part) => part.text).join(""), wanted);
    return found.filter(({ el }) => !inside.get(el).length || (inside.get(el).some((one) => one !== controls.get(el)) && says(el)));
  }

  // Those in the row, card or section that shows this text. Where that one has none, its neighbours are not meant.
  const isAlike = (one, other) => one.tagName === other.tagName && (one.matches("li,article") || (one.classList.length ? Array.from(one.classList).some((name) => other.classList.contains(name)) : !other.classList.length));
  function around(found, wanted) {
    const held = new Map(), places = new Map(), kept = new Set();
    for (const { el } of found) for (const node of pathTo(el)) held.has(node) ? held.get(node).push(el) : held.set(node, [el]);
    for (const { el } of byText(wanted)) {
      let part, place = el;
      while (place && !held.has(place)) [part, place] = [place, above(place)];
      if (place) places.set(place, [...(places.get(place) || []), part]);
    }
    const outer = new Set(Array.from(places.keys()).flatMap((place) => pathTo(place).slice(0, -1)));
    const isNamed = (part) => Array.from(pieces(part)).some(({ el, text }) => text.trim() && !isWithin(nearest(el, STATED + ",[onclick]"), part));
    for (const [place, parts] of places) {
      if (outer.has(place)) continue;
      const near = held.get(place), own = new Set(near.map((el) => branchOf(el, place)));
      // The cells of a row look alike as well, but there a box with nothing but controls belongs to its neighbours.
      const isApart = (part) => part && !place.matches("tr,[role=row]") && Array.from(own).some((one) => one !== place && isAlike(one, part) && isNamed(one));
      if (!parts.every(isApart)) for (const el of near) kept.add(el);
    }
    return found.filter(({ el }) => kept.has(el));
  }

  // Some libraries keep a second field for their forms and hide it from everybody. Its list can still be used.
  const HIDDEN = "input[aria-hidden=true],select[aria-hidden=true]";
  const isHiddenList = (el, req) => (req.do === "select" || req.do === "expect") && el.matches("select[aria-hidden=true]");

  // A button cannot be filled in and a heading is not pressed. Such matches count only where nothing else is left.
  const FILLED = "textarea,input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=reset],[type=image])", HEADINGS = "h1,h2,h3,h4,h5,h6,[role=heading]";
  const boxOf = (el) => [el, shown(el)].map(stated).find((near) => TICKED.has(near.type) || near.matches(BOXES));
  const takes = { fill: (el) => el.isContentEditable || el.matches(FILLED), select: (el) => el.tagName === "SELECT", check: boxOf, click: (el) => !el.matches(HEADINGS) };
  Object.assign(takes, { type: takes.fill, uncheck: takes.check, double_click: takes.click, right_click: takes.click });
  function able(found, req) {
    const some = found.filter(({ el }) => !takes[req.do] || takes[req.do](el));
    return some.length ? some : found;
  }

  // Fields have a name but no text of their own, so a step with a value or a key looks for that name too.
  function byName(req, options) {
    const { name, text, kind, value } = req, wanted = name ?? text;
    const isMeant = ({ el }) => options.looking || !turnsBack(pageText(nearest(el, BUTTONS)), text);
    const near = (name ?? kind ?? value) === undefined ? byText(text, matcher(options)).filter((one) => isMeant(one) && (req.do !== "press" || keyed(shown(one.el)))) : [];
    if (near.some((one) => isCalled(one, wanted))) return innermost(near, wanted);
    const those = (more, filter) => {
      const all = everything(req, { ...options, ...more }, filter).filter((one) => !kind || isKind(one, kind));
      const called = (pool) => wanted === undefined ? pool : fitting(pool, wanted, nameIn, options), found = called(able(all, req)), some = found.length ? found : called(all);
      const seen = some.filter(({ el }) => !el.matches(HIDDEN));
      return seen.length ? seen : some.filter(({ el }) => isHiddenList(el, req));
    };
    if (wanted === undefined) return those();
    const named = those({}, { find: wanted }), exact = named.some((one) => isCalled(one, wanted));
    if (near.length && !exact) return innermost(near, wanted);
    // A card may react to a click and only show its name in a heading.
    for (const more of [[{}, { labelled: true }], [{ looking: true }]]) if (!named.length) named.push(...those(more[0], { find: wanted, ...more[1] }));
    return innermost(named, wanted);
  }

  // Everything that a step names has to fit. near holds what only contains the words.
  function match(req, options) {
    const { name, text, kind } = req, css = req.css?.replace(/\r\n?|\f/g, "\n");
    if (css !== undefined && spells(css)) return { error: "A selector cannot look for part of a value." };
    let found, near, hint = "";
    const keep = (wanted, wordsOf) => {
      const called = fitting(found, wanted, wordsOf, options);
      if (!called.length) near = found.filter((one) => wordsOf(one).some((line) => showsText(line, wanted)));
      return called;
    };
    try { found = css !== undefined ? bySelector(css, req, options) : byName(req, options); }
    catch (error) {
      if (error.name === "SyntaxError") return { error: "That is not a valid CSS selector. To look for words, set text or name." };
      throw error;
    }
    if (css !== undefined && kind) found = found.filter((one) => isKind(one, kind));
    if (name !== undefined) {
      const called = keep(name, nameIn);
      if (!called.length && found.some(({ el, plain }) => plain && textIn({ el }).some((line) => showsText(line, name)))) hint = " To find a control by the row or card around it, set within.";
      found = called;
    }
    if ((css ?? name) !== undefined && text !== undefined) found = innermost(keep(text, textIn), text);
    if (req.within !== undefined) found = around(found, req.within);
    return { found, near, hint };
  }

  function similar({ name, text }, options, near = []) {
    const wanted = name ?? text;
    if (!wanted) return "";
    const some = near.length || name !== undefined ? near : byText(text, showsText);
    const all = some.length ? some : list({}, options).filter(({ item }) => !sameText(item.name, wanted) && words(wanted).split(" ").some((word) => showsText(item.name, word)));
    return all.length ? " Similar: " + all.slice(0, 5).map(label).join(", ") : "";
  }

  // The words may stand beside a field that is called something else, or nothing.
  const FIELDS = new Set(["fill", "type", "select", "check", "uncheck"]);
  function neighbours(req, options) {
    const wanted = req.name ?? req.text, near = wanted === undefined || req.within !== undefined || !FIELDS.has(req.do) ? [] : around(list({}, options).filter(({ el }) => takes[req.do](el)), wanted);
    return near.length && near.length <= 5 ? ` It stands beside ${near.map(label).join(", ")}. Set within to it, with the kind or css of the control.` : "";
  }

  // The picture and the name of a product often lead to the same address. Either will do.
  const oneAddress = (all) => all.length > 1 && all.every(({ el }) => el.matches("a[href]") && !isScripted(el) && isElsewhere(el) && el.href === all[0].el.href)
    ? [all.find(({ el }) => reachable(el)) || all[0]] : all;

  function locate(req, options) {
    const { found: all, near, error, hint } = match(req, options);
    if (error) return { error };
    const { nth } = req, some = options.looking ? all : able(all, req), found = nth === undefined ? oneAddress(inFront(some)) : some;
    if (!found.length) return { retry: `Nothing matches ${sought(req)}.` + (hint || neighbours(req, options) || similar(req, options, near)), absent: true };
    // The second one may only be fading out.
    if (nth === undefined && found.length > 1)
      return { retry: `${found.length} matches. Set nth or kind: ` + found.slice(0, 6).map((one, index) => `${index + 1} ${label(one)}`).join(", "), brief: true };
    return found[(nth ?? 1) - 1] || { retry: `Only ${found.length} match ${sought(req)}.`, absent: true };
  }

  // With css a step sees only that part of the page.
  function inPart({ css, nth }, options, show) {
    if (css === undefined) return show(() => true);
    const { el, ...none } = locate({ css, nth }, options);
    return el ? show((node) => isWithin(node, el)) : none;
  }

  return { around, boxOf, describe, inPart, isAimed, isHiddenList, isKind, label, list, locate, match, sought };
})();
