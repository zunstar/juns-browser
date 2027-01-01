import test from 'node:test';
import assert from 'node:assert/strict';
import {event,quiet} from './fake_chrome.mjs';

const site='https://shop.example/', tabs=new Map(), badges=new Map(), stored=[], states=[], events=[];
let answer={dispatched:true}, origins=[];
const base=quiet();
const link={onMessage:event(),onDisconnect:event(),postMessage:message=>events.push(message),disconnect:()=>events.push('disconnected')};
const runtime={connectNative:()=>link,getURL:path=>'chrome-extension://test/'+path,onConnect:event(),onMessage:event()};
const panel={name:'panel',sender:{url:runtime.getURL('panel.html')},onMessage:event(),onDisconnect:event(),postMessage:state=>states.push(state)};
globalThis.chrome={...base,runtime,
 permissions:{...base.permissions,getAll:async()=>({origins}),remove:async({origins:gone})=>{ origins=origins.filter(one=>!gone.includes(one)); base.permissions.onRemoved.fire(); }},
 storage:{local:{get:async()=>({settings:{pace:250,keepSite:true,typing:9999,unknown:1}}),set:async value=>{stored.push(value);}}},
 action:{onClicked:event(),async setBadgeText({tabId,text}){badges.set(tabId,text);},async setTitle(){}},
 tabs:{get:async id=>{ if(!tabs.has(id)) throw Error('No tab'); return tabs.get(id); },query:async()=>[...tabs.values()],onUpdated:event(),onRemoved:event(),onReplaced:event(),onCreated:event()},
 sidePanel:{async open(){}},
 scripting:{executeScript:async({files,args})=>files ? [] : [{result:await (typeof answer==='function'?answer(args):answer)}]}};
await import('../packages/extension/worker.js');
runtime.onConnect.fire(panel);
await new Promise(resolve=>setImmediate(resolve));
const state=()=>states.at(-1);
const tell=message=>panel.onMessage.fire(message);
const settle=ms=>new Promise(resolve=>ms ? setTimeout(resolve,ms) : setImmediate(resolve));
function approve(id) {
 tabs.set(id,{id,url:site,windowId:1,status:'complete'});
 if(!state().tabs.some(tab=>tab.id===id)) chrome.action.onClicked.fire(tabs.get(id));
}
async function go(id,url) {
 Object.assign(tabs.get(id),{url});
 chrome.tabs.onUpdated.fire(id,{status:'loading',url},tabs.get(id));
 await settle();
}
async function ask(extra) {
 events.length=0;
 await link.onMessage.fire({id:1,protocol:1,scope:'browser',op:'act',tab:1,timeout:0,...extra});
}

test('saved options return at start, without the ones that no longer fit',()=>{
 assert.deepEqual(state().settings,{pace:250,typing:0,keepSite:true,capture:false,highlights:true});
});

test('the panel changes an option and saves it',()=>{
 tell({op:'setting',name:'pace',value:0});
 assert.equal(state().settings.pace,0);
 assert.deepEqual(stored,[{settings:{pace:0,typing:0,keepSite:true,capture:false,highlights:true}}]);
 tell({op:'setting',name:'pace',value:99999});
 assert.equal(state().settings.pace,0);
});

test('approval follows the tab inside its site and ends outside',async()=>{
 approve(1);
 await go(1,site+'cart');
 assert.equal(badges.get(1),'ON');
 tell({op:'setting',name:'keepSite',value:false});
 await go(1,site+'pay');
 assert.equal(badges.get(1),'');
 tell({op:'setting',name:'keepSite',value:true});
 approve(1);
 await go(1,'https://elsewhere.example/');
 assert.equal(badges.get(1),'');
 assert.equal(state().tabs.length,0);
});

