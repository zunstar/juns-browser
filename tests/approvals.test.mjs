import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {event,quiet} from './fake_chrome.mjs';
import {allowSites,grants,takenBack} from '../packages/extension/access.js';
import {opened} from '../packages/extension/popups.js';
import {change,settings} from '../packages/extension/settings.js';

// The real worker with a Chrome whose tabs and pages do what a test says.
const dev='http://localhost:3000/orders', shop='https://shop.example/orders';
const tabs=new Map(), sent=[], replies=[], ready=()=>({aim:{at:[0,0]},perform:{dispatched:true},unsettled:{},operate:{dispatched:true}});
let page;
const link=()=>({onMessage:event(),onDisconnect:event(),postMessage:({reply})=>replies.push(reply),disconnect(){}});
const runtime={onConnect:event(),onMessage:event(),getURL:path=>'chrome-extension://test/'+path,connectNative:()=>chrome.link=link()};
const panel={name:'panel',sender:{url:runtime.getURL('panel.html')},onMessage:event(),onDisconnect:event(),postMessage(){}};
globalThis.chrome={...quiet(),runtime,sidePanel:{async open(){}},action:{onClicked:event(),async setBadgeText(){},async setTitle(){}},
 tabs:{get:async id=>{ if(!tabs.has(id)) throw Error('No tab with id: '+id); return {...tabs.get(id)}; },update:async()=>{},
  onUpdated:event(),onRemoved:event(),onReplaced:event(),onCreated:event()},
 scripting:{async executeScript({target:{tabId},files,func,args}) {
  if(files) return [];
  // Chrome refuses a page that the extension may not reach.
  if(!args) return [{frameId:0,result:await tabs.get(tabId)?.born}];
  const name=func.name==='operate' ? 'operate' : args[0], answer=page[name];
  sent.push(name);
  return [{result:typeof answer==='function' ? await answer() : answer}];
 }}};
await import('../packages/extension/worker.js');
runtime.onConnect.fire(panel);

const later=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const tell=op=>panel.onMessage.fire({op});
const icon=id=>chrome.action.onClicked.fire(tabs.get(id));
const listed=async()=>(await ask({op:'tabs',tab:undefined})).tabs.map(one=>one.tab);
async function ask(request) {
 await chrome.link.onMessage.fire({id:1,protocol:1,scope:'browser',op:'act',tab:1,timeout:3000,...request});
 return replies.pop();
}
const loading=(id,change)=>{ Object.assign(tabs.get(id),change); return chrome.tabs.onUpdated.fire(id,{status:'loading',...(change?.url && {url:change.url})},tabs.get(id)); };
beforeEach(async()=>{
 tell('stop');
 change('pace',0);
 page=ready();
 tabs.clear();
 takenBack.clear();
 for(const [id,url] of [[1,dev],[2,shop]]) tabs.set(id,{id,url,windowId:1,status:'complete',active:true,born:1000});
 icon(1);
 await later(0);
 sent.length=0;
});
const arrived=()=>Object.assign(tabs.get(1),{pendingUrl:undefined,status:'complete'});
// Chrome takes no click on the icon for a page that is still on its way.
const stepsIn={pause:[()=>tell('pause'),()=>tell('resume')],icon:[()=>icon(1),()=>{ arrived(); icon(1); }]};

