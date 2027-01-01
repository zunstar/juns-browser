// One step of a run.
import {LOADING,Loading,bringForward,checked,grants,sleep} from './access.js';
import {notReady,recall} from './inpage.js';
import {SHOWS,look} from './looks.js';
import {MOVES,arrive,move} from './moves.js';
import {newTabs} from './popups.js';
import {ON_PAGE,touch} from './presses.js';
import {MAYBE,OPEN,POLL,delay,explain} from './waiting.js';
import {letGo,listen,prepare} from './watch.js';

// Together with the delay before the action, which does not count as waiting. A longer wait is
// several requests from the client.
const HOLD=12000;
export const VERBS=new Set([...ON_PAGE,...MOVES,...SHOWS.keys(),'expect','finish']);

// A carriage return would reach the page as the Enter key.
const oneBreak=value=>typeof value==='string' ? value.replace(/\r\n?/g,'\n') : value;

async function take(api,id,req,until,watch,highlight,turn) {
  // Also while the page still loads, because a client asks for this once.
  if(req.show===true) await bringForward(api,id);
  const {grant:before}=await checked(api,id,'browser',until);
  if(req.do==='finish') {
    const last=await recall(api,id,'release');
    await letGo(api,[id]);
    return {dispatched:true,...last};
  }
  if(watch) await prepare(api,before.url);
  // The user may have stopped meanwhile.
  const {grant}=await checked(api,id,'browser',until);
  while(!await listen(api,id,req.run,watch)) {
    if(Date.now()>=until) return {waiting:notReady().retry};
    await sleep(POLL);
  }
  if(MOVES.has(req.do)) return move(api,id,req,until,turn);
  if(!ON_PAGE.has(req.do)) return look(api,id,req,until);
  const {leaves,...reply}=await touch(api,id,req,until,highlight,turn);
  return reply.dispatched ? {...reply,...await arrive(api,id,grant.url,until,{leaves})} : reply;
}

// Where the user answers the dialogs, an open one holds up everything in the page. The request then ends in
// time without ending the run, and nothing more goes out for it. How far typing got nobody would know.
const isPatient=req=>req.asks===true && req.do!=='type';
async function giveWay(api,id,req,until,turn) {
  await sleep(Math.max(0,until+1000-Date.now()));
  if(turn.done) return {};
  const tab=await api.tabs.get(id).catch(()=>null), grant=grants.get(id), sent=turn.sent || req.sent===true;
  turn.over=true;
  if(tab?.status==='loading' && !sent) return {waiting:LOADING};
  if(req.do==='finish' && grant) grants.set(id,{...grant,epoch:crypto.randomUUID(),silent:true});
  return {waiting:OPEN+(sent ? MAYBE : ''),asks:true,...(sent && {sent})};
}

export async function act(api,id,asked,highlight,turn) {
  // The client sends this back with every later request, so that a page can tell whether it came since then.
  const began=asked.run && (asked.began ?? Date.now());
  const req={...asked,began,value:oneBreak(asked.value)};
  const until=Date.now()+Math.min((req.timeout ?? 5000)+delay(req),HOLD-delay(req));
  const watch=(req.dialogs || req.errors) && {answer:req.dialogs,errors:req.errors===true,began,...(typeof req.prompt==='string' && {typed:req.prompt})};
  const work=take(api,id,req,until,watch,highlight,turn).catch(error=>{
    if(!(error instanceof Loading)) throw error;
    return {waiting:error.message,...(turn.sent && {sent:true})};
  }).finally(()=>{ turn.done=true; });
  const reply=await (isPatient(req) ? Promise.race([work,giveWay(api,id,req,until,turn)]) : work);
  if(!turn.over && reply.waiting && reply.waiting!==LOADING) reply.waiting=await explain(api,id,req,reply.waiting);
  return {...reply,...(asked.run && {began}),...(!turn.over && await newTabs(id,req.run))};
}
