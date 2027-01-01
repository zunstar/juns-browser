// Which tabs a run listens to right now, and whether it answers their dialogs. The parts inside the page are
// dialogs.js and relay.js.
import './dialogs.js';
import {PROMPT,isAllowed,quietly,siteOf} from './access.js';
import {conversation} from './said.js';

const LASTS=15000;
const watched=new Map(), prepared=new Set();
let quiet;

const everywhere=(api,id,world,script)=>quietly(api,{target:{tabId:id,allFrames:true},world,injectImmediately:true,...script});
// The relay first, so that nothing is said before it listens.
async function watch(api,id,options) {
  await everywhere(api,id,'ISOLATED',{files:['relay.js']});
  return everywhere(api,id,'MAIN',{func:watchPage,args:[options,Date.now()+PROMPT]});
}

// Chrome then runs both parts in new pages of the site from the start. They do nothing in a tab
// without a run. Chrome refuses this for a tab that is approved with the icon alone. The first page
// of another site knows of no run either, because every site stores its own things.
export async function prepare(api,url) {
  if(!isAllowed(url)) return;
  clearTimeout(quiet);
  const site=siteOf(url);
  if(prepared.has(site)) return;
  prepared.add(site);
  await api.scripting.registerContentScripts([['relay.js','ISOLATED'],['dialogs.js','MAIN']].map(([file,world])=>
    ({id:file+' '+site,js:[file],matches:[site+'/*'],runAt:'document_start',world,allFrames:true,persistAcrossSessions:false}))).catch(()=>{});
}
export async function unprepare(api) {
  prepared.clear();
  await api.scripting.unregisterContentScripts();
}
const isOn=one=>Boolean(one) && !one.over && one.until>Date.now();
// Called when a request is over, because the way to Chrome that a request has closes with it.
export function windDown(api) {
  for(const [id,one] of watched) if(one.until<=Date.now()) watched.delete(id);
  clearTimeout(quiet);
  if(prepared.size) quiet=setTimeout(()=>unprepare(api).catch(()=>{}),LASTS);
}

// False if the page was too busy to hear of it. Its next dialog would then wait for a person.
export async function listen(api,id,run,options) {
  const before=watched.get(id), goesOn=before?.run===run;
  // Nothing that an earlier run left behind may answer for this one.
  if(before && !(goesOn && (options || !before.options))) await letGo(api,[id]);
  const said=goesOn && isOn(before) ? before.said : conversation();
  watched.set(id,{run,options,said,until:Date.now()+LASTS});
  if(!options) return true;
  const frames=await watch(api,id,options).catch(()=>{});
  return frames?.find(one=>!one.frameId)?.result!==false;
}
export function moved(api,id) {
  const one=watched.get(id);
  if(isOn(one) && one.options) watch(api,id,one.options).catch(()=>{});
}

// Kept here from the moment it is said, because many pages say something and move on, or lose their approval.
export function hear(id,said) {
  const one=watched.get(id);
  if(one?.until>Date.now() && !one.deaf) one.said.hear(said);
}
export const saidIn=id=>watched.get(id)?.said ?? conversation();
// Only for the run during which it was said. A single request has no steps before it.
export function drain(id,run) {
  const one=watched.get(id);
  if(!one || one.run!==run || one.until<=Date.now()) return {};
  const {earlier,...said}=one.said.take();
  return {...(run && earlier && {earlier}),...said};
}

function giveBack() {
  if(window.junsWatch) window.junsWatch.stop();
  else sessionStorage.removeItem('junsWatch');
}
function stopListening() {
  removeEventListener('junsSaid',globalThis.junsEar);
  globalThis.junsNotices?.watcher.disconnect();
  globalThis.junsNotices=null;
}

// A user who takes over answers the dialogs of the page from then on, and nothing listens any more. A window
// that the page answers before it hears of this still belongs to the run.
export async function letGo(api,ids=[...watched.keys()]) {
  await Promise.all(ids.map(id=>[id,watched.get(id)]).filter(([,one])=>isOn(one)).map(async([id,one])=>{
    one.over=true;
    const scripts=[one.options && everywhere(api,id,'MAIN',{func:giveBack}),everywhere(api,id,'ISOLATED',{func:stopListening})];
    await Promise.allSettled(scripts);
    one.deaf=true;
  }));
}
