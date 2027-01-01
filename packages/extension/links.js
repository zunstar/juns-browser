// Links and forms whose address is a script, as in javascript:goPage(2). Chrome runs such a script for the
// page alone, not for an extension, so the page's own world goes there. page/clicks.js says where a press led.
import {Loading,PROMPT,addressOf,checked,sleep} from './access.js';

const LOST='The page moved on before the script behind this link could run.';
const FORBIDDEN='The page does not allow the script behind this link, so it did not run.';
// Chrome runs the script a moment later, and reports one that the page forbids after that.
const SOON=40;

function go(address,way,here,latest) {
  if(location.href!==here || Date.now()>=latest) return false;
  way.reduce((view,at)=>view[at],window).location.href=address;
  return true;
}
const isForbidden=()=>globalThis.junsForbidden===true;

export async function runScripts(api,id,scope,{scripts,...done}) {
  if(!scripts) return done;
  const target={tabId:id};
  for(const {address,way} of scripts) {
    const {grant}=await checked(api,id,scope).catch(error=>{ if(!(error instanceof Loading)) throw error; return {}; });
    const [went]=!grant ? [] : await api.scripting.executeScript({target,world:'MAIN',injectImmediately:true,func:go,args:[address,way,addressOf(grant.url),Date.now()+PROMPT]}).catch(()=>[]);
    if(!went?.result) return {error:LOST};
  }
  await sleep(SOON);
  // Whoever is on another page by now has seen the script run.
  const [seen]=await api.scripting.executeScript({target,injectImmediately:true,func:isForbidden}).catch(()=>[]);
  return seen?.result ? {error:FORBIDDEN} : done;
}
