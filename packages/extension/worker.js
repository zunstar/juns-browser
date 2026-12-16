import {classify,dispatch,grants} from './router.js';

let port;
const badge=(tabId,text)=>chrome.action.setBadgeText({tabId,text}).catch(()=>{});
function revoke(id) {
  if(!grants.delete(id)) return;
  badge(id,'');
  if(!grants.size) {
    const old=port;
    port=undefined;
    old?.disconnect();
  }
}
function connect() {
  const link=chrome.runtime.connectNative('juns.browser.hands');
  port=link;
  link.onDisconnect.addListener(()=>{
    const error=chrome.runtime.lastError;
    if(port!==link) return;
    port=undefined;
    for(const id of grants.keys()) badge(id,error?'ERR':'');
    grants.clear();
  });
  link.onMessage.addListener(async req=>{
    if(port!==link) return;
    let reply;
    try {reply=await dispatch(req,chrome);}
    catch {reply={error:'Check tab approval, site and snapshot. Inspect before retrying. Do not repeat a submission.'};}
    if(port===link) link.postMessage({id:req.id,reply});
  });
}
chrome.action.onClicked.addListener(tab=>{
  if(grants.has(tab.id)) return revoke(tab.id);
  const scope=classify(tab.url);
  if(!scope || tab.incognito || tab.pendingUrl) return badge(tab.id,'NO');
  if(!port) connect();
  grants.set(tab.id,{scope,url:tab.url,epoch:crypto.randomUUID()});
  badge(tab.id,'ON');
});
chrome.tabs.onRemoved.addListener(id=>revoke(id));
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(change.url || change.status==='loading') revoke(id);
});
chrome.tabs.onReplaced.addListener((added,removed)=>revoke(removed));
