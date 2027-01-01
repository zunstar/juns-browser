// Text that comes in character by character.
globalThis.pageTyping = (() => {
  const { viewOf } = pageTree;
  const { ONE_LINE, SECRET, isField, isPlain, isTyped, writable } = pageFields;
  const { follow, keepFollowing, regain, selectionOf, settled, takeAll } = pageCursor;
  const { key } = pageSigns;

  const LONG = 1000;
  const SENT = "The page took the line break for Enter and has probably sent the text before it. The rest was not typed.";

  // What an edit touches. Chrome says so only in editors with formats.
  function touched(el, command) {
    const selection = selectionOf(el);
    if (!el.isContentEditable || isPlain(el) || !selection.rangeCount) return [];
    const { anchorNode, anchorOffset, isCollapsed } = selection, way = isCollapsed && { delete: "backward", forwardDelete: "forward" }[command];
    if (way) selection.modify("extend", way, "character");
    const range = new StaticRange(selection.getRangeAt(0));
    if (way) selection.collapse(anchorNode, anchorOffset);
    return [range];
  }
  // Does to the text what a key does. Some pages keep a sign out before it is there, and some editors write it
  // themselves. execCommand alone tells them nothing beforehand.
  function edit(el, command, text = "") {
    const inputType = { delete: "deleteContentBackward", forwardDelete: "deleteContentForward" }[command] || command, data = command === "insertText" ? text : null;
    if (!el.dispatchEvent(new InputEvent("beforeinput", { inputType, data, targetRanges: touched(el, command), bubbles: true, cancelable: true, composed: true }))) return true;
    if (text) {
      // This one is where React takes its onBeforeInput from.
      const typed = el.ownerDocument.createEvent("TextEvent");
      typed.initTextEvent("textInput", true, true, viewOf(el), text);
      if (!el.dispatchEvent(typed)) return true;
    }
    return el.ownerDocument.execCommand(command, false, text);
  }
  // A sign where the cursor is. A page that adds signs of its own often puts the cursor right only a moment
  // later, and no hand is faster. Behind other tabs these pages leave the cursor alone, and Chrome slows them down.
  async function put(el, sign) {
    const command = sign === "\n" ? "insertLineBreak" : "insertText", { value, selectionStart: from, selectionEnd: to } = el;
    if (!edit(el, command, sign)) {
      regain(el);
      el.ownerDocument.execCommand(command, false, sign);
    }
    await settled();
    if (isField(el) && from !== null && el.value.length !== value.length - (to - from) + sign.length && !document.hidden) await new Promise((go) => setTimeout(go, 20));
  }

  // One character at a time into the focused field, so suggestions and input masks react. A line break is
  // Shift+Enter, because Enter alone sends the message in many chats. Some of them send on that as well, so a
  // text area gets its line break without the key, as from pasted text. whole is the text that is there in the
  // end. Says how far it got when the page needs long for every character.
  async function strike({ chars, local, whole }) {
    const end = Date.now() + LONG, taken = globalThis.junsTaken ??= [];
    let typed = 0;
    follow();
    for (const char of chars) {
      if (Date.now() > end) break;
      const el = pageFocus(), name = { "\n": "Enter", " ": "Space" }[char] || char, held = { shiftKey: name === "Enter" };
      if (!writable(el)) return { error: "The field lost focus while typing." };
      if (pageSecret(el, local)) return { error: SECRET };
      if (name === "Enter" && isTyped(el)) return { error: ONE_LINE };
      const replaces = globalThis.junsReplace === el;
      globalThis.junsReplace = null;
      if (replaces) await takeAll(el);
      const strikes = !(name === "Enter" && el.tagName === "TEXTAREA"), holds = name === "Enter" && !replaces && el.textContent.trim();
      const goes = !strikes || key(el, "keydown", name, held);
      await settled();
      // The page may have moved the focus. The rest of the key goes there.
      const target = pageFocus();
      const fits = goes && (!strikes || key(target, "keypress", name, held));
      await settled();
      if (fits && writable(target) && !pageSecret(target, local)) await put(target, char);
      if (isField(target) && !taken.includes(target)) taken.push(target);
      await settled();
      if (strikes) key(pageFocus(), "keyup", name, held);
      await settled();
      if (strikes && holds && !el.textContent.trim()) return { error: SENT };
      typed++;
      // Some pages move on to the next box of a code a little later.
      if (target.maxLength === 1) {
        await new Promise((go) => setTimeout(go));
        await settled();
      }
    }
    keepFollowing();
    const differs = whole !== undefined && taken.length > 0 && taken.map((one) => one.value).join("") !== whole;
    return { dispatched: true, typed, ...(differs && { differs }) };
  }

  return { edit, put, strike };
})();
