import test from 'node:test';
import assert from 'node:assert/strict';
import {VERBS} from '../packages/extension/act.js';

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
const state={tabs:[],history:[],counts:{},pending:[],settings:{},sites:[]};

test('an approved background tab never marks the current tab as approved', async()=>{
 await import('../packages/extension/panel.js');
 update({...state,tabs:[{id:2,site:'https://example.org'}]});
 assert.equal(by('status').textContent,'Waiting for approval');
 assert.equal(by('status').className,'');
 tab=2;
 await activate();
 assert.equal(by('status').textContent,'Access granted');
 for(const [change,hint] of [[{},/reload to revoke/],[{tabs:[{id:2,site:'http://localhost:3000'}]},/continues within this site/],[{settings:{keepSite:true}},/continues within this site/],[{sites:['https://example.org']},/continues within this site/]]) {
  update({...state,tabs:[{id:2,site:'https://example.org:8443'}],...change});
  assert.match(by('hint').textContent,hint);
 }
});

test('every operation has a name while it runs', async()=>{
 await import('../packages/extension/panel.js');
 for(const op of ['inspect','read','capture','tabs','open','close','group','unknown',...VERBS]) {
  update({...state,pending:[{op,tabIds:[2]}]});
  assert.match(by('busy').textContent,/^Running · [A-Z].* #2$/);
 }
});
