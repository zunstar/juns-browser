import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {opened} from '../packages/extension/popups.js';
import {allowSites,grants} from '../packages/extension/access.js';
import {dispatch} from '../packages/extension/router.js';
import {change} from '../packages/extension/settings.js';

const site='https://shop.example/';
let tabs,calls,api;
beforeEach(()=>{
 calls=[];
 opened.clear();
 grants.clear();
 allowSites([]);
 tabs=new Map([1,2,3,4].map(id=>[id,{id,url:site,windowId:id===4?2:1,index:id===4?0:id-1,groupId:id===2?5:id===3?6:-1}]));
 for(const id of [1,2,4]) grants.set(id,{scope:'web',url:site,epoch:String(id)});
 api={
  tabs:{get:async id=>{ const tab=tabs.get(id); if(!tab) throw Error('No tab'); return tab; },
   query:async wanted=>[...tabs.values()].filter(tab=>Object.entries(wanted).every(([name,value])=>tab[name]===value)).sort((a,b)=>a.index-b.index),
   group:async options=>{ calls.push(['group',options]); return options.groupId ?? 9; },ungroup:async ids=>{ calls.push(['ungroup',ids]); },
   create:async options=>{ calls.push(['create',options]); return {id:8,...options}; },remove:async ids=>{ calls.push(['remove',ids]); }},
  tabGroups:{get:async id=>({id,title:'Work',color:'blue',collapsed:true,windowId:1}),update:async(id,options)=>{ calls.push(['update',id,options]); }}};
});
const send=(op,params)=>dispatch({protocol:1,scope:'browser',op,...params},api);

test('only what was asked for changes in a group',async()=>{
 assert.deepEqual(await send('group',{tabs:[1],title:'Orders',color:'green'}),{group:9});
 assert.deepEqual(await send('group',{tabs:[1],group:5,collapsed:true}),{group:5});
 assert.deepEqual(calls,[['group',{tabIds:[1]}],['update',9,{title:'Orders',color:'green'}],['group',{tabIds:[1],groupId:5}],['update',5,{collapsed:true}]]);
 assert.deepEqual(await send('group',{tabs:[2],remove:true}),{ungrouped:[2]});
 assert.deepEqual(calls.at(-1),['ungroup',[2]]);
});

test('a new tab opens in the window of its group, with or without a tab to open it next to',async()=>{
 allowSites([site+'*']);
 for(const [next,place] of [[{},{}],[{tab:1},{}],[{tab:2},{index:2,openerTabId:2}]]) {
  calls.length=0;
  assert.deepEqual(await send('open',{url:site,group:5,...next}),{tab:8,approved:true});
  assert.deepEqual(calls,[['create',{windowId:1,url:site,active:false,...place}],['group',{tabIds:[8],groupId:5}]]);
 }
 for(const [group,next] of [[6,{}],[5,{tab:4}],[77,{}]]) assert.match((await send('open',{url:site,group,...next})).error,/already holds an approved tab/);
});

test('a new tab opens next to the tab that it was asked for, after those opened there before, and joins no group by itself',async()=>{
 const child={openerTabId:1,mine:true};
 for(const [name,row,index,group] of [
  ['alone',[{id:1},{id:30},{id:31}],1],
  ['the last one',[{id:30},{id:1}],2],
  ['after its own',[{id:30},{id:1},{id:40,...child},{id:41,...child},{id:31}],4],
  ['its own stand elsewhere',[{id:1},{id:30},{id:40,...child}],1],
  ['the user opened the next one from it',[{id:1},{id:30,openerTabId:1}],1],
  ['the next one belongs to another tab',[{id:1},{id:40,openerTabId:2,mine:true}],1],
  ['in a group',[{id:1,groupId:5},{id:2,groupId:5},{id:31}],2],
  ['before a group',[{id:1},{id:3,groupId:6},{id:32,groupId:6}],1],
  ['its own joined a group',[{id:1},{id:40,...child,groupId:6},{id:32,groupId:6},{id:33}],3],
  ['into its group',[{id:1,groupId:5},{id:2,groupId:5},{id:31}],1,5],
 ]) {
  tabs=new Map(row.map((one,at)=>[one.id,{url:site,windowId:1,groupId:-1,index:at,...one}]));
  opened.clear();
  for(const {id,mine} of row) if(mine) opened.add(id);
  calls.length=0;
  await send('open',{tab:1,url:site,...(group && {group})});
  assert.deepEqual(calls[0],['create',{windowId:1,url:site,active:false,index,openerTabId:1}],name);
 }
});

test('a tab that is still opening can join a group',async()=>{
 allowSites([site+'*']);
 const tab=tabs.get(1);
 Object.assign(tab,{url:'',pendingUrl:site});
 setTimeout(()=>Object.assign(tab,{url:site,pendingUrl:undefined}),120);
 assert.deepEqual(await send('group',{tabs:[1],title:'Orders'}),{group:9});
});

