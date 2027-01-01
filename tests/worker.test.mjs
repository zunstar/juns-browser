import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import {FILES} from '../packages/extension/inpage.js';
import {classify,grants} from '../packages/extension/access.js';
import {dispatch} from '../packages/extension/router.js';

const flow='https://labs.google/fx/ko/tools/flow';
const music='https://www.flowmusic.app/';
const tabs=new Map([[2,{id:2,windowId:8,url:flow}],[3,{id:3,windowId:8,url:music}]]);
const api={tabs:{get:async id=>tabs.get(id),query:async()=>[...tabs.values()],create:async opts=>{assert.equal(opts.active,false);tabs.set(4,{id:4,...opts});return tabs.get(4)},
 group:async ({tabIds})=>{assert.deepEqual(tabIds,[2,3]);return 7}},
 tabGroups:{update:async()=>{}},scripting:{executeScript:async opts=>opts.files?[]:[{result:{ok:true}}]}};
const send=(params)=>dispatch({protocol:1,scope:'browser',...params},api);
test('origin and path boundaries',()=>{
 assert.equal(classify(flow),'flow');
 assert.equal(classify(music),'music');
 assert.equal(classify('https://flowmusic.google/'),'music');
 assert.equal(classify(flow+'evil'),'web');
 assert.equal(classify('https://flowmusic.google.evil.test/'),'web');
 for(const u of ['file:///tmp/a','chrome://settings','javascript:x','https://me:pw@example.org/']) assert.equal(classify(u),null);
});
test('only explicitly approved tabs, no implicit cross-product fallback',async()=>{
 grants.clear();
 await assert.rejects(send({op:'inspect',tab:2}));
 grants.set(2,{url:flow,scope:'flow',epoch:'first'});
 grants.set(3,{url:music,scope:'music',epoch:'second'});
 const directory=await send({op:'tabs'});
 assert.equal(directory.tabs.length,2);
 assert.equal(directory.siteGuard,true);
 await assert.rejects(send({op:'inspect',scope:'music',tab:2}));
 await assert.rejects(send({op:'inspect',protocol:2,tab:2}));
 assert.ok((await send({op:'inspect',scope:'flow'})).ok);
 await assert.rejects(send({op:'open',tab:2,url:'file:///etc/passwd'}));
 assert.equal((await send({op:'open',tab:2,url:music})).tab,4);
 assert.ok(!grants.has(4));
 await assert.rejects(send({op:'group',tabs:[2,4],title:'work'}));
 assert.equal((await send({op:'group',tabs:[2,3],title:'work'})).group,7);
 tabs.get(2).url='https://example.org/';
 await assert.rejects(send({op:'inspect',tab:2}));
 grants.delete(3);
 await assert.rejects(send({op:'inspect',scope:'music'}));
});

test('revocation during inspection prevents injection',async()=>{
 grants.clear();
 grants.set(3,{url:music,scope:'music',epoch:'revoked'});
 let calls=0;
 const cancelling={...api,scripting:{executeScript:async()=>{calls++; grants.delete(3);return [];}}};
 await assert.rejects(dispatch({protocol:1,scope:'music',op:'inspect'},cancelling));
 assert.equal(calls,1);
});

test('one-use snapshots cannot cross approvals, scopes, or navigations', async()=>{
 const {operate}=await import('../packages/extension/operate.js');
 let clicks=0;
 const button={isConnected:true,checkVisibility:()=>true,getClientRects:()=>[{x:0,y:0,width:4,height:4}],ownerDocument:{defaultView:{}},
   getRootNode:()=>({elementsFromPoint:()=>[button]}),contains:el=>el===button,
   matches:()=>true,click:()=>clicks++};
 globalThis.location={href:flow};
 for(const name of FILES) runInThisContext(readFileSync('packages/extension/'+name,'utf8'));
 globalThis.listPageElements=(_limit,nodes)=>{nodes.push(button);return {items:[{name:'test'}]};};
 const {snapshot}=operate({scope:'flow',op:'inspect'},flow,'epoch1');
 const request={op:'click',scope:'flow',snapshot,index:0};
 assert.ok(operate(request,flow,'epoch2').error);
 assert.ok(operate({...request,scope:'browser'},flow,'epoch1').error);
 assert.ok(operate(request,music,'epoch1').error);
 assert.ok(operate(request,flow,'epoch1').dispatched);
 assert.ok(operate(request,flow,'epoch1').error);
 assert.equal(clicks,1);
});

test('action outlines honor the user toggle and reduced motion',async()=>{
 const {operate}=await import('../packages/extension/operate.js');
 const outlines=[];
 const node={animate:frames=>outlines.push(frames[0].outline),getRootNode:()=>({})};
 globalThis.getComputedStyle=()=>({display:'block'});
 globalThis.location={href:flow};
 globalThis.listPageElements=(_limit,nodes)=>{nodes.push(node);return {items:[{name:'Example'}]};};
 globalThis.matchMedia=()=>({matches:false});
 const inspect=show=>operate({scope:'browser',op:'inspect'},flow,'key',show);
 inspect(false);
 assert.equal(outlines.length,0);
 inspect(true);
 assert.equal(outlines.length,1);
 globalThis.matchMedia=()=>({matches:true});
 inspect(true);
 assert.equal(outlines.length,1);
});

test('different tabs run in parallel, conflicting actions are never queued',async()=>{
 grants.clear();
 let finish;
 const started=[];
 const simulate={tabs:{get:async id=>({id,url:music})},scripting:{
   executeScript:async ({target})=>{
     started.push(target.tabId);
     if(target.tabId===7 && started.length===1) await new Promise(resolve=>{finish=resolve});
     return [{result:{dispatched:true}}];
   }
 }};
 for(const id of [7,8]) grants.set(id,{url:music,scope:'music',epoch:String(id)});
 const act=(tab,op='click')=>dispatch({protocol:1,scope:'browser',op,tab},simulate);
 const first=act(7);
 await new Promise(resolve=>setImmediate(resolve));
 assert.ok((await act(8)).dispatched);
 const conflict=await act(7,'fill');
 assert.match(conflict.error,/busy/i);
 const group=await dispatch({protocol:1,scope:'browser',op:'group',tabs:[8,7],title:'work'},simulate);
 assert.match(group.error,/busy/i);
 assert.deepEqual(started,[7,8]);
 finish();
 assert.ok((await first).dispatched);
 await assert.rejects(act(7,'invalid'));
 assert.ok((await act(7)).dispatched);
});

test('a product can require the origin it selected before dispatch',async()=>{
 grants.clear();
 grants.set(3,{url:music,scope:'music',epoch:'origin'});
 await assert.rejects(send({op:'inspect',tab:3,expectedSite:'https://example.org'}));
 assert.ok((await send({op:'inspect',tab:3,expectedSite:'https://www.flowmusic.app'})).ok);
});
