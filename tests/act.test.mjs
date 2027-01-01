import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {allowSites,control,grants} from '../packages/extension/access.js';
import {dispatch} from '../packages/extension/router.js';
import {change,defaults,settings} from '../packages/extension/settings.js';
import {drain,hear} from '../packages/extension/watch.js';

const page='https://shop.example/list';
beforeEach(()=>{
 grants.clear();
 allowSites([]);
 control.paused=false;
 Object.assign(settings,defaults);
 grants.set(1,{scope:'web',url:page,epoch:'first'});
});
const later=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// Answers like the tools in a page: every control is ready at once.
function browser(answers={},active=true) {
 const calls=[];
 const reply={aim:{at:[0,0]},perform:{dispatched:true},...answers};
 return {calls,
  tabs:{get:async id=>({id,url:page,status:'complete',active}),update:async(id,{url,active:front})=>{calls.push(front?'front':'goto '+url);active=true;},reload:async()=>{calls.push('reload');}},
  scripting:{executeScript:async({files,args})=>{
   if(files) return [];
   calls.push(args[0]);
   const answer=reply[args[0]];
   return [{result:await (typeof answer==='function'?answer(...args[1]):answer)}];
  }}};
}
// The worker adds what the page said.
const act=async(api,extra)=>({...await dispatch({protocol:1,scope:'browser',op:'act',tab:1,timeout:0,...extra},api),...drain(1,extra.run)});

test('the delay chosen by the user runs after the outline and before the action, and a client cannot shorten it',async()=>{
 change('pace',150);
 const times={};
 const api=browser({aim:()=>{times.aim=Date.now();return {at:[0,0]};},perform:()=>{times.perform=Date.now();return {dispatched:true};}});
 assert.ok((await act(api,{do:'click',name:'Save',pace:0})).dispatched);
 assert.ok(times.perform-times.aim>=149,String(times.perform-times.aim));
 change('pace',0);
 await act(api,{do:'click',name:'Save',pace:120});
 assert.ok(times.perform-times.aim>=119,'a client may ask for a longer delay');
});

test('a run keeps its tab between its steps, so that two runs never mix',async()=>{
 const api=browser(), step=(run,extra)=>act(api,{do:'click',name:'Save',run,...extra});
 const ask=extra=>dispatch({protocol:1,scope:'browser',tab:1,...extra},api);
 assert.ok((await step('a')).dispatched);
 for(const other of [step('b'),step(),step('b',{do:'finish'}),ask({op:'read'}),ask({op:'click',index:0}),ask({op:'group',tabs:[1],title:'Mine'})]) assert.match((await other).error,/^Tab busy/);
 assert.ok((await step('a',{do:'expect',url:'/list'})).dispatched);
 await step('a',{do:'finish'});
 assert.ok((await step('b')).dispatched);
 const now=Date.now;
 Date.now=()=>now()+15001;
 try { assert.ok((await step('c')).dispatched,'a run that broke off holds the tab for good'); }
 finally { Date.now=now; }
});

test('a run that ended with a problem frees its tab at once',async()=>{
 const lost=browser();
 for(const [reply,why] of [[{error:'x',ended:true},'silent'],[null,'refused']]) {
  grants.set(1,{scope:'web',url:page,epoch:'first'});
  await act(browser(),{do:'click',name:'Save',run:'a'});
  if(why==='refused') { control.paused=true; await assert.rejects(act(lost,{do:'click',name:'Save',run:'a'})); control.paused=false; }
  else { grants.delete(1); grants.set(1,{scope:'web',url:page,epoch:'again'}); }
  assert.ok((await act(lost,{do:'click',name:'Save',run:'b'})).dispatched,why);
 }
});

test('a run that the user stopped presses nothing any more',async()=>{
 let ready=false;
 const api=browser({aim:()=>ready ? {at:[0,0]} : {retry:'"Pay" is disabled.'}});
 const waiting=act(api,{do:'click',name:'Pay',run:'a',timeout:3000});
 let over=false;
 waiting.catch(()=>{ over=true; });
 await later(150);
 assert.match((await act(api,{do:'finish',run:'b'})).error,/^Tab busy/);
 await later(250);
 assert.equal(over,false,'another run stopped this one');
 assert.match((await act(api,{do:'finish',run:'a'})).error,/^Tab busy/);
 ready=true;
 await assert.rejects(waiting,/stopped/);
 assert.equal(api.calls.includes('perform'),false);
 assert.ok((await act(api,{do:'finish',run:'a'})).dispatched);
 assert.ok((await act(api,{do:'click',name:'Pay',run:'c'})).dispatched);
});

test('the single tools show the place before the delay as well, and only with outlines on',async()=>{
 change('pace',120);
 const seen=[];
 const api=browser();
 api.scripting.executeScript=async({func,args})=>{ seen.push([func?.name,args?.at(-1),Date.now()]); return [{result:{dispatched:true}}]; };
 const send=highlight=>dispatch({protocol:1,scope:'browser',op:'click',tab:1,snapshot:'s',index:2},api,highlight);
 await send(true);
 const [mark,press]=seen.filter(([name])=>['point','operate'].includes(name));
 assert.deepEqual([mark[0],press[0]],['point','operate']);
 assert.ok(mark[1]>=120+350 && press[2]-mark[2]>=119,`${mark[1]} ${press[2]-mark[2]}`);
 seen.length=0;
 await send(false);
 assert.equal(seen.some(([name])=>name==='point'),false);
});

test('pausing or disconnecting during the delay stops at once and sends nothing',async()=>{
 change('keepSite',true);
 for(const step of [{do:'click',name:'Pay'},{do:'goto',url:page+'?next'},{do:'reload'}]) {
  for(const stop of [()=>{control.paused=true;},()=>grants.delete(1)]) {
   control.paused=false;
   grants.set(1,{scope:'web',url:page,epoch:'first'});
   const api=browser();
   const going=act(api,{...step,pace:2000});
   await later(60);
   const stopped=Date.now();
   stop();
   await going.catch(()=>{});
   assert.ok(Date.now()-stopped<500,'still waiting after '+(Date.now()-stopped));
   assert.deepEqual(api.calls.filter(one=>one!=='aim'),[],step.do+' '+stop);
  }
 }
});

test('an address that fits before the action is reported like any other check that held already',async()=>{
 const asked=[], api=browser({perform:req=>{ asked.push(req.before); return {dispatched:true,already:[0]}; }}), before=[{text:'Saved'},{url:'/list'},{url:'/done'}];
 assert.deepEqual(await act(api,{do:'click',name:'Save',before}),{dispatched:true,already:[0,1]});
 assert.deepEqual(asked,[before]);
 assert.deepEqual(await act(browser({perform:{dispatched:true,already:[]}}),{do:'click',name:'Save',before:[{url:'/done'}]}),{dispatched:true});
});

// What the page told in dialogs and errors since anyone asked, as the part of dialogs.js in the page keeps it.
function telling(api,rows) {
 const run=api.scripting.executeScript;
 api.scripting.executeScript=async options=>{
  if(options.world==='MAIN') return [{frameId:0,result:true}];
  const reply=await run(options);
  for(const text of rows.splice(0)) hear(1,['dialogs',text]);
  return reply;
 };
 return api;
}

