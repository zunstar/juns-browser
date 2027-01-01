// The keys of an American keyboard and what a page hears of them.
globalThis.pageSigns = (() => {
  const { viewOf } = pageTree;

  // Pages tell keys apart by these numbers.
  const CODES = new Map(Object.entries({ Enter: 13, Escape: 27, Tab: 9, Backspace: 8, Delete: 46, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, End: 35, Home: 36, PageUp: 33, PageDown: 34 }));
  for (let n = 1; n <= 12; n++) CODES.set("F" + n, 111 + n);
  const SIGNS = [["`~", "Backquote", 192], ["-_", "Minus", 189], ["=+", "Equal", 187], ["[{", "BracketLeft", 219], ["]}", "BracketRight", 221], ["\\|", "Backslash", 220],
    [";:", "Semicolon", 186], ["'\"", "Quote", 222], [",<", "Comma", 188], [".>", "Period", 190], ["/?", "Slash", 191],
    ...Array.from(")!@#$%^&*(", (sign, digit) => [digit + sign, "Digit" + digit, 48 + digit])];
  const signOf = (name) => SIGNS.find(([signs]) => signs.includes(name));
  const isLetter = (name) => /^[a-z]$/i.test(name);
  const isSign = (name) => Array.from(name).length === 1;
  const shifted = (name) => isLetter(name) ? name.toUpperCase() : signOf(name)?.[0][1] ?? name;

  function keyOf(name) {
    if (CODES.has(name)) return { code: name, keyCode: CODES.get(name) };
    if (isLetter(name)) return { code: "Key" + name.toUpperCase(), keyCode: name.toUpperCase().charCodeAt(0), shiftKey: name !== name.toLowerCase() };
    const [signs, code, keyCode] = signOf(name) || ["", "", 229];
    return { code, keyCode, shiftKey: signs[1] === name };
  }
  function key(el, type, name, held = {}) {
    const { shiftKey, ...known } = keyOf(name);
    if (type === "keypress") known.keyCode = known.charCode = name === "Enter" ? 13 : name === "Space" ? 32 : name.codePointAt(0);
    return el.dispatchEvent(new KeyboardEvent(type, { ...known, which: known.keyCode, key: name === "Space" ? " " : name, bubbles: true, cancelable: true, composed: true, view: viewOf(el), ...held, shiftKey: held.shiftKey || shiftKey }));
  }

  return { isLetter, isSign, key, shifted };
})();
