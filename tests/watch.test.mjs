import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {allowSites} from '../packages/extension/access.js';
import {drain,hear,letGo,listen,moved,prepare,windDown} from '../packages/extension/watch.js';

let calls, api;
beforeEach(()=>{
 calls=[];
 allowSites(['https://shop.example/*']);
 api={scripting:{
  executeScript:async({files,func,args,world,target})=>{ assert.equal(target.allFrames,true); calls.push(files ? files+' '+world : func===watchPage ? 'watch '+args[0].answer : func.name); return []; },
  registerContentScripts:async scripts=>{ calls.push(['register',...scripts.map(({js,matches,world,runAt})=>[...js,...matches,world,runAt].join(' '))]); },
  unregisterContentScripts:async()=>{ calls.push('unregister'); },
 }};
});
const settled=()=>new Promise(resolve=>setImmediate(resolve));
const accept={answer:'accept'};

test('new pages are prepared once, only on sites the user always allows, and only while steps run',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 await prepare(api,'https://elsewhere.example/');
 windDown(api);
 t.mock.timers.tick(15000);
 assert.deepEqual(calls,[]);
 await prepare(api,'https://shop.example/list');
 windDown(api);
 t.mock.timers.tick(14000);
 await prepare(api,'https://shop.example/list');
 t.mock.timers.tick(14000);
 assert.deepEqual(calls,[['register','relay.js https://shop.example/* ISOLATED document_start','dialogs.js https://shop.example/* MAIN document_start']],'ended during a request');
 windDown(api);
 t.mock.timers.tick(14999);
 assert.ok(!calls.includes('unregister'));
 t.mock.timers.tick(1);
 assert.equal(calls.at(-1),'unregister');
});

test('a page that a run moves to is watched too, but not after the run or its last request',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 moved(api,2);
 await listen(api,2,'a',accept);
 assert.deepEqual(calls.splice(0),['relay.js ISOLATED','watch accept'],'the relay has to be there first');
 moved(api,2);
 moved(api,3);
 await settled();
 assert.deepEqual(calls.splice(0),['relay.js ISOLATED','watch accept']);
 await letGo(api,[2]);
 moved(api,2);
 assert.deepEqual(calls.splice(0),['giveBack','stopListening']);
 await listen(api,2,'b',accept);
 t.mock.timers.tick(15000);
 calls.length=0;
 moved(api,2);
 assert.deepEqual(calls,[]);
});

test('the user gets a page back at once, whether the run answered its dialogs or left them to the user',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 letGo(api);
 await listen(api,6,'a',accept);
 t.mock.timers.tick(15000);
 await listen(api,4,'a',accept);
 await listen(api,5,'b');
 calls.length=0;
 letGo(api,[4]);
 letGo(api,[4]);
 await null;
 assert.deepEqual(calls.splice(0),['giveBack','stopListening']);
 letGo(api);
 moved(api,5);
 await null;
 assert.deepEqual(calls,['stopListening']);
});

test('what an earlier run left behind is gone before another one listens, and the same run goes on',async()=>{
 await listen(api,7,'a',accept);
 for(const [run,options,expected] of [['a',accept,['relay.js ISOLATED','watch accept']],['b',{answer:'dismiss'},['giveBack','stopListening','relay.js ISOLATED','watch dismiss']],['c',undefined,['giveBack','stopListening']],['c',undefined,[]],['d',undefined,['stopListening']]]) {
  calls.length=0;
  assert.equal(await listen(api,7,run,options),true);
  assert.deepEqual(calls,expected,run);
 }
 await listen(api,8,undefined,accept);
 calls.length=0;
 await listen(api,8,undefined);
 assert.deepEqual(calls,['giveBack','stopListening'],'a request that chose nothing');
});

test('what a page said belongs to the run that it was said to, for 15 seconds after its last request',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 hear(1,['dialogs','alert: Before']);
 await listen(api,1,'a',accept);
 hear(1,['dialogs','alert: Saved']);
 await listen(api,1,'a',accept);
 hear(1,['errors','x is undefined']);
 assert.deepEqual(drain(1,'b'),{});
 assert.deepEqual(drain(1,'a'),{dialogs:['alert: Saved'],errors:['x is undefined']});
 assert.deepEqual(drain(1,'a'),{});
 hear(1,['dialogs','confirm: Leave?']);
 const over=letGo(api,[1]);
 hear(1,['dialogs','confirm: Sure?']);
 await over;
 hear(1,['dialogs','alert: Private']);
 assert.deepEqual(drain(1,'a'),{dialogs:['confirm: Leave?','confirm: Sure?']},'answered before the page heard that the user took over');
 await listen(api,1,'a',accept);
 hear(1,['dialogs','alert: Old']);
 await listen(api,1,'b',accept);
 assert.deepEqual([drain(1,'a'),drain(1,'b')],[{},{}]);
 hear(1,['dialogs','alert: Late']);
 t.mock.timers.tick(15000);
 assert.deepEqual(drain(1,'b'),{});
});

test('dialog and error messages are hidden before they are cut short',async()=>{
 const long=('a'.repeat(60)+'@'+'b'.repeat(130)+'.com ').repeat(10)+'x'.repeat(30);
 await listen(api,1,'a',accept);
 for(const text of ['김 고객(010-1234-5678)을 삭제할까요?','가'.repeat(195)+' 010-1234-5678',long+' 010-1234-5678']) hear(1,['dialogs',text]);
 hear(1,['errors','No user kim@example.com']);
 const {dialogs,errors}=drain(1,'a');
 assert.equal(dialogs[0],'김 고객([hidden])을 삭제할까요?');
 assert.equal(dialogs[1].length,200);
 assert.doesNotMatch(dialogs[1]+dialogs[2],/01/);
 assert.deepEqual(errors,['No user [hidden]']);
});

test('a page that tampers with its messages gets nothing else through',async()=>{
 await listen(api,1,'a',accept);
 for(const junk of [undefined,'text',7,{dialogs:['x']},[],['dialogs'],['dialogs',1],['dialogs',{text:'x'}],['opened','x'],['until','x'],['__proto__','x'],['dialogs','ok'],...Array(500).fill(['dialogs','y'.repeat(9000)])]) hear(1,junk);
 const said=drain(1,'a');
 assert.deepEqual(Object.keys(said),['dialogs']);
 assert.equal(said.dialogs[0],'ok');
 assert.deepEqual([said.dialogs.length,said.dialogs[1].length],[20,200]);
});
