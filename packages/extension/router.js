import {operate} from './operate.js';

export const grants = new Map();
export function classify(url) {
  let u;
  try {u=new URL(url);} catch {return null;}
  if (u.protocol!=='https:' || u.username || u.password) return null;
  if (u.origin==='https://labs.google' && /^\/fx\/(?:[\w-]+\/)?tools\/flow(?:\/|$)/.test(u.pathname)) return 'flow';
  if (['https://www.flowmusic.app','https://flowmusic.google'].includes(u.origin)) return 'music';
  return 'web';
}

async function checked(api,id,scope) {
  const grant=grants.get(id);
  if (!grant || (scope!=='browser' && scope!==grant.scope)) throw Error('Approve the requested tab first.');
  const tab=await api.tabs.get(id);
  if (grant!==grants.get(id) || tab.url!==grant.url || tab.pendingUrl)
    throw Error('Tab changed. Reconnect.');
  return {grant,tab};
}

export async function dispatch(req,api,highlight=false) {
  const {op,scope}=req;
  if(req.protocol!==1 || !['browser','flow','music'].includes(scope)) throw Error('Unsupported client.');
  if(scope==='browser' && op==='tabs') {
    const tabs=[];
    for(const [id,g] of grants) {
      tabs.push({tab:id,site:new URL(g.url).origin,scope:g.scope});
    }
    return {tabs};
  }
  if(scope==='browser' && op==='group') {
    const ids=req.tabs;
    if(!Array.isArray(ids) || ids.length<1 || ids.length>20 || typeof req.title!=='string' ||
       !req.title.trim() || req.title.length>60 || new Set(ids).size!==ids.length) throw Error('Invalid group.');
    const targets=await Promise.all(ids.map(id=>checked(api,id,scope)));
    if(targets.some(({tab,grant})=>tab.windowId!==targets[0].tab.windowId ||
      tab.pinned || tab.groupId>=0 || grants.get(tab.id)!==grant)) throw Error('Use approved ungrouped tabs in one window.');
    const group=await api.tabs.group({tabIds:ids});
    if(targets.some(({tab,grant})=>grants.get(tab.id)!==grant)) throw Error('Approval revoked.');
    await api.tabGroups.update(group,{title:req.title});
    return {group};
  }
  let id=req.tab;
  if (id==null && scope!=='browser') {
    const matches=[...grants].filter(([,g])=>g.scope===scope);
    if(matches.length!==1) throw Error('Approve exactly one '+scope+' tab using JUNS Browser.');
    id=matches[0][0];
  }
  const {tab,grant}=await checked(api,id,scope);
  if(grants.get(id)!==grant) throw Error('Approval revoked.');
  if (scope==='browser' && op==='open') {
    if(!classify(req.url)) throw Error('Only HTTPS URLs without credentials are supported.');
    const created=await api.tabs.create({windowId:tab.windowId,url:req.url,active:true});
    return {tab:created.id,approved:false};
  }
  if(!['inspect','click','fill','scroll'].includes(op)) throw Error('Unknown operation.');
  const target={tabId:id};
  if(op==='inspect') await api.scripting.executeScript({target,files:['elements.js']});
  if(grants.get(id)!==grant) throw Error('Approval revoked.');
  const [result]=await api.scripting.executeScript({target,func:operate,args:[req,grant.url,grant.epoch,highlight]});
  if(grants.get(id)!==grant || !result?.result) throw Error('Tab changed. Inspect again.');
  return result.result;
}
