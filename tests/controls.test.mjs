import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {operate} from '../packages/extension/operate.js';

function fixture(item) {
 const url='https://example.org/';
 const document={activeElement:{},execCommand:()=>assert.fail('unexpected text edit')};
 class Input {
  isConnected=true;
  getRootNode(){return document;}
  getBoundingClientRect(){return {x:0,y:0,width:20,height:10};}
  contains(node){return node===this;}
  matches(){return true;}
  focus(){assert.fail('unexpected focus change');}
  click(){assert.fail('unexpected click');}
  dispatchEvent(event){this.lastEvent=event.type;}
  set value(text){this.current=text;}
  get value(){return this.current;}
 }
 const el=new Input();
 document.elementFromPoint=()=>el;
 const selection={selectAllChildren:()=>assert.fail('unexpected selection')};
 const run=runInNewContext('('+operate.toString()+')',{
  document,location:{href:url},crypto,Event,HTMLInputElement:Input,HTMLTextAreaElement:class {},
  getSelection:()=>selection,
  listPageElements:(_,nodes)=>{nodes.push(el);return {items:[{name:'same',...item}]};},
 });
 const {snapshot}=run({op:'inspect',scope:'browser'},url,'epoch');
 const act=op=>run({op,index:0,text:'hello',snapshot,scope:'browser'},url,'epoch');
 return {el,document,selection,act};
}

test('ordinary text input leaves keyboard focus alone',()=>{
 const {el,act}=fixture({kind:'input:text'});
 assert.equal(act('fill').dispatched,true);
 assert.equal(el.value,'hello');
 assert.equal(el.lastEvent,'input');
});

test('editing stops if the page redirects focus before selection',()=>{
 const {el,act,document}=fixture({kind:'textbox'});
 el.isContentEditable=true;
 el.focus=()=>{document.activeElement={};};
 assert.match(act('fill').error,/focus/i);
});

test('editing requires a selection inside the focused editor',()=>{
 for(const inside of [false,true]){
  const {el,act,selection,document}=fixture({kind:'textbox'});
  el.isContentEditable=true;
  el.focus=options=>{assert.equal(options.preventScroll,true);document.activeElement=el;};
  selection.selectAllChildren=node=>{
   selection.anchorNode=node;
   selection.focusNode=inside?node:{};
  };
  if(inside){
   document.execCommand=(name,_,value)=>name==='insertText' && value==='hello';
   assert.equal(act('fill').dispatched,true);
  } else assert.ok(act('fill').error);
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
