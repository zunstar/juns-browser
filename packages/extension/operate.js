// Injected into Chrome's isolated world. No extension globals are available here.
export function operate({op, snapshot, index, text, scope, delta}, approvedUrl, epoch, highlight=false) {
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
  if (location.href !== approvedUrl) return {error:'Navigation revoked approval'};
  if (op === 'scroll') {
    if (!Number.isInteger(delta) || Math.abs(delta)>2000) return {error:'Invalid scroll distance'};
    globalThis.junsBrowserState=null;
    window.scrollBy(0,delta);
    return {dispatched:true};
  }
  if (op === "inspect") {
    const nodes = [];
    const {items, truncated} = listPageElements(150, nodes);
    for (const node of nodes.slice(0,8)) mark(node,'#18be83');
    const key = crypto.randomUUID();
    globalThis.junsBrowserState = {nodes, items, key, epoch, scope, url: location.href};
    return {snapshot:key, truncated, items:items.map((item,index) => ({
      ...item, index, name:item.name.replace(/\S+@\S+/g,"[hidden]")
    }))};
  }
  const state = globalThis.junsBrowserState;
  const el = state?.nodes[index];
  if (!Number.isInteger(index) || !el?.isConnected || state.epoch !== epoch || state.scope !== scope || state.url !== location.href || state.key !== snapshot)
    return {error:"Stale snapshot. Inspect again."};
  globalThis.junsBrowserState = null;
  const nodes = [];
  const list = listPageElements(150, nodes);
  const item = list.items[nodes.indexOf(el)];
  const previous = state.items[index];
  if (!item || item.disabled || previous.disabled ||
      ["name","kind","checked","expanded","selected","pressed"].some(key=>item[key]!==previous[key]))
    return failed("Control changed. Inspect again.",el);
  const r = el.getBoundingClientRect();
  const hit = el.getRootNode().elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  if (!hit || !el.contains(hit)) return failed("Control obscured",el);
  if (op === "click" && el.matches("button,[role=button],[role=tab],[role=option],[role^=menuitem],[role=radio],[role=switch]")) {
    mark(el,'#ffca28');
    el.click();
    return {dispatched:true};
  }
  if (op === "fill" && typeof text === "string" && text.trim() && text.length <= 2000) {
    if (el.isContentEditable) {
      // A page may redirect focus or replace the editor synchronously.
      const focused = () => el.isConnected && el.isContentEditable &&
        location.href===approvedUrl && el.getRootNode().activeElement===el;
      if (!focused()) el.focus({preventScroll:true});
      const selection = getSelection();
      if (!focused() || !selection) return failed('Editor lost focus. Inspect again.',el);
      selection.selectAllChildren(el);
      if (!focused() || !el.contains(selection.anchorNode) || !el.contains(selection.focusNode))
        return failed('Editor selection changed. Inspect again.',el);
      const dispatched=document.execCommand("insertText",false,text);
      mark(el,dispatched?'#4285ff':'#ff5252');
      return {dispatched};
    }
    if (el.matches("textarea,input[type=text],input:not([type])") && !el.readOnly) {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto,"value").set.call(el,text);
      el.dispatchEvent(new Event("input",{bubbles:true}));
      const dispatched=el.value === text;
      mark(el,dispatched?'#4285ff':'#ff5252');
      return {dispatched};
    }
  }
  return failed("Unsupported control",el);
}
