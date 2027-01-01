import test,{afterEach,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {grants} from '../packages/extension/access.js';
import {dispatch} from '../packages/extension/router.js';

// Only documents tell where they are in time, and none of these ends its approval.
const page='http://localhost:3000/orders', LOADS='The page is still loading. Give it more time.';
const MAYBE='The page is still loading, or a dialog is open there that only the user can close.';
const SILENT='The page does not answer. It is probably showing a dialog, and only the user can close it.', SENT=' The last action may have taken effect, so inspect before repeating it.';
const LEAVING=' Chrome may be asking "Leave site?". That window always stays with the user.';
const EARLY=' Dialogs that a page opens while it loads can be answered only on sites that the user always allows in the side panel, and not on the first page after a move to another site.';

// Chrome holds a script back until the document is complete, unless it is told not to. A dialog holds all of them back.
function browser() {
 const state={tab:{status:'complete'},open:false,sent:[]};
 const answers={aim:{at:[0,0],link:'http://localhost:3000/members'},check:{ok:true},read:{text:'Orders'},travel:true,operate:{text:'Orders'}};
 const never=new Promise(()=>{});
 state.api={
  tabs:{
   get:async id=>({id,url:page,active:true,...state.tab}),
   update:async(id,{url,active})=>{ state.sent.push(active ? 'front' : 'goto'); if(url) state.after?.({status:'loading',pendingUrl:url}); },
   reload:async()=>{ state.sent.push('reload'); state.after?.({status:'loading',pendingUrl:page}); },
  },
  scripting:{executeScript:options=>{
   if(state.open || (state.tab.status==='loading' && !options.injectImmediately)) return never;
   if(options.files) return Promise.resolve([]);
   const name=options.func.name in answers ? options.func.name : options.args?.[0];
   // A press on a link does not come back while Chrome asks. A page that goes back itself hears of it later.
   if(name==='perform') { state.sent.push(name); state.after?.(); if(state.open) return never; }
   if(name==='travel') { state.sent.push(name); state.after?.({status:'loading',pendingUrl:page}); }
   return Promise.resolve([{result:answers[name]}]);
  }},
 };
 return state;
}
async function late(t,going) {
 for(let n=0;n<62;n++) { await new Promise(resolve=>setImmediate(resolve)); t.mock.timers.tick(250); }
 return going;
}
const ask=(state,request)=>dispatch({protocol:1,scope:'browser',tab:1,...request},state.api);
const step=(state,request)=>ask(state,{op:'act',timeout:0,...request});
beforeEach(()=>{ grants.set(1,{scope:'web',url:page,epoch:'first'}); });
afterEach(()=>grants.clear());

test('a page that only loads is not taken for one that shows a dialog, whatever was asked, and nothing gives up sooner afterwards',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 const state=browser();
 state.tab={status:'loading'};
 for(const [request,sent=''] of [[{op:'inspect'}],[{op:'read'}],[{op:'click',snapshot:'first',index:0},SENT]]) {
  assert.equal((await late(t,ask(state,request))).error,LOADS+sent,request.op);
  assert.notEqual(grants.get(1).silent,true,request.op);
 }
 for(const request of [{do:'read'},{do:'click',name:'Save'},{do:'expect',text:'Orders',dialogs:'accept'}]) assert.equal((await late(t,step(state,request))).waiting,LOADS,request.do);
 state.tab={status:'complete'};
 assert.equal((await late(t,ask(state,{op:'read'}))).text,'Orders');
});

test('a page that a dialog holds up while it loads says so, and only then the site has to be always allowed',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 const state=browser();
 state.tab={status:'loading'};
 state.open=true;
 assert.equal((await late(t,ask(state,{op:'inspect'}))).error,MAYBE);
 assert.equal((await late(t,step(state,{do:'read'}))).waiting,MAYBE);
 assert.equal((await late(t,step(state,{do:'read',dialogs:'accept'}))).waiting,MAYBE+EARLY);
 state.tab={status:'complete'};
 assert.equal((await late(t,step(state,{do:'read',dialogs:'accept'}))).error,SILENT+SENT);
});

test('a click that opened a dialog may have taken effect, also while pictures of the page still load',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 for(const op of ['click','fill','scroll']) {
  grants.set(1,{scope:'web',url:page,epoch:'first'});
  const state=browser(), run=state.api.scripting.executeScript;
  state.tab={status:'loading'};
  // The document itself is complete, so that Chrome lets every script in.
  state.api.scripting.executeScript=options=>{
   const reply=run({...options,injectImmediately:true});
   if(options.func?.name!=='operate') return reply;
   state.open=true;
   return new Promise(()=>{});
  };
  assert.equal((await late(t,ask(state,{op,snapshot:'first',index:0}))).error,SILENT+SENT,op);
  assert.equal(grants.get(1).silent,true);
 }
});

test('the window in which Chrome asks before it leaves a page is named, because nobody but the user can answer it',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 for(const [request,moving] of [[{do:'goto',url:page+'?next'},true],[{do:'reload'},true],[{do:'back'},true],[{do:'click',name:'Members'},false]]) {
  grants.set(1,{scope:'web',url:page,epoch:'first'});
  const state=browser();
  state.after=tab=>{ state.open=true; if(tab) state.tab=tab; };
  const reply=await late(t,step(state,{...request,dialogs:'accept'}));
  assert.equal(state.sent.length,1,request.do);
  assert.equal(moving ? reply.waiting : reply.error,moving ? MAYBE+LEAVING : SILENT+LEAVING+SENT,request.do);
  assert.equal(reply.sent,moving ? true : undefined,request.do);
  if(moving) assert.equal((await late(t,step(state,{do:'read',dialogs:'accept'}))).waiting,MAYBE+LEAVING,'after '+request.do);
 }
 // A server that takes its time leaves the page before it free.
 grants.set(1,{scope:'web',url:page,epoch:'first'});
 const state=browser();
 state.after=tab=>{ state.tab=tab; };
 assert.equal((await late(t,step(state,{do:'goto',url:page+'?next',dialogs:'accept'}))).waiting,LOADS);
});

test('a client asks only once for a tab to come to the front, so that happens also while its page loads',async()=>{
 const state=browser();
 state.tab={status:'loading',pendingUrl:page+'?next',active:false};
 assert.match((await step(state,{do:'expect',text:'Orders',show:true})).waiting,/still loading/);
 assert.deepEqual(state.sent,['front']);
});

test('other products that use the extension get the same answers as before',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 const state=browser();
 state.tab={status:'loading'};
 for(const request of [{scope:'web',op:'inspect'},{op:'inspect',expectedSite:'http://localhost:3000'}]) {
  grants.set(1,{scope:'web',url:page,epoch:'first'});
  if(request.scope) grants.set(1,{scope:'flow',url:'https://labs.google/fx/tools/flow',epoch:'first'});
  state.api.tabs.get=async id=>({id,url:grants.get(1).url,active:true,...state.tab});
  const asked={...request,...(request.scope && {scope:'flow'})};
  assert.equal((await late(t,ask(state,asked))).error,SILENT+SENT);
  assert.match((await late(t,ask(state,asked))).error,/^Nothing was sent\. The page still does not answer/);
 }
});
