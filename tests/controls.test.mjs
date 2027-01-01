import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {FILES} from '../packages/extension/inpage.js';
import {operate} from '../packages/extension/operate.js';

const pageCode=FILES.map(name=>readFileSync('packages/extension/'+name,'utf8')).join('\n');

function fixture(item,{warning}={}) {
 const url='https://example.org/';
 const document={activeElement:{tagName:'BODY'},hasFocus:()=>true,querySelector:()=>null,querySelectorAll:()=>[],createRange:()=>({startContainer:document,selectNode(){}}),addEventListener(){},removeEventListener(){},execCommand:()=>assert.fail('unexpected text edit')};
 class Input {
  isConnected=true;
  tagName='INPUT';
  type='text';
  events=[];
  textContent='';
  ownerDocument=document;
  getRootNode(){return document;}
  getClientRects(){return [{x:0,y:0,width:20,height:10}];}
  contains(node){return node===this;}
  matches(selector){return selector!==':disabled';}
  closest(){return null;}
  querySelectorAll(){return [];}
  getAttribute(){return null;}
  checkVisibility(){return true;}
  focus(){assert.fail('unexpected focus change');}
  click(){assert.fail('unexpected click');}
  dispatchEvent(event){this.events.push(event.type);}
  set value(text){this.current=text;}
  get value(){return this.current;}
 }
 const el=new Input();
 document.elementsFromPoint=()=>[el];
 const selection={selectAllChildren:()=>assert.fail('unexpected selection')};
 document.defaultView={HTMLInputElement:Input,getSelection:()=>selection,addEventListener(){},removeEventListener(){}};
 const context=createContext({document,location:{href:url},navigation:new EventTarget(),crypto,AbortController,Event,FocusEvent:Event,InputEvent:Event,KeyboardEvent:Event,PointerEvent:Event,MouseEvent:Event,MessageChannel,queueMicrotask,setTimeout,getComputedStyle:()=>({webkitTextSecurity:'none',pointerEvents:'auto'})});
 runInContext(pageCode,context);
 const asked=[];
 context.listPageElements=(_,nodes,options)=>{asked.push(options);nodes.push(el);return {items:[{name:'same',...item}]};};
 if(warning!==undefined) context.pageGuards.warning=()=>warning;
 const run=runInContext('('+operate.toString()+')',context);
 const {snapshot}=run({op:'inspect',scope:'browser'},url,'epoch');
 const act=(op,extra)=>run({op,index:0,text:'hello',snapshot,scope:'browser',...extra},url,'epoch');
 return {el,document,selection,act,run,asked,url,context};
}

test('ordinary text input leaves keyboard focus alone but tells the page everything',async()=>{
 const {el,act}=fixture({kind:'input:text'});
 assert.equal((await act('fill')).dispatched,true);
 assert.equal(el.value,'hello');
 assert.deepEqual(el.events,['focus','focusin','keydown','input','keyup','change','blur','focusout']);
});

test('Flow and Flow Music keep the bare events they were tested with',async()=>{
 const {el,act}=fixture({kind:'input:text'});
 assert.equal((await act('fill',{expectedSite:'https://example.org'})).dispatched,true);
 assert.deepEqual(el.events,['input']);
 const button=fixture({kind:'button'});
 let clicks=0;
 button.el.click=()=>clicks++;
 assert.equal(button.act('click',{expectedSite:'https://example.org'}).dispatched,true);
 assert.deepEqual([clicks,button.el.events],[1,[]]);
 const editor=fixture({kind:'textbox'}), edits=[];
 Object.assign(editor.el,{isContentEditable:true,focus:()=>{ editor.document.activeElement=editor.el; }});
 Object.assign(editor.selection,{selectAllChildren:node=>Object.assign(editor.selection,{anchorNode:node,focusNode:node})});
 editor.document.execCommand=(name,_,value)=>edits.push([name,value])>0;
 assert.equal((await editor.act('fill',{expectedSite:'https://example.org'})).dispatched,true);
 assert.deepEqual([edits,editor.el.events],[[['insertText','hello']],[]]);
});

test('a fill that the page takes back or changes is told',async()=>{
 for(const [extra,after,expected] of [
  [{expectedSite:'https://example.org'},'old',{dispatched:false}],[{},'old',{error:'The page put the old text back.'}],
  [{expectedSite:'https://example.org'},'HELLO',{dispatched:false}],[{},'HELLO',{dispatched:true,note:'The page changed the value after it was filled in, to format or refuse it.'}],
 ]) {
  const {el,act}=fixture({kind:'input:text'});
  el.value='old';
  el.dispatchEvent=({type})=>{ if(type==='input') el.current=after; };
  assert.deepEqual({...await act('fill',extra)},expected);
 }
});

