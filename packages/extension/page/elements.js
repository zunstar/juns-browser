// Adapted from ChromeHands, MIT (see LICENSE).
// Where a control can be pressed, or nothing if it does not show. Styled checkboxes hide the input
// and show only its label.
function pageBox(element) {
  const largest = (node) => node.checkVisibility({ visibilityProperty: true }) ? Array.from(node.getClientRects())
    .reduce((best, box) => (!best || box.width * box.height > best.width * best.height ? box : best), null) : null;
  const own = largest(element), isBox = element.type === "checkbox" || element.type === "radio";
  // Some of these inputs wait far outside the page.
  const { scrollX = 0, scrollY = 0 } = isBox ? element.ownerDocument.defaultView : {};
  if (own?.width >= 1 && own.height >= 1 && !(isBox && (own.right + scrollX <= 0 || own.bottom + scrollY <= 0))) return own;
  if (!isBox) return own;
  return Array.from(element.labels || [], largest).find((box) => box?.width >= 1 && box.height >= 1) || own;
}

// What an element shows besides its children: the inside of a component, or the page in a frame. Nothing
// for frames from another site and for those without a size, which many pages have for tracking.
function pageInside(element) {
  const page = element.contentDocument;
  return element.shadowRoot || (page && element.clientWidth > 1 && element.clientHeight > 1 ? page : null);
}

// What has the keyboard focus, also inside components and frames.
function pageFocus() {
  let focused = document.activeElement || document.body;
  for (let inner = focused; inner; inner = (inner.shadowRoot || inner.contentDocument)?.activeElement) focused = inner;
  return focused;
}

// Fields for passwords, codes and cards open up only on pages served from this computer. Their values are never read.
// A password field stays one when the page shows what is in it, and some pages use plain fields with dots.
function pageSecret(element, local) {
  const type = element.tagName === "INPUT" ? element.type : "", known = globalThis.junsSecrets ??= new WeakSet();
  if (type === "file" || type === "hidden") return true;
  if (type === "password") known.add(element);
  // A box for one character is a part of a code.
  return !local && (known.has(element) || element.maxLength === 1 || /password|one-time-code|cc-/i.test(element.getAttribute("autocomplete") || "") ||
    (["text", "tel", "number"].includes(type) && (getComputedStyle(element).webkitTextSecurity !== "none" || pageAsksSecret(element))));
}
// Most pages do not mark such a field, but they or their code call it so. Numbers of members, staff and certificates
// are no secret.
function pageAsksSecret(element) {
  const name = pageName(element, false), code = [element.name, element.id].join(" ").replace(/(?<=[a-z])(?=[A-Z])|(?<=[A-Za-z])(?=\d)|[^A-Za-z\d]+/g, " ");
  const isPassword = /(?:비밀\s*번호|비번|패스워드|암호|password)\s*(?:확인|재확인|재입력|다시 입력|입력|again|confirmation|\(?[^()]{0,6}\d\s*자리\)?)?[\s*:]*$/i;
  const isCode = /pass\s?(?:code|phrase)|\bpin\b(?! title)|\botp\b|\bcv[cv]2?\b|핀\s*번호|(?:verification|security|authentication|access|one[- ]time|sms|login|2fa|backup|recovery|digit) code|인증\s*(?:번호|코드)|확인\s*코드|보안\s*(?:번호|코드|카드)/i;
  const isCard = /\bcard (?:number|no\b)|카드\s*번호/i, isCertificate = /(?:KC|HACCP|ISO|사업자|제품|상품|품목|기관)\s*인증/i, isLookup = /검색|조회|찾기|받을|search|find/i;
  const isPlainCard = /포인트|적립|멤버[십쉽]|회원|사원|출입|loyalty|member|\bid card/i;
  const isCoded = /(?<!\bmap )\bpin\b(?! title)|\b(?:password|passwd|pwd|pw|otp|cvc|cvv)\b|\b(?:auth|verify|verification|security|sms) (?:code|no|num|number)\b|\bcert code\b/i, isCardCoded = /card ?(?:no|num|number)\b/i;
  if (isPassword.test(name)) return true;
  if (!isLookup.test(name) && ((isCode.test(name) && !isCertificate.test(name)) || (isCard.test(name) && !isPlainCard.test(name)))) return true;
  if (!isLookup.test(name) && !/hint|question|answer/i.test(code) && (isCoded.test(code) || (isCardCoded.test(code) && !isPlainCard.test(name)))) return true;
  // The next part of a number whose first part is one.
  const dash = element.previousSibling, before = dash?.nodeType === 3 ? dash.previousSibling : dash;
  return element.maxLength > 0 && element.maxLength <= 6 && before?.tagName === "INPUT" && !(dash !== before && /[^\s\p{Pd}]/u.test(dash.data)) && pageAsksSecret(before);
}

// A disabled fieldset leaves the controls in its legend usable.
function pageDisabled(element) {
  return element.matches(":disabled") || Boolean(element.closest(":disabled:not(fieldset),[aria-disabled='true']"));
}