test('a text that a dialog or a notice said counts as shown, also one that comes while the step waits',async()=>{
 const missing={retry:'"저장되었습니다" is not shown.'}, step={do:'expect',text:'저장되었습니다',dialogs:'dismiss',timeout:2000}, nobody={dialogs:[],messages:[]};
 const early=browser({check:missing});
 for(const said of [{dialogs:['alert: 저장되었습니다'],messages:[]},{dialogs:[],messages:['주문이 저장되었습니다.']},{dialogs:['confirm, answered with no because the page had just opened: 저장되었습니다']}]) assert.deepEqual(await act(early,{...step,said}),{dispatched:true,said:true});
 assert.equal(early.calls.includes('check'),false,'the page does not have to show it as well');
 for(const later of ['alert: 저장되었습니다',null]) {
  let polls=0;
  const rows=[], begun=Date.now(), api=telling(browser({check:()=>{ if(++polls===3 && later) rows.push(later); return {...missing,...(polls===3 && !later && {messages:['저장되었습니다']})}; }}),rows);
  assert.deepEqual(await act(api,{...step,said:nobody}),{dispatched:true,said:true,...(later ? {dialogs:[later]} : {messages:['저장되었습니다']})});
  assert.ok(polls===3 && Date.now()-begun<1000,`${polls} ${Date.now()-begun}ms`);
 }
 // The kind of a dialog is not what it said, and other steps look at the page alone.
 for(const [text,said] of [['alert',{dialogs:['alert: 저장되었습니다']}],['print',{dialogs:['print']}],['저장되었습니다',{dialogs:['confirm: 저장할까요?'],messages:['저장하지 못했습니다']}],['저장되었습니다',undefined]])
  assert.equal((await act(telling(browser({check:missing}),['alert: 저장되었습니다'].slice(text==='저장되었습니다' && said ? 1 : 0)),{...step,text,said,timeout:0})).waiting,missing.retry,text);
});

test('the text for prompt windows reaches the page as a text only',async()=>{
 for(const [prompt,expected] of [['Invoices','Invoices'],['',''],[undefined,undefined],[7,undefined]]) {
  const wishes=[], api=browser(), run=api.scripting.executeScript;
  api.scripting.executeScript=async options=>options.func===watchPage ? (wishes.push(options.args[0]),[{frameId:0,result:true}]) : options.world==='MAIN' ? [] : run(options);
  await act(api,{do:'click',name:'New folder',dialogs:'accept',prompt});
  assert.deepEqual(wishes.map(({answer,typed})=>[answer,typed]),[['accept',expected]]);
 }
});

test('errors that went unheard while a page loaded are mentioned once',async()=>{
 let since;
 const api=browser({check:()=>{ for(const said of [['late',''],['errors','Broken'],{late:true},'late']) hear(1,said); return {ok:true}; }}), run=api.scripting.executeScript;
 api.scripting.executeScript=async options=>options.world==='MAIN' ? (since??=options.args[0].began,[{frameId:0,result:true}]) : run(options);
 const step={do:'expect',text:'Orders',errors:true,run:'a',began:1700};
 assert.deepEqual(await act(api,step),{dispatched:true,began:1700,errors:['Broken'],late:true});
 assert.equal(since,1700,'the page cannot tell whether it came during the run');
 const quiet=browser({check:{ok:true}}), other=quiet.scripting.executeScript;
 quiet.scripting.executeScript=async options=>options.world==='MAIN' ? [{frameId:0,result:true}] : other(options);
 assert.deepEqual(await act(quiet,step),{dispatched:true,began:1700});
});

test('what the page said before a press is kept apart, because it says nothing about it',async()=>{
 change('keepSite',true);
 const rows=['alert: 첫째 저장됨'], api=telling(browser({aim:()=>({at:[0,0],messages:['첫 알림']}),perform:()=>{ rows.push('alert: 둘째 저장됨'); return {dispatched:true,messages:['직전 알림']}; }}),rows);
 assert.deepEqual(await act(api,{do:'click',name:'저장',dialogs:'dismiss',run:'a',began:1}),{dispatched:true,began:1,earlier:{messages:['첫 알림','직전 알림'],dialogs:['alert: 첫째 저장됨']},dialogs:['alert: 둘째 저장됨']});
 // Nothing was pressed yet.
 rows.push('alert: 아직');
 assert.deepEqual(await act(telling(browser({aim:{retry:'button "저장" is disabled.',messages:['기다림']}}),rows),{do:'click',name:'저장',dialogs:'dismiss',run:'a',began:1}),{waiting:'button "저장" is disabled.',began:1,messages:['기다림'],dialogs:['alert: 아직']});
 rows.push('alert: 떠나기 전');
 const moving=telling(browser(),rows);
 assert.deepEqual((await act(moving,{do:'reload',dialogs:'dismiss',run:'a',timeout:100})).earlier,{dialogs:['alert: 떠나기 전']});
 await act(browser(),{do:'finish',run:'a'});
 assert.deepEqual(await act(browser(),{do:'scroll',delta:9}),{dispatched:true},'single tools have no steps before them');
});

test('a page listens for notices during every step of a run, and only then, and hears when the run began',async()=>{
 const since=[], order=[], api=browser(), kept=globalThis.location;
 globalThis.location={href:page};
 globalThis.pageTools={attend:time=>{ since.push(time); order.push('attend'); },notices:()=>{ order.push('notices'); return ['Saved']; },check:()=>({ok:true}),read:()=>({text:'Orders'})};
 api.scripting.executeScript=async({files,func,args})=>files ? [] : [{result:await func(...args)}];
 try {
  const {began,...first}=await act(api,{do:'expect',css:'html',run:'a'});
  assert.ok(Date.now()-began<500);
  assert.deepEqual(first,{dispatched:true,messages:['Saved']});
  assert.deepEqual(await act(api,{do:'expect',css:'html',run:'a',began:1700}),{dispatched:true,began:1700,messages:['Saved']});
  assert.deepEqual([since,order],[[began,1700],['attend','notices','attend','notices']],'what stands there already comes with the first answer');
  await act(api,{do:'finish',run:'a'});
  since.length=0;
  await dispatch({protocol:1,scope:'browser',op:'read',tab:1},api);
  assert.deepEqual(since,[]);
 } finally { delete globalThis.pageTools; globalThis.location=kept; }
});

test('a text that has gone says whether anyone saw it',async()=>{
 let polls=0;
 const still={retry:'"Saving" is still shown.',shown:true}, step={do:'expect',gone:'Saving',timeout:1000};
 assert.deepEqual(await act(browser({check:()=>++polls<3 ? still : {ok:true}}),step),{dispatched:true,shown:true});
 assert.deepEqual(await act(browser({check:{ok:true}}),step),{dispatched:true});
 assert.deepEqual(await act(browser({check:still}),{...step,timeout:0}),{waiting:still.retry,shown:true});
});

