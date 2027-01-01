// Takes a request apart, checks it and passes it on.
import {PROMPT,Refused,addressOf,checked,grants,isLocal,onlyIn} from './access.js';
import {VERBS,act} from './act.js';
import {answered} from './answers.js';
import {capture} from './capture.js';
import {FILES} from './inpage.js';
import {runScripts} from './links.js';
import {look} from './looks.js';
import {operate,point} from './operate.js';
import {settings} from './settings.js';
import {PATIENCE,arrange,close,directory,open} from './tabs.js';
import {changed,reserve} from './turns.js';
import {hold} from './waiting.js';
import {letGo} from './watch.js';

const LONGEST={timeout:60000,pace:5000,typing:300,typed:2000};
const inRange=(value,most)=>value===undefined || (Number.isInteger(value) && value>=0 && value<=most);
const isText=value=>value===undefined || typeof value==='string';
const TEXTS=['name','text','css','kind','value','url','gone','state'];

export async function dispatch(req,api,highlight=false,onTargets=()=>{}) {
  const {op,scope}=req;
  if(req.protocol!==1 || !['browser','flow','music'].includes(scope)) throw new Refused('Unsupported client.');
  if(scope==='browser') {
    if(op==='tabs') return directory(api);
    if(op==='group') return arrange(api,req,onTargets);
    if(op==='close') return close(api,req,onTargets);
    if(op==='open' && req.tab==null) return open(api,req,undefined,onTargets);
  }
  let id=req.tab;
  if (id==null && scope!=='browser') {
    const matches=[...grants].filter(([,g])=>g.scope===scope);
    if(matches.length!==1) throw new Refused('Approve exactly one '+scope+' tab using JUNS Browser.');
    id=matches[0][0];
  }
  return reserve(api,[id],req,onTargets,()=>answered(api,id,req,async(api,turn)=>{
    const until=Date.now()+PATIENCE;
    if(scope==='browser' && op==='act') {
      if(!VERBS.has(req.do) || !Object.entries(LONGEST).every(([name,most])=>inRange(req[name],most)) ||
         !TEXTS.every(name=>isText(req[name])) || !(req.key===undefined || (isText(req.key) && /^\S+$/.test(req.key)))) throw new Refused('Unknown operation.');
      return act(api,id,req,highlight,turn);
    }
    if(scope==='browser' && op==='capture') return capture(api,id,req,until);
    if(scope==='browser' && op==='read') {
      const {dispatched,waiting,...seen}=await look(api,id,{...req,do:'read'},until);
      return waiting ? {error:waiting} : seen;
    }
    const {grant}=await checked(api,id,scope,until);
    if(grants.get(id)!==grant) throw new Refused(changed(id));
    if(req.expectedSite!==undefined && new URL(grant.url).origin!==req.expectedSite)
      throw new Refused('Approved site changed.');
    if (scope==='browser' && op==='open') return open(api,req,id,onTargets);
    if(!['inspect','click','fill','scroll'].includes(op)) throw new Refused('Unknown operation.');
    const target={tabId:id};
    if(op==='inspect') await api.scripting.executeScript({target,files:FILES});
    else {
      await letGo(api,[id]);
      if(settings.pace) {
        if(highlight && op!=='scroll') await api.scripting.executeScript({target,func:point,args:[req.snapshot ?? '',req.index ?? -1,op==='fill'?'#4285ff':'#ffca28',settings.pace+350]});
        if(!await hold(settings.pace,id,grant)) throw new Refused(changed(id));
      }
    }
    if(grants.get(id)!==grant) throw new Refused(changed(id));
    turn.sent=op!=='inspect';
    const [result]=await api.scripting.executeScript({target,func:operate,args:[req,addressOf(grant.url),grant.epoch,highlight,isLocal(grant.url),Date.now()+PROMPT,onlyIn(grant)]});
    if(grants.get(id)!==grant || !result?.result) throw new Refused('The page changed.');
    return runScripts(api,id,scope,result.result);
  }));
}