// Greyed out by its looks alone. While a window is open some libraries do that to the whole page.
function pageInert(element) {
  const takesNone = (one) => getComputedStyle(one).pointerEvents === "none";
  return element.matches("a,button,[role=button]") && takesNone(element) && !takesNone(element.ownerDocument.body);
}

// What an element says without the drafts, values and options of the fields inside it, and without
// the style sheets that many pictures bring along. Components show the words around them in slots.
function pageText(element) {
  const unread = "textarea,select,style,script,noscript,template,[contenteditable]";
  if (!element || element.nodeType === 8 || element.isContentEditable || element.matches?.(unread)) return "";
  if (element.tagName === "SLOT") return Array.from(element.assignedNodes({ flatten: true }), pageText).join(" ");
  return element.querySelector?.(unread + ",slot") ? Array.from(element.childNodes, pageText).join(" ") : element.innerText ?? element.textContent;
}

// What an element says besides the controls in it, as with a card that opens something as a whole. Nothing if
// it has none.
function pageAround(element) {
  const controls = "a[href],button,input,select,textarea,summary,[contenteditable],[role=button],[role=link],[role=checkbox],[role=switch]";
  const shows = (child) => child.checkVisibility() || getComputedStyle(child).display === "contents";
  const own = (node) => Array.from(node.childNodes, (child) => child.nodeType === 3 ? child.data
    : child.nodeType !== 1 || child.matches(controls) || !shows(child) ? "" : child.querySelector(controls) ? own(child) : pageText(child)).join(" ");
  return element.querySelector(controls) && shorten(own(element).replace(/\s+/g, " ").trim(), 200);
}

// What clients get to see of an item.
function pageShown(item) {
  return { ...item, name: hidePrivate(item.name), ...(item.options && { options: item.options.map(hidePrivate) }) };
}

// What an input shows on a button. Chrome has words of its own for one without a value.
function pageCaption(input) {
  if (input.type === "image") return input.getAttribute("alt") || "";
  if (!["button", "submit", "reset"].includes(input.type)) return "";
  return input.value || (input.hasAttribute("value") ? "" : { submit: "Submit", reset: "Reset" }[input.type] || "");
}

// Mentions and other fixed parts inside a rich text draft. They count as its text.
function pageDrafted(element) {
  return Boolean(element.closest("[contenteditable]:not([contenteditable=false])"));
}

// The header above a table cell. Many tables have a first row of headers instead of a thead. A cell that
// reaches down from an earlier row moves the others aside.
function pageColumn(cell) {
  const row = cell.parentElement, table = cell.closest("table"), first = table?.rows[0]?.cells;
  const heads = table?.tHead?.rows[0]?.cells || (Array.from(first || []).every(({ tagName }) => tagName === "TH") ? first : null);
  if (!row || !heads) return undefined;
  const width = (cells) => Array.from(cells).reduce((sum, { colSpan }) => sum + colSpan, 0);
  if (width(row.cells) < width(heads) && row.parentElement.querySelector("[rowspan]")) return undefined;
  let column = width(Array.from(row.cells).slice(0, cell.cellIndex));
  return Array.from(heads).find(({ colSpan }) => (column -= colSpan) < 0);
}

// The words beside a field. Many internal tools caption it with a table header or a definition term, not a label.
function pageBeside(element) {
  const cell = element.closest("td");
  let before = cell || element.closest("dd");
  while (before && !["TH", "DT"].includes(before.tagName)) before = before.previousElementSibling;
  return pageText(before || (cell && pageColumn(cell)));
}
// Whether another field stands beside the same words. Then only the hints inside tell them apart.
function pageShares(element) {
  const fields = "input:not([type=hidden],[type=checkbox],[type=radio],[type=button],[type=submit],[type=image]),select,textarea";
  return Array.from(element.closest("td,dd")?.querySelectorAll(fields) || []).some((one) => one !== element && pageBox(one)?.width >= 1);
}

// The name of a control: what labels it, what it says, what stands beside it, or what hints at it. coded
// also takes the name that only the code of the page uses.
function pageName(element, coded = true) {
  const squeeze = (text) => shorten((text || "").replace(/\s+/g, " ").trim(), 200);
  const labelled = element.getAttribute("aria-labelledby");
  if (labelled) {
    const text = labelled.split(/\s+/).map((id) => pageText(element.ownerDocument.getElementById(id))).join(" ");
    if (squeeze(text)) return squeeze(text);
  }
  const aria = squeeze(element.getAttribute("aria-label"));
  if (aria) return aria;
  const label = squeeze(Array.from(element.labels || [], pageText).join(" "));
  if (label) return label;
  const input = element.tagName === "INPUT";
  if (input && pageCaption(element)) return squeeze(pageCaption(element));
  // Containers and labels can include the draft text of descendant editors.
  const readable = !input && !["SELECT", "TEXTAREA"].includes(element.tagName) && !element.isContentEditable &&
    !element.querySelector?.("textarea,[contenteditable]") && !pageDrafted(element);
  const text = readable && squeeze(element.querySelector?.("slot,style") ? pageText(element) : element.innerText || element.textContent);
  if (text) return text;
  const hint = squeeze(element.getAttribute("placeholder") || element.getAttribute("title") || element.getAttribute("alt") || pagePictures(element)[0]);
  if (!input && !["SELECT", "TEXTAREA"].includes(element.tagName)) return hint;
  const beside = squeeze(pageBeside(element)), isBox = ["checkbox", "radio"].includes(element.type);
  if (hint && (!beside || isBox || hint.includes(beside))) return hint;
  if (beside) return hint && pageShares(element) ? squeeze(beside + " " + hint) : beside;
  return coded ? squeeze(element.getAttribute("name") || element.id) : "";
}