test('typing pauses between characters and hands back its position when time runs out',async()=>{
 const typed=[];
 const api=browser({strike:({chars})=>{typed.push(chars.join(''));return {dispatched:true,typed:chars.length};}});
 const reply=await act(api,{do:'type',name:'Search',value:'abcd',typing:60,timeout:100});
 assert.ok(reply.typed>=1 && reply.typed<4,JSON.stringify(reply));
 assert.ok((await act(api,{do:'type',name:'Search',value:'abcd',typed:reply.typed,timeout:1000})).dispatched);
 assert.equal(typed.join(''),'abcd');
});

test('a page that needs long for every character takes a long text in several pieces',async()=>{
 const taken=[], wholes=[];
 const api=browser({strike:({chars,whole})=>{ const some=chars.slice(0,3); taken.push(...some); wholes.push(whole); return {dispatched:true,typed:some.length}; }});
 assert.deepEqual(await act(api,{do:'type',name:'Memo',value:'abcdefgh',timeout:1000}),{dispatched:true});
 assert.deepEqual([taken.join(''),wholes],['abcdefgh',['abcdefgh','abcdefgh','abcdefgh']]);
});

test('typing that goes on in another request does not look for the field again',async()=>{
 const api=browser({aim:{retry:'Nothing matches "input:placeholder-shown".'},strike:({chars})=>({dispatched:true,typed:chars.length})});
 assert.ok((await act(api,{do:'type',css:'input:placeholder-shown',value:'abc',typed:1,again:true})).dispatched);
 assert.deepEqual(api.calls,['strike']);
});

test('typing that breaks off is a failure, although the field was already emptied',async()=>{
 const api=browser({strike:{error:'The field lost focus while typing.'}});
 const {dispatched,error}=await act(api,{do:'type',name:'Amount',value:'10000',timeout:1000});
 assert.deepEqual([dispatched,error],[false,'The field lost focus while typing.']);
});

test('every request for typing gets at least one character in, however slow the page is',async()=>{
 const typed=[];
 const api=browser({strike:({chars})=>{typed.push(...chars);return {dispatched:true,typed:chars.length};}});
 const step={do:'type',name:'Search',value:'abc',typing:1,timeout:0};
 assert.equal((await act(api,step)).typed,1);
 assert.equal((await act(api,{...step,typed:1})).typed,2);
 assert.ok((await act(api,{...step,typed:2})).dispatched);
 assert.deepEqual(typed,['a','b','c']);
});

test('typing that starts a slow navigation hands back its position',async()=>{
 const api=browser({strike:()=>{ pendingUrl=page+'?q=a'; return {dispatched:true,typed:1}; }});
 let pendingUrl;
 api.tabs.get=async id=>({id,url:page,pendingUrl,status:'complete',active:true});
 assert.equal((await act(api,{do:'type',name:'Search',value:'abc',typing:1,timeout:100})).typed,1);
});

test('the page hears where it is, how much of the text is left and whether the last character fits',async()=>{
 for(const [url,local] of [['http://localhost/',true],[page,false]]) {
  const asked=[];
  const api=browser({strike:given=>{ asked.push(given); return {dispatched:true,typed:1,...(given.whole && {differs:true})}; }});
  grants.set(1,{scope:'web',url,epoch:'first'});
  api.tabs.get=async id=>({id,url,status:'complete',active:true});
  assert.equal((await act(api,{do:'type',name:'Amount',value:'12a',typing:1,timeout:1000})).differs,true);
  assert.deepEqual(asked,[{chars:['1'],local},{chars:['2'],local},{chars:['a'],local,whole:'12a'}]);
 }
});

test('a link to a certain text on a page opens an ordinary page',async()=>{
 for(const [url,seen] of [[page+'#:~:text=Order%207',page],[page+'#top:~:text=Order',page+'#top'],[page+'?q=:~:x',page+'?q=:~:x']]) {
  grants.set(1,{scope:'web',url,epoch:'first'});
  const places=[], api=browser();
  api.tabs.get=async id=>({id,url,status:'complete',active:true});
  api.scripting.executeScript=async({files,func,args})=>{ if(files) return []; places.push(func.name==='operate' ? args[1] : args[2]); return [{result:{ok:true,dispatched:true}}]; };
  assert.ok((await act(api,{do:'expect',text:'Order'})).dispatched);
  await dispatch({protocol:1,scope:'browser',op:'click',tab:1,snapshot:'s',index:0},api);
  assert.deepEqual(places,[seen,seen]);
 }
});

test('the delay before an action does not use up the time to wait',async()=>{
 change('keepSite',true);
 const since=Date.now(), box=browser({perform:{dispatched:true,unsettled:true},unsettled:()=>Date.now()-since<500 ? {unsettled:true} : {}});
 assert.ok((await act(box,{do:'check',name:'Mail',pace:300,timeout:300})).dispatched);
 const api=browser(), next=page+'?next';
 let tab={id:1,url:page,status:'complete',active:true};
 api.tabs.get=async()=>({...tab});
 api.tabs.update=async(id,{url})=>{ tab={...tab,pendingUrl:url,status:'loading'}; setTimeout(()=>{ tab={id:1,url,status:'complete',active:true}; },1050); };
 assert.ok((await act(api,{do:'goto',url:next,pace:400,timeout:1200})).dispatched);
});

test('a box that was ready at the last moment still gets time to change',async()=>{
 const since=Date.now(), box=browser({perform:{dispatched:true,unsettled:true},unsettled:()=>Date.now()-since<600 ? {unsettled:true} : {}});
 assert.ok((await act(box,{do:'check',name:'Mail',timeout:0})).dispatched);
 // Its client may go on waiting. The box is not pressed again.
 const dead=browser({perform:{dispatched:true,unsettled:true},unsettled:{unsettled:true}});
 for(const [more,presses] of [[{},1],[{sent:true,again:true},1]]) {
  const reply=await act(dead,{do:'check',name:'Mail',timeout:0,...more});
  assert.match(reply.waiting,/pressed once.*did not change/);
  assert.equal(reply.sent,true);
  assert.equal(dead.calls.filter(one=>one==='perform').length,presses);
 }
 const late=browser({unsettled:{}});
 assert.deepEqual(await act(late,{do:'check',name:'Mail',timeout:0,sent:true,again:true}),{dispatched:true});
 assert.deepEqual(late.calls,['unsettled']);
});

test('going back waits for a page that is still busy instead of saying that there is none',async()=>{
 change('keepSite',true);
 const api=browser(), asked=[];
 api.scripting.executeScript=async({func,injectImmediately})=>{ asked.push(injectImmediately); return [{result:func.name==='travel' ? null : undefined}]; };
 const {waiting,sent}=await act(api,{do:'back'});
 assert.match(waiting,/still loading/);
 assert.deepEqual([sent,asked],[undefined,[true]]);
 api.scripting.executeScript=async()=>[{result:false}];
 assert.match((await act(api,{do:'back'})).error,/no page in that direction/);
});

