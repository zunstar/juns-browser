import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {grants} from '../packages/extension/access.js';
import {event,quiet} from './fake_chrome.mjs';

test('failed setup, reconnect, navigation and a late disconnect keep the badge and grants consistent',async()=>{
 const badges=new Map(), titles=new Map();
 const link=()=>({onDisconnect:event(),onMessage:event(),disconnect(){}});
 const tab={id:5,url:'https://example.org/'};
 const runtime={onConnect:event(),onMessage:event(),connectNative(){throw Error('not available')}};
 const action={onClicked:event(),async setBadgeText({tabId,text}){badges.set(tabId,text)},
   async setTitle({tabId,title}){titles.set(tabId,title)}};
 const tabs={onRemoved:event(),onUpdated:event(),onReplaced:event(),onCreated:event()};
 globalThis.chrome={...quiet(),runtime,tabs,action};
 await import('../packages/extension/worker.js');
 const click=()=>action.onClicked.fire(tab);
 click();
 assert.equal(badges.get(5),'ERR');
 assert.equal(grants.size,0);
 const first=link();
 runtime.connectNative=()=>first;
 click();
 assert.equal(titles.get(5),'connectedTitle');
 tabs.onUpdated.fire(5,{status:'loading'});
 assert.equal(grants.size,0);
 assert.equal(badges.get(5),'');
 await new Promise(resolve=>setTimeout(resolve,350));
 const next=link();
 runtime.connectNative=()=>next;
 click();
 first.onDisconnect.fire();
 assert.equal(badges.get(5),'ON');
 next.onDisconnect.fire();
 assert.equal(grants.size,0);
 assert.equal(titles.get(5),'errorTitle');
 action.onClicked.fire({...tab,incognito:true});
 assert.equal(badges.get(5),'NO');
 assert.equal(grants.size,0);
 for(const locale of ['en','ko']){
  const messages=JSON.parse(readFileSync('packages/extension/_locales/'+locale+'/messages.json'));
  for(const key of ['connectedTitle','errorTitle','unsupportedTitle']) assert.ok(messages[key].message);
 }
});
