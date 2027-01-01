import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {isLocal} from '../packages/extension/access.js';
import '../packages/extension/dialogs.js';

const file=readFileSync('packages/extension/dialogs.js','utf8');
const LASTS=15000;

// Pages of one tab share the clock and what the tab stores. Chrome runs the file in each of them.
function tab() {
 const store=new Map(), clock={now:1000}, timers=new Map();
 const storage={getItem:key=>store.get(key) ?? null,setItem:(key,text)=>store.set(key,text),removeItem:key=>store.delete(key)};
 const open=({inner=false,refuses=false,prepared=true}={})=>{
  const heard={}, own=[], said=[], native=(name,reply)=>(...args)=>{ own.push(name); return reply; };
  const window={alert:native('alert'),confirm:native('confirm',true),prompt:native('prompt','typed'),print:native('print'),
   console:{error(){}},document:{},Date:{now:()=>clock.now},performance:{timeOrigin:clock.now},
   setTimeout:(run,ms)=>{ timers.set(timers.size+1,{run,at:clock.now+ms}); return timers.size; },clearTimeout:id=>timers.get(id) && Object.assign(timers.get(id),{at:Infinity}),
   addEventListener:(type,run)=>{heard[type]=run;},removeEventListener:type=>{delete heard[type];},
   CustomEvent:class { constructor(type,{detail}) { Object.assign(this,{type,detail}); } },dispatchEvent:({type,detail})=>{ if(type==='junsSaid') said.push(detail); }};
  Object.defineProperty(window,'sessionStorage',{get(){ if(refuses) throw new Error('denied'); return storage; }});
  window.window=window;
  window.top=inner ? {} : window;
  const context=createContext(window);
  if(prepared) runInContext(file,context);
  const watch=runInContext('('+watchPage.toString()+')',context);
  return {window,own,heard,watch,begin:(answer,latest)=>watch({answer,errors:false},latest),seen:(kind='dialogs')=>said.splice(0).map(([what,text])=>{ assert.equal(what,kind); return text; })};
 };
 const pass=ms=>{ clock.now+=ms; for(const one of timers.values()) if(one.at<=clock.now) { one.at=Infinity; one.run(); } };
 return {store,clock,open,pass};
}

test('what a page says goes out at once and never into its storage, and the next page goes on',()=>{
 const {store,open}=tab();
 const first=open();
 first.begin('dismiss');
 first.window.alert('Saved');
 assert.deepEqual(first.seen(),['alert: Saved']);
 const next=open();
 assert.equal(next.window.confirm('Again?'),false);
 assert.deepEqual(next.seen(),['confirm: Again?']);
 assert.deepEqual([first.own,next.own],[[],[]]);
 assert.doesNotMatch([...store.values()].join(),/Saved|Again/);
 next.window.junsWatch.stop();
 assert.equal(next.window.confirm('Mine'),true);
 assert.equal(store.size,0);
 assert.equal(open().window.junsWatch,undefined);
});

test('a new page says yes only once the worker has named its tab, and gets its dialogs back if that never happens',()=>{
 const {clock,open}=tab();
 open().begin('accept');
 const next=open(), copy=open();
 assert.deepEqual([next.window.confirm('Early?'),next.window.prompt('Early','Kim')],[false,null]);
 next.begin('accept');
 assert.equal(next.window.confirm('Later?'),true);
 assert.deepEqual(next.seen(),['confirm, answered with no because the page had just opened: Early?','prompt, answered with no because the page had just opened: Early','confirm: Later?']);
 clock.now+=1000;
 assert.equal(copy.window.confirm('Mine'),true);
 assert.deepEqual(copy.own,['confirm']);
 assert.equal(next.window.confirm('Still going'),true);
 assert.deepEqual(next.own,[]);
});