test('whatever a step waits for, its run does not go on once the user stepped in, not even after a resume or a new approval',async()=>{
 const waits={
  'a page that loads':[{do:'click',name:'Orders'},()=>{ Object.assign(tabs.get(1),{pendingUrl:dev+'/list',status:'loading'}); }],
  'the page after a press':[{do:'click',name:'Orders'},()=>{ page.perform=()=>{ Object.assign(tabs.get(1),{pendingUrl:dev+'/list',status:'loading'}); return {dispatched:true}; }; }],
  'a box that changes late':[{do:'check',name:'Alerts'},()=>{ page.perform={dispatched:true,unsettled:true}; page.unsettled={unsettled:true}; }],
  'a text that comes late':[{do:'expect',text:'Saved'},()=>{ page.check={retry:'"Saved" is not shown.'}; }],
  'a button that is off':[{do:'click',name:'Save'},()=>{ page.aim={retry:'button "Save" is disabled.'}; }],
  'the next character':[{do:'type',name:'Memo',value:'x'.repeat(40),typing:100},()=>{ page.strike={dispatched:true,typed:1}; }],
  'the delay before an action':[{do:'click',name:'Save',pace:2000},()=>{}],
 };
 for(const [what,[step,begin]] of Object.entries(waits)) for(const [how,[leave,back]] of Object.entries(stepsIn)) {
  tell('stop');
  page=ready();
  tabs.set(1,{id:1,url:dev,windowId:1,status:'complete',active:true});
  icon(1);
  begin();
  const waiting=ask({...step,run:'a'});
  await later(230);
  leave();
  back();
  const stepped=Date.now();
  sent.length=0;
  await waiting;
  assert.ok(Date.now()-stepped<500,`${what}, ${how}: still waiting after ${Date.now()-stepped} ms`);
  assert.deepEqual(sent,[],`${what}, ${how}: went on`);
  arrived();
  const next=await ask({do:'click',name:'Ship',run:'a',going:true});
  assert.match(String(next.error),/paused JUNS Browser or ended the approval of this tab during the run/,`${what}, ${how}`);
  assert.deepEqual([next.ended,sent],[true,[]]);
  page=ready();
  assert.equal((await ask({do:'click',name:'Ship',run:'b'})).dispatched,true,`${what}, ${how}: a new run is refused`);
 }
});

// Chrome would take such a script for something the user did in the page, which could then open pop-ups.
test('a click on the icon sets off no script before Chrome is through with the click',async()=>{
 const run=chrome.scripting.executeScript, scripts=[];
 let clicking=false;
 chrome.scripting.executeScript=options=>{ scripts.push(clicking); return run(options); };
 try {
  await ask({do:'hover',name:'Orders',dialogs:'accept',run:'a'});
  for(let n=0;n<2;n++) {
   scripts.length=0;
   clicking=true;
   icon(1);
   clicking=false;
   await later(0);
   assert.ok(scripts.length>0 && !scripts.includes(true),n ? 'approved' : 'taken back');
  }
 } finally { chrome.scripting.executeScript=run; }
});

test('a site that the user always allows stays approved when Chrome puts its tab to sleep, and the next request wakes it',async t=>{
 const {update}=chrome.tabs;
 t.after(()=>{ allowSites([]); chrome.tabs.update=update; delete chrome.tabs.reload; });
 allowSites(['https://shop.example/*']);
 icon(2);
 const sleeps=(old,id)=>{ tabs.set(id,{...tabs.get(old),id,discarded:true,status:'unloaded'}); tabs.delete(old); chrome.tabs.onReplaced.fire(id,old); };
 sleeps(2,22);
 assert.deepEqual(await listed(),[1,22]);
 const woken=[];
 chrome.tabs.reload=async id=>{ woken.push(id); Object.assign(tabs.get(id),{discarded:false,status:'loading',pendingUrl:shop}); setTimeout(()=>Object.assign(tabs.get(id),{status:'complete',pendingUrl:undefined}),120); };
 for(let n=0;n<2;n++) assert.equal((await ask({tab:22,do:'hover',name:'Orders'})).dispatched,true);
 assert.deepEqual(woken,[22]);
 assert.match((await ask({tab:2,do:'hover',name:'Orders'})).error,/^There is no tab 2\./);
 // A tab that JUNS opened can still be closed under its new number.
 opened.add(22);
 sleeps(22,23);
 assert.deepEqual([...opened],[23]);
 // Chrome keeps the extension out of any other page from then on.
 allowSites([]);
 sleeps(23,24);
 sleeps(1,11);
 assert.deepEqual(await listed(),[]);
});

test('Chrome leaves a development page awake while it is approved, because it would shut the extension out',async t=>{
 const {update}=chrome.tabs, asked=[];
 t.after(()=>{ chrome.tabs.update=update; });
 chrome.tabs.update=async(id,change)=>{ asked.push([id,change.autoDiscardable]); };
 icon(1);
 for(const id of [1,2]) tabs.get(id).autoDiscardable=true;
 icon(1);
 icon(2);
 assert.deepEqual(asked,[[1,false]]);
 icon(1);
 icon(2);
 assert.deepEqual(asked,[[1,false],[1,true]]);
 icon(1);
 chrome.link.onDisconnect.fire();
 assert.deepEqual(asked.splice(2),[[1,false],[1,true]]);
 // A choice that somebody else made for the tab stays.
 tabs.get(1).autoDiscardable=false;
 icon(1);
 icon(1);
 assert.equal(asked.length,2);
});