test('the groups of the user stay as they are',async()=>{
 assert.match((await send('group',{tabs:[1],group:6})).error,/already holds an approved tab/);
 assert.match((await send('group',{tabs:[4],group:5})).error,/same window/);
 assert.match((await send('open',{tab:1,url:site,group:6})).error,/already holds an approved tab/);
 for(const wrong of [{tabs:[1]},{tabs:[]},{tabs:[1,1],title:'A'},{tabs:[1],title:' '},{tabs:[1],title:'A',color:'black'},{tabs:[1],title:'A',collapsed:1},{tabs:[3],title:'A'},{tabs:[1,4],title:'A'}])
  await assert.rejects(send('group',wrong),JSON.stringify(wrong));
 assert.deepEqual(calls,[]);
});

test('a new tab can start in a group',async()=>{
 assert.equal((await send('open',{tab:2,url:site,group:5})).tab,8);
 assert.deepEqual(calls,[['create',{windowId:1,url:site,active:false,index:2,openerTabId:2}],['group',{tabIds:[8],groupId:5}]]);
});

test('only tabs JUNS opened can be closed',async()=>{
 opened.add(2);
 for(const ids of [[1],[1,2],[1,77],[],[2,2],['2'],'2']) assert.match((await send('close',{tabs:ids})).error,/opened by JUNS/);
 assert.deepEqual(calls,[]);
 assert.deepEqual(await send('close',{tabs:[2]}),{closed:[2]});
});

test('tabs that are gone already keep nobody from closing the others',async()=>{
 for(const id of [2,3]) opened.add(id);
 assert.deepEqual(await send('close',{tabs:[77,2,78,3]}),{closed:[2,3],already_closed:[77,78]});
 assert.deepEqual(calls,[['remove',[2,3]]]);
 assert.deepEqual(await send('close',{tabs:[77]}),{closed:[],already_closed:[77]});
});

test('the delay that the user chose also comes before a tab is opened, grouped or closed, and a tab to be closed is busy meanwhile',async t=>{
 change('pace',150);
 t.after(()=>change('pace',0));
 allowSites([site+'*']);
 opened.add(3);
 for(const [op,params] of [['open',{url:site}],['open',{url:site,tab:1}],['group',{tabs:[1,2],title:'Orders'}],['group',{tabs:[2],remove:true}],['close',{tabs:[3]}]]) {
  calls.length=0;
  const begun=Date.now(), going=send(op,params);
  setTimeout(()=>assert.deepEqual(calls,[],op),100);
  assert.equal((await going).error,undefined,op);
  assert.ok(Date.now()-begun>=149 && calls.length>0,op);
 }
 grants.set(3,{scope:'web',url:site,epoch:'3'});
 const closing=send('close',{tabs:[3]});
 await new Promise(resolve=>setTimeout(resolve,50));
 for(const [op,params] of [['close',{tabs:[3]}],['group',{tabs:[3],title:'Orders'}]]) assert.match((await send(op,params)).error,/^Tab busy/);
 // What the user closed while the delay ran is no reason to stop.
 tabs.delete(3);
 assert.deepEqual(await closing,{closed:[],already_closed:[3]});
});

test('the directory shows groups but not addresses outside local pages',async()=>{
 tabs.get(1).url='http://localhost:3000/orders/kim%40example.com?token=1';
 grants.set(1,{scope:'web',url:tabs.get(1).url,epoch:'1'});
 Object.assign(tabs.get(1),{title:'Orders of kim@example.com',active:true});
 // Chrome shows the address of a page without a title.
 for(const [id,title] of [[2,'shop.example/orders?token=1'],[4,'Shop.example: '+'x'.repeat(99)]]) tabs.get(id).title=title;
 const rows=(await send('tabs')).tabs;
 assert.deepEqual(rows[0],{tab:1,site:'http://localhost:3000',scope:'web',title:'Orders of [hidden]',front:true,path:'/orders/[hidden]'});
 assert.deepEqual(rows[1],{tab:2,site:'https://shop.example',scope:'web',group:{id:5,title:'Work',color:'blue',collapsed:true}});
 assert.equal(rows[2].title,undefined);
 tabs.get(2).title='Orders | shop.example';
 assert.equal((await send('tabs')).tabs[1].title,'Orders | shop.example');
 // People name groups after customers.
 const {get}=api.tabGroups;
 api.tabGroups.get=async id=>({...await get(id),title:'Kim 010-1234-5678'});
 assert.equal((await send('tabs')).tabs[1].group.title,'Kim [hidden]');
 api.tabGroups.get=get;
});