test('a page that came during a run says once that its first errors went unheard, unless it was watched from the start',()=>{
 const run={answer:'dismiss',errors:true,began:1000};
 for(const [wish,options,expected] of [[run,{prepared:false},['']],[run,{},[]],[run,{prepared:false,inner:true},[]],[{...run,errors:false},{prepared:false},[]],[{...run,began:3000},{prepared:false},[]],[{...run,began:undefined},{prepared:false},[]]]) {
  const {open,clock}=tab(), before=open();
  before.watch(wish);
  assert.deepEqual(before.seen('late'),[],'the page was there before the run');
  clock.now=2000;
  const next=open(options);
  next.watch(wish);
  assert.deepEqual(next.seen('late'),expected,JSON.stringify([wish,options]));
  next.watch(wish);
  clock.now+=LASTS;
  next.watch(wish);
  assert.deepEqual(next.seen('late'),[]);
 }
 // Another site keeps nothing of what the tab did before.
 const {open,clock}=tab();
 clock.now=2000;
 const first=open();
 first.watch(run);
 assert.deepEqual(first.seen('late'),['']);
});

test('a prompt window gets the text of the client, or without one what stands in it already',()=>{
 const {open}=tab(), page=open(), ask=(text,answer='accept')=>{ page.watch({answer,errors:false,typed:text}); return [page.window.prompt('Folder'),page.window.prompt('New name','Contracts')]; };
 assert.deepEqual(ask('Invoices'),['Invoices','Invoices']);
 assert.deepEqual(ask(undefined),['','Contracts'],'the next run gives none');
 assert.deepEqual(ask('Invoices','dismiss'),[null,null]);
 page.watch({answer:'accept',errors:false,typed:'Invoices'});
 // A new page does not say yes before the worker has named its tab, and nothing of the text waits in its storage.
 const next=open();
 assert.equal(next.window.prompt('Folder'),null);
 next.watch({answer:'accept',errors:false,typed:'Invoices'});
 assert.equal(next.window.prompt('Folder'),'Invoices');
 assert.doesNotMatch(next.window.sessionStorage.getItem('junsWatch'),/Invoices/);
});

test('a prompt window that asks for a password or a code gets nothing on internet pages',()=>{
 const asked=(host,message)=>{
  const page=tab().open();
  page.window.location={hostname:host};
  page.watch({answer:'accept',errors:false,typed:'1234'});
  return [page.window.prompt(message),page.seen()[0]];
 };
 for(const message of ['Password?','Enter your PIN','One-time code','Verification code from the SMS','비밀번호를 입력하세요','인증번호 6자리','보안카드 번호','CVC','카드 번호'])
  assert.deepEqual(asked('shop.example',message),[null,'prompt, answered with no because only the user enters passwords and codes: '+message]);
 for(const [host,message] of [['localhost','Password?'],['shop.example','Coupon code'],['shop.example','Postal code'],['shop.example','폴더 이름'],['shop.example','Opinion']]) assert.deepEqual(asked(host,message),['1234','prompt: '+message]);
});

test('without a run in the same tab a page keeps its own dialogs',()=>{
 const {open}=tab();
 const page=open();
 assert.equal(page.window.confirm('Mine'),true);
 assert.deepEqual([page.own,page.window.junsWatch],[['confirm'],undefined]);
});

test('new pages do not extend the time that the last request gave',()=>{
 const {clock,open}=tab();
 open().begin('dismiss');
 clock.now+=LASTS-1;
 const next=open();
 assert.equal(next.window.prompt('Name','Kim'),null);
 clock.now+=1;
 assert.equal(next.window.prompt('Name','Kim'),'typed');
 assert.equal(open().window.junsWatch,undefined);
});

test('what a run leaves behind when it breaks off is gone after 15 seconds',()=>{
 for(const early of [false,true]) {
  const {store,open,pass}=tab();
  let page=open();
  page.begin('accept');
  page.window.alert('Kim');
  if(early) page=open();
  else {
   pass(LASTS-2000);
   page.begin('accept');
  }
  pass(LASTS-1);
  assert.equal(store.size,1);
  pass(1);
  assert.deepEqual([store.size,page.window.junsWatch],[0,undefined],String(early));
 }
});

test('a script that was held up leaves the page alone and says so',()=>{
 const {clock,store,open}=tab();
 const page=open();
 assert.equal(page.begin('accept',clock.now-1),false);
 assert.equal(page.window.junsWatch,undefined);
 assert.equal(store.size,0);
 assert.deepEqual([page.begin('accept'),page.begin('accept')],[true,true]);
});