test('nothing is sent before the page answers its dialogs the way the client chose',async()=>{
 let busy=true;
 const api=browser(), run=api.scripting.executeScript;
 api.scripting.executeScript=async options=>options.func===watchPage ? [{frameId:7,result:true},{frameId:0,result:!busy}] : options.world==='MAIN' ? [] : run(options);
 const {waiting,sent}=await act(api,{do:'click',name:'Pay',dialogs:'dismiss'});
 assert.match(waiting,/not ready/);
 assert.deepEqual([sent,api.calls],[undefined,[]]);
 setTimeout(()=>{ busy=false; },50);
 assert.ok((await act(api,{do:'click',name:'Pay',dialogs:'dismiss',timeout:1000})).dispatched);
});

test('a run does not go on after the user paused or approved the tab again in the middle of it',async()=>{
 const api=browser({check:{ok:true}}), step=(run,extra)=>act(api,{do:'expect',text:'Saved',run,...extra});
 assert.ok((await step('old')).dispatched);
 assert.ok((await step('old',{going:true})).dispatched);
 grants.set(1,{scope:'web',url:page,epoch:'new'});
 const {error,ended}=await step('old',{going:true});
 assert.match(error,/paused JUNS Browser or ended the approval/);
 assert.equal(ended,true);
 assert.ok((await act(api,{do:'finish',run:'old',going:true})).dispatched);
 assert.ok((await step('new')).dispatched);
});

test('the end of a run does not wait for a page that is still coming in',async()=>{
 const api=browser(), run=api.scripting.executeScript, held=[];
 api.scripting.executeScript=options=>{ if(!options.injectImmediately) held.push(options); return options.injectImmediately ? run(options) : new Promise(()=>{}); };
 assert.ok((await act(api,{do:'finish'})).dispatched);
 assert.deepEqual([held.length,api.calls],[0,['release']]);
});

test('a box whose page loaded again is looked for in the new page, and one that is gone is mentioned',async()=>{
 change('keepSite',true);
 const done={dispatched:true}, dead='The box was pressed once, but it did not change.';
 // What the tools of the old page say at last, and what those of the new page say once they are there.
 async function check(old,fresh,{ends,pending,...more}={}) {
  const api=browser({perform:{dispatched:true,unsettled:true}}), run=api.scripting.executeScript, begun=Date.now();
  grants.set(1,{scope:'web',url:page,epoch:'first'});
  let pressed=0;
  api.scripting.executeScript=async options=>{
   const [name,given]=options.args || [];
   if(name==='perform') pressed++;
   if(name!=='unsettled') return run(options);
   assert.deepEqual([given[0].do,given[0].name],['check','Open']);
   if(!options.injectImmediately) { assert.equal(given[1].local,false); return [{result:typeof fresh==='function' ? await fresh(Date.now()-begun) : fresh}]; }
   if(ends) grants.delete(1);
   if(pending) api.tabs.get=async id=>({id,url:page,pendingUrl:page,status:'loading',active:true});
   return [{result:old}];
  };
  const reply=await act(api,{do:'check',name:'Open',timeout:400,...more});
  assert.ok(pressed<=1,'pressed twice');
  return {...reply,ms:Date.now()-begun};
 }
 const same=async(going,expected,least,most)=>{ const {ms,...reply}=await going; assert.deepEqual(reply,expected); assert.ok(ms>=least && ms<most,`${ms}ms`); };
 await same(check({},null),done,0,500);
 await same(check({gone:true},null),{...done,gone:true},0,500);
 await same(check(null,{}),done,0,500);
 await same(check(null,ms=>ms<600 ? {unsettled:true} : {},{timeout:2000}),done,600,1200);
 await same(check(null,{unsettled:true}),{waiting:dead,sent:true},900,1600);
 // A page may draw its box a moment after it has loaded.
 await same(check(null,ms=>ms<700 ? {gone:true} : {},{timeout:4000}),done,700,1300);
 await same(check(null,{gone:true},{timeout:4000}),{...done,gone:true},1400,2500);
 await same(check(null,{},{pending:true}),{waiting:'The page is still loading. Give it more time.',sent:true},900,1600);
 await same(check(null,()=>new Promise(()=>{})),{waiting:'The page is still loading. Give it more time.',sent:true},900,1600);
 const {left,dispatched,ms}=await check(null,()=>assert.fail('looked into a page without approval'),{ends:true});
 assert.ok(dispatched && /not approved/.test(left) && ms<500,`${left} ${ms}ms`);
 // Its client asks again. Nothing is pressed any more.
 await same(check(null,{},{sent:true,again:true}),done,0,500);
});

test('a key counts as pressed once it was let go, and one that is not costs no more than a second',async()=>{
 let polls=0;
 const api=browser({perform:{dispatched:true,held:true},unsettled:()=>++polls<3 ? {held:true} : {}});
 assert.deepEqual(await act(api,{do:'press',key:'ArrowDown'}),{dispatched:true});
 assert.equal(polls,3);
 const begun=Date.now(), stuck=browser({perform:{dispatched:true,held:true},unsettled:{held:true}});
 assert.deepEqual(await act(stuck,{do:'press',key:'ArrowDown'}),{dispatched:true});
 assert.ok(Date.now()-begun<1500);
});

test('a move is tried again when the page changes its address during the delay',async()=>{
 change('keepSite',true);
 const {follow}=await import('../packages/extension/access.js');
 for(const [step,sent] of [[{do:'reload'},'reload'],[{do:'goto',url:page+'?next'},'goto '+page+'?next']]) {
  let url=page;
  const api=browser(), turn=address=>{ url=address; grants.set(1,follow(1,url)); };
  api.tabs.get=async id=>({id,url,status:'complete',active:true});
  setTimeout(()=>turn(page+'?tab=1'),80);
  assert.ok((await act(api,{...step,pace:200,timeout:2000})).dispatched,step.do);
  assert.deepEqual(api.calls,[sent]);
  const restless=setInterval(()=>turn(page+'?n='+Date.now()),50);
  const {waiting,sent:gone}=await act(api,{...step,pace:200,timeout:300});
  clearInterval(restless);
  assert.deepEqual([waiting,gone,api.calls.length],['The page changed.',undefined,1]);
 }
});

test('a move that ends on a site without approval ends the run, and its answers stay out of the page approved next',async()=>{
 const {moved}=await import('../packages/extension/watch.js');
 change('keepSite',true);
 let url=page;
 const api=browser(), run=api.scripting.executeScript, watching=[];
 api.scripting.executeScript=async options=>{ if(options.func===watchPage) watching.push(options.args[0].answer); return options.world==='MAIN' ? [] : run(options); };
 api.tabs.get=async id=>({id,url,status:'complete',active:true});
 api.tabs.update=async()=>{ grants.delete(1); url='https://login.example/'; };
 const {error,ended}=await act(api,{do:'goto',url:page+'?next',dialogs:'accept',run:'a',timeout:300});
 assert.match(error,/^The page moved to/);
 assert.equal(ended,true);
 assert.deepEqual(watching,['accept']);
 grants.set(1,{scope:'web',url,epoch:'new'});
 moved(api,1);
 assert.deepEqual(watching,['accept']);
});