test('who steps in while the delay of the user runs keeps a tab from being opened, grouped or closed',async t=>{
 const asked=[], asks=name=>async()=>{ asked.push(name); return {id:9}; }, before={...chrome.tabs};
 Object.assign(chrome.tabs,{query:async()=>[...tabs.values()],create:asks('open'),group:asks('group'),ungroup:asks('ungroup'),remove:asks('close')});
 t.after(()=>{ allowSites([]); chrome.tabs=before; });
 const steps={open:{op:'open',tab:1,url:dev},alone:{op:'open',tab:undefined,url:shop},group:{op:'group',tabs:[1],title:'Orders'},ungroup:{op:'group',tabs:[1],remove:true},close:{op:'close',tabs:[3],tab:undefined}};
 for(const [name,request] of Object.entries(steps)) for(const [how,stepsOver] of [['pause',()=>{ tell('pause'); }],['pause and resume',()=>{ tell('pause'); tell('resume'); }],['stop',()=>tell('stop')],['the end of the local program',()=>chrome.link.onDisconnect.fire()],['icon',()=>icon(name==='close' ? 3 : 1)]]) {
  if(name==='alone' && how==='icon') continue;
  for(const id of [1,3]) {
   tabs.set(id,{id,url:dev,windowId:1,index:id,status:'complete',active:true,born:1000});
   if(!grants.has(id)) icon(id);
  }
  await later(0);
  allowSites(['https://shop.example/*']);
  opened.add(3);
  change('pace',120);
  const going=ask(request);
  await later(50);
  stepsOver();
  const reply=await going;
  assert.deepEqual(asked,[],name+' after '+how);
  // Without the link nobody hears the reply.
  if(!['stop','the end of the local program'].includes(how)) assert.match(reply.error,/paused|ended the approval|opened by JUNS/,name+' after '+how);
  tell('resume');
 }
});

test('a tab that is gone, one that the user took back and one that was never approved each get their own reason',async()=>{
 const why=async(tab,more={})=>(await ask({op:'inspect',tab,...more})).error;
 assert.match(await why(2),/^This tab is not approved, .*Keep approval/);
 assert.equal(await why(99),'There is no tab 99. It was closed, or Chrome put it to sleep and gave it another number. Call browser_tabs for the approved tabs.');
 page.check={retry:'"Saved" is not shown.'};
 const takeBack={icon:()=>icon(1),panel:()=>panel.onMessage.fire({op:'revoke',id:1})};
 for(const how in takeBack) {
  assert.equal((await ask({do:'hover',name:'Orders',run:how})).dispatched,true);
  takeBack[how]();
  assert.match((await ask({do:'hover',name:'Orders',run:how,going:true})).error,/^The user paused JUNS Browser or ended the approval of this tab during the run\./,how);
  // Nobody should ask the user for a tab that was just taken away, or for a longer approval.
  assert.match(await why(1),/^The user ended the approval of this tab\. Nothing was sent\. .*only if the user asks/,how);
  icon(1);
  assert.equal(await why(1),undefined);
  const waiting=ask({do:'expect',text:'Saved',run:how});
  await later(150);
  takeBack[how]();
  assert.match((await waiting).error,/^The user paused JUNS Browser or ended the approval/,how);
  icon(1);
 }
 const waiting=ask({do:'expect',text:'Saved',run:'closed'});
 await later(150);
 tabs.delete(1);
 chrome.tabs.onRemoved.fire(1);
 assert.equal((await waiting).error,'There is no tab 1. It was closed, or Chrome put it to sleep and gave it another number. Call browser_tabs for the approved tabs.');
 assert.match((await ask({do:'read',run:'closed',going:true})).error,/^There is no tab 1\./);
});

