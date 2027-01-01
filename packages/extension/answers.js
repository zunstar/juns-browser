// Answers in time, whatever a page does, and lets nothing out to it afterwards.
import {LOADING,Loading,Refused,UNAPPROVED,checked,grants,interrupted} from './access.js';
import {MAYBE} from './waiting.js';

// The native host gives up after 15 seconds without a word.
const LIMIT=14000;
const KNOCK=1000, GLANCE=300;
const LOADS='The page is still loading. Give it more time.';
const SILENT='The page does not answer. It is probably showing a dialog, and only the user can close it.';
const LEAVING=' Chrome may be asking "Leave site?". That window always stays with the user.';
const EARLY=' Dialogs that a page opens while it loads can be answered only on sites that the user always allows in the side panel, and not on the first page after a move to another site.';
const STILL='Nothing was sent. The page still does not answer, probably because of a dialog, and only the user can close it.';

function within(ms,run,otherwise) {
  let timer;
  const late=new Promise(resolve=>{ timer=setTimeout(()=>resolve(otherwise()),ms); });
  return Promise.race([run(),late]).finally(()=>clearTimeout(timer));
}

// Everything a request does to Chrome goes through here, so nothing goes out once its time is over or the user
// stepped in. That is thrown at once, past everything that only expects Chrome to fail. After a move that ended
// the approval a request may only look where the tab went.
const gated=(api,id,turn)=>new Proxy({},{get:(_,area)=>new Proxy({},{get:(_,name)=>(...args)=>{
  const reason=turn.over ? SILENT : interrupted(id);
  if(reason) throw new Refused(reason);
  return grants.has(id) || name==='get' ? api[area][name](...args) : Promise.reject(new Refused(UNAPPROVED));
}})});

// Chrome holds most scripts back until a document is complete, but not one that asks to run at once. An open
// alert or confirm holds back every script.
const isAwake=(api,id,ms,injectImmediately=true)=>within(ms,
  ()=>api.scripting.executeScript({target:{tabId:id},injectImmediately,func:()=>{}}).then(()=>true,()=>true),()=>false);

// Why nothing comes back from a page. While Chrome asks before it leaves one, the new address is only pending. After
// a press on a link it does not even tell that.
async function silence(api,id,dialogs,link) {
  const {status,pendingUrl}=await api.tabs.get(id).catch(()=>({})), isLoading=status==='loading';
  if(isLoading && await isAwake(api,id,GLANCE)) return {loading:LOADS};
  const hint=pendingUrl || (link && !isLoading) ? LEAVING : isLoading && dialogs ? EARLY : '';
  return {loading:isLoading && LOADING+hint,blocked:SILENT+hint};
}

export async function answered(api,id,req,run) {
  const end=Date.now()+LIMIT, bare=req.scope!=='browser' || req.expectedSite!==undefined;
  if(grants.get(id).silent) {
    const {grant}=await checked(api,id,req.scope);
    if(!await isAwake(api,id,KNOCK,!bare)) return {error:STILL,ended:true};
    if(grants.get(id)===grant) grants.set(id,{...grant,silent:false});
  }
  const turn={over:false,sent:false};
  const why=()=>silence(api,id,req.dialogs,turn.link), waits=async()=>(await why()).loading || LOADS;
  async function reply() {
    try {
      const chrome=gated(api,id,turn);
      // A page that sleeps does nothing until somebody asks for it.
      if((await chrome.tabs.get(id)).discarded) await chrome.tabs.reload(id);
      const said=await run(chrome,turn);
      return said.waiting===LOADING ? {...said,waiting:await waits()} : said;
    } catch(error) {
      if(bare || !(error instanceof Loading)) throw error;
      return {error:await waits(),ended:true};
    }
  }
  return within(end-Date.now(),reply,async()=>{
    turn.over=true;
    const {loading,blocked}=bare ? {blocked:SILENT} : await why(), grant=grants.get(id);
    if(loading && !turn.sent) return req.do ? {waiting:loading} : {error:loading,ended:true};
    if(blocked && grant) grants.set(id,{...grant,epoch:crypto.randomUUID(),silent:true});
    return {error:(blocked || loading)+MAYBE,ended:true};
  });
}
