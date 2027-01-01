import test from 'node:test';
import assert from 'node:assert/strict';
import {event,quiet} from './fake_chrome.mjs';

test('nothing runs before the options of the user are known',async()=>{
 const tab={id:1,url:'https://shop.example/',windowId:1,status:'complete',active:true};
 const link={onMessage:event(),onDisconnect:event(),disconnect(){},postMessage(){}};
 let restore, first;
 globalThis.chrome={...quiet(),
  runtime:{connectNative:()=>link,getURL:path=>path,onConnect:event(),onMessage:event()},
  storage:{local:{get:()=>new Promise(resolve=>{restore=()=>resolve({settings:{pace:200}});}),set:async()=>{}}},
  action:{onClicked:event(),async setBadgeText(){},async setTitle(){}},
  tabs:{get:async()=>tab,onUpdated:event(),onRemoved:event(),onReplaced:event(),onCreated:event()},
  sidePanel:{async open(){}},
  scripting:{executeScript:async({files,args})=>{ if(!files && args[0]==='perform') first=Date.now(); return files ? [] : [{result:args[0]==='aim' ? {at:[0,0]} : {dispatched:true}}]; }}};
 await import('../packages/extension/worker.js');
 chrome.action.onClicked.fire(tab);
 const begun=Date.now();
 const going=link.onMessage.fire({id:1,protocol:1,scope:'browser',op:'act',do:'click',name:'Pay',tab:1});
 setTimeout(restore,30);
 await going;
 assert.ok(first-begun>=225,`${first-begun}ms`);
});
