import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {approve,grants} from '../packages/extension/access.js';
import {capture} from '../packages/extension/capture.js';
import {change} from '../packages/extension/settings.js';

const url='https://shop.example/';
let front,taken,api;
beforeEach(()=>{
 grants.clear();
 approve(1,url);
 change('capture',true);
 front=1;
 taken=0;
 api={tabs:{get:async id=>({id,url,windowId:7,active:id===front}),update:async id=>{front=id;},
  captureVisibleTab:async windowId=>{ assert.equal(windowId,7); taken++; return 'data:picture'; }}};
});
const take=options=>capture(api,1,{...options},0,async picture=>({image:picture}));

test('capture is off until the user turns it on',async()=>{
 change('capture',false);
 assert.match((await take()).error,/off/);
 assert.equal(taken,0);
});

test('only the approved tab in front is captured, and others come forward only on request',async()=>{
 assert.deepEqual(await take(),{image:'data:picture'});
 front=2;
 assert.match((await take()).error,/behind/);
 assert.deepEqual([taken,front],[1,2]);
 assert.deepEqual(await take({show:true}),{image:'data:picture'});
 assert.equal(front,1);
});

test('a picture is thrown away when another tab came forward or approval ended',async()=>{
 const {get}=api.tabs;
 for(const meanwhile of [()=>{front=2;},()=>grants.delete(1),()=>{api.tabs.get=async id=>({...await get(id),windowId:8});}]) {
  front=1;
  api.tabs.get=get;
  approve(1,url);
  api.tabs.captureVisibleTab=async()=>{ meanwhile(); return 'data:someone else'; };
  assert.deepEqual(Object.keys(await take()),['error']);
 }
});

test('a missing Chrome permission is told apart from a hidden window',async()=>{
 for(const [message,reason] of [["Either the '<all_urls>' or 'activeTab' permission is required.",/icon/],['Failed to capture tab: image readback failed',/minimized/]]) {
  api.tabs.captureVisibleTab=async()=>{ throw Error(message); };
  assert.match((await take()).error,reason);
 }
});

test('Chrome takes only two pictures a second, so another one waits for its turn',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 const late=async going=>{ for(let n=0;n<40;n++) { await new Promise(resolve=>setImmediate(resolve)); t.mock.timers.tick(100); } return going; };
 const quota=Error('This request exceeds the MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota.');
 let refusals=2;
 api.tabs.captureVisibleTab=async()=>{ taken++; if(refusals-->0) throw quota; return 'data:picture'; };
 assert.deepEqual(await late(take()),{image:'data:picture'});
 assert.equal(taken,3);
 // The user may take the tab back meanwhile.
 refusals=2;
 taken=0;
 const going=take();
 await new Promise(resolve=>setImmediate(resolve));
 front=2;
 assert.match((await late(going)).error,/Another tab came forward/);
 assert.equal(taken,1);
 front=1;
 refusals=Infinity;
 assert.match((await late(take())).error,/two pictures a second/);
});
