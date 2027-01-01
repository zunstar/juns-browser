// Waits until a page shows what was asked for, and sends nothing.
import './private.js';
import {checked,isLocal,pathOf} from './access.js';
import {inPage,notReady} from './inpage.js';
import {says} from './said.js';
import {explain,patience,rest} from './waiting.js';
import {saidIn} from './watch.js';

export const SHOWS=new Map([['read','read'],['inspect','controls']]);
const readable=url=>{ try { return decodeURIComponent(url).normalize('NFC'); } catch { return url; } };
const elsewhere=url=>isLocal(url) ? 'The address is '+new URL(url).origin+pathOf(url)+'.' : 'The address has no such part. Give whole parts, such as /orders or page=2.';

// Clients see no internet addresses. They may confirm whole parts, because a search for any piece
// would spell the address out letter by letter.
const EDGE=/[/?&=#]/;
function hasPart(address,part) {
  for(let from=address.indexOf(part);from>=0;from=address.indexOf(part,from+1)) {
    const to=from+part.length;
    if((!from || EDGE.test(address[from-1]+address[from])) && (to===address.length || EDGE.test(address[to-1]+address[to]))) return true;
  }
  return false;
}
function leadsTo(url,wanted) {
  const address=readable(url), part=readable(wanted);
  return isLocal(url) ? address.includes(part) && showsText(address,part) : hasPart(address,part);
}

// Which of the checks to come ask for an address that is there already. The page looks at the others.
export const addresses=(checks,url)=>(checks || []).flatMap((one,n)=>one.url!==undefined && leadsTo(url,one.url) ? [n] : []);

// Sends nothing, so it goes on until the page shows what was asked for.
export async function look(api,id,req,until) {
  if(req.said && says(req.said,req.text)) return {dispatched:true,said:true};
  let shown=false;
  for(const isOver=patience();;) {
    const {grant}=await checked(api,id,'browser',until);
    const begun=Date.now(), page={local:isLocal(grant.url)};
    const {ok,retry,brief,...seen}=SHOWS.has(req.do) ? await inPage(api,id,grant,SHOWS.get(req.do),{find:req.text,...req},page).catch(notReady)
      : req.url===undefined ? await inPage(api,id,grant,'check',req,page).catch(notReady)
      : {ok:leadsTo(grant.url,req.url),retry:elsewhere(grant.url)};
    if(seen.error) return seen;
    shown ||= seen.shown;
    if(ok || !retry) return {dispatched:true,...seen,...(shown && {shown})};
    if(req.said && says(saidIn(id).lately(),req.text)) return {dispatched:true,said:true};
    if(isOver(brief)) return {error:await explain(api,id,req,retry)};
    if(Date.now()>=until) return {waiting:retry,...(shown && {shown})};
    await rest(Date.now()-begun);
  }
}
