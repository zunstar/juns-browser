// A whole text at once.
globalThis.pageFilling = (() => {
  const { viewOf } = pageTree;
  const { CHANGED, FORMS, SECRET, isField, isPlain, refusal, tooLong } = pageFields;
  const { enterOnce, focus, markAll, noted, selectionOf, settled, takeAll, tell, visit } = pageCursor;
  const { reportChange } = pageClicks;
  const { key } = pageSigns;
  const { edit } = pageTyping;
  const { pressKey } = pageKeys;

  // Chrome would make an element of every line, also where only text may stand.
  const editIn = (el, text) => (isPlain(el) ? text.split(/(\n)/).filter(Boolean) : [text]).every((part) => edit(el, part === "\n" ? "insertLineBreak" : "insertText", part));
  // A page may redirect focus or replace the editor synchronously.
  async function writeEditor(el, text, bare) {
    const doc = el.ownerDocument;
    const focused = () => el.isConnected && el.isContentEditable && el.getRootNode().activeElement === el;
    if (!focused()) el.focus({ preventScroll: true });
    const selection = selectionOf(el);
    if (!focused() || !selection) return { error: "Editor lost focus. Inspect again." };
    if (bare) markAll(el);
    else await takeAll(el);
    if (!focused() || !el.contains(selection.anchorNode) || !el.contains(selection.focusNode))
      return { error: "Editor selection changed. Inspect again." };
    if (!bare) return { dispatched: editIn(el, text) };
    return { dispatched: text ? doc.execCommand("insertText", false, text) : doc.execCommand("delete") || !el.textContent };
  }

  // Brings the cursor and says what is still in the way then. Some fields open only now, and some pages put
  // another one there.
  async function arrive(el) {
    if (refusal(el) && !el.readOnly) return { error: refusal(el) };
    if (el.readOnly) await enterOnce(el);
    else { focus(el); await settled(); }
    return !el.isConnected ? { retry: CHANGED } : refusal(el) ? { retry: refusal(el), brief: true } : null;
  }
  const core = (text) => text.replace(/[^\p{L}\p{N}]/gu, ""), isSame = (one, other) => core(one) === core(other);
  function setValue(el, value) {
    const view = viewOf(el), { prototype } = el.tagName === "TEXTAREA" ? view.HTMLTextAreaElement : view.HTMLInputElement;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(el, value);
  }

  // Flow and Flow Music were tested with this alone.
  async function writeBare(el, text) {
    if (refusal(el)) return { error: refusal(el) };
    if (el.isContentEditable) return writeEditor(el, text, true);
    if (tooLong(el, text)) return { error: tooLong(el, text) };
    setValue(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return { dispatched: el.value === text };
  }

  // Many pages listen to keys alone. Chrome sends them this one when it fills in a form itself.
  async function withKey(el, change) {
    key(el, "keydown", "Unidentified");
    await settled();
    const done = await change();
    await settled();
    key(el, "keyup", "Unidentified");
    await settled();
    return done;
  }

  async function write(el, text, { bare = false, local = false } = {}) {
    if (el.tagName === "SELECT") return { error: "This is a list. Use select." };
    if (bare) return writeBare(el, text);
    const hindered = (refusal(el) || el.isContentEditable) && await arrive(el);
    if (hindered) return hindered;
    if (el.isContentEditable) {
      if (!text) return clear(el, text);
      const before = el.textContent, done = await withKey(el, () => writeEditor(el, text));
      return { ...done, ...(done.dispatched && el.textContent === before && !isSame(before, text) && { differs: true }) };
    }
    if (tooLong(el, text)) return { error: tooLong(el, text) };
    const before = el.value;
    setValue(el, text);
    const filled = el.value;
    // Nothing happened yet as far as the page is concerned.
    setValue(el, before);
    // Colors come out in small letters.
    if (filled !== text && filled !== text.toLowerCase())
      return { error: "This field did not accept the value." + (el.type in FORMS ? ` Use ${FORMS[el.type]}.` : "") };
    const refused = await visit(el, async (away) => {
      // The page may have made it a password field just now.
      if (pageSecret(el, local)) return { error: SECRET };
      await withKey(el, () => { setValue(el, text); tell(el, "input"); });
      if (away) tell(el, "change");
      else reportChange(el);
      await settled();
    });
    if (refused) return refused;
    noted(el);
    if (el.value === filled) return { dispatched: true };
    return before && el.value === before && !isSame(before, text) ? { error: "The page put the old text back." } : { dispatched: true, differs: true };
  }

  // The first character replaces what the field holds, because some fields never stay empty.
  async function clear(el, text) {
    const hindered = await arrive(el);
    if (hindered) return hindered;
    globalThis.junsTaken = [];
    globalThis.junsReplace = text ? el : null;
    // In an empty field for tags Backspace takes the last tag.
    if (text || (isField(el) && !el.value && !el.validity.badInput)) return { dispatched: true };
    await takeAll(el);
    return pressKey(el, "Backspace");
  }

  return { clear, write };
})();