test('a window that was answered for the user is in the reply of its run, however that run ends, and in no other',async()=>{
 const say=text=>runtime.onMessage.fire(['dialogs',text],{tab:{id:1}});
 const step={do:'click',name:'Delete',dialogs:'accept'};
 page.perform=()=>{
  say('confirm: Delete?');
  Object.assign(tabs.get(1),{url:'https://elsewhere.example/'});
  chrome.tabs.onUpdated.fire(1,{status:'loading',url:'https://elsewhere.example/'},tabs.get(1));
  return {dispatched:true};
 };
 const moved=await ask({...step,run:'moved'});
 assert.deepEqual([/^The page moved/.test(moved.left),moved.dialogs],[true,['confirm: Delete?']]);

 Object.assign(tabs.get(1),{url:dev});
 icon(1);
 page.perform=()=>{ say('confirm: Empty the list?'); return {dispatched:true,unsettled:true}; };
 page.unsettled={unsettled:true};
 const cut=ask({...step,do:'check',run:'cut'});
 await later(150);
 tell('pause');
 const {error,dialogs}=await cut;
 assert.deepEqual([/^JUNS Browser paused/.test(error),dialogs],[true,['confirm: Empty the list?']]);
 tell('resume');

 page=ready();
 assert.equal((await ask({...step,run:'waits'})).dialogs,undefined);
 say('alert: Saved');
 tell('pause');
 await later(10);
 say('alert: Private');
 assert.deepEqual((await ask({...step,run:'waits',going:true})).dialogs,['alert: Saved']);
 tell('resume');
 assert.equal((await ask({...step,run:'next'})).dialogs,undefined);
});

test('a run that is cut off still tells what was said before its last press and what came of it',async()=>{
 const say=text=>runtime.onMessage.fire(['dialogs',text],{tab:{id:1}});
 const once=(...lists)=>()=>({messages:lists.shift() || []});
 const notices={aim:once(['Loaded']),perform:once(['Ready']),unsettled:once(['Emptied'])};
 page.aim=()=>{ say('alert: Welcome'); return {...notices.aim(),at:[0,0]}; };
 page.perform=()=>{ say('confirm: Empty the list?'); return {...notices.perform(),dispatched:true,unsettled:true}; };
 page.unsettled=()=>({...notices.unsettled(),unsettled:true});
 const cut=ask({do:'check',name:'Empty',dialogs:'accept',run:'cut'});
 await later(250);
 tell('pause');
 const {error,ended,...said}=await cut;
 tell('resume');
 assert.match(error,/^JUNS Browser paused/);
 assert.deepEqual(said,{earlier:{dialogs:['alert: Welcome'],messages:['Loaded','Ready']},dialogs:['confirm: Empty the list?'],messages:['Emptied']});
});

test('the approval of an internet page outlives frames and entries of its history, and ends with its document',async()=>{
 icon(2);
 await later(0);
 const grant=grants.get(2);
 assert.equal(grant.born,1000);
 for(let n=0;n<3;n++) await loading(2);
 assert.equal(grants.get(2),grant,'old snapshots and waiting steps ended as well');
 await loading(2,{born:2000});
 assert.equal(grants.has(2),false,'a reload');
 icon(2);
 await later(0);
 await loading(2,{url:shop+'/7'});
 assert.equal(grants.has(2),false,'another address');
 // Whoever cannot tell the documents apart does not go on.
 tabs.get(2).born=undefined;
 icon(2);
 await later(0);
 loading(2);
 assert.equal(grants.has(2),false,'a page that never said which one it is');
 tabs.get(2).born=1000;
 icon(2);
 await later(0);
 await loading(2,{born:new Promise(()=>{})});
 assert.equal(grants.has(2),false,'a page that does not say it any more');
});

test('a step to another part of the same internet page keeps its approval, and one to another page of an app does not',async()=>{
 const begin=async(url=shop)=>{ if(grants.has(2)) icon(2); Object.assign(tabs.get(2),{url,born:1000}); icon(2); await later(0); };
 for(const [from,to,stays] of [[shop,shop+'#',true],[shop+'#',shop,true],[shop,shop+'#!',true],[shop+'#',shop+'#/',true],[shop,shop+'#faq',false],[shop+'#inbox',shop+'#sent',false],[shop+'#inbox',shop+'#',false],[shop+'#/7',shop+'#/',false],[shop,shop+'#/7',false],[shop+'#!list',shop+'#!7',false],[shop+'#/7',shop,false],[shop+'#a',shop+'/7#a',false],[shop+'?no=1#a',shop+'?no=2#a',false]]) {
  await begin(from);
  const before=grants.get(2);
  await loading(2,{url:to});
  assert.equal(grants.has(2),stays,from+' > '+to);
  if(!stays) continue;
  assert.deepEqual([grants.get(2).url,grants.get(2).born,grants.get(2).epoch===before.epoch],[to,1000,false]);
  assert.equal((await ask({do:'click',name:'Menu',tab:2})).dispatched,true);
 }
 // The request that follows may be faster than Chrome's word about the address.
 await begin();
 tabs.get(2).url=shop+'#';
 assert.equal((await ask({do:'click',name:'Menu',tab:2})).dispatched,true);
 await chrome.tabs.onUpdated.fire(2,{status:'loading',url:shop+'#'},tabs.get(2));
 assert.equal(grants.has(2),true);
 // Another document under such an address is another page.
 for(const first of [false,true]) {
  await begin();
  Object.assign(tabs.get(2),{url:shop+'#',born:2000});
  if(first) await ask({do:'expect',text:'Orders',tab:2,timeout:0});
  await chrome.tabs.onUpdated.fire(2,{status:'loading',url:shop+'#'},tabs.get(2));
  assert.equal(grants.has(2),false,String(first));
 }
});

