// The mouse as a page hears it. The events here and those of the keys are synthetic, so file pickers and native drag
// and drop, which insist on real input, stay out of reach.
globalThis.pagePointer = (() => {
  const { nearest, pathTo, viewOf } = pageTree;
  const { CHANGED, FOCUSABLE, isEditor, isField, isTyped } = pageFields;
  const { enter, keepFollowing, leave, moment, remember, selectionOf, settled } = pageCursor;
  const { leaveMenus } = pageLayers;
  const { chooseOnly, tellChoice } = pageLists;
  const { click, ledTo, withOutcome } = pageClicks;

  // The word that a double click takes. Behind the end of a field it is the last one, and elsewhere none.
  function wordAt(text, at, inField) {
    const { index, segment } = new Intl.Segmenter(undefined, { granularity: "word" }).segment(text).containing(inField && at === text.length ? at - 1 : at) || { index: at, segment: "" };
    return [index, index + segment.length];
  }
  // In a label or a box around nothing but a field a hand would press the field.
  function fieldAt(el, { clientX, clientY }) {
    const [field, ...others] = el.querySelectorAll(FOCUSABLE), box = field && pageBox(field);
    if (!box || !(isEditor(field) || isTyped(field)) || pageDisabled(field) || others.some((one) => !field.contains(one))) return null;
    return clientX > box.x && clientX < box.x + box.width && clientY > box.y && clientY < box.y + box.height ? field : null;
  }
  // The mouse puts the cursor where it presses, which ends what was marked on the page. Buttons, links,
  // pictures and lists leave it alone.
  function place(el, near, { clientX, clientY }, times) {
    const field = near && isField(near), shadowRoots = [];
    if (!el.isConnected) return;
    if (!field && (nearest(el, "button,input,select,img,a[href]") || viewOf(el).getComputedStyle(el).userSelect === "none")) return;
    for (let root = el.getRootNode(); root.host; root = root.host.getRootNode()) shadowRoots.push(root);
    const { offsetNode: node, offset } = el.ownerDocument.caretPositionFromPoint?.(clientX, clientY, { shadowRoots }) || {};
    if (!node || (field || isField(node) ? node !== near : near?.isContentEditable && !near.contains(node))) return;
    const text = field ? near.value : node.data, [from, to] = times === 2 && text !== undefined ? wordAt(text, offset, field) : [offset, offset];
    if (!field) selectionOf(el).setBaseAndExtent(node, from, node, to);
    else if (near.selectionStart !== null) near.setSelectionRange(from, to);
  }

  // The page hears about every element that the pointer leaves and enters on its way.
  function point(el, shared) {
    // A frame that moved on leaves its elements without a window. A pointer event for one of them crashes Chrome.
    const from = (globalThis.junsPointer || []).filter((one) => one.isConnected && one.ownerDocument.defaultView), to = el ? pathTo(el) : [], old = from.at(-1);
    const left = from.filter((one) => !to.includes(one)).reverse(), entered = to.filter((one) => !from.includes(one));
    globalThis.junsPointer = to;
    const kinds = [[PointerEvent, "pointer", -1], [MouseEvent, "mouse", 0]];
    const say = ([Kind, name, button], one, type, relatedTarget, bubbles, at) => one.dispatchEvent(new Kind(name + type, { ...shared, ...at, button, bubbles, composed: bubbles, cancelable: bubbles, relatedTarget }));
    // A hand leaves an element at its edge. Libraries draw the way from there to an open menu or hint.
    const edge = (one) => {
      const box = one.getBoundingClientRect(), within = (at, from, to) => Math.min(Math.max(at, from - 1), to);
      return { clientX: within(shared.clientX, box.left, box.right), clientY: within(shared.clientY, box.top, box.bottom) };
    };
    for (const kind of kinds) {
      if (old && old !== el) say(kind, old, "out", el, true, edge(old));
      for (const one of left) say(kind, one, "leave", el, false, edge(one));
      if (el && old !== el) say(kind, el, "over", old, true);
      for (const one of entered) say(kind, one, "enter", old, false);
    }
    if (el) for (const kind of kinds) say(kind, el, "move", null, true);
  }

  // What Chrome does itself when the mouse goes down: it brings the cursor and chooses the entry of a list box.
  // Hands back the list if it says something else now. The page hears of that only when the button is let go.
  async function land(el, near, shared, times) {
    const option = nearest(el, "option"), chose = near ? await enter(near) : await leave(el);
    if (times && !chose) place(el, near, shared, times);
    return times && option && chooseOnly(option.closest("select"), option) ? option.closest("select") : null;
  }

  // risk: why the user has to confirm this first. Asked again once the pointer is there, because many buttons say
  // only then what they do.
  async function press(target, how, risk) {
    const box = pageBox(target), right = how === "right_click", times = how === "double_click" ? 2 : 1;
    const shared = { bubbles: true, cancelable: true, composed: true, view: viewOf(target), clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, pointerId: 1, pointerType: "mouse" };
    const el = fieldAt(target, shared) || target;
    const pointer = (type, init) => el.dispatchEvent(new PointerEvent(type, { ...shared, ...init }));
    const mouse = (type, init) => el.dispatchEvent(new MouseEvent(type, { ...shared, ...init }));
    // Whoever asks for it again wants to see it happen again.
    if (how === "hover") {
      point(null, { ...shared, isPrimary: true });
      await settled();
    }
    // A hand never moves just once, and libraries close a hint when they hear of the next move elsewhere.
    for (let moves = 0; moves < 2; moves++) {
      point(el, { ...shared, isPrimary: true });
      await moment();
    }
    if (how === "hover") return { dispatched: true };
    // Some pages put another element there once the pointer is over it.
    if (!el.isConnected) return { retry: CHANGED };
    const error = risk();
    if (error) {
      // Once the user agreed, the client names the control as it looked before.
      point(null, { ...shared, isPrimary: true });
      return { error };
    }
    const button = right ? 2 : 0, held = { button, buttons: right ? 2 : 1 };
    let gone = false;
    remember(el);
    for (let detail = 1; detail <= times && !gone; detail++) {
      // A page that refuses pointerdown hears nothing of the mouse, and the focus stays where it is.
      const heard = pointer("pointerdown", { ...held, isPrimary: true });
      let list = null;
      await settled();
      if (heard) {
        const moves = mouse("mousedown", { ...held, detail }), near = moves && nearest(el, FOCUSABLE);
        await settled();
        if (moves) list = await land(el, near, shared, right ? 0 : detail);
      }
      if (right) mouse("contextmenu", held);
      await moment();
      await settled();
      pointer("pointerup", { button, isPrimary: true });
      leaveMenus(el);
      await settled();
      if (heard) mouse("mouseup", { button, detail });
      await settled();
      if (list) await tellChoice(list);
      // What went away or was switched off meanwhile gets no click.
      gone = !el.checkVisibility();
      if (!right && !gone) {
        if (el.closest("button:disabled,input:disabled,select:disabled,textarea:disabled")) ledTo({ off: true });
        else await click(el, () => pointer("click", { detail }));
      }
      await settled();
    }
    if (times === 2 && !gone) mouse("dblclick", { detail: 2 });
    keepFollowing();
    return { dispatched: true, ...(gone && { gone }) };
  }

  return { press: withOutcome(press) };
})();
