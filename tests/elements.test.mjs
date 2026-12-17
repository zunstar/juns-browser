import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync('packages/extension/elements.js','utf8');
class Control {
  constructor(tag,props={}) { Object.assign(this,{tagName:tag,type:'text'},props); }
  getAttribute(key){ return this[key]??null; }
  matches(){ return true; }
  getBoundingClientRect(){return {left:1,right:50,top:1,bottom:20,width:49,height:19,...this.rect};}
}
function inspect(...controls){
 const document={createTreeWalker:()=>({currentNode:nullRoot,nextNode:()=>controls.shift()})};
 const nullRoot={};
 return runInNewContext(source+'\nlistPageElements(150, [])',{
   document,window:{innerWidth:640,innerHeight:400},location:{href:'https://example.org/'},
   Element:Control,NodeFilter:{SHOW_ELEMENT:1},getComputedStyle:()=>({})
 });
}
test('inspection never reads form values or unused page metadata',()=>{
 const input=new Control('INPUT',{placeholder:'Search'});
 Object.defineProperty(input,'value',{get(){throw Error('read form value')}});
 const result=inspect(input);
 assert.equal(result.items[0].name,'Search');
 assert.deepEqual(Object.keys(result).sort(),['items','truncated']);
});
test('editable drafts are not labels, explicit labels remain available',()=>{
 const draft=new Control('DIV',{isContentEditable:true,innerText:'private draft'});
 const named=new Control('DIV',{isContentEditable:true,'aria-label':'Editor',innerText:'draft'});
 const result=inspect(draft,named,new Control('BUTTON',{innerText:'Save'}));
 assert.deepEqual(Array.from(result.items,i=>i.name),['','Editor','Save']);
});
test('skip secrets and offscreen nodes before reading their names',()=>{
 const secret=new Control('INPUT',{type:'password'});
 const hidden=new Control('BUTTON',{rect:{top:600,bottom:620}});
 for(const node of [secret,hidden]) Object.defineProperty(node,'aria-label',{get(){throw Error('read excluded label')}});
 assert.equal(inspect(secret,hidden).items.length,0);
});