test('a run that the user stopped does not go on waiting for a page',async()=>{
 change('keepSite',true);
 const api=browser();
 let tab={id:1,url:page,status:'complete',active:true};
 api.tabs.get=async()=>({...tab});
 api.tabs.update=async(id,{url})=>{ tab={...tab,pendingUrl:url,status:'loading'}; };
 const waiting=act(api,{do:'goto',url:page+'?next',run:'a',timeout:10000}).then(()=>'done',error=>error.message);
 await later(1300);
 const stopped=Date.now();
 assert.match((await act(api,{do:'finish',run:'a'})).error,/^Tab busy/);
 assert.match(await waiting,/stopped|still loading/);
 assert.ok(Date.now()-stopped<500,`${Date.now()-stopped}ms`);
});

test('a tab in the middle of a run is not closed by another client',async()=>{
 const {opened}=await import('../packages/extension/popups.js');
 const closed=[], api=browser();
 api.tabs.remove=async ids=>{ closed.push(...ids); };
 for(const id of [1,2]) opened.add(id);
 const close=(tabs,run)=>dispatch({protocol:1,scope:'browser',op:'close',tabs,run},api);
 const going=act(api,{do:'click',name:'Save',run:'a',pace:200});
 await later(50);
 assert.match((await close([1],'a')).error,/^Tab busy/);
 await going;
 assert.match((await close([2,1])).error,/^Tab busy/);
 assert.deepEqual(closed,[]);
 await act(api,{do:'finish',run:'a'});
 assert.deepEqual((await close([2,1])).closed,[2,1]);
 opened.clear();
});

test('a control that never gets ready is reported with the reason, never pressed',async()=>{
 const api=browser({aim:{retry:'button "Save" is disabled.'}});
 assert.deepEqual(await act(api,{do:'click',name:'Save'}),{waiting:'button "Save" is disabled.'});
 assert.ok(!api.calls.includes('perform'));
});

test('a reason says as well what the client cannot see, whether waiting longer would help or not',async()=>{
 const reason='No single option matches "Paris". Options: Seoul, Busan', behind=reason+'. The tab is behind another one. Set show if this needs drawing or an animation, because Chrome stops both there.';
 const choose=(answer,active,timeout)=>act(browser({perform:{retry:reason,...answer}},active),{do:'select',name:'City',value:'Paris',timeout});
 assert.deepEqual(await choose({},true,0),{waiting:reason});
 assert.deepEqual(await choose({},false,0),{waiting:behind});
 assert.deepEqual(await choose({brief:true},false,4000),{error:behind});
 const {error}=await act(browser({check:{retry:'2 matches. Set nth.',brief:true}},false),{do:'expect',name:'Next',state:'enabled',timeout:4000});
 assert.match(error,/^2 matches\. Set nth\. The tab is behind another one\./);
});

test('a reason that passes at once or not at all is waited for only a short while',async()=>{
 const two={retry:'2 matches. Set nth or kind.',brief:true}, off={retry:'button "Next" is disabled.'}, steps=[[{do:'click',name:'Next'},'aim'],[{do:'select',name:'City',value:'Seoul'},'perform'],[{do:'expect',name:'Next',state:'enabled'},'check'],[{do:'read',css:'p'},'read']];
 const begin=(n,step,answers)=>{ grants.set(n,{scope:'web',url:page,epoch:'first'}); return act(browser(answers),{...step,tab:n,timeout:4000}); };
 await Promise.all(steps.flatMap(([step,tool],n)=>[
  (async()=>{
   const begun=Date.now();
   assert.deepEqual(await begin(10+n,step,{[tool]:two}),{error:two.retry},tool);
   assert.ok(Date.now()-begun>=1400 && Date.now()-begun<2500,`${tool} ${Date.now()-begun}ms`);
  })(),
  (async()=>{
   const begun=Date.now(), later={aim:{at:[0,0]},perform:{dispatched:true},check:{ok:true},read:{text:'Seoul'}};
   assert.ok((await begin(20+n,step,{[tool]:()=>Date.now()-begun<900 ? two : later[tool]})).dispatched,tool);
  })(),
  (async()=>{
   // Whatever else there is to wait for in between gets its own time.
   const begun=Date.now(), {waiting,error}=await begin(30+n,step,{[tool]:()=>Date.now()-begun<1000 || Date.now()-begun>1400 && Date.now()-begun<2400 ? two : off});
   assert.match(waiting || error,/is disabled/,tool);
  })(),
 ]));
});

test('only a development page tells its path when the address is not the expected one',async()=>{
 const why=async url=>{
  grants.set(1,{scope:'web',url,epoch:'first'});
  const api=browser();
  api.tabs.get=async id=>({id,url,status:'complete',active:true});
  return (await act(api,{do:'expect',url:'/done'})).waiting;
 };
 assert.match(await why('https://shop.example/users/kim?token=1'),/^The address has no such part\. .*\/orders/);
 assert.equal(await why('http://localhost:3000/users/kim@example.com?token=1'),'The address is http://localhost:3000/users/[hidden].');
});

test('an internet address is confirmed only in whole parts, and a hidden value in any address only in full',async()=>{
 const api=browser();
 const found=async(url,wanted)=>{
  api.tabs.get=async id=>({id,url,status:'complete',active:true});
  grants.set(1,{scope:'web',url,epoch:'first'});
  return Boolean((await act(api,{do:'expect',url:wanted})).dispatched);
 };
 const shop='https://shop.example/orders/17?email=kim%40example.com&state=paid#top', dev='http://localhost:3000/users/kim%40example.com/edit?tab=all&q=%EC%9A%B4%EB%8F%99%ED%99%94';
 for(const part of ['https://shop.example/orders','shop.example','/','/orders','orders/17','?email=','kim@example.com','email=kim%40example.com&','state=paid','#top',shop]) assert.equal(await found(shop,part),true,part);
 for(const part of ['/ord','17?email=k','kim','example.com','kim@example','state=p','op','paid#t']) assert.equal(await found(shop,part),false,part);
 for(const part of ['/users','/us','kim@example.com','/edit?tab=a','q=운동','운동화'.normalize('NFD'),dev]) assert.equal(await found(dev,part),true,part);
 for(const part of ['kim','users/kim@exam','example.com','/Users']) assert.equal(await found(dev,part),false,part);
});

test('an approval that the user ended is not blamed on the page',async()=>{
 let url=page;
 const api=browser({perform:()=>{ grants.clear(); return {dispatched:true}; }});
 api.tabs.get=async id=>({id,url,status:'complete',active:true});
 assert.match((await act(api,{do:'click',name:'Save'})).left,/^This tab is not approved/);
 grants.set(1,{scope:'web',url:page,epoch:'first'});
 const moving=browser({perform:()=>{ grants.clear(); url='https://shop.example/done'; return {dispatched:true}; }});
 moving.tabs.get=api.tabs.get;
 assert.match((await act(moving,{do:'click',name:'Save'})).left,/^The page moved/);
});