test('a run that broke off does not leave its answer to a different one',()=>{
 const page=tab().open();
 page.begin('accept');
 assert.equal(page.window.confirm('Old'),true);
 page.begin('dismiss');
 assert.equal(page.window.confirm('New'),false);
 assert.deepEqual(page.seen(),['confirm: Old','confirm: New']);
});

test('a page that never stops talking is heard only so often between two requests',()=>{
 const page=tab().open();
 for(let request=0;request<2;request++) {
  page.begin('dismiss');
  for(let n=0;n<30;n++) page.window.alert(n);
  assert.deepEqual(page.seen(),Array.from({length:20},(_,n)=>'alert: '+n));
 }
});

test('a page that comes back after the run has ended keeps its own dialogs',()=>{
 const {open}=tab();
 const first=open();
 first.begin('accept');
 const next=open();
 first.heard.pageshow({persisted:true});
 assert.equal(first.window.prompt('During the run','Kim'),'Kim');
 next.window.junsWatch.stop();
 first.heard.pageshow({persisted:true});
 assert.equal(first.window.prompt('After it','Kim'),'typed');
 assert.equal(first.window.junsWatch,undefined);
});

test('frames speak for themselves, and a page that stores nothing is answered too',()=>{
 const {open}=tab();
 const page=open();
 page.begin('dismiss');
 page.window.alert('Page');
 const frame=open({inner:true});
 frame.window.alert('Frame');
 assert.deepEqual([frame.seen(),page.seen()],[['alert: Frame'],['alert: Page']]);
 const strict=tab().open({refuses:true});
 strict.begin('dismiss');
 strict.window.alert('Strict');
 assert.deepEqual(strict.seen(),['alert: Strict']);
});

test('an error says where it came from only on development pages',()=>{
 const said=(host,type,event)=>{
  const page=tab().open();
  page.window.location={hostname:host};
  page.watch({answer:'dismiss',errors:true});
  page.heard[type](event);
  return page.seen('errors')[0];
 };
 const error=Object.assign(new TypeError('x is undefined'),{stack:'TypeError: x is undefined\n    at save (http://localhost:3000/static/app.js?v=3:120:15)\n    at http://localhost:3000/orders:9:1'});
 const message='Uncaught TypeError: x is undefined';
 assert.equal(said('localhost','error',{message,error}),message+' at /static/app.js:120:15');
 assert.equal(said('shop.example','error',{message,error}),message);
 assert.equal(said('localhost','error',{message:'Uncaught SyntaxError: Unexpected token',filename:'http://localhost:3000/a.js?v=1#x',lineno:3,colno:7}),'Uncaught SyntaxError: Unexpected token at /a.js:3:7');
 assert.equal(said('localhost','unhandledrejection',{reason:error}),'x is undefined at /static/app.js:120:15');
 assert.equal(said('localhost','unhandledrejection',{reason:'No connection'}),'No connection');
 assert.equal(said('localhost','unhandledrejection',{reason:undefined}),'A promise was rejected');
});

test('what failed to load is named in full only on development pages',()=>{
 const said=(host,target)=>{
  const page=tab().open();
  page.window.location={hostname:host};
  page.watch({answer:'dismiss',errors:true});
  page.heard.error({target});
  return page.seen('errors')[0];
 };
 const script={tagName:'SCRIPT',src:'https://cdn.example/accounts/8839201/main.js?key=1#x'};
 for(const host of ['localhost','127.0.0.1','[::1]','shop.test','a.localhost','shop.example','localhost.example','test'])
  assert.equal(said(host,script),'Failed to load '+(isLocal('http://'+host+'/') ? 'https://cdn.example/accounts/8839201/main.js' : 'script from https://cdn.example'),host);
 assert.equal(said('shop.example',{tagName:'IMG',src:'data:image/png;base64,AAAA'}),'Failed to load img');
 assert.equal(said('shop.example',{tagName:'image',href:{baseVal:'https://shop.example/a/b.svg'}}),'Failed to load image from https://shop.example');
 assert.equal(said('localhost',{tagName:'LINK',href:'http://localhost/a.css?v=2'}),'Failed to load http://localhost/a.css');
});
