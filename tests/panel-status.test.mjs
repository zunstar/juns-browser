import test from 'node:test';
import assert from 'node:assert/strict';

test('an approved background tab never marks the current tab as approved', async()=>{
 const elements=new Map();
 const node=()=>({append(){},setAttribute(){},replaceChildren(){}});
 const by=id=>{
  if(!elements.has(id)) elements.set(id,node());
  return elements.get(id);
 };
 let update, activate;
 let tab=1;
 globalThis.document={documentElement:{},getElementById:by,createElement:node,querySelectorAll:()=>[]};
 globalThis.chrome={
  i18n:{getUILanguage:()=> 'en'},
  tabs:{query:async()=>[{id:tab}],onActivated:{addListener:fn=>{activate=fn;}}},
  runtime:{getManifest:()=>({version:'test'}),connect:()=>({
   onMessage:{addListener:fn=>{update=fn;}},onDisconnect:{addListener(){}}
  })}
 };
 await import('../packages/extension/panel.js');
 update({tabs:[{id:2,site:'https://example.org'}],history:[],counts:{},pending:[]});
 assert.equal(by('status').textContent,'Waiting for approval');
 assert.equal(by('status').className,'');
 tab=2;
 await activate();
 assert.equal(by('status').textContent,'Access granted');
});