test('a page that only started to leave keeps its approval, for example during a download',async()=>{
 change('keepSite',true);
 const api=browser({check:{ok:true},read:{text:'Orders'}});
 let pendingUrl='https://files.example/list.zip';
 api.tabs.get=async id=>({id,url:page,pendingUrl,status:'loading',active:true});
 for(const step of [{do:'click',name:'Save'},{do:'expect',text:'Saved'},{do:'read'},{do:'goto',url:page+'?next'},{do:'finish'}]) {
  const reply=await act(api,step);
  assert.match(reply.waiting,/still loading/,step.do);
  assert.equal(reply.sent,undefined);
 }
 assert.deepEqual(api.calls,[]);
 setTimeout(()=>{ pendingUrl=undefined; },150);
 assert.ok((await act(api,{do:'click',name:'Save',timeout:2000})).dispatched);
});

test('a page that a press leaves is waited for, also when a busy Chrome begins only a moment later',async()=>{
 const other='https://elsewhere.example/', begins=tab=>({pendingUrl:other,status:'loading',...tab});
 // What a tab says from when on, after a press that follows a link or sends a form.
 async function follow(leaves,steps,more) {
  grants.set(1,{scope:'web',url:page,epoch:'first'});
  let tab={url:page,status:'complete'}, begun=0;
  const api=browser({perform:()=>{ begun=Date.now(); for(const [ms,change] of steps) setTimeout(change,ms,next=>{ tab=next; }); return {dispatched:true,...(leaves && {leaves})}; }});
  api.tabs.get=async id=>({id,active:true,...tab});
  const reply=await act(api,{do:'click',name:'Pay',timeout:3000,...more});
  return {...reply,ms:Date.now()-begun};
 }
 const goes=[[300,set=>set(begins({url:page}))],[500,set=>{ grants.delete(1); set({status:'loading'}); }]];
 const left=await follow(true,goes);
 assert.match(String(left.left),/^The page moved to a site that is not approved/);
 assert.equal('leaves' in left,false,'only for the extension itself');
 assert.equal((await follow(true,goes.slice(0,1),{timeout:0})).loading,true,'even with no time to wait');
 // The page answered with a file, or its script took over.
 const stays=await follow(true,[]);
 assert.deepEqual([stays.dispatched,stays.left,stays.loading],[true,undefined,undefined]);
 assert.ok(stays.ms>=900 && stays.ms<1400,`${stays.ms} ms`);
 const quick=await follow(true,[[60,()=>grants.set(1,{scope:'web',url:page+'?next',epoch:'second'})]]);
 assert.ok(quick.dispatched && quick.ms<400,`${quick.ms} ms`);
 assert.ok((await follow(false,[])).ms<300,'nothing to wait for');
});

test('a move is sent once and then waited for, however long the server takes',async()=>{
 change('keepSite',true);
 const api=browser(), next=page+'?next';
 let tab={id:1,url:page,status:'complete',active:true};
 api.tabs.get=async()=>({...tab});
 api.tabs.update=async(id,{url})=>{ api.calls.push('goto '+url); tab={...tab,pendingUrl:url,status:'loading'}; };
 const first=await act(api,{do:'goto',url:next,timeout:1100});
 assert.match(first.waiting,/still loading/);
 assert.equal(first.sent,true);
 const more={do:'goto',url:next,timeout:100,sent:true,again:true};
 assert.equal((await act(api,more)).sent,undefined,'the client already knows');
 tab={id:1,url:next,status:'complete',active:true};
 assert.ok((await act(api,more)).dispatched);
 assert.deepEqual(api.calls,['goto '+next]);
});

test('a document that is still coming in is not taken for an open dialog',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 const api=browser(), run=api.scripting.executeScript;
 let status='loading', hangs=()=>true;
 api.tabs.get=async id=>({id,url:page,status,active:true});
 api.scripting.executeScript=options=>hangs(options) ? new Promise(()=>{}) : run(options);
 async function late(step) {
  const going=act(api,{timeout:10000,...step});
  for(let n=0;n<15;n++) { await new Promise(resolve=>setImmediate(resolve)); t.mock.timers.tick(1000); }
  return going;
 }
 for(const step of [{do:'expect',text:'Orders'},{do:'read'},{do:'click',name:'Save'}]) {
  assert.match((await late(step)).waiting,/still loading.*dialog/,step.do);
  assert.equal(grants.get(1).silent,undefined,'the next request must not give up after a second');
 }
 assert.match((await late({do:'expect',text:'Orders',dialogs:'dismiss'})).waiting,/always allows in the side panel/);
 hangs=({args})=>args?.[0]==='perform';
 assert.match((await late({do:'click',name:'Pay'})).error,/still loading.*may have taken effect/,'the press may have gone out');
 status='complete';
 grants.set(1,{scope:'web',url:page,epoch:'first'});
 hangs=({files})=>files;
 assert.match((await late({do:'expect',text:'Orders'})).error,/does not answer/);
});

test('a page that the server did not deliver is no arrival, and one that shows a dialog is',async()=>{
 change('keepSite',true);
 const api=browser();
 api.scripting.executeScript=async()=>{ throw Error('Frame with ID 0 is showing error page'); };
 for(const step of [{do:'goto',url:page+'?next'},{do:'reload'}]) {
  const {dispatched,error}=await act(api,step);
  assert.deepEqual([dispatched,error],[undefined,'The page failed to load.'],step.do);
 }
 api.scripting.executeScript=()=>new Promise(()=>{});
 assert.ok((await act(api,{do:'reload'})).dispatched);
});

test('reading waits while the page changes its address',async()=>{
 const asked=[];
 let replies=[];
 const api=browser({read:options=>{ asked.push(options); return replies.shift(); }});
 const later=()=>[{retry:'The page changed.'},{text:'Order 7 saved',next:4000}];
 replies=later();
 assert.deepEqual(await act(api,{do:'read',text:'Order',timeout:1000}),{dispatched:true,text:'Order 7 saved',next:4000});
 assert.equal(asked[1].find,'Order');
 replies=later();
 assert.deepEqual(await dispatch({protocol:1,scope:'browser',op:'read',tab:1,find:'Order',from:5,most:100},api),{text:'Order 7 saved',next:4000});
 assert.deepEqual([asked[3].find,asked[3].from,asked[3].most],['Order',5,100]);
 replies=[{retry:'The page changed.'}];
 assert.match((await act(api,{do:'read'})).waiting,/changed/);
});

test('listing the controls waits for the page as well',async()=>{
 const asked=[], replies=[{retry:'The page changed.'},{items:[{kind:'button',name:'Save'}],truncated:false}];
 const api=browser({controls:(...given)=>{ asked.push(given); return replies.shift(); }});
 assert.deepEqual(await act(api,{do:'inspect',kind:'button',timeout:1000}),{dispatched:true,items:[{kind:'button',name:'Save'}],truncated:false});
 assert.deepEqual([asked[1][0].kind,asked[1][1].local],['button',false]);
});

