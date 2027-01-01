// What only the user may do or has to confirm first.
globalThis.pageGuards = (() => {
  const { above, nearest, pathTo } = pageTree;
  const { SECRET, TICKED, isEditor, isTyped, submits, writable } = pageFields;
  const { nextOption, optionFor } = pageLists;
  const { submitter } = pageClicks;
  const { siblings } = pageStops;
  const { consents, declines, deletes, hasWords, isBulk, isChat, isDeed, isFinal, isRiskyIcon, isSearch, isState, lasts, publishes, spoken } = pageRisk;
  const { isWithin, words } = pageReading;
  const { BUTTONS, DRAWN, controlOf, shown, states } = pageReach;
  const PRESSED = new Set(["button", "submit", "reset", "image"]);
  const FILES = "Only the user can choose a file here.";

  const ASK = "so nothing was pressed. Ask the user, then repeat this with confirmed.";

  // Following a link is only a step to another address, unless a script of the page takes it over or the
  // address itself is the deed, as in /order/cancel?no=3.
  const SCRIPTED = /^on|click|method|confirm|action/i;
  const isScripted = (el) => /^javascript:/i.test(el.href) || Array.from(el.attributes).some(({ name }) => SCRIPTED.test(name));
  // Some apps keep their pages behind the number sign, as in #/orders. An empty one only holds the place of a script.
  const addressIn = (url) => url.split("#")[0];
  const isElsewhere = (el) => /#[/!]+[^/!]/.test(el.href) ? el.href !== el.ownerDocument.URL : addressIn(el.href) !== addressIn(el.ownerDocument.URL);
  const leads = (el) => el.matches("a[href]") && !isScripted(el) && isElsewhere(el) && !isDeed(el.href.replace(/^\w+:\/\/[^/]*/, ""));
  // Tabs, folded answers, menus and links further down the same page only show something.
  function opens(el) {
    if (el.matches("summary,[role=tab],[aria-expanded],[aria-haspopup]")) return true;
    if (!el.matches("a[href]") || isScripted(el) || isElsewhere(el)) return false;
    try { return Boolean(el.ownerDocument.getElementById(decodeURIComponent(el.href.split("#")[1] || ""))); }
    catch { return false; }
  }

  // A picture says nothing itself. The nearest element around it that says something tells what it is for.
  function telling(el) {
    while (el && !spoken(pageText(el))) el = above(el);
    return el;
  }
  const wordsOn = (button) => [button.getAttribute("aria-label"), PRESSED.has(button.type) && button.value, pageText(button), button.getAttribute("title")];
  const isMute = (button) => !wordsOn(button).some(hasWords) && !button.hasAttribute("aria-labelledby");
  // The icon of a component often stands outside, in its slot.
  function codeOf(button) {
    let code = "";
    for (let one = button; one && !hasWords(pageText(one)); one = one.getRootNode().host) code += (one.outerHTML || "").slice(0, 3000);
    return code;
  }
  // Whatever a button in such a window is called, only no is safe.
  const WINDOWS = "dialog,[role=dialog],[role=alertdialog],[aria-modal=true]";
  function isLastChance(button) {
    const around = pathTo(button).findLast((one) => one.matches(WINDOWS) || getComputedStyle(one).position === "fixed"), text = around ? spoken(pageText(around)) : "";
    return text.length <= 400 && isFinal(text) && hasWords(wordsOn(button).join(" ")) && !wordsOn(button).some((one) => declines(spoken(one)));
  }
  const hintOf = (el) => [el.getAttribute("placeholder"), el.getAttribute("aria-label")].join(" ");
  function isBesideDraft(button) {
    const near = button.form || pathTo(button).slice(-3)[0];
    return Array.from(near.querySelectorAll("textarea,input,[contenteditable]")).some((el) => isEditor(el) || (isTyped(el) && isChat(hintOf(el))));
  }

  // What a press on this element sets off, and every text that may say so.
  function* effects(el, item, sends) {
    const isBrief = (text) => words(text || "").length <= 40;
    const inner = shown(el), control = controlOf(inner);
    const box = sends ? null : TICKED.has(control.type) ? control : nearest(control, DRAWN);
    if (box) yield { button: box, risks: consents, names: [item.name, pageName(box), pageText(nearest(control, "label")), pageText(box)] };
    const near = nearest(control, BUTTONS + ",[onclick]");
    if (box && (near === box || !isWithin(near, box))) return;
    // A whole card may react to clicks. The text of the part that was meant counts then.
    const known = sends ? submitter(el.form) : near && (near.matches(BUTTONS) || isBrief(pageText(near))) ? near : null;
    const button = known || (sends ? null : control);
    if (!button || writable(button) || (button.tagName === "INPUT" && !PRESSED.has(button.type)) || (!sends && opens(button))) return;
    // The name of a component stands on the outside. What reacts is a button inside.
    const names = [isBrief(item.name) ? item.name : "", pageName(button), ...wordsOn(button), ...pagePictures(button)];
    yield { button, risks: leads(button) ? deletes : lasts, names: known ? names : [...names, pageText(telling(button))].filter(isBrief) };
  }
  // An arrow key chooses the next radio button.
  function* turns(el) {
    const group = el.type === "radio" ? siblings(el) : el.closest("[role=radiogroup]")?.querySelectorAll("[role=radio]") || [];
    for (const button of group) if (button !== el) yield { button, risks: consents, names: [pageName(button)] };
  }
  // The name of a picture may be anything. How the page calls a button without words tells more then.
  const isRisky = ({ button, risks, names }) => (isMute(button) && isRiskyIcon(codeOf(button))) ||
    (risks === lasts && (isLastChance(button) || (names.some((name) => publishes(spoken(name))) && isBesideDraft(button))));

  // Status lists offer the same words to look things up.
  function choice(el, option) {
    const label = spoken(option?.label);
    return deletes(label) && !(isState(label) && !isBulk(pageName(el))) ? label : "";
  }
  // Menus that keep the focus themselves only name the item that a key would press.
  const activeIn = (el) => el.getRootNode().getElementById?.(el.getAttribute("aria-activedescendant") || "") || el;

  // The refusal for a press that may be hard to undo. Following a link is only when it deletes.
  function warning(el, item, req, local) {
    const [, key] = /(?:^|\+)(Enter|Space|Arrow|Delete|Backspace)\w*$/.exec(req.key) || [];
    if (local || req.confirmed === true || !(key || ["click", "double_click", "check", "uncheck", "select"].includes(req.do))) return "";
    const undoable = (name) => `${name ? `"${hidePrivate(name).slice(0, 60)}"` : "This button without a name"} may be hard to undo, ${ASK}`;
    const [, way] = el.tagName === "SELECT" && /(?:^|\+)Arrow(Up|Down)$/.exec(req.key) || [];
    if (req.do === "select" || way) {
      const chosen = choice(el, way ? nextOption(el, way === "Down") : optionFor(el, req.value).option);
      return chosen && undoable(chosen);
    }
    if (["Delete", "Backspace"].includes(key)) return writable(el) ? "" : `${key} may remove what is chosen here, ${ASK}`;
    const sends = key === "Enter" && submits(el), field = [item.name, hintOf(el)].join(" "), button = submitter(el.form);
    const searches = el.matches("[role=combobox],[role=searchbox]") || el.closest("[role=search]") ? !isChat(field) : isSearch(field);
    const chats = isTyped(el) && (/Control|Meta/.test(req.key) || ((!button || isMute(button)) && isChat(field)));
    if (key === "Enter" && ((isEditor(el) && req.key !== "Shift+Enter" && !searches) || chats))
      return `Enter may send what is written here, ${ASK}` + (isEditor(el) ? " For a line break, press Shift+Enter." : "");
    if (key && writable(el) && !sends) return "";
    const actor = key && key !== "Arrow" && !sends ? activeIn(el) : el;
    for (const effect of key === "Arrow" ? turns(el) : effects(actor, actor === el ? item : { name: pageName(actor) }, sends)) {
      // A box for a list that is ticked in part ticks all of it first.
      if (req.do === "uncheck" && effect.risks === consents && states.checked(effect.button) !== null) continue;
      const names = effect.names.map(spoken), name = names.find(effect.risks);
      if (name || isRisky(effect)) return undoable(name || names.find(hasWords));
    }
    return "";
  }

  // No confirmation lifts these.
  function forbidden(el, req, local) {
    const pressing = ["click", "double_click"].includes(req.do), held = controlOf(shown(el));
    if (pressing && held.type === "file") return FILES;
    const writes = ["fill", "type", "select"].includes(req.do) || (req.do === "press" && /^(Shift\+)*(\S|Space|Backspace|Delete)$/u.test(req.key));
    return (writes || pressing) && pageSecret(el, local) ? el.type === "file" ? FILES : SECRET : "";
  }

  return { forbidden, isElsewhere, isScripted, warning };
})();
