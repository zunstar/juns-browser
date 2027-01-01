import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const relay=readFileSync('packages/extension/relay.js','utf8');

// The page may send the event as well, as often as it likes and with anything in it.
test('a page cannot flood the worker with what it says, and has its say again with the next request',()=>{
 const sent=[], listeners=new Set();
 const page=vm.createContext({addEventListener:(type,fn)=>{ if(type==='junsSaid') listeners.add(fn); },chrome:{runtime:{sendMessage:async said=>{ sent.push(said); }}}});
 const say=detail=>{ for(const fn of listeners) fn({detail}); };
 vm.runInContext(relay,page);
 say(['dialogs','confirm: Delete?']);
 for(const junk of [undefined,null,'text',7,{},[],['dialogs'],['dialogs',7],[{},'text']]) say(junk);
 assert.deepEqual(sent.map(one=>[...one]),[['dialogs','confirm: Delete?']]);
 for(let n=0;n<500;n++) say(['errors','x'.repeat(100000)]);
 assert.ok(sent.length<=60 && sent.length>=41,`${sent.length} messages`);
 assert.ok(sent.every(one=>one.length===2 && one[1].length<=2000));
 const before=sent.length;
 vm.runInContext(relay,page);
 say(['dialogs','alert: Saved']);
 assert.deepEqual([sent.length-before,[...sent.at(-1)]],[1,['dialogs','alert: Saved']]);
});

test('a page that outlives an update of the extension says nothing, and does not fail',()=>{
 const page=vm.createContext({addEventListener:(_,fn)=>{ page.say=fn; },chrome:{}});
 vm.runInContext(relay,page);
 page.say({detail:['dialogs','alert: Saved']});
});
