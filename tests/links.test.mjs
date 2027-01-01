import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {allowSites,control,grants} from '../packages/extension/access.js';
import {dispatch} from '../packages/extension/router.js';

const page='https://shop.example/board';
beforeEach(()=>{
 grants.clear();
 allowSites([]);
 control.paused=false;
 grants.set(1,{scope:'web',url:page,epoch:'first'});
});

// A page where a press leads to these scripts. It runs what comes for its own world, frame by frame.
function browser({scripts=[{address:'javascript:goPage(2)',way:[]}],here=page,forbids=false,pressed=()=>{}}={}) {
 const ran=[], tab={id:1,url:page,status:'complete',active:true};
 const frame=(name,...inner)=>({...inner,location:{set href(address) { ran.push(name+' '+address); }}});
 const top=frame('top',frame('menu'),frame('main',frame('list')));
 const answers={operate:()=>{ pressed(tab); return {dispatched:true,scripts}; },isForbidden:()=>forbids};
 return {ran,tabs:{get:async()=>({...tab})},scripting:{executeScript:async({files,world,func,args=[]})=>{
  if(files) return [];
  if(world==='MAIN') {
   Object.assign(globalThis,{location:{href:here},window:top});
   return [{result:func(...args)}];
  }
  if(func.name in answers) return [{result:answers[func.name]()}];
  if(args[0]==='perform') pressed(tab);
  return [{result:{aim:{at:[0,0]},perform:{dispatched:true,scripts}}[args[0]]}];
 }}};
}
const click=(api,extra)=>dispatch({protocol:1,scope:'browser',op:'act',do:'click',name:'2',tab:1,timeout:0,...extra},api);
const clickOne=api=>dispatch({protocol:1,scope:'browser',op:'click',tab:1,snapshot:'s',index:0},api);

test('a script in an address runs once in the world of the page, in the frame of its link',async()=>{
 for(const press of [click,clickOne]) {
  const plain=browser(), framed=browser({scripts:[{address:'javascript:a()',way:[1,0]},{address:'javascript:b()',way:[0]}]});
  assert.deepEqual(await press(plain),{dispatched:true});
  assert.deepEqual(await press(framed),{dispatched:true});
  assert.deepEqual([plain.ran,framed.ran],[['top javascript:goPage(2)'],['list javascript:a()','menu javascript:b()']]);
 }
});

test('a script that did not run is no success',async()=>{
 for(const press of [click,clickOne]) {
  assert.deepEqual(await press(browser({forbids:true})),{error:'The page does not allow the script behind this link, so it did not run.'});
  for(const lost of [{here:page+'?next'},{pressed:tab=>{ tab.pendingUrl=page+'/next'; }},{scripts:[{address:'javascript:a()',way:[7]}]}]) {
   const api=browser(lost), run=api.scripting.executeScript;
   // Chrome reports nothing for a script that failed.
   api.scripting.executeScript=options=>run(options).catch(error=>{ if(options.world==='MAIN') return [{result:null}]; throw error; });
   assert.deepEqual(await press(api),{error:'The page moved on before the script behind this link could run.'},JSON.stringify(lost));
   assert.deepEqual(api.ran,[]);
  }
 }
});

test('no script runs once the user paused or ended the approval',async()=>{
 for(const stop of [()=>{ control.paused=true; },()=>grants.clear()]) {
  control.paused=false;
  grants.set(1,{scope:'web',url:page,epoch:'first'});
  const api=browser({pressed:stop});
  await assert.rejects(click(api));
  assert.deepEqual(api.ran,[]);
 }
});
