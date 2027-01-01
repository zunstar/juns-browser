// Takes a tab to another address, and tells when it is there.
import {LOADING,PROMPT,UNAPPROVED,checked,classify,departed,follow,grants,interrupted,sleep} from './access.js';
import {FAILED,isBroken} from './inpage.js';
import {STEADY,delay,hold} from './waiting.js';
import {saidIn} from './watch.js';

const BEGINS=1000;
export const MOVES=new Set(['goto','back','forward','reload']);

const KEEP_OFF='The user must first turn on "Keep approval within the site" or choose "Always allow" for this site in the side panel.';
const ELSEWHERE='That address is on another site. Open it with browser_new_tab and ask the user to click the JUNS Browser icon there.';

// A navigation starts a moment after the action that causes it, and later on a busy computer. leaves: the action
// was one that leads to another page, unless the server answers with a file or a script takes over.
export async function arrive(api,id,from,until,{load=false,leaves=false}={}) {
  const grant=grants.get(id), latest=Date.now()+BEGINS;
  for(await sleep(STEADY);;await sleep(STEADY)) {
    // The next request is refused, so nothing more happens and the tab is free.
    if(interrupted(id)) return {loading:true};
    const tab=await api.tabs.get(id).catch(()=>null);
    await grants.get(id)?.doubt;
    if(!tab) return {left:'The tab was closed.'};
    if(!grants.has(id)) return {left:tab.url===from ? UNAPPROVED : departed(tab)};
    leaves&&=grants.get(id)===grant && tab.status!=='loading' && Date.now()<latest;
    if(!tab.pendingUrl && !leaves && !(load && tab.status==='loading')) return {};
    if(!leaves && Date.now()>=until) return {loading:true};
  }
}

// Chrome's own back button skips pages that saw no real click, so the page goes back itself.
function travel(direction,latest) {
  if(Date.now()>=latest) return null;
  const possible=direction==='back' ? navigation.canGoBack : navigation.canGoForward;
  if(possible) history[direction]();
  return possible;
}

async function depart(api,id,req,until,turn) {
  let grant;
  // A page that changes its own address during the delay starts the delay again.
  do {
    if(grant && Date.now()>=until) return {waiting:'The page changed.'};
    ({grant}=await checked(api,id,'browser',until));
    const url=req.do!=='goto' ? grant.url : classify(req.url) && new URL(req.url).href;
    if(!url) return {error:'Use an HTTPS address or a local development address.'};
    if(!follow(id,url)) return {error:new URL(url).origin===new URL(grant.url).origin ? KEEP_OFF : ELSEWHERE};
  } while(!await hold(delay(req),id,grant));
  const said=saidIn(id), before=said.here();
  turn.sent=true;
  if(req.do==='goto') await api.tabs.update(id,{url:new URL(req.url).href});
  else if(req.do==='reload') await api.tabs.reload(id);
  else {
    const [went]=await api.scripting.executeScript({target:{tabId:id},injectImmediately:true,args:[req.do,Date.now()+PROMPT],func:travel});
    if(went?.result==null) {
      turn.sent=false;
      return {waiting:LOADING};
    }
    if(!went.result) return {error:'This site has no page in that direction.'};
  }
  said.drawLine(before);
  await hold(1000,id,grant);
  return {};
}

// A client that heard that the move was sent only goes on waiting for the page.
export async function move(api,id,req,until,turn) {
  const from=grants.get(id)?.url;
  const refusal=req.sent===true ? {} : await depart(api,id,req,until,turn);
  if(refusal.error || refusal.waiting) return refusal;
  const {left,loading}=await arrive(api,id,from,until,{load:true});
  // Whatever the user approves next in this tab is not part of the run.
  if(left) return {error:left,ended:true};
  await checked(api,id,'browser',until);
  const looked=api.scripting.executeScript({target:{tabId:id},injectImmediately:true,func:()=>{}}).then(()=>false,isBroken);
  // A dialog on the new page holds the script back.
  if(await Promise.race([looked,sleep(1000)])) return {error:FAILED};
  return {dispatched:true,...(loading && {loading})};
}
