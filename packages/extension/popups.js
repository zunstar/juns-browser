// Tabs that JUNS opened, directly or through an action on a page. Chrome names the tab in front
// as the opener even when the action ran in a tab behind it, so the link or the referrer decides.
import {approve,classify,grants,isAllowed,sleep} from './access.js';

// A window opens at once, but its page may take a while.
const OPENS=1000;
const LASTS=10000;
const POLL=40;
const fresh=new Map(), actions=new Map();
export const opened=new Set();

// Links are what opens tabs, so they are pressed one after the other, in whatever tab they are.
let line=Promise.resolve();
export async function acting(id,{url,link,run},press) {
  const before=line;
  let done=()=>{};
  if(link) {
    line=new Promise(resolve=>{ done=resolve; });
    await Promise.race([before,sleep(OPENS)]);
  }
  const last=actions.get(id), {tabs,unsure}=last && last.run===run ? last : {tabs:[],unsure:[]};
  const action={id,url,link,run,tabs,unsure,time:Date.now()};
  actions.set(id,action);
  try { return await press(); }
  finally {
    action.over=true;
    done();
  }
}

// A tab that comes up while a single action goes on belongs to it. Chrome opens it before the press returns.
// Any other one may also be the user's.
export function created(id) {
  const time=Date.now(), near=[...actions.values()].filter(one=>time<one.time+OPENS), during=near.filter(one=>!one.over);
  fresh.set(id,{time,near,by:during.length===1 ? during[0] : undefined,told:new Set()});
}
export function removed(id) {
  for(const known of [fresh,actions,opened]) known.delete(id);
}

function cameFrom(action,url,referrer) {
  const from=new URL(action.url);
  return action.link===url || referrer===(from.origin===new URL(url).origin ? action.url.replace(/#.*/,'') : from.origin+'/');
}

// An allowed site may send its tab through a login page elsewhere and back.
export async function adopt(api,id,url) {
  if(!url || !classify(url) || !isAllowed(url)) return false;
  if(!opened.has(id)) {
    const {time,near,by}=fresh.get(id) || {};
    if(!(Date.now()-time<LASTS)) return false;
    const [page]=await api.scripting.executeScript({target:{tabId:id},injectImmediately:true,func:()=>document.referrer}).catch(()=>[]);
    const sources=near.filter(action=>grants.has(action.id) && cameFrom(action,url,page?.result));
    if(!sources.length || !fresh.delete(id)) return false;
    opened.add(id);
    const source=sources.includes(by) ? by : sources.length===1 && sources[0];
    if(source) source.tabs.push(id);
    else for(const action of sources) action.unsure.push(id);
  }
  approve(id,url);
  return true;
}

// Tabs that followed the latest action of this run. One that is still not approved after a second is
// mentioned once, because the user may want to approve it.
export async function newTabs(id,run) {
  const action=actions.get(id);
  if(!action || action.run!==run) return {};
  const strangers=()=>[...fresh].filter(([tab,{near,by,told}])=>(by ? by===action : near.includes(action)) && !told.has(action) && !opened.has(tab));
  while(!action.tabs.length && strangers().length && Date.now()<action.time+OPENS) await sleep(POLL);
  const rest=action.tabs.length ? [] : strangers();
  for(const [,{told}] of rest) told.add(action);
  const mine=[...action.tabs.splice(0).map(tab=>({tab,approved:true})),...rest.filter(([,{by}])=>by).map(([tab])=>({tab,approved:false}))];
  const unsure=[...action.unsure.splice(0),...rest.filter(([,{by}])=>!by).map(([tab])=>tab)];
  return {...(mine.length && {opened:mine}),...(unsure.length && {unsure})};
}
