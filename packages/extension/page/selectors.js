// Selectors that find what a person sees and give nothing away about the rest.
globalThis.pageSelectors = (() => {
  const { isTyped } = pageFields;
  const { words } = pageReading;

  // Asking for a piece of a value again and again would spell it out. So a condition on a piece never
  // applies to fields, and in other attributes it passes over the values that clients do not see. That
  // holds only if each condition is found where Chrome finds it, so whatever stands around has to be plain.
  const COMMENT = String.raw`/\*[^*]*\*+(?:[^/*][^*]*\*+)*/`, GAP = String.raw`(?:\s|${COMMENT})*`, ESCAPE = String.raw`\\(?:(?:[\da-f]{6}|[\da-f]{1,5}(?![\da-f]))[ \t\n]?|[^\n\da-f])`;
  const NAME = `(?:[\\w-]|[^\\x00-\\x7F]|${ESCAPE})+`, QUOTED = String.raw`"(?:[^"\\\n]|\\[^])*"|'(?:[^'\\\n]|\\[^])*'`;
  const CONDITION = `\\[${GAP}(?<name>${NAME})${GAP}(?:(?<piece>[~|^$*]?)=${GAP}(?:${NAME}|${QUOTED})${GAP}(?:[a-z]${GAP})?)?\\]`;
  const PARTS = new RegExp(`${COMMENT}|${ESCAPE}|${CONDITION}`, "gi");
  const UNCLEAR = /["'[\]]|\/\*|(?<!:[a-z-]+)\(|:url\(/i;
  const attributeOf = (name) => (name || "").replace(/\\([\da-f]{1,6})[ \t\n]?|\\/gi, (_, code) => code ? String.fromCodePoint(Math.min(parseInt(code, 16), 0x10ffff)) : "").toLowerCase();
  const spells = (css) => Array.from(css.matchAll(PARTS)).some(({ groups: { name, piece } }) => piece && ["value", "content"].includes(attributeOf(name)));
  const asksValue = (css) => Array.from(css.matchAll(PARTS)).some(({ groups: { name } }) => attributeOf(name) === "value");

  // Some pages repeat a draft in an attribute, for example to size its field. A short one may be there by chance.
  const isDraftIn = (value) => (draft) => (draft.length >= 4 && value === draft) || (draft.length >= 20 && value.includes(draft));
  const written = (el) => words(isTyped(el) || el.tagName === "TEXTAREA" ? el.value : el.textContent);

  // Pictures keep the capital letters of their attributes, and selectors find those as well.
  const valueIn = (el, name) => Array.from(el.attributes).find((one) => one.name.toLowerCase() === name).value;
  function unseen(name, condition, all, drafts) {
    const probe = document.createElement("i"), found = new Set();
    for (const el of all.flatMap((root) => Array.from(root.querySelectorAll(`[${CSS.escape(name)}]`)))) {
      const value = valueIn(el, name), plain = value.replace(/%40/g, "@"), shown = maskPrivate(plain);
      if (shown === plain && !drafts().some(isDraftIn(words(value)))) continue;
      probe.setAttribute(name, shown);
      if (shown === plain || !probe.matches(condition)) found.add(value);
    }
    return Array.from(found, (value) => `[${CSS.escape(name)}="${CSS.escape(value)}"]`);
  }
  // Frameworks repeat what stands in a field in its attribute, and whatever is around the field would tell whether a
  // guess is right. Hidden fields hold nothing of the user.
  const secretsIn = (all, local) => all.flatMap((root) => Array.from(root.querySelectorAll("input[value]:not([type=hidden])"))).filter((el) => pageSecret(el, local)).map((el) => el.getAttribute("value")).filter(Boolean);
  function careful(css, all, local) {
    let known, secrets;
    const drafts = () => known ??= all.flatMap((root) => Array.from(root.querySelectorAll("input,textarea,[contenteditable]:not([contenteditable=false])"), written));
    const unasked = () => (secrets ??= secretsIn(all, local)).map((value) => `[value="${CSS.escape(value)}"]`);
    if (UNCLEAR.test(css.replace(PARTS, " "))) throw new DOMException("Unclear", "SyntaxError");
    return css.replace(PARTS, (part, ...rest) => {
      const { name, piece } = rest.at(-1), asksAll = piece === "" && attributeOf(name) === "value", hidden = piece ? unseen(attributeOf(name), part, all, drafts) : asksAll ? unasked() : [];
      return hidden.length ? `${part}:not(${hidden.join()})` : part;
    });
  }

  return { asksValue, careful, spells };
})();
