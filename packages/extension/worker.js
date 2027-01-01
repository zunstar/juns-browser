import './private.js';
import {PAUSED,Refused,allowSites,approve,classify,control,follow,grants,isAllowed,isLocal,isPart,isSame,learn,shifted,siteOf,sites,takenBack} from './access.js';
import {VERBS} from './act.js';
import {adopt,created,opened,removed} from './popups.js';
import {dispatch} from './router.js';
import {change,settings} from './settings.js';
import {drain,hear,letGo,moved,unprepare} from './watch.js';

let port, received=false, failure=false, restored=false;
const panels=new Set(), history=[], counts={}, pending=new Set();
const operations=new Set(['inspect','read','capture','fill','click','scroll','tabs','open','close','group',...VERBS]);
const titles={ON:'connectedTitle',ERR:'errorTitle',NO:'unsupportedTitle',II:'pausedTitle'};
function badge(tabId,text) {
  const title=chrome.i18n.getMessage(titles[text] || 'actionTitle');
  chrome.action.setBadgeText({tabId,text}).catch(()=>{});
  chrome.action.setTitle({tabId,title}).catch(()=>{});
}
function publish() {
  const tabs=Array.from(grants,([id,g])=>({id,site:new URL(g.url).origin}));
  const state={tabs,linked:!!port,received:!!port && received,paused:control.paused,failure,counts:{...counts},history:[...history],
    settings:{...settings},sites:sites(),pending:Array.from(pending,({op,tabIds})=>({op,tabIds}))};
  for(const panel of panels) {
    try { panel.postMessage(state); } catch { panels.delete(panel); }
  }
}
function disconnect() {
  const old=port;
  port=undefined;
  control.paused=false;
  control.takeovers++;
  pending.clear();
  old?.disconnect();
}
// An allowed site can be opened again without the icon, so the link stays up for it. The local
// program needs a moment to pass on the answer to the action that ended the last approval.
let closing;
function release() {
  clearTimeout(closing);
  closing=setTimeout(()=>{
    if(!port || grants.size || sites().length || pending.size) return;
    disconnect();
    publish();
  },300);
}
// Chrome shuts the extension out of a page that it put to sleep, unless the user always allows the site. So a
// development page stays awake while it is approved.
const awake=new Set();
const maySleep=(id,autoDiscardable)=>chrome.tabs.update(id,{autoDiscardable}).catch(()=>{});
function revoke(id) {
  if(!grants.delete(id)) return;
  letGo(chrome,[id]);
  if(awake.delete(id)) maySleep(id,true);
  badge(id,'');
  release();
  publish();
}
// A tab the user disconnects is theirs again, so nothing approves or closes it later.
function takeBack(id) {
  if(grants.has(id)) takenBack.add(id);
  opened.delete(id);
  revoke(id);
}
function show(id) {
  badge(id,control.paused?'II':'ON');
}
function setPaused(value) {
  if(!port || control.paused===value) return;
  control.paused=value;
  control.takeovers++;
  letGo(chrome);
  for(const [id,grant] of grants) {
    // Invalidate both pending dispatch checks and previously returned snapshots.
    grants.set(id,{...grant,epoch:crypto.randomUUID(),holder:undefined});
    show(id);
  }
  publish();
}
async function readSites() {
  allowSites((await chrome.permissions.getAll()).origins || []);
  publish();
}
chrome.runtime.onConnect.addListener(panel=>{
  if(panel.name!=='panel' || panel.sender?.url!==chrome.runtime.getURL('panel.html')) return;
  panels.add(panel);
  panel.onDisconnect.addListener(()=>panels.delete(panel));
  panel.onMessage.addListener(msg=>{
    if(!panels.has(panel)) return;
    switch(msg?.op) {
      case 'pause': setPaused(true); break;
      case 'resume': setPaused(false); break;
      case 'revoke': takeBack(msg.id); break;
      case 'stop':
        letGo(chrome);
        for(const id of [...grants.keys()]) takeBack(id);
        opened.clear();
        disconnect();
        publish();
        break;
      case 'clear': history.length=0; publish(); break;
      case 'setting':
        if(change(msg.name,msg.value)) chrome.storage.local.set({settings:{...settings}});
        publish();
        break;
      case 'forget':
        for(const [id,grant] of [...grants]) if(siteOf(grant.url)===msg.site) takeBack(id);
        // Afterwards Chrome lets nothing reach the pages of that site any more, so the scripts for them go first.
        queueMicrotask(()=>chrome.permissions.remove({origins:[msg.site+'/*']}).catch(()=>{}));
        break;
    }
  });
  publish();
});
function connect() {
  const link=chrome.runtime.connectNative('juns.browser.hands');
  port=link;
  received=false;
  failure=false;
  link.onDisconnect.addListener(()=>{
    void chrome.runtime.lastError;
    if(port!==link) return;
    port=undefined;
    failure=true;
    control.paused=false;
    control.takeovers++;
    pending.clear();
    for(const id of grants.keys()) badge(id,'ERR');
    for(const id of awake) maySleep(id,true);
    awake.clear();
    letGo(chrome);
    grants.clear();
    publish();
  });
  link.onMessage.addListener(async req=>{
    if(!restored) await ready;
    if(port!==link) return;
    received=true;
    // Also with a refusal, because nobody saw the windows that were answered for the user.
    const complete=reply=>fit({...reply,...(req.op==='act' && drain(req.tab,req.run))});
    let reply;
    if(control.paused) reply=complete({error:PAUSED,ended:true});
    else {
      const name=req.op==='act'?req.do:req.op;
      const task={op:operations.has(name)?name:'unknown',tabIds:[]};
      pending.add(task);
      try {
        reply=await dispatch(req,chrome,settings.highlights,ids=>{
          task.tabIds=ids;
          publish();
        });
      }
      catch(error) {
        const reason=error instanceof Refused ? error.message : 'Chrome could not do this. The tab may have closed or changed.';
        reply={error:/inspect|browser_tabs/i.test(reason) ? reason : reason+' Inspect before retrying. Do not repeat a submission.',ended:true};
      }
      reply=complete(reply);
      pending.delete(task);
      if(port!==link) return;
      if(name!=='finish' && !reply.met) record(task,reply,req.again===true);
      publish();
    }
    if(port===link) link.postMessage({id:req.id,reply,parallelTabs:true});
    release();
  });
}
// Pages have a part in many reasons. The local program ends at an answer above 1 MB, and with it
// every approval. Clients refuse a whole answer in which a cut left half an emoji.
const HEAVIEST=1000000;
function fit(reply) {
  const known={...reply};
  for(const reason of ['error','waiting']) if(typeof known[reason]==='string') known[reason]=hidePrivate(known[reason]);
  const text=JSON.stringify(known,(_,value)=>typeof value==='string' ? value.toWellFormed() : value);
  return new TextEncoder().encode(text).length<=HEAVIEST ? JSON.parse(text) : {error:'The answer is too long. Ask for a smaller part, for example with find.'};
}
// A long wait arrives as several requests but is one step to the user.
function record(task,reply,again) {
  const waits='waiting' in reply || 'typed' in reply;
  const ok=!reply.error && !waits && reply.dispatched!==false;
  if(ok) counts[task.op]=(counts[task.op]||0)+1;
  const before=again ? history.findIndex(one=>one.waits && one.op===task.op && one.tabIds.join()===task.tabIds.join()) : -1;
  if(before>=0) history.splice(before,1);
  history.unshift({...task,time:Date.now(),ok,waits});
  if(history.length>50) history.pop();
}
function openPanel(tab) {
  if(tab?.windowId!=null) chrome.sidePanel.open({windowId:tab.windowId}).catch(()=>{});
}
chrome.runtime.onMessage.addListener((said,{tab})=>{ hear(tab?.id,said); });
chrome.commands.onCommand.addListener((command,tab)=>{
  if(command==='show-panel') openPanel(tab);
});
chrome.action.onClicked.addListener(tab=>{
  if(grants.has(tab.id)) return takeBack(tab.id);
  const scope=classify(tab.url);
  if(!scope || tab.incognito || tab.pendingUrl) return badge(tab.id,'NO');
  openPanel(tab);
  if(!port) {
    try { connect(); }
    catch { failure=true; publish(); return badge(tab.id,'ERR'); }
  }
  approve(tab.id,tab.url);
  if(isLocal(tab.url) && !isAllowed(tab.url) && tab.autoDiscardable) {
    awake.add(tab.id);
    maySleep(tab.id,false);
  }
  learn(chrome,tab.id);
  show(tab.id);
  publish();
});
chrome.tabs.onRemoved.addListener(id=>{
  removed(id);
  revoke(id);
  takenBack.delete(id);
});
chrome.tabs.onCreated.addListener(tab=>{ if(!tab.incognito) created(tab.id); });
async function settle(id,url) {
  const next=follow(id,url);
  if(next) grants.set(id,next);
  else {
    revoke(id);
    if(!port || !await adopt(chrome,id,url)) return;
  }
  learn(chrome,id);
  show(id);
  publish();
}
chrome.tabs.onUpdated.addListener((id,change,tab)=>{
  if(!change.url && change.status!=='loading') return;
  const url=tab?.url || tab?.pendingUrl, grant=grants.get(id);
  // Where the approval goes on, a new page may ask something the moment it opens.
  if(follow(id,url)) moved(chrome,id);
  const isNear=isPart(grant,url);
  if((change.url && url!==grant?.url && !isNear) || !grant?.born) return settle(id,url);
  // Requests wait for this.
  return grant.doubt=isSame(chrome,id).then(same=>{
    if(!same) return settle(id,url);
    if(isNear && grants.get(id)===grant) grants.set(id,shifted(grant,url));
  });
});
// A tab that Chrome put to sleep gets another number.
chrome.tabs.onReplaced.addListener((added,replaced)=>{
  const grant=grants.get(replaced);
  if(opened.has(replaced)) opened.add(added);
  if(grant && isAllowed(grant.url)) {
    approve(added,grant.url);
    show(added);
  }
  removed(replaced);
  revoke(replaced);
});
chrome.permissions.onAdded.addListener(readSites);
chrome.permissions.onRemoved.addListener(async()=>{
  const before=sites();
  await readSites();
  const gone=before.filter(site=>!sites().includes(site));
  for(const [id,grant] of [...grants]) if(gone.includes(siteOf(grant.url))) revoke(id);
  release();
});
async function restore() {
  const {settings:saved={}}=await chrome.storage.local.get('settings');
  for(const [name,value] of Object.entries(saved)) change(name,value);
  publish();
}
// A client must not act before the choices of the user are known.
const ready=Promise.allSettled([readSites(),restore(),unprepare(chrome)]).then(()=>{ restored=true; });
