import test from 'node:test';
import assert from 'node:assert/strict';
import {beforeEach} from 'node:test';
import {allowSites,classify,grants,isLocal} from '../packages/extension/access.js';
import {dispatch} from '../packages/extension/router.js';
import {change,defaults,settings} from '../packages/extension/settings.js';

const shop='https://shop.example/list';
beforeEach(()=>{
 grants.clear();
 allowSites([]);
 Object.assign(settings,defaults);
});

function browser(tab) {
 const calls=[];
 return {calls,tab,
  tabs:{get:async()=>({...tab}),query:async()=>[tab],update:async(id,next)=>{calls.push(['update',next.url]);Object.assign(tab,{url:next.url});},
   reload:async()=>{calls.push(['reload']);},goBack:async()=>{calls.push(['back']);},
   create:async next=>{calls.push(['create',next]);return {id:9,windowId:next.windowId};}},
  scripting:{executeScript:async options=>options.files?[]:[{result:{dispatched:true}}]}};
}
const approve=(url,id=1)=>grants.set(id,{scope:'web',url,epoch:'first'});
const act=(api,extra)=>dispatch({protocol:1,scope:'browser',op:'act',tab:1,timeout:0,...extra},api);

test('plain http is accepted only for pages served from this computer',()=>{
 for(const url of ['http://localhost:3000/','http://127.0.0.1/','http://[::1]:8080/','http://shop.localhost/','http://shop.test/'])
  assert.equal(classify(url),'web',url);
 for(const url of ['http://example.org/','http://192.168.0.4/','http://localhost.example.org/','http://127.0.0.1.example.org/','http://me:pw@localhost/'])
  assert.equal(classify(url),null,url);
 assert.equal(isLocal('https://example.org/'),false);
});

test('a changed address ends approval unless the user chose otherwise',async()=>{
 approve(shop);
 const api=browser({id:1,url:'https://shop.example/cart',windowId:1});
 await assert.rejects(dispatch({protocol:1,scope:'browser',op:'inspect',tab:1},api));
 change('keepSite',true);
 assert.ok((await dispatch({protocol:1,scope:'browser',op:'inspect',tab:1},api)).dispatched);
 assert.equal(grants.get(1).url,'https://shop.example/cart');
 assert.notEqual(grants.get(1).epoch,'first');
});

test('a local development page keeps its approval through reloads, but only on its own port',async()=>{
 const dev='http://localhost:5173/orders';
 approve(dev);
 assert.ok((await dispatch({protocol:1,scope:'browser',op:'inspect',tab:1},browser({id:1,url:dev+'?page=2'}))).dispatched);
 const api=browser({id:1,url:dev+'?page=2',windowId:1,status:'complete',active:true});
 assert.ok((await act(api,{do:'reload'})).dispatched);
 for(const url of ['http://localhost:3000/orders','http://127.0.0.1:5173/orders','https://localhost:5173/orders']) {
  approve(dev);
  await assert.rejects(dispatch({protocol:1,scope:'browser',op:'inspect',tab:1},browser({id:1,url})),url);
 }
});

test('keeping approval never crosses to another site',async()=>{
 change('keepSite',true);
 for(const url of ['https://evil.example/','https://shop.example.evil.example/','http://shop.example/','https://shop.example:8443/',undefined]) {
  grants.clear();
  approve(shop);
  await assert.rejects(dispatch({protocol:1,scope:'browser',op:'inspect',tab:1},browser({id:1,url})),String(url));
 }
});

test('moving a tab needs the user option and stays inside sites the user allowed',async()=>{
 approve(shop);
 const api=browser({id:1,url:shop,windowId:1,status:'complete'});
 assert.match((await act(api,{do:'reload'})).error,/side panel/);
 assert.match((await act(api,{do:'goto',url:'https://shop.example/cart'})).error,/side panel/);
 change('keepSite',true);
 assert.match((await act(api,{do:'goto',url:'https://other.example/'})).error,/browser_new_tab/);
 assert.match((await act(api,{do:'goto',url:'file:///etc/passwd'})).error,/HTTPS/);
 assert.deepEqual(api.calls,[]);
 allowSites(['https://other.example/*']);
 assert.ok((await act(api,{do:'goto',url:'https://other.example/'})).dispatched);
 assert.deepEqual(api.calls,[['update','https://other.example/']]);
});

test('a new tab is usable at once only on a site the user allowed',async()=>{
 approve(shop);
 const api=browser({id:1,url:shop,windowId:4});
 const open=url=>dispatch({protocol:1,scope:'browser',op:'open',tab:1,url},api);
 assert.deepEqual(await open('https://other.example/a'),{tab:9,approved:false});
 assert.equal(grants.has(9),false);
 allowSites(['https://other.example/*']);
 assert.deepEqual(await open('https://other.example/a'),{tab:9,approved:true});
 assert.equal(grants.get(9).url,'https://other.example/a');
});

test('clients can see the user options but have no operation that changes them',async()=>{
 approve(shop);
 change('pace',300);
 allowSites(['http://localhost/*']);
 const api=browser({id:1,url:shop});
 const {options}=await dispatch({protocol:1,scope:'browser',op:'tabs'},api);
 assert.deepEqual(options,{pace:300,typing:0,keepSite:false,capture:false,sites:['http://localhost']});
 for(const op of ['setting','settings','allow','approve','change'])
  await assert.rejects(dispatch({protocol:1,scope:'browser',op,tab:1,name:'keepSite',value:true},api));
 assert.equal(settings.keepSite,false);
});

test('option values outside their range are refused',()=>{
 for(const [name,value] of [['pace',-1],['pace',5001],['pace',1.5],['pace','300'],['typing',301],['keepSite',1],['capture','true'],['__proto__',true],['unknown',true]])
  assert.equal(change(name,value),false,name+' '+value);
 assert.deepEqual({...settings},defaults);
 assert.equal(change('pace',5000),true);
});