test('clients before 0.4.0 press only what they could press before, unless it is harmless',async()=>{
 const risky='"Pay" may be hard to undo';
 const press=async(old,warning,confirmed)=>{
  const {el,act}=fixture({kind:'link'},{warning});
  el.matches=selector=>/^button/.test(selector) ? old : selector!==':disabled';
  el.closest=()=>null;
  return [(await act('click',{confirmed})).error,el.events.filter(type=>type==='click').length];
 };
 assert.deepEqual(await press(false,risky),['Unsupported control',0]);
 assert.deepEqual(await press(true,risky),[undefined,1]);
 assert.deepEqual(await press(false,''),[undefined,1]);
 assert.deepEqual(await press(false,risky,false),[risky,0]);
 assert.deepEqual(await press(false,risky,true),[undefined,1]);
});

test('the call that was refused goes through as it is once the user agreed, and only once',async()=>{
 const risky='"Delete Contract" may be hard to undo', {el,act}=fixture({kind:'button'},{warning:risky}), clicks=()=>el.events.filter(type=>type==='click').length;
 el.closest=()=>null;
 for(let asked=0;asked<2;asked++) assert.deepEqual([(await act('click',{confirmed:false})).error,clicks()],[risky,0]);
 assert.deepEqual([(await act('click',{confirmed:true})).dispatched,clicks()],[true,1]);
 assert.match((await act('click',{confirmed:true})).error,/^Stale snapshot/);
 assert.equal(clicks(),1);
});

test('a control that is switched off is called that, because another inspection would not help',()=>{
 const off='This control is disabled.', changed='Control changed. Inspect again.', bare={expectedSite:'https://example.org'};
 for(const [before,now,extra,reason] of [[true,true,{},off],[false,true,{},off],[true,false,{},changed],[true,true,bare,changed],[false,true,bare,changed]]) {
  const item={kind:'button',disabled:before}, {act}=fixture(item);
  item.disabled=now;
  for(const op of ['click','fill']) assert.equal(act(op,extra).error,op==='click' ? reason : 'Stale snapshot. Inspect again.');
 }
});

test('a field that is not ready yet is reported with its reason',async()=>{
 const {act,context}=fixture({kind:'input:text'});
 context.pageFilling.write=async()=>({retry:'This field is read-only.',brief:true});
 assert.deepEqual({...await act('fill')},{error:'This field is read-only.'});
});

test('plain elements that look clickable are listed only for clients that can narrow the list',()=>{
 const {run,asked,url}=fixture({kind:'button'});
 for(const extra of [{},{whole:false},{whole:true},{whole:false,expectedSite:'https://example.org'}]) run({op:'inspect',scope:'browser',...extra},url,'epoch');
 assert.deepEqual(asked.slice(1).map(options=>options.loose),[false,true,true,false]);
});

test('a control at the edge of the window is brought into view, except for Flow and Flow Music',async()=>{
 for(const [extra,scrolls] of [[{},1],[{expectedSite:'https://example.org'},0]]) {
  const {el,act,document}=fixture({kind:'input:text'});
  let scrolled=0;
  document.elementsFromPoint=()=>scrolled ? [el] : [];
  el.scrollIntoView=()=>scrolled++;
  assert.equal((await act('fill',extra)).error,scrolls ? undefined : 'Control obscured');
  assert.equal(scrolled,scrolls);
 }
});

test('editing stops if the page redirects focus before selection',async()=>{
 const {el,act,document}=fixture({kind:'textbox'});
 el.isContentEditable=true;
 el.focus=()=>{document.activeElement={ownerDocument:document,getRootNode:()=>document};};
 assert.match((await act('fill')).error,/focus/i);
});

test('editing requires a selection inside the focused editor',async()=>{
 for(const inside of [false,true]){
  const {el,act,selection,document}=fixture({kind:'textbox'});
  el.isContentEditable=true;
  el.focus=options=>{assert.equal(options.preventScroll,true);document.activeElement=el;};
  selection.selectAllChildren=node=>{
   selection.anchorNode=node;
   selection.focusNode=inside?node:{};
  };
  const edits=[];
  el.dispatchEvent=()=>true;
  document.createEvent=()=>({initTextEvent(){}});
  document.execCommand=(name,_,value)=>edits.push([name,value])>0;
  const {dispatched,error}=await act('fill');
  assert.deepEqual([Boolean(dispatched),Boolean(error),edits],inside ? [true,false,[['insertText','hello']]] : [false,true,[]]);
 }
});

test('a change of role or state invalidates a same-label button',()=>{
 for(const key of ['kind','checked','expanded','selected','pressed']){
  const item={kind:'button'};
  const {act}=fixture(item);
  item[key]=key==='kind'?'switch':true;
  assert.match(act('click').error,/changed/i);
  assert.match(act('click').error,/stale/i);
 }
});