test('a tab behind others comes forward only when asked, and a failed wait says why that may help',async()=>{
 const behind=browser({check:{retry:'"Saved" is not shown.'}},false);
 assert.match((await act(behind,{do:'expect',text:'Saved'})).waiting,/^"Saved" is not shown\. .*Set show if/);
 assert.deepEqual(behind.calls,['check']);
 assert.deepEqual(await act(behind,{do:'expect',text:'Saved',show:true}),{waiting:'"Saved" is not shown.'});
 assert.deepEqual(behind.calls,['check','front','check']);
 const slow=browser({},false);
 slow.tabs.get=async id=>({id,url:page,pendingUrl:page+'?next',status:'loading',active:false});
 assert.doesNotMatch((await act(slow,{do:'expect',text:'Saved'})).waiting,/Set show/,'coming forward loads nothing faster');
 grants.clear();
 const lost=browser({},false);
 await assert.rejects(act(lost,{do:'click',name:'Save',show:true}));
 assert.deepEqual(lost.calls,[]);
});

test('a page that stops answering is explained in time and gets nothing afterwards',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 let release;
 const early=browser(), blocked=[], sent=[];
 early.scripting.executeScript=()=>new Promise(resolve=>{ sent.push('script'); blocked.push(()=>resolve([{result:true}])); });
 early.tabs.reload=async()=>{ sent.push('reload'); };
 for(const step of [{do:'click',name:'Pay',dialogs:'dismiss'},{do:'reload',errors:true},{do:'back',dialogs:'dismiss'}]) {
  grants.set(1,{scope:'web',url:'http://localhost/',epoch:'first'});
  early.tabs.get=async id=>({id,url:'http://localhost/',status:'complete',active:true});
  const lost=act(early,step);
  for(let n=0;n<15;n++) { await new Promise(resolve=>setImmediate(resolve)); t.mock.timers.tick(1000); }
  assert.match((await lost).error,/does not answer/,step.do);
  sent.length=0;
  for(let n=0;n<20;n++) { blocked.splice(0).forEach(one=>one()); await new Promise(resolve=>setImmediate(resolve)); t.mock.timers.tick(1000); }
  assert.deepEqual(sent,[],step.do+' went on');
 }
 grants.set(1,{scope:'web',url:page,epoch:'first'});
 const api=browser();
 const run=api.scripting.executeScript;
 api.scripting.executeScript=options=>options.args ? run(options) : new Promise(resolve=>{release=resolve;});
 const settle=async()=>{ for(let n=0;n<20;n++) await new Promise(resolve=>setImmediate(resolve)); };
 const going=act(api,{do:'click',name:'Pay',timeout:5000});
 await settle();
 t.mock.timers.tick(14000);
 const reply=await going;
 assert.match(reply.error,/dialog/);
 assert.equal(reply.ended,true);
 const again=act(api,{do:'click',name:'Pay',timeout:5000});
 await settle();
 t.mock.timers.tick(1000);
 assert.match((await again).error,/^Nothing was sent.*dialog/,'the second request must not wait as long');
 release([]);
 for(let n=0;n<5;n++) { await settle(); t.mock.timers.tick(1000); }
 assert.deepEqual(api.calls,[]);
 api.scripting.executeScript=run;
 const next=act(api,{do:'click',name:'Pay'});
 await settle();
 t.mock.timers.tick(100);
 await settle();
 t.mock.timers.tick(100);
 assert.ok((await next).dispatched,'the tab must not stay busy');
 assert.equal(grants.get(1).silent,false,'later requests must not knock again');
});

test('a script held up by a dialog does nothing once it starts',async()=>{
 const {operate}=await import('../packages/extension/operate.js');
 globalThis.location={href:page};
 globalThis.window={scrollBy:()=>assert.fail('acted too late')};
 assert.match(operate({op:'scroll',delta:10,scope:'browser'},page,'first',false,false,Date.now()-1).error,/blocked/);
 let late;
 const api=browser();
 api.scripting.executeScript=async({files,func,args})=>{ if(files) return []; late=await func(...args.slice(0,3),Date.now()-1); return [{result:late}]; };
 assert.ok((await act(api,{do:'click',name:'Pay'})).waiting);
 assert.deepEqual(late,{retry:'The page changed.'});
 grants.set(1,{scope:'web',url:'http://localhost/',epoch:'first'});
 api.tabs.get=async id=>({id,url:'http://localhost/',status:'complete',active:true});
 globalThis.navigation={canGoBack:true};
 globalThis.history={back:()=>assert.fail('went back too late')};
 api.scripting.executeScript=async({func,args})=>[{result:func(args[0],Date.now()-1)}];
 assert.match((await act(api,{do:'back'})).waiting,/still loading/);
});

test('a dialog that the user has to answer holds a run up without ending it, and the page tells later what the press came to',async()=>{
 const open=/^A dialog is probably open in the page, and only the user can close it\./, step={do:'click',name:'Delete',run:'a',asks:true,timeout:100}, more={...step,going:true,sent:true,again:true,timeout:1000};
 const hangs=()=>new Promise(()=>{}), presses=api=>api.calls.filter(one=>one==='perform').length;
 let api=browser({perform:hangs});
 const begun=Date.now(), first=await act(api,step);
 assert.match(first.waiting,open);
 assert.match(first.waiting,/may have taken effect/);
 assert.deepEqual([first.asks,first.sent,first.ended],[true,true,undefined]);
 assert.ok(Date.now()-begun<1600);
 assert.match((await act(api,{...step,run:'b'})).error,/^Tab busy/,'another run must not get in between');
 // The page is still blocked, then the press is over.
 api=browser({outcome:hangs});
 const still=await act(api,{...more,timeout:100});
 assert.deepEqual([still.asks,still.sent,/may have taken effect/.test(still.waiting),presses(api)],[true,true,true,0]);
 const states=[{begun:true},{begun:true},{dispatched:true,gone:true,already:[0]}];
 api=browser({outcome:()=>states.shift(),unsettled:{}});
 const {began,...second}=await act(api,more);
 assert.deepEqual([second,presses(api)],[{dispatched:true,gone:true,already:[0]},0]);
 for(const [outcome,expected,pressed] of [[{error:'The page put the old text back.'},{error:'The page put the old text back.'},0],[null,{dispatched:true},0],
  // The dialog was there before the press. So it is time for it now.
  [{idle:true},{dispatched:true},1],[{retry:'The control changed.'},{dispatched:true},1]]) {
  api=browser({outcome,unsettled:{}});
  const {began,earlier,...reply}=await act(api,more);
  assert.deepEqual([reply,presses(api)],[expected,pressed],JSON.stringify(outcome));
 }
});

test('a script behind a link runs also when the user took long to answer what the page asked first',async()=>{
 const script='javascript:goPage(2)', done={dispatched:true,scripts:[{address:script,way:[]}]};
 const api=browser({outcome:done,unsettled:{},[script]:true});
 const {began,...reply}=await act(api,{do:'click',name:'Page two',run:'a',asks:true,sent:true,again:true,timeout:1000});
 assert.deepEqual([reply,api.calls.filter(one=>one===script).length,api.calls.includes('perform')],[{dispatched:true},1,false]);
});

