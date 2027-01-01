// What Chrome itself does for a key. Synthetic key events reach only the page's own code.
globalThis.pageKeys = (() => {
  const { viewOf } = pageTree;
  const { DATED, PRESSED, TICKED, WHOLE, isEditor, isInput, isPlain, isTyped, submits, writable } = pageFields;
  const { keepFollowing, noted, placeOf, settled, tell } = pageCursor;
  const { panesAround, scrolling } = pagePanes;
  const { dismiss, hearClosing, noteOpener } = pageLayers;
  const { chooseNext } = pageLists;
  const { click, submit, withOutcome } = pageClicks;
  const { isLetter, isSign, key, shifted } = pageSigns;
  const { edit, put, strike } = pageTyping;
  const { moveFocus, reach, siblings } = pageStops;

  const HELD = 30;

  async function turn(radio, by) {
    const group = siblings(radio), at = group.indexOf(radio), others = [...group.slice(at + 1), ...group.slice(0, at)];
    const next = (by > 0 ? others : others.reverse()).find(reach);
    if (!next) return;
    await settled();
    next.click();
  }
  async function step(input, name, by) {
    if (input.readOnly) return;
    const before = input.value, least = input.min === "" ? -Infinity : Number(input.min), most = input.max === "" ? Infinity : Number(input.max);
    const far = name.startsWith("Page") && Math.max((Number(input.max || 100) - Number(input.min || 0)) / 10, Number(input.step) || 1);
    if (name === "Home") input.value = input.min || 0;
    else if (name === "End") input.value = input.max || 100;
    else if (far) input.value = input.valueAsNumber + (name === "PageUp" ? far : -far);
    // A field that takes any number has no step of its own.
    else if (input.step === "any") input.valueAsNumber = Math.min(most, Math.max(least, (input.valueAsNumber || 0) + by));
    else input.stepUp(by);
    if (input.value === before) return;
    tell(input, "input");
    await settled();
    tell(input, "change");
    noted(input);
  }

  function defaultFor(el, name, shift) {
    const view = viewOf(el), command = (name) => el.ownerDocument.execCommand(name);
    if (name === "Tab") return moveFocus(el, shift);
    if (name === "Escape" && el.matches("input[type=search]:read-write") && el.value) {
      el.select();
      command("delete");
      return tell(el, "search");
    }
    if (name === "Escape") return dismiss(el);
    if (name === "Enter") {
      if (isEditor(el)) return edit(el, shift || el.tagName === "TEXTAREA" || isPlain(el) ? "insertLineBreak" : "insertParagraph", "\n");
      if (submits(el)) return submit(el);
      return el.matches("button,summary,a[href],input") ? click(el) : undefined;
    }
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[name], upright = /^Arrow(Up|Down)$/.test(name);
    if (el.tagName === "SELECT" && upright) return chooseNext(el, by < 0);
    if (el.type === "radio" && by) return turn(el, upright ? -by : by);
    if ((el.type === "number" && upright) || (el.type === "range" && (by || /^(Home|End|Page)/.test(name)))) return step(el, name, by);
    if ((isEditor(el) || isTyped(el)) && !name.startsWith("Page")) {
      const [way, unit] = { ArrowLeft: ["backward", "character"], ArrowRight: ["forward", "character"], ArrowUp: ["backward", "line"], ArrowDown: ["forward", "line"], Home: ["backward", "lineboundary"], End: ["forward", "lineboundary"] }[name] || [];
      if (way) view.getSelection().modify(shift ? "extend" : "move", way, unit);
      else if (name === "Backspace") edit(el, "delete");
      else if (name === "Delete") edit(el, "forwardDelete");
      return;
    }
    const page = ({ clientHeight: height }) => Math.max(height * 0.875, height - 40), back = (pane) => -page(pane);
    const far = (shift ? { Space: back } : { PageDown: page, PageUp: back, Space: page, Home: () => -1e9, End: () => 1e9, ArrowDown: () => 40, ArrowUp: () => -40 })[name];
    // The first pane that still moves, from the inside out.
    if (far) Array.from(panesAround(placeOf(el))).some((pane) => scrolling(pane, () => pane.scrollBy({ top: far(pane), behavior: "instant" })));
  }

  // risk: why the user has to confirm the press on another control, where the page moved the cursor meanwhile.
  async function pressKey(el, combination, local, risk = () => "") {
    const parts = combination.split("+"), given = parts.pop() || "+";
    const held = { ctrlKey: parts.includes("Control"), shiftKey: parts.includes("Shift"), altKey: parts.includes("Alt"), metaKey: parts.includes("Meta") };
    const shortcut = held.ctrlKey || held.altKey || held.metaKey;
    const name = held.shiftKey ? shifted(given) : shortcut && isLetter(given) ? given.toLowerCase() : given, writes = !shortcut && (isSign(name) || name === "Space");
    // The parts of a date answer only to real keys.
    if (isInput(el, DATED) && (writes || /^(Backspace|Delete|Arrow)/.test(name))) return { error: WHOLE };
    if (writes && writable(el)) {
      const { typed, ...done } = await strike({ chars: [name === "Space" ? " " : name], local });
      return done;
    }
    // The page may move the focus at any time. The rest of the key goes there.
    const own = pageFocus() === el, taker = () => own ? pageFocus() : el;
    noteOpener(el);
    hearClosing();
    const { value } = el;
    let goes = key(el, "keydown", name, held);
    await settled();
    // What the page itself puts there is no change that it has to hear of.
    if (el.value !== value) noted(el);
    const now = taker(), letGo = () => key(taker(), "keyup", name, held), error = goes && now !== el && risk(now);
    if (error) return letGo(), { error: `The page got the key and moved the cursor to another control. ${error}` };
    // Of all shortcuts only those with Enter write a sign, and none do with the command key.
    if (goes && (writes || (name === "Enter" && !held.metaKey))) goes = key(now, "keypress", name, held);
    await settled();
    // A key that opens a field, as in a table, also writes there.
    if (goes && writes && writable(now) && !pageSecret(now, local)) await put(now, name === "Space" ? " " : name);
    // Chrome presses a button when Space is let go.
    if (name === "Space" && !shortcut && (now.matches("button,summary") || isInput(now, PRESSED) || isInput(now, TICKED))) {
      if (key(now, "keyup", name, held) && goes && now === el) {
        await settled();
        await click(now);
      }
      keepFollowing();
      return { dispatched: true };
    }
    if (goes && !shortcut) await defaultFor(now, name, held.shiftKey);
    if (goes && (held.ctrlKey || held.metaKey) && !held.altKey && name === "a" && (isEditor(now) || isTyped(now))) now.ownerDocument.execCommand("selectAll");
    await settled();
    keepFollowing();
    // Components move the focus a moment after such a key went down, and only while it is held.
    if (!/^(Arrow|Home|End|Page)/.test(name)) return letGo(), { dispatched: true };
    globalThis.junsKey = name;
    setTimeout(() => {
      globalThis.junsKey = null;
      letGo();
    }, HELD);
    return { dispatched: true, held: true };
  }

  return { pressKey: withOutcome(pressKey) };
})();