test('a development page stays approved after a reload, and as it was if only a frame loaded',async()=>{
 const grant=grants.get(1);
 await loading(1);
 assert.equal(grants.get(1),grant);
 await loading(1,{born:2000});
 assert.notEqual(grants.get(1).epoch,grant.epoch);
 await later(0);
 assert.equal(grants.get(1).born,2000);
});

test('nothing goes to a page before it is known which one it is',async()=>{
 icon(2);
 await later(0);
 page.check={ok:true};
 page.read={text:'Orders'};
 for(const [request,name] of [[{do:'expect',text:'Orders',tab:2},'check'],[{op:'read',tab:2},'read'],[{op:'inspect',tab:2},'operate']]) for(const born of [1000,2000]) {
  if(!grants.has(2)) icon(2);
  await later(0);
  sent.length=0;
  let answer;
  loading(2,{born:new Promise(resolve=>{ answer=resolve; })});
  const asked=ask(request);
  await later(120);
  assert.deepEqual(sent,[],name+' went out');
  answer(born);
  tabs.get(2).born=born;
  const reply=await asked;
  assert.deepEqual(sent,born===1000 ? [name] : []);
  if(born!==1000) assert.match(reply.error,/^This tab is not approved, or its approval ended/);
  tabs.get(2).born=1000;
 }
});

test('a page may update its history while the user has time to step in, and a page that changed is called so',async t=>{
 change('pace',400);
 const press=()=>ask({op:'click',snapshot:'s',index:0});
 let ticks=setInterval(()=>loading(1),60);
 t.after(()=>clearInterval(ticks));
 assert.deepEqual(await press(),{dispatched:true});
 clearInterval(ticks);
 sent.length=0;
 ticks=setTimeout(()=>loading(1,{url:dev+'/2'}),100);
 assert.deepEqual(await press(),{error:'The page changed. Inspect again.',ended:true});
 assert.deepEqual(sent.filter(name=>name==='operate'),[]);
});

test('a script that was on its way does nothing in the page that came instead',async()=>{
 const {operate}=await import('../packages/extension/operate.js');
 icon(2);
 await later(0);
 const seen=[], run=chrome.scripting.executeScript;
 chrome.scripting.executeScript=options=>{ if(options.args) seen.push(options); return run(options); };
 page.check={ok:true};
 await ask({do:'expect',text:'Orders',tab:2});
 await ask({op:'inspect',tab:2});
 await ask({do:'expect',text:'Orders'});
 chrome.scripting.executeScript=run;
 const [step,single,local]=seen, here=performance.timeOrigin;
 globalThis.pageTools={notices:()=>[],check:()=>({ok:true})};
 const inPage=(options,born)=>{ globalThis.location={href:options.args[2]}; return options.func(...options.args.slice(0,-1),born); };
 assert.equal(step.args.at(-1),1000);
 assert.deepEqual(await inPage(step,here),{messages:[],ok:true});
 assert.deepEqual(await inPage(step,here-1),{retry:'The page changed.'});
 assert.equal(local.args.at(-1),null,'the approval of a development page does not depend on its document');
 assert.equal(single.args.at(-1),1000);
 globalThis.location={href:shop};
 assert.match(operate({op:'scroll',delta:1,scope:'browser'},shop,'e',false,false,Infinity,here-1).error,/^The page changed\. Inspect again\.$/);
 assert.equal(operate({op:'scroll',delta:1,scope:'flow'},shop,'e',false,false,Infinity,here-1).error,'Navigation revoked approval');
});