// What the pictures inside an element say.
function pagePictures(element) {
  const pictures = element.querySelectorAll?.("img[alt],[role=img][aria-label],svg[aria-label]") || [];
  return Array.from(pictures, (one) => one.getAttribute("alt") || one.getAttribute("aria-label")).filter(Boolean);
}

// whole also lists controls outside the viewport, loose also plain elements that look clickable and
// editors for plain text, labelled also whatever has a role and a label of its own, secrets also fields
// that only the user may fill in. only limits the list to the given elements.
function listPageElements(limit, nodes, { whole = false, local = false, find = "", only = null, loose = false, labelled = false, secrets = false } = {}) {
  const roles = new Set([
    "button", "link", "menuitem", "menuitemcheckbox", "menuitemradio", "tab",
    "checkbox", "radio", "switch", "option", "combobox", "textbox", "searchbox",
    "treeitem", "slider", "spinbutton", "heading", "dialog", "alert",
  ]);
  const selector = "a[href],button,input,select,textarea,summary,h1,h2,h3,[role],[contenteditable=''],[contenteditable='true'],[tabindex]:not([tabindex='-1'])" + (loose ? ",[contenteditable=plaintext-only]" : "");
  const active = pageFocus();
  const isNative = (element) => element.matches("a[href],button,input,select,textarea");
  const kindOf = (element) => {
    const role = element.getAttribute("role");
    if (role && !(loose && !roles.has(role) && isNative(element))) return role;
    const tag = element.tagName.toLowerCase().slice(0, 40);
    if (tag === "a") return "link";
    if (tag === "input") return `input:${element.type}`;
    if (tag === "h1" || tag === "h2" || tag === "h3") return "heading";
    if (element.isContentEditable) return "textbox";
    return tag;
  };
  // Many pages put click handlers on plain elements and only change the cursor.
  const pointed = (node) => node.tagName !== "LABEL" && getComputedStyle(node).cursor === "pointer" &&
    node.parentElement && getComputedStyle(node.parentElement).cursor !== "pointer";
  const found = [];
  const roots = [{ root: document, left: 0, top: 0 }];
  const wanted = shorten(find || "", 200);
  let truncated = false;
  while (roots.length) {
    const { root, left, top } = roots.shift();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      if (node.shadowRoot) roots.push({ root: node.shadowRoot, left, top });
      else if (pageInside(node)) {
        const frame = node.getBoundingClientRect();
        roots.push({ root: pageInside(node), left: left + frame.left + node.clientLeft, top: top + frame.top + node.clientTop });
      }
      if (node.nodeType !== 1 || (only && !only.has(node))) continue;
      // A form gives its field called "matches" instead of the function.
      const control = typeof node.matches === "function" && node.matches(selector);
      if (!control && !(loose && pointed(node))) continue;
      const role = node.getAttribute("role");
      if (role && !roles.has(role) && !(labelled && node.matches("[aria-label],[aria-labelledby]")) && !(loose && isNative(node))) continue;
      const secret = pageSecret(node, local);
      if (secret && !secrets) continue;
      const rect = pageBox(node);
      if (!rect || rect.width < 1 || rect.height < 1) continue;
      const offscreen = rect.bottom + top <= 0 || rect.right + left <= 0 || rect.top + top >= window.innerHeight || rect.left + left >= window.innerWidth;
      if (offscreen && !whole) continue;
      const name = control ? pageName(node) : pageAround(node) ?? pageName(node);
      if ((!control && !name) || !showsText(name, wanted)) continue;
      if (found.length >= limit) {
        truncated = true;
        break;
      }
      const item = {
        kind: kindOf(node),
        name,
        x: Math.round(rect.left + left),
        y: Math.round(rect.top + top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        secure: false,
        disabled: pageDisabled(node) || (loose && pageInert(node)),
        focused: node === active,
        offscreen,
        ...(secret && { secret }),
      };
      if (node.type === "checkbox" || node.type === "radio") item.checked = node.checked;
      if (loose && node.tagName === "SELECT" && node.options.length <= 20) item.options = Array.from(node.options, (one) => shorten(one.label, 60));
      for (const key of ["checked", "expanded", "selected", "pressed"]) {
        const value = node.getAttribute("aria-" + key);
        if (value === "true" || value === "false") item[key] = value === "true";
        else if (value === "mixed") item[key] = "mixed";
      }
      nodes.push(node);
      found.push(item);
    }
    if (truncated) break;
  }
  return { items: found, truncated };
}
