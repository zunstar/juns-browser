// Adapted from ChromeHands, MIT (see LICENSE).
function listPageElements(limit, nodes) {
  const roles = new Set([
    "button", "link", "menuitem", "menuitemcheckbox", "menuitemradio", "tab",
    "checkbox", "radio", "switch", "option", "combobox", "textbox", "searchbox",
    "treeitem", "slider", "spinbutton", "heading", "dialog", "alert",
  ]);
  const selector = "a[href],button,input,select,textarea,summary,h1,h2,h3,[role],[contenteditable=''],[contenteditable='true'],[tabindex]:not([tabindex='-1'])";
  const secretAutocomplete = /password|one-time-code|cc-/i;
  const squeeze = (text, most) => (text || "").replace(/\s+/g, " ").trim().slice(0, most);
  let active = document.activeElement;
  while (active && active.shadowRoot && active.shadowRoot.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  // Containers and labels can include the draft text of descendant editors.
  const canReadText = el => el && !el.isContentEditable && el.tagName !== "TEXTAREA" &&
    !el.querySelector?.("textarea,[contenteditable]");
  const labelText = el => canReadText(el) ? el.textContent : "";
  const nameOf = (element) => {
    const labelled = element.getAttribute("aria-labelledby");
    if (labelled) {
      const text = labelled.split(/\s+/).map(id=>labelText(element.ownerDocument.getElementById(id))).join(" ");
      if (squeeze(text, 200)) return squeeze(text, 200);
    }
    const aria = element.getAttribute("aria-label");
    if (squeeze(aria, 200)) return squeeze(aria, 200);
    if (element.labels && element.labels.length) {
      const text = Array.from(element.labels, labelText).join(" ");
      if (squeeze(text, 200)) return squeeze(text, 200);
    }
    const tag = element.tagName;
    if (tag === "INPUT" && ["button", "submit", "reset"].includes(element.type)) {
      return squeeze(element.value, 200);
    }
    if (tag !== "INPUT" && tag !== "SELECT" && canReadText(element)) {
      const text = squeeze(element.innerText || element.textContent, 200);
      if (text) return text;
    }
    return squeeze(
      element.getAttribute("placeholder") || element.getAttribute("title") || element.getAttribute("alt"),
      200,
    );
  };
  const kindOf = (element) => {
    const role = element.getAttribute("role");
    if (role) return role;
    const tag = element.tagName.toLowerCase();
    if (tag === "a") return "link";
    if (tag === "input") return `input:${element.type || "text"}`;
    if (tag === "h1" || tag === "h2" || tag === "h3") return "heading";
    if (element.isContentEditable) return "textbox";
    return tag;
  };
  const found = [];
  const roots = [document];
  const width = window.innerWidth;
  const height = window.innerHeight;
  let truncated = false;
  while (roots.length) {
    const root = roots.shift();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      if (node.shadowRoot) roots.push(node.shadowRoot);
      if (!(node instanceof Element) || !node.matches(selector)) continue;
      const role = node.getAttribute("role");
      if (role && !roles.has(role)) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const style = getComputedStyle(node);
      if (style.visibility === "hidden" || style.display === "none") continue;
      const isInput = node.tagName === "INPUT";
      const secure = (isInput && ["password","file","hidden"].includes(node.type))
        || secretAutocomplete.test(node.getAttribute("autocomplete") || "");
      if (secure || rect.bottom <= 0 || rect.right <= 0 || rect.top >= height || rect.left >= width) continue;
      if (found.length >= limit) {
        truncated = true;
        break;
      }
      const item = {
        kind: kindOf(node),
        name: nameOf(node),
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        secure,
        disabled: Boolean(node.disabled) || node.getAttribute("aria-disabled") === "true",
        focused: node === active,
        offscreen: false,
      };
      if (isInput && (node.type === "checkbox" || node.type === "radio")) item.checked = node.checked;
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
