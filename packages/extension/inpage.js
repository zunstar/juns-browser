// Has the tools of the extension do something in a page, and only in the document that is approved. They run in
// Chrome's isolated world, apart from the page's own scripts, and later files build on those before them.
import {PROMPT,Refused,addressOf,grants,onlyIn} from './access.js';
import {saidIn} from './watch.js';

export const FILES=['private.js',
  'page/elements.js','page/tree.js','page/fields.js','page/cursor.js','page/panes.js','page/layers.js','page/lists.js','page/clicks.js',
  'page/pointer.js','page/signs.js','page/typing.js','page/stops.js','page/keys.js','page/filling.js',
  'page/risk.js','page/reading.js','page/notices.js','page/selectors.js','page/reach.js','page/guards.js','page/finding.js','page/steps.js'];

export async function inPage(api,id,grant,name,...args) {
  const target={tabId:id};
  await api.scripting.executeScript({target,files:FILES});
  await grant.doubt;
  if(grants.get(id)!==grant) return {retry:'The page changed.'};
  const answer=await noticing(id,()=>api.scripting.executeScript({target,args:[name,args,addressOf(grant.url),Date.now()+PROMPT,onlyIn(grant)],func:async(name,args,url,latest,born)=>{
    if(location.href!==url || Date.now()>=latest || (born!=null && performance.timeOrigin!==born)) return {retry:'The page changed.'};
    const {began}=args[0];
    if(began) pageTools.attend(began);
    return {messages:pageTools.notices(),...await pageTools[name](...args)};
  }}),name==='perform');
  if(!answer) throw new Refused('The page changed.');
  return answer;
}
// Every answer of a page brings the notices that stood there before the script did anything. What was said
// until an action went out says nothing about that action.
async function noticing(id,ask,isAction=false) {
  const said=saidIn(id), at=said.here(), [done]=await ask();
  if(!done?.result) return null;
  const {messages=[],...answer}=done.result, before=said.notice(at,messages);
  if(isAction && !answer.retry && !answer.met) said.drawLine(before);
  return answer;
}
// Asks the tools that an earlier step left in the page. A page that came meanwhile has none, and nobody
// waits until it is complete.
export async function recall(api,id,name,...args) {
  if(!grants.has(id)) return null;
  return noticing(id,()=>api.scripting.executeScript({target:{tabId:id},injectImmediately:true,args:[name,args],
    func:(name,args)=>globalThis.pageTools && {messages:pageTools.notices(),...pageTools[name](...args)}}).catch(()=>[]));
}
// Chrome shows a page of its own when a server delivers none, and lets no script in there.
export const FAILED='The page failed to load.';
export const isBroken=error=>/error page/i.test(error?.message);
export const notReady=error=>({retry:isBroken(error) ? FAILED : 'The page is not ready.'});