test('the answer to the action that ended the last approval goes out before the link closes',async()=>{
 tell({op:'setting',name:'keepSite',value:false});
 for(const takes of [0,400]) {
  approve(1);
  answer=async([name])=>{ if(name!=='perform') return {at:[0,0]}; go(1,'https://elsewhere.example/'); await settle(takes); return {dispatched:true}; };
  await ask({do:'click',name:'Next'});
  // The local program needs a moment to pass the answer on.
  await settle(200);
  assert.equal(events.length,1);
  assert.match(events[0].reply.left,/moved/);
  await settle(200);
  assert.equal(events[1],'disconnected');
 }
});

test('a page that ends its approval between two steps no longer answers for the user',async()=>{
 const run=chrome.scripting.executeScript, stopped=[];
 chrome.scripting.executeScript=async options=>{ if(options.func?.name==='giveBack') stopped.push(options.target.tabId); return run(options); };
 approve(1);
 answer={at:[0,0],dispatched:true};
 await ask({do:'hover',name:'Orders',dialogs:'accept',run:'a'});
 assert.deepEqual(stopped,[]);
 await go(1,site+'orders');
 assert.deepEqual([state().tabs,stopped],[[],[1]]);
 // Not even a request that still waits delays this when the user disconnects the tab or its site. Without the
 // permission for the site nothing would reach the page any more.
 const {remove}=chrome.permissions;
 chrome.permissions.remove=async change=>{ stopped.push('permission'); return remove(change); };
 for(const [message,...expected] of [[{op:'revoke',id:1},1],[{op:'forget',site:'https://shop.example'},1,'permission']]) {
  approve(1);
  answer={retry:'Nothing matches.'};
  const waiting=ask({do:'hover',name:'Orders',dialogs:'accept',timeout:3000});
  await settle(50);
  stopped.length=0;
  tell(message);
  await null;
  await null;
  assert.deepEqual(stopped,expected);
  await waiting;
 }
 chrome.permissions.remove=remove;
 chrome.scripting.executeScript=run;
});

test('a long wait is one step in the history',async()=>{
 approve(1);
 tell({op:'clear'});
 answer={retry:'"Saved" is not shown.'};
 for(const again of [undefined,true,true]) await ask({do:'expect',text:'Saved',again});
 assert.deepEqual(state().history.map(({op,ok})=>[op,ok]),[['expect',false]]);
 answer={ok:true};
 await ask({do:'expect',text:'Saved',again:true});
 await ask({do:'finish'});
 await ask({do:'expect',text:'Saved'});
 assert.deepEqual(state().history.map(({op,ok})=>[op,ok]),[['expect',true],['expect',true]]);
 assert.equal(state().counts.expect,2);
 assert.doesNotMatch(JSON.stringify(state().history),/Saved/);
});

test('tabs that wait side by side keep one line each',async()=>{
 approve(1);
 approve(3);
 tell({op:'clear'});
 answer={retry:'"Saved" is not shown.'};
 for(const [tab,again] of [[1],[3],[1,true]]) await ask({do:'expect',text:'Saved',tab,again});
 assert.deepEqual(state().history.map(one=>one.tabIds[0]),[1,3]);
 await ask({do:'expect',text:'Next'});
 assert.deepEqual(state().history.map(one=>one.tabIds[0]),[1,1,3]);
 tell({op:'revoke',id:3});
});

test('a refusal names its reason',async()=>{
 answer={dispatched:true};
 approve(1);
 const reason=async request=>{ await ask(request); return events[0].reply.error; };
 assert.match(await reason({do:'click',name:'Save',tab:77}),/^There is no tab 77\./);
 assert.match(await reason({op:'group',tabs:[1],title:''}),/title/);
 assert.match(await reason({op:'open',tab:1,url:'http://shop.example/'}),/HTTPS/);
 assert.match(await reason({op:'open',tab:undefined,url:site}),/only sites that the user always allows/);
 assert.match(await reason({op:'nothing',tab:1}),/Unknown operation/);
 chrome.tabs.get=async()=>{ throw Error('No tab with id: 1 at https://shop.example/private'); };
 assert.doesNotMatch(await reason({do:'click',name:'Save'}),/private/);
 chrome.tabs.get=async id=>{ if(!tabs.has(id)) throw Error('No tab'); return tabs.get(id); };
});

