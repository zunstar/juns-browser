// Finds a control, waits until it is ready, then acts once.
import {LOADING,Loading,checked,grants,isLocal,sleep} from './access.js';
import {inPage,notReady,recall} from './inpage.js';
import {runScripts} from './links.js';
import {addresses} from './looks.js';
import {acting} from './popups.js';
import {settings} from './settings.js';
import {MAYBE,OPEN,POLL,STEADY,delay,explain,hold,patience,rest} from './waiting.js';

const OPENING=new Set(['click','double_click','press']);
export const ON_PAGE=new Set(['click','double_click','right_click','hover','fill','type','select','check','uncheck','press','scroll']);
const TICKS=new Set(['check','uncheck']);
const UNKNOWN='Outcome unknown. Inspect before any further action. Never repeat a submission.';

// A search field may change the address with every character.
async function type(api,id,req,until,gap) {
  const chars=Array.from(req.value), before=req.typed||0;
  let typed=before;
  try {
    while(typed<chars.length) {
      // Whatever slows the page down, every request gets a little further.
      if(typed>before && Date.now()>=until) return {typed};
      const {grant}=await checked(api,id,'browser',until);
      const to=gap ? typed+1 : chars.length;
      const {typed:more,...done}=await inPage(api,id,grant,'strike',{chars:chars.slice(typed,to),local:isLocal(grant.url),...(to===chars.length && {whole:req.value})});
      if(done.retry) continue;
      if(!done.dispatched) return {dispatched:false,error:done.error || UNKNOWN};
      typed+=more;
      await hold(gap,id,grant);
      if(typed>=chars.length) return done;
    }
  } catch(error) {
    if(!(error instanceof Loading)) throw error;
    return {typed};
  }
  return {dispatched:true};
}

const UNCHANGED='The box was pressed once, but it did not change.';
// The page loaded again after the press. The box that is there now tells what came of it.
async function askNewPage(api,id,req,until) {
  const {grant}=await checked(api,id,'browser',until), loading=()=>({retry:LOADING});
  return Promise.race([inPage(api,id,grant,'unsettled',req,{local:isLocal(grant.url)}).catch(loading),sleep(Math.max(0,until-Date.now())).then(loading)]);
}
// Watches the box that was pressed instead of pressing it again, and waits until a key is let go. A
// client that wants to wait longer asks again, as after a move.
async function settle(api,id,req,until,{unsettled,held,...done}) {
  const end=Math.max(until,Date.now()+1000), isGone=patience();
  let seen={}, isNew=false;
  while(unsettled || held) {
    if(Date.now()>=end) {
      if(unsettled && !seen.gone) return {waiting:seen.retry || UNCHANGED,sent:true};
      break;
    }
    await sleep(held ? STEADY : POLL);
    const {url}=grants.get(id) || {};
    seen=url && await recall(api,id,'unsettled',req,{local:isLocal(url)});
    if(!grants.has(id)) return done;
    if(!seen && TICKS.has(req.do)) {
      isNew=true;
      seen=await askNewPage(api,id,req,end);
    }
    seen ||= {};
    // Some pages draw a box only a moment after they have loaded.
    ({held,unsettled=Boolean(seen.retry || (isNew && seen.gone && !isGone(true)))}=seen);
  }
  return seen.gone ? {...done,gone:true} : done;
}

// What came of a press whose answer a dialog held back. The page still knows, unless it has moved on.
async function outcome(api,id,until) {
  for(;;await sleep(POLL)) {
    const done=await recall(api,id,'outcome') || {};
    if(!done.begun) return done;
    if(Date.now()>=until) return {waiting:OPEN+MAYBE,asks:true};
  }
}

export async function touch(api,id,req,until,highlight,turn) {
  const wait=Math.max(delay(req),STEADY), enter=()=>type(api,id,req,until,Math.max(settings.typing,req.typing||0));
  // The cursor is in the field already, and by now the field may look different.
  if(req.do==='type' && req.typed) return enter();
  if(req.sent===true) {
    const done=req.asks===true ? await outcome(api,id,until) : {};
    if(done.error || done.waiting) return done;
    // Otherwise the dialog came before the press, which is still to be made.
    if(!done.idle && !done.retry) return settle(api,id,req,until,await runScripts(api,id,'browser',{dispatched:true,...done,unsettled:true}));
  }
  for(const isOver=patience();;) {
    const {grant}=await checked(api,id,'browser',until);
    // The outline stays until the action, so the user sees what is about to happen and can pause.
    const page={local:isLocal(grant.url),outline:highlight ? Math.max(650,wait+350) : 0};
    const begun=Date.now();
    let done=await inPage(api,id,grant,'aim',req,page).catch(notReady);
    const took=Date.now()-begun;
    if(done.error || done.met) return done;
    if(done.at && await hold(wait,id,grant)) {
      const {at,link}=done, perform=async()=>{
        if(!await hold(0,id,grant)) return {retry:'The page changed.'};
        Object.assign(turn,{sent:true,link});
        return inPage(api,id,grant,'perform',req,{...page,at}).catch(()=>({error:UNKNOWN}));
      };
      done=await (OPENING.has(req.do) ? acting(id,{url:grant.url,link,run:req.run},perform) : perform());
      if(done.error || done.met || turn.over) return done;
      if(!done.retry) {
        const {already=[],...result}=done;
        already.push(...addresses(req.before,grant.url));
        if(already.length) result.already=already;
        return req.do==='type' ? {...result,...await enter()} : settle(api,id,req,until,await runScripts(api,id,'browser',result));
      }
      turn.sent=false;
    }
    const {retry='The page changed.',brief,absent}=done;
    if(isOver(brief)) return {error:await explain(api,id,req,retry)};
    if(Date.now()>=until) return {waiting:retry,...(absent && {absent})};
    await rest(took);
  }
}