test('a repeated step presses nothing once its text is there, and says when there is no more to press',async()=>{
 for(const [answers,presses] of [[{aim:{met:true}},0],[{perform:{met:true}},1]]) {
  const api=browser(answers), {began,...reply}=await act(api,{do:'click',name:'Next',run:'a',unless:'Page 3',timeout:1000});
  assert.deepEqual([reply,api.calls.filter(one=>one==='perform').length,api.calls.includes('unsettled')],[{met:true},presses,false]);
 }
 for(const [aim,absent] of [[{retry:'Nothing matches "More".',absent:true},true],[{retry:'button "More" is covered by dialog "Notice".'},undefined]])
  assert.equal((await act(browser({aim}),{do:'click',name:'More',run:'a'})).absent,absent);
});

test('a check waits for the user as well, and the end of a run does not wait long',async()=>{
 const hangs=()=>new Promise(()=>{}), step={run:'a',asks:true,timeout:100};
 const looking=await act(browser({check:hangs}),{...step,do:'expect',text:'Deleted'});
 assert.match(looking.waiting,/only the user can close it\.$/);
 assert.deepEqual([looking.asks,looking.sent],[true,undefined]);
 const loading=browser({check:hangs});
 loading.tabs.get=async id=>({id,url:page,status:'loading',active:true});
 const slow=await act(loading,{...step,do:'expect',text:'Deleted'});
 assert.deepEqual([slow.asks,/^The page is still loading/.test(slow.waiting)],[undefined,true]);
 const begun=Date.now(), last=await act(browser({release:hangs}),{...step,do:'finish',timeout:0});
 assert.ok(!last.error && Date.now()-begun<1500);
 assert.equal(grants.get(1).silent,true,'the next request must not wait long for an open dialog');
});

test('what an earlier run left in the page never answers for a request that chose nothing',async()=>{
 const {letGo,listen}=await import('../packages/extension/watch.js');
 for(const request of [{do:'click',name:'Delete'},{op:'click',snapshot:'s',index:0},{op:'scroll',delta:1}]) {
  const api=browser(), sent=[];
  const run=api.scripting.executeScript;
  api.scripting.executeScript=async options=>{ if(options.world==='MAIN') sent.push(options.func===watchPage ? 'watch' : 'stop'); else if(options.args) sent.push('page'); return options.func?.name==='operate' ? [{result:{dispatched:true}}] : run(options); };
  await letGo(api,[1]);
  await listen(api,1,'earlier',{answer:'accept'});
  await act(api,request);
  assert.deepEqual(sent.slice(0,3).filter(one=>one!=='page' || sent.indexOf('page')>1),['watch','stop','page'],JSON.stringify(request));
 }
});

test('a page gives the user its dialogs back as soon as a run cannot go on there',async()=>{
 const ends={moved:{perform:()=>{ grants.clear(); return {dispatched:true}; }},refused:{aim:()=>{ grants.clear(); return {retry:'Nothing matches.'}; }},none:{}};
 for(const [how,answers] of Object.entries(ends)) {
  grants.set(1,{scope:'web',url:page,epoch:'first'});
  const api=browser(answers), run=api.scripting.executeScript;
  let givenBack=0;
  api.scripting.executeScript=async options=>{
   if(!options.world) return run(options);
   if(options.world==='MAIN' && options.func!==watchPage) givenBack++;
   return [];
  };
  const reply=await act(api,{do:'click',name:'Orders',dialogs:'accept',run:how,timeout:300}).catch(error=>error);
  assert.equal(givenBack,{moved:1,refused:1,none:0}[how],how);
  if(how==='moved') assert.ok(reply.left);
 }
});

test('new pages of a site are left alone again even after a request that ran out of time',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 allowSites(['https://shop.example/*']);
 const api=browser(), done=[];
 Object.assign(api.scripting,{executeScript:()=>new Promise(()=>{}),registerContentScripts:async()=>{done.push('register');},unregisterContentScripts:async()=>{done.push('unregister');}});
 const going=act(api,{do:'click',name:'Pay',dialogs:'dismiss'});
 const pass=async seconds=>{ for(let n=0;n<seconds;n++) { await new Promise(resolve=>setImmediate(resolve)); t.mock.timers.tick(1000); } };
 await pass(14);
 assert.match((await going).error,/does not answer/);
 assert.deepEqual(done,['register']);
 await pass(16);
 assert.deepEqual(done,['register','unregister']);
});

test('a notice that a broken off request heard is not the result of a later one',async()=>{
 const api=browser({check:()=>{ control.paused=true; return {retry:'"Order 7" is not shown.',messages:['Payment completed']}; }});
 await assert.rejects(act(api,{do:'expect',text:'Order 7',timeout:1000}));
 control.paused=false;
 assert.deepEqual(await act(browser(),{do:'click',name:'Refund'}),{dispatched:true});
});

test('a page gets no answers any more once the user stopped while the tab came forward',async()=>{
 for(const stop of [()=>{control.paused=true;},()=>grants.delete(1)]) {
  control.paused=false;
  grants.set(1,{scope:'web',url:page,epoch:'first'});
  const api=browser({},false), scripts=[];
  api.scripting.executeScript=async options=>{ scripts.push(options); return []; };
  const going=act(api,{do:'click',name:'Pay',dialogs:'accept',show:true});
  await later(100);
  stop();
  await assert.rejects(going);
  assert.deepEqual(scripts.filter(one=>one.files || one.func===watchPage),[],String(stop));
 }
});

test('every kind of line break is typed as one, never as Enter',async()=>{
 const typed=[];
 const api=browser({strike:({chars})=>{typed.push(...chars);return {dispatched:true,typed:chars.length};}});
 assert.ok((await act(api,{do:'type',name:'Chat',value:'a\r\nb\rc\nd',timeout:1000})).dispatched);
 assert.deepEqual(typed,['a','\n','b','\n','c','\n','d']);
});

test('only an action that can open a window claims new tabs',async()=>{
 const {adopt,created}=await import('../packages/extension/popups.js');
 allowSites(['https://shop.example/*']);
 for(const [step,expected] of [[{do:'hover',name:'Menu'},false],[{do:'fill',name:'Memo',value:'x'},false],[{do:'click',name:'Open'},true],[{do:'press',key:'Enter'},true]]) {
  const api=browser({aim:{at:[0,0],link:page+'/new'}});
  await act(api,step);
  created(9);
  assert.equal(await adopt({scripting:{executeScript:async()=>[{result:''}]}},9,page+'/new'),expected,step.do);
  grants.delete(9);
 }
});

test('numbers outside their range never reach the page',async()=>{
 const api=browser();
 for(const wrong of [{timeout:NaN},{timeout:'100'},{timeout:-1},{pace:5001},{pace:1.5},{typing:301},{typed:-1},{value:['a','\r']},{value:7},{key:['Enter']},{key:' '},{key:'\r'},{key:''},{name:['Save']},{text:{}},{css:7},{url:[]}])
  await assert.rejects(act(api,{do:'click',name:'Save',...wrong}),JSON.stringify(wrong));
 assert.deepEqual(api.calls,[]);
});
