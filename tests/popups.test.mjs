import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {allowSites,approve,grants} from '../packages/extension/access.js';
import {acting,adopt,created,newTabs,opened,removed} from '../packages/extension/popups.js';

const list='https://shop.example/list?page=2', item='https://shop.example/item', other='https://pay.example/';
beforeEach(()=>{
 grants.clear();
 for(let id=1;id<=20;id++) removed(id);
 allowSites(['https://shop.example/*','https://pay.example/*']);
 approve(1,list);
});
// The script reads only the referrer of the new tab.
const browser=(referrer='')=>({scripting:{async executeScript({target}){this.reads++;assert.equal(target.tabId,2);return [{result:referrer}];},reads:0}});
const later=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// A press in this tab, and what comes up while it goes on.
const press=(id,link,meanwhile=()=>{},{url=list,run}={})=>acting(id,{url,link,run},async()=>meanwhile());

test('a tab from an action is approved and reported whichever way it was opened',async()=>{
 for(const [url,referrer,link] of [[item,list,undefined],[item,'',item],[other,'https://shop.example/',undefined]]) {
  removed(2);
  grants.delete(2);
  await press(1,link,()=>created(2),{url:list+'#top'});
  assert.equal(await adopt(browser(referrer),2,url),true,[url,referrer,link].join(' '));
  assert.equal(grants.get(2).url,url);
  assert.deepEqual(await newTabs(1),{opened:[{tab:2,approved:true}]});
  assert.deepEqual(await newTabs(1),{},'reported once');
  assert.ok(opened.has(2));
 }
});

test('tabs the user opens meanwhile stay out of reach',async()=>{
 await press(1,item,()=>created(2));
 for(const [url,referrer] of [[item+'/mine',''],[item+'/mine','https://shop.example/another'],[item+'/mine','https://shop.example/'],[other,'https://mail.example/']])
  assert.equal(await adopt(browser(referrer),2,url),false,url+' '+referrer);
 removed(2);
 assert.equal(await adopt(browser(list),2,item),false,'an older tab');
 assert.equal(grants.has(2),false);
});

test('only a tab that appears right after the action counts as opened by it',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.now()});
 created(2);
 t.mock.timers.tick(1);
 await press(1,item);
 assert.equal(await adopt(browser(list),2,item),false,'opened before');
 t.mock.timers.tick(1000);
 created(2);
 assert.equal(await adopt(browser(list),2,item),false,'opened long after');
 await press(1,item);
 t.mock.timers.tick(900);
 created(2);
 await press(1,other);
 t.mock.timers.tick(5000);
 assert.equal(await adopt(browser(list),2,item),true,'a slow page, also after the next action');
});

test('a site the user did not allow is never even read',async()=>{
 allowSites(['https://shop.example/*']);
 await press(1,other,()=>created(2));
 const api=browser('https://shop.example/');
 for(const url of [other,undefined,'https://me:pw@shop.example/','http://shop.example/']) assert.equal(await adopt(api,2,url),false,String(url));
 assert.equal(api.scripting.reads,0);
});

test('nothing follows once the acting tab was disconnected or the action is long past',async t=>{
 await press(1,item,()=>created(2));
 grants.delete(1);
 assert.equal(await adopt(browser(list),2,item),false);
 approve(1,list);
 t.mock.timers.enable({apis:['Date'],now:Date.now()+10001});
 assert.equal(await adopt(browser(list),2,item),false,'an old tab');
 created(2);
 assert.equal(await adopt(browser(list),2,item),false,'an old action');
});

test('a tab JUNS opened comes back after a login page elsewhere, unless the user took it over',async()=>{
 opened.add(2);
 assert.equal(await adopt(browser(),2,item),true);
 grants.delete(2);
 assert.equal(await adopt(browser(),2,'https://login.example/'),false);
 assert.equal(await adopt(browser(),2,item),true);
 grants.delete(2);
 opened.delete(2);
 assert.equal(await adopt(browser(),2,item),false);
});

test('a tab the user opens later is never mentioned',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.now()});
 await press(1);
 t.mock.timers.tick(1000);
 created(2);
 assert.deepEqual(await newTabs(1),{});
});

test('a window that cannot be approved is mentioned once and delays only the action that opened it',async()=>{
 opened.add(3);
 created(3);
 const begun=Date.now();
 await press(1,undefined,()=>created(2));
 assert.deepEqual(await newTabs(1),{opened:[{tab:2,approved:false}]});
 const first=Date.now()-begun;
 assert.deepEqual(await newTabs(1),{});
 assert.ok(first>=1000 && Date.now()-begun-first<500,`${first} ${Date.now()-begun-first}`);
});

test('links that several tabs press at the same moment each keep the tab that they opened',async()=>{
 const presses=[4,5,6].map(id=>press(id,item,async()=>{ await later(20); created(id+10); await later(5); }));
 await Promise.all(presses);
 for(const id of [4,5,6]) assert.deepEqual(await newTabs(id),{opened:[{tab:id+10,approved:false}]});
});

test('a link that hangs holds up the others for a second at most',async()=>{
 let release;
 const stuck=press(4,item,()=>new Promise(resolve=>{ release=resolve; })), begun=Date.now();
 await press(5,item);
 assert.ok(Date.now()-begun>=990 && Date.now()-begun<1500,`${Date.now()-begun} ms`);
 const next=Date.now();
 await press(6);
 assert.ok(Date.now()-next<200,'a button does not wait for a link');
 release();
 await stuck;
});

test('nobody claims a tab that several pages or the user may have opened, and each says so once',async()=>{
 await Promise.all([4,5].map(id=>press(id,undefined,async()=>{ await later(10); if(id===4) created(14); await later(20); })));
 for(const id of [4,5]) assert.deepEqual([await newTabs(id),await newTabs(id)],[{unsure:[14]},{}]);
 await press(6);
 await later(5);
 created(16);
 assert.deepEqual([await newTabs(6),await newTabs(6)],[{unsure:[16]},{}],'after the action');
 // On an allowed site the page itself says where it came from.
 for(const id of [7,8]) approve(id,list);
 await Promise.all([7,8].map(id=>press(id,undefined,async()=>{ await later(10); if(id===7) created(2); await later(20); },{url:id===7 ? list : item})));
 assert.equal(await adopt(browser(list),2,item),true);
 assert.deepEqual([await newTabs(7),await newTabs(8)],[{opened:[{tab:2,approved:true}]},{}]);
});

test('a run hears only of its own actions',async()=>{
 await press(1,item,()=>created(2),{run:'a'});
 assert.deepEqual(await newTabs(1,'b'),{});
 assert.equal(await adopt(browser(),2,item),true,'the slow page of a run that is over');
 assert.deepEqual(await newTabs(1,'b'),{});
 // Slow pages of an earlier step still belong to the run.
 await press(1,item,()=>created(3),{run:'c'});
 assert.equal(await adopt({scripting:{executeScript:async()=>[]}},3,item),true);
 await press(1,undefined,undefined,{run:'c'});
 assert.deepEqual(await newTabs(1,'c'),{opened:[{tab:3,approved:true}]});
});
