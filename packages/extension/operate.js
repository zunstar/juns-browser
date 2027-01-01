// Shows where a click or a text will go while the delay of the user runs.
export function point(snapshot,index,color,duration) {
  const state=globalThis.junsBrowserState, el=state?.key===snapshot && state.nodes[index];
  if(el) pageTools.mark(el,color,duration);
}

// Acts on one control from a snapshot. Injected into Chrome's isolated world, where the
// files of the folder page are available but no extension globals are.
export function operate({op, snapshot, index, text, scope, delta, whole, find, confirmed, expectedSite}, approvedUrl, epoch, highlight=false, local=false, latest=Infinity, born=null) {
  // Flow and Flow Music name the site they expect. They were tested on paid pages with a plain
  // list of controls and bare events.
  const bare = scope !== "browser" || expectedSite !== undefined;
  // What clients before 0.4.0 can press. They know no whole and no confirmed.
  const known = "button,[role=button],[role=tab],[role=option],[role^=menuitem],[role=radio],[role=switch]";
  // Animate only the outline. No page nodes, input text or permanent styles.
  function mark(el,color) {
    if (!highlight || !el?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      el.animate([{outline:'3px solid '+color,outlineOffset:'2px'},
        {outline:'3px solid transparent',outlineOffset:'5px'}],
        {duration:650,easing:'ease-out'});
    } catch { /* Feedback must never change the action result. */ }
  }
  function failed(error,el) {
    mark(el,'#ff5252');
    return {error};
  }
  if (location.href !== approvedUrl || (born && performance.timeOrigin !== born)) return {error: bare ? 'Navigation revoked approval' : 'The page changed. Inspect again.'};
  if (Date.now() > latest) return {error:'The page was blocked. Nothing was sent. Inspect again.'};
  if (op === 'scroll') {
    if (!Number.isInteger(delta) || Math.abs(delta)>2000) return {error:'Invalid scroll distance'};
    globalThis.junsBrowserState=null;
    window.scrollBy(0,delta);
    return {dispatched:true};
  }
  if (op === "inspect") {
    if (!bare && !whole && globalThis.innerWidth === 0) return {error:pageReach.SIZELESS};
    const nodes = [];
    const options = {whole:whole===true, find, local, loose:!bare && whole!==undefined};
    const {items, truncated} = listPageElements(150, nodes, options);
    for (const node of nodes.slice(0,8)) mark(node,'#18be83');
    // randomUUID is missing on http pages other than localhost.
    const key = crypto.getRandomValues(new Uint32Array(4)).join("-");
    globalThis.junsBrowserState = {nodes, items, key, epoch, scope, url: location.href, options};
    const rows = items.map((item,index) => ({el:nodes[index], item:{...item, index}}));
    return {snapshot:key, truncated, items:bare ? rows.map(({item}) => pageShown(item)) : pageReading.veiled(rows,find)};
  }
  const state = globalThis.junsBrowserState;
  const el = state?.nodes[index];
  if (!Number.isInteger(index) || !el?.isConnected || state.epoch !== epoch || state.scope !== scope || state.url !== location.href || state.key !== snapshot)
    return {error:"Stale snapshot. Inspect again."};
  globalThis.junsBrowserState = null;
  const nodes = [];
  const list = listPageElements(150, nodes, state.options);
  const item = list.items[nodes.indexOf(el)];
  const previous = state.items[index];
  // Another inspection would say the same.
  if (!bare && item?.disabled) return failed("This control is disabled.",el);
  if (!item || item.disabled || previous.disabled ||
      ["name","kind","checked","expanded","selected","pressed"].some(key=>item[key]!==previous[key]))
    return failed("Control changed. Inspect again.",el);
  if (!bare && !pageReach.reachable(el)) el.scrollIntoView({block:"center",behavior:"instant"});
  if (!pageReach.reachable(el)) return failed("Control obscured",el);
  if (op === "click" && (bare ? el.matches(known) : !["heading","dialog","alert"].includes(item.kind))) {
    const asks = confirmed === false || (confirmed === undefined && !el.matches(known));
    const risk = (now) => asks ? pageGuards.warning(el,now,{do:op},local) : "", warning = risk(item);
    if (warning) {
      // Nothing was pressed, and the same call has to go through once the user agreed.
      if (confirmed === false) globalThis.junsBrowserState = state;
      return failed(confirmed === false ? warning : "Unsupported control",el);
    }
    mark(el,'#ffca28');
    if (!bare) return pagePointer.press(pageReach.touched(el),op,() => risk({name:pageName(el)})).then(({retry, error, scripts, unsent}) => retry || error ? failed(error || "Control changed. Inspect again.",el) : {dispatched:true, ...(scripts && {scripts}), ...(unsent && {note:unsent})});
    el.click();
    return {dispatched:true};
  }
  if (op === "fill" && typeof text === "string" && text.trim() && text.length <= 2000) {
    return pageFilling.write(el,text,{bare,local}).then(({dispatched, error, retry, brief, differs}) => {
      if (error || retry) return failed(error || (brief ? retry : "Control changed. Inspect again."),el);
      mark(el,dispatched?'#4285ff':'#ff5252');
      return {dispatched, ...(differs && {note:"The page changed the value after it was filled in, to format or refuse it."})};
    });
  }
  return failed("Unsupported control",el);
}