test('no reason that a page helped to write shows personal data',async()=>{
 approve(1);
 answer={error:'Options: kim@example.com'};
 await ask({do:'click',name:'Save'});
 assert.equal(events[0].reply.error,'Options: [hidden]');
 answer={retry:'button "010-1234-5678" is disabled.'};
 await ask({do:'click',name:'Save'});
 assert.equal(events[0].reply.waiting,'button "[hidden]" is disabled.');
});

test('half an emoji, as a cut leaves it, does not make an answer unreadable',async()=>{
 approve(1);
 answer={text:'done \ud83c',next:6};
 await ask({op:'read',tab:1});
 assert.deepEqual(events[0].reply,{text:'done \ufffd',next:6});
 answer={retry:'"\udf89 done" is not shown.',messages:['Paid \ud83c','Paid 🎉']};
 await ask({do:'expect',text:'Saved'});
 assert.deepEqual([events[0].reply.waiting,events[0].reply.messages],['"\ufffd done" is not shown.',['Paid \ufffd','Paid 🎉']]);
});

test('an answer that would end the local program is replaced by a reason',async()=>{
 approve(1);
 answer={text:'가'.repeat(340000)};
 await ask({op:'read',tab:1});
 assert.match(events[0].reply.error,/too long/);
 assert.equal(state().history[0].ok,false);
 answer={text:'가'.repeat(330000)};
 await ask({op:'read',tab:1});
 assert.equal(events[0].reply.text.length,330000);
 answer={dispatched:true};
});

test('an allowed site keeps the link until the user forgets it',async()=>{
 origins=['https://shop.example/*'];
 await chrome.permissions.onAdded.fire();
 assert.deepEqual(state().sites,['https://shop.example']);
 events.length=0;
 tabs.delete(1);
 chrome.tabs.onRemoved.fire(1);
 await settle(350);
 assert.deepEqual([events,state().linked],[[],true]);
 approve(1);
 await go(1,'https://shop.example/any');
 assert.equal(badges.get(1),'ON');
 tell({op:'forget',site:'https://shop.example'});
 await settle(350);
 assert.deepEqual([state().sites,state().tabs,events],[[],[],['disconnected']]);
});

test('taking a permission away in the settings of Chrome ends the approvals of that site',async()=>{
 origins=['https://shop.example/*'];
 await chrome.permissions.onAdded.fire();
 approve(1);
 assert.equal(state().tabs.length,1);
 origins=[];
 await chrome.permissions.onRemoved.fire();
 assert.deepEqual([state().sites,state().tabs],[[],[]]);
 await settle(350);
});

test('a tab the user disconnects is not taken again',async()=>{
 origins=['https://shop.example/*'];
 await chrome.permissions.onAdded.fire();
 approve(1);
 chrome.tabs.create=async options=>{ tabs.set(2,{id:2,windowId:1,...options}); return tabs.get(2); };
 await ask({op:'open',tab:1,url:site});
 assert.equal(state().tabs.length,2);
 await go(2,'https://login.example/');
 assert.equal(state().tabs.length,1);
 await go(2,site);
 assert.equal(state().tabs.length,2);
 tell({op:'revoke',id:2});
 await go(2,site+'mine');
 assert.equal(state().tabs.length,1);
 await ask({op:'close',tabs:[2]});
 assert.match(events[0].reply.error,/opened by JUNS/);
 await ask({op:'open',tab:1,url:site});
 tell({op:'stop'});
 approve(1);
 await go(2,site+'later');
 assert.deepEqual(state().tabs.map(tab=>tab.id),[1]);
});

test('nothing is approved while the local program is gone',async()=>{
 await ask({op:'open',tab:1,url:site});
 assert.equal(state().tabs.length,2);
 link.onDisconnect.fire();
 await go(2,site+'later');
 assert.deepEqual([state().tabs.length,state().linked,state().failure],[0,false,true]);
});
