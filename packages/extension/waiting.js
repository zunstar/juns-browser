// How a request waits, and what it says when it waited in vain. The waiting lives here because Chrome slows timers
// in background pages to one per second.
import {PAUSED,Refused,control,grants,isLocal,pathOf,sleep} from './access.js';
import {settings} from './settings.js';

const BRIEF=1500;
export const POLL=100;
export const STEADY=40;
export const OPEN='A dialog is probably open in the page, and only the user can close it.';
export const MAYBE=' The last action may have taken effect, so inspect before repeating it.';
const BEHIND=' The tab is behind another one. Set show if this needs drawing or an animation, because Chrome stops both there.';
// Often the page is simply another one by now. Clients see addresses only on development pages.
export async function explain(api,id,{url:wanted},reason) {
  const tab=await api.tabs.get(id).catch(()=>null), url=grants.get(id)?.url;
  const where=(url && isLocal(url) && wanted===undefined ? ' The page is at '+pathOf(url)+'.' : '')+(tab?.active===false ? BEHIND : '');
  return where ? reason.replace(/[^.]$/,'$&.')+where : reason;
}

export const delay=req=>Math.max(settings.pace,req.pace||0);

// False when the approval changed meanwhile. A pause by the user stops the request itself.
export async function hold(ms,id,grant) {
  for(const end=Date.now()+ms;Date.now()<end;) {
    if(control.paused) throw new Refused(PAUSED);
    if(grants.get(id)!==grant) return false;
    await sleep(Math.min(POLL,end-Date.now()));
  }
  if(control.paused) throw new Refused(PAUSED);
  return grants.get(id)===grant;
}

// Checking a heavy page must leave the page at least as much time as it takes.
export const rest=took=>sleep(Math.max(POLL,took));
// Some reasons pass when the page is just changing, like a second match that is still fading out. If
// not, more waiting does not help.
export function patience() {
  let since;
  return brief=>{
    since=brief ? since ?? Date.now() : undefined;
    return brief===true && Date.now()-since>=BRIEF;
  };
}
