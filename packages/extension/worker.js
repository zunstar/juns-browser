import {classify,dispatch,grants} from './router.js';

let port, received=false, paused=false, failure=false, highlights=true;
const panels=new Set(), history=[], counts={}, pending=new Set();
const operations=new Set(['inspect','fill','click','scroll','tabs','open','group']);
const titles={ON:'connectedTitle',ERR:'errorTitle',NO:'unsupportedTitle',II:'pausedTitle'};
function badge(tabId,text) {
  const title=chrome.i18n.getMessage(titles[text] || 'actionTitle');
  chrome.action.setBadgeText({tabId,text}).catch(()=>{});
  chrome.action.setTitle({tabId,title}).catch(()=>{});
}
function publish() {
  const tabs=Array.from(grants,([id,g])=>({id,site:new URL(g.url).origin}));
  const state={tabs,received:!!port && received,paused,highlights,failure,counts:{...counts},history:[...history],
    pending:Array.from(pending,({op,tabIds})=>({op,tabIds}))};
  for(const panel of panels) {
    try { panel.postMessage(state); } catch { panels.delete(panel); }
  }
}
function revoke(id) {
  if(!grants.delete(id)) return;
  badge(id,'');
  if(!grants.size) {
    const old=port;
    port=undefined;
    paused=false;
    pending.clear();
    old?.disconnect();
  }
  publish();
}
function setPaused(value) {
  if(!port || paused===value) return;
  paused=value;
  for(const [id,grant] of grants) {
    // Invalidate both pending dispatch checks and previously returned snapshots.
    grants.set(id,{...grant,epoch:crypto.randomUUID()});
    badge(id,paused?'II':'ON');
  }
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
      case 'revoke': revoke(msg.id); break;
      case 'stop':
        for(const id of [...grants.keys()]) revoke(id);
        break;
      case 'clear': history.length=0; publish(); break;
      case 'highlights': highlights=msg.enabled===true; publish(); break;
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
    paused=false;
    pending.clear();
    for(const id of grants.keys()) badge(id,'ERR');
    grants.clear();
    publish();
  });
  link.onMessage.addListener(async req=>{
    if(port!==link) return;
    received=true;
    let reply;
    if(paused) reply={error:'JUNS Browser paused. Resume in the side panel and inspect again.'};
    else {
      const task={op:operations.has(req.op)?req.op:'unknown',tabIds:[]};
      pending.add(task);
      try {
        reply=await dispatch(req,chrome,highlights,ids=>{
          task.tabIds=ids;
          publish();
        });
      }
      catch {reply={error:'Check tab approval, site and snapshot. Inspect before retrying. Do not repeat a submission.'};}
      pending.delete(task);
      if(port!==link) return;
      const ok=!reply.error && reply.dispatched!==false;
      if(ok) counts[task.op]=(counts[task.op]||0)+1;
      history.unshift({...task,time:Date.now(),ok});
      if(history.length>50) history.pop();
      publish();
    }
    if(port===link) link.postMessage({id:req.id,reply,parallelTabs:true});
  });
}
function openPanel(tab) {
  if(tab?.windowId!=null) chrome.sidePanel.open({windowId:tab.windowId}).catch(()=>{});
}
chrome.commands.onCommand.addListener((command,tab)=>{
  if(command==='show-panel') openPanel(tab);
});
chrome.action.onClicked.addListener(tab=>{
  if(grants.has(tab.id)) return revoke(tab.id);
  const scope=classify(tab.url);
  if(!scope || tab.incognito || tab.pendingUrl) return badge(tab.id,'NO');
  openPanel(tab);
  if(!port) {
    try { connect(); }
    catch { failure=true; publish(); return badge(tab.id,'ERR'); }
  }
  grants.set(tab.id,{scope,url:tab.url,epoch:crypto.randomUUID()});
  badge(tab.id,paused?'II':'ON');
  publish();
});
chrome.tabs.onRemoved.addListener(id=>revoke(id));
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(change.url || change.status==='loading') revoke(id);
});
chrome.tabs.onReplaced.addListener((added,removed)=>revoke(removed));
