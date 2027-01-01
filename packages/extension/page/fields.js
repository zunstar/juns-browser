// What kinds of fields there are, what they take, and why one does not take a text.
globalThis.pageFields = (() => {
  const TYPED = new Set(["text", "search", "email", "url", "tel", "number", "password"]);
  const DATED = new Set(["date", "time", "datetime-local", "month", "week"]);
  const SET = new Set([...TYPED, ...DATED, "color", "range"]);
  // Enter presses or opens these inputs. In all others it submits the form.
  const PRESSED = new Set(["button", "submit", "reset", "image", "color", "file"]);
  const TICKED = new Set(["checkbox", "radio"]);
  const FOCUSABLE = "a[href],button,input,select,textarea,summary,video[controls],audio[controls],[tabindex],[contenteditable]:not([contenteditable=false])";
  // What date fields and others like them take.
  const FORMS = { date: "YYYY-MM-DD", time: "HH:MM", "datetime-local": "YYYY-MM-DDTHH:MM", month: "YYYY-MM", week: "YYYY-W01", color: "#RRGGBB" };

  const ONE_LINE = "A single-line field takes no line break. Use a press step with Enter to submit it.";
  const WHOLE = "This field takes a whole value at once. Use fill.";
  const SECRET = "Passwords and codes can be entered only on local development pages. The user has to enter this one.";
  const CHANGED = "The control changed.";
  const isInput = (el, types) => el.tagName === "INPUT" && types.has(el.type);
  const isTyped = (el) => isInput(el, TYPED);
  const isEditor = (el) => el.isContentEditable || el.tagName === "TEXTAREA";
  const isField = (el) => isTyped(el) || el.tagName === "TEXTAREA";
  const isPlain = (el) => el.contentEditable === "plaintext-only";
  const writable = (el) => el.isContentEditable || ((el.tagName === "TEXTAREA" || isInput(el, SET)) && !el.readOnly);
  const refusal = (el) => writable(el) ? "" : el.readOnly ? "This field is read-only. Click it and choose from what opens."
    : el.matches("[role=slider],[role=spinbutton]") ? "This control takes keys, such as ArrowRight, Home or End. Use press." : "Unsupported control";
  const submits = (el) => el.tagName === "SELECT" || (el.tagName === "INPUT" && !PRESSED.has(el.type));

  const tooLong = (el, text) => el.maxLength > 0 && text.length > el.maxLength ? `This field takes at most ${el.maxLength} characters.` : "";

  // Why a text cannot be typed here. A field of one character passes the rest of a code on to the next one.
  function obstacle(el, text) {
    if (isTyped(el) && /[\r\n]/.test(text)) return ONE_LINE;
    if (isInput(el, SET) && !isTyped(el)) return WHOLE;
    return el.maxLength === 1 ? "" : tooLong(el, text);
  }

  return { CHANGED, DATED, FOCUSABLE, FORMS, ONE_LINE, PRESSED, SECRET, TICKED, WHOLE, isEditor, isField, isInput, isPlain, isTyped, obstacle, refusal, submits, tooLong, writable };
})();
