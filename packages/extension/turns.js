// Gives a tab to one request or run at a time.
import {BROKEN,Refused,UNAPPROVED,grants,interrupted,isKept,keep,release,stopRun,whyNot} from './access.js';
import {letGo,windDown} from './watch.js';

// Reject overlapping work instead of replaying it after a pause or a navigation.
export const busy=new Set();
const CHANGED='The page changed. Inspect again.';
export const TAKEN='Tab busy. No action was sent. Inspect again when idle.';
export const isTaken=(id,run)=>busy.has(id) || (grants.has(id) && isKept(id,run));
export async function reserve(api,ids,{run,going,do:step},onTargets,work) {
  const others=ids.filter(id=>!grants.has(id));
  if(others.length) {
    const reason=await whyNot(api,others[0],going===true);
    if(reason===UNAPPROVED) throw new Refused(reason);
    return {error:reason,ended:true};
  }
  onTargets(ids);
  if(ids.some(id=>isTaken(id,run))) {
    if(step==='finish') for(const id of ids) stopRun(id,run);
    return {error:TAKEN};
  }
  if(going===true && step!=='finish' && ids.some(id=>grants.get(id).holder?.run!==run)) return {error:BROKEN,ended:true};
  let reply;
  for(const id of ids) { busy.add(id); keep(id,run); }
  try { return reply=await work(); }
  finally {
    const goesOn=reply && !reply.ended && !reply.left && step!=='finish';
    for(const id of ids) {
      busy.delete(id);
      if(goesOn && run && grants.get(id)?.holder) keep(id,run);
      else release(id);
    }
    // Where a run cannot go on, the user answers the dialogs again.
    if(!goesOn) letGo(api,ids);
    windDown(api);
  }
}
// What happened when the approval is no longer the one that a request began with.
export const changed=id=>interrupted(id) || (grants.has(id) ? CHANGED : UNAPPROVED);
