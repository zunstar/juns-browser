import test from 'node:test';
import assert from 'node:assert/strict';
import {grants} from '../packages/extension/router.js';
const event=()=>({addListener(cb){this.emit=cb;}});
const tab={id:1,url:'https://example.org/private?query=draft',windowId:4};
const replies=[],states=[];
let disconnected=false;
const link={onMessage:event(),onDisconnect:event(),postMessage:m=>replies.push(m.reply),disconnect(){disconnected=true;}};
const runtime={connectNative:()=>link,getURL:path=>'chrome-extension://test/'+path,onConnect:event()};
const panel={name:'panel',sender:{url:runtime.getURL('panel.html')},onMessage:event(),onDisconnect:event(),postMessage:s=>states.push(s)};
const action={onClicked:event(),async setBadgeText(){},async setTitle(){}};
const tabs={get:async()=>tab,onUpdated:event(),onRemoved:event(),onReplaced:event()};
let scripts=0;
globalThis.chrome={commands:{onCommand:event()},runtime,action,tabs,i18n:{getMessage:k=>k},sidePanel:{async open(){}},
 scripting:{async executeScript(options){scripts++;return options.files?[]:[{result:{snapshot:'s',items:[{name:'draft'}]}}];}}};
const request=(op)=>link.onMessage.emit({id:1,protocol:1,scope:'browser',op,tab:1,text:'draft'});
test('panel controls cannot approve, pause blocks actions, history contains no content',async()=>{
 await import('../packages/extension/worker.js');
 runtime.onConnect.emit(panel);
 assert.ok(states.length);
 panel.onMessage.emit({op:'approve',id:1});
 assert.equal(grants.size,0);
 action.onClicked.emit(tab);
 await request('inspect');
 assert.equal(states.at(-1).tabs[0].site,'https://example.org');
 assert.equal(states.at(-1).counts.inspect,1);
 assert.doesNotMatch(JSON.stringify(states),/private|draft/);
 const grant=grants.get(1);
 panel.onMessage.emit({op:'pause'});
 for(const op of ['click','fill','scroll','inspect','open','group','tabs']){
  await request(op);
  assert.match(replies.at(-1).error,/paused/i);
 }
 assert.equal(scripts,2);
 panel.onMessage.emit({op:'resume'});
 assert.notEqual(grants.get(1).epoch,grant.epoch);
 await request('inspect');
 assert.equal(scripts,4);
 action.onClicked.emit({...tab,id:2});
 panel.onMessage.emit({op:'revoke',id:2});
 assert.equal(grants.size,1);
 panel.onMessage.emit({op:'stop'});
 assert.equal(grants.size,0);
 assert.equal(disconnected,true);
 assert.equal(states.at(-1).tabs.length,0);
});
