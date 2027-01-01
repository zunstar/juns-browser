// Open menus, hints and windows: what lies above what, what opened it, and when it closes.
globalThis.pageLayers = (() => {
  const { everywhere, outward, rootsIn } = pageTree;
  const { moment } = pageCursor;

  const commanded = (el) => el.popoverTargetElement ?? el.commandForElement;
  // Only a menu that is still closed is opened by this press.
  function noteOpener(el) {
    for (const one of outward(el)) if (commanded(one)?.matches(":not(:popover-open)")) (globalThis.junsOpeners ??= new WeakMap()).set(commanded(one), one);
  }
  const closableBy = (one) => one.closedBy ?? (one.matches(":modal") ? "closerequest" : "none");
  // What is open over the page. Nobody tells what came last, but hints lie above menus, and windows that block the
  // page above the others.
  function openOver(doc) {
    const open = everywhere(":popover-open,dialog[open]", doc).filter((el) => el.ownerDocument === doc), isMenu = (one) => one.matches(":popover-open"), blocks = (one) => one.matches(":modal");
    const windows = open.filter((one) => !isMenu(one));
    return { menus: ["auto", "hint"].flatMap((kind) => open.filter((one) => isMenu(one) && one.popover === kind)), windows: [...windows.filter((one) => !blocks(one)), ...windows.filter(blocks)] };
  }
  // The open menus that an element belongs to: those around it or opened by a button around it, and on from the
  // buttons that opened these.
  function menusAround(el, menus, known = new Set()) {
    for (const one of outward(el)) for (const menu of menus) {
      if (known.has(menu) || (one !== menu && commanded(one) !== menu)) continue;
      known.add(menu);
      for (const button of menus.flatMap((other) => everywhere("button,input", other))) if (commanded(button) === menu) menusAround(button, menus, known);
    }
    return known;
  }
  // Chrome forgets the answer of the last time then.
  function askToClose(one) {
    if (one.dispatchEvent(new Event("cancel", { cancelable: true }))) one.close("");
  }
  // Chrome closes these when a person presses beside them.
  function leaveMenus(el) {
    const { menus, windows } = openOver(el.ownerDocument), kept = menusAround(el, menus), top = windows.at(-1);
    hearClosing();
    for (const menu of menus.reverse()) if (!kept.has(menu) && menu.matches(":popover-open")) menu.hidePopover();
    if (top && closableBy(top) === "any" && !Array.from(outward(el)).includes(top)) askToClose(top);
    noteOpener(el);
  }

  // Chrome tells a page that a window closed when it draws the next picture, and draws none for a tab behind others.
  // What it tells once the tab is shown would come twice then.
  function tellClosed({ target, newState }) {
    if (!document.hidden || target.tagName !== "DIALOG" || newState !== "closed" || target.matches(":popover-open")) return;
    const late = (event) => {
      if (!event.isTrusted) return;
      event.stopImmediatePropagation();
      target.removeEventListener("close", late, true);
    };
    target.addEventListener("close", late, true);
    moment().then(() => target.dispatchEvent(new Event("close")));
  }
  function hearClosing() {
    if (!document.hidden) return;
    globalThis.junsClosing ??= tellClosed;
    for (const root of rootsIn()) root.addEventListener("beforetoggle", globalThis.junsClosing, true);
  }

  // The button behind which an open menu has its stops: the one that was pressed, or the first that could be.
  function openersOf() {
    const openers = new Map();
    for (const el of everywhere("button,input")) {
      const menu = commanded(el);
      if (menu?.matches(":popover-open") && !menu.contains(el) && (!openers.has(menu) || el === globalThis.junsOpeners?.get(menu))) openers.set(menu, el);
    }
    return openers;
  }

  // Open menus and hints lie above the window that they belong to.
  function dismiss(el) {
    const { menus, windows } = openOver(el.ownerDocument), menu = menus.findLast((one) => !menus.some((other) => other !== one && menusAround(other, menus).has(one)));
    if (menu) return menu.hidePopover();
    const closable = windows.filter((one) => closableBy(one) !== "none"), top = Array.from(outward(el)).find((one) => closable.includes(one)) || closable.at(-1);
    if (top) askToClose(top);
  }

  return { commanded, dismiss, hearClosing, leaveMenus, noteOpener, openersOf };
})();
