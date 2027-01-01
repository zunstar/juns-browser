// Starts the installed Chrome on macOS with a disposable profile, this extension, its real native
// host and its real MCP server. Your own Chrome profile and registrations are not touched.
import {spawn} from 'node:child_process';
import {chmodSync,cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import http from 'node:http';
import {join,resolve} from 'node:path';
import {createInterface} from 'node:readline';

const repo=resolve(import.meta.dirname,'../..');
const CHROME=process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ID='gejihbpbjfdmnfidnamkphcmcjebadeh';
export const sleep=ms=>new Promise(done=>setTimeout(done,ms));

export async function until(check,what,ms=5000) {
  for(const end=Date.now()+ms;;await sleep(50)) {
    const value=await check();
    if(value) return value;
    if(Date.now()>end) throw Error('Timed out: '+what);
  }
}

// A page may be a list of its first part, a pause and the rest, like one that streams in.
export function serve(pages,delays={}) {
  const asked=[];
  const server=http.createServer(async(req,res)=>{
    const {pathname}=new URL(req.url,'http://x'), [page,pause,rest]=[pages[pathname]].flat();
    asked.push(req.url);
    await sleep(delays[pathname] || 0);
    res.writeHead(page?200:404,{'content-type':'text/html; charset=utf-8'});
    if(!rest) return res.end(page || 'none');
    res.write(page);
    await sleep(pause);
    res.end(rest);
  });
  return new Promise(done=>server.listen(0,'127.0.0.1',()=>done({asked,port:server.address().port,stop(){server.closeAllConnections();server.close();}})));
}

// Requests and replies over a pipe, for Chrome's debugging protocol and for the MCP server.
function peer(input,output,separator,envelope) {
  const waiting=new Map(), heard=[];
  let count=0, rest='', over='';
  // A timer of a test may still write after the other side is gone.
  output.on('error',()=>{});
  input.setEncoding('utf8').on('data',data=>{
    const parts=(rest+data).split(separator);
    rest=parts.pop();
    for(const part of parts) {
      const message=JSON.parse(part), one=waiting.get(message.id);
      waiting.delete(message.id);
      if(!message.id) for(const listener of heard) listener(message);
      else if(message.error) one?.fail(Error(one.method+': '+message.error.message));
      else one?.done(message.result);
    }
  });
  const write=message=>output.write(JSON.stringify({...envelope,...message})+separator);
  return {
    heard,
    tell:(method,params)=>write({method,params}),
    ask(method,params={},extra={}) {
      const id=++count;
      return Object.assign(new Promise((done,fail)=>{
        if(over) return fail(Error(method+': '+over));
        waiting.set(id,{done,fail,method});
        write({id,method,params,...extra});
      }),{id});
    },
    end(reason) { over=reason; for(const {fail,method} of waiting.values()) fail(Error(method+': '+reason)); waiting.clear(); },
  };
}

function prepare(home,sites) {
  const extension=join(home,'extension'), host=join(home,'host'), hosts=join(home,'profile/NativeMessagingHosts');
  mkdirSync(hosts,{recursive:true});
  cpSync(join(repo,'packages/extension'),extension,{recursive:true});
  // Chrome's permission prompt cannot be answered here, so these sites count as already allowed.
  const manifest=JSON.parse(readFileSync(join(extension,'manifest.json')));
  writeFileSync(join(extension,'manifest.json'),JSON.stringify({...manifest,host_permissions:sites}));
  writeFileSync(host,`#!/bin/sh\ncd "${repo}"\nexport HOME="${home}" PYTHONDONTWRITEBYTECODE=1\nexec .venv/bin/python -c 'from packages.native_host.host import serve; serve()'\n`);
  chmodSync(host,0o700);
  writeFileSync(join(hosts,'juns.browser.hands.json'),JSON.stringify({name:'juns.browser.hands',description:'test',type:'stdio',path:host,allowed_origins:[`chrome-extension://${ID}/`]}));
  return extension;
}

export async function start({sites=[],args=[]}={}) {
  const home=mkdtempSync('/tmp/juns-live-'), path=prepare(home,sites);
  const env={...process.env,HOME:home,PYTHONDONTWRITEBYTECODE:'1'};
  const chrome=spawn(CHROME,['--headless=new','--remote-debugging-pipe','--enable-unsafe-extension-debugging','--user-data-dir='+join(home,'profile'),'--no-first-run',
    '--no-default-browser-check','--use-mock-keychain','--password-store=basic','--disable-background-networking','--disable-component-update','--disable-renderer-backgrounding','--window-size=1280,900',...args,'about:blank'],
    {stdio:['ignore','ignore','ignore','pipe','pipe'],env});
  const server=spawn(join(repo,'.venv/bin/python'),['-m','packages.mcp.server','mcp'],{cwd:repo,env,stdio:'pipe'});
  createInterface({input:server.stderr}).on('line',line=>{ if(!line.startsWith('Processing request')) console.error(line); });
  const browser=peer(chrome.stdio[4],chrome.stdio[3],'\0'), mcp=peer(server.stdout,server.stdin,'\n',{jsonrpc:'2.0'});
  const ended=new Promise(done=>chrome.once('exit',(code,signal)=>{ for(const one of [browser,mcp]) one.end('Chrome ended with '+(signal || code)); done(); }));
  async function stop() {
    server.kill();
    chrome.kill();
    await ended;
    rmSync(home,{recursive:true,force:true,maxRetries:10,retryDelay:100});
  }

  const sessions=new Map(), tabs=new Map();
  // A page that crashed answers nothing any more.
  const crashed=new Set();
  browser.heard.push(({method,sessionId})=>{ if(method==='Inspector.targetCrashed') { crashed.add(sessionId); browser.end('the page crashed'); } });
  const send=async(method,params,sessionId)=>{
    if(crashed.has(sessionId)) throw Error(method+': the page crashed');
    return browser.ask(method,params,{sessionId});
  };
  const targets=async type=>(await send('Target.getTargets',{filter:[{type}]})).targetInfos;
  async function session(targetId) {
    if(!sessions.has(targetId)) sessions.set(targetId,(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId);
    return sessions.get(targetId);
  }
  async function evaluate(targetId,expression) {
    const {result,exceptionDetails}=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},await session(targetId));
    if(exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }
  // Chrome may stop the worker at any time and start another one.
  async function worker(expression) {
    const targetId=await until(async()=>{
      const id=(await targets('service_worker')).find(one=>one.url.includes(ID))?.targetId;
      return id && await evaluate(id,"typeof chrome==='object' && !!chrome.tabs").catch(()=>sessions.delete(id) && false) && id;
    },'service worker');
    return evaluate(targetId,expression);
  }
  async function open(url) {
    const before=(await targets('page')).map(one=>one.targetId);
    const tab=(await send('Target.createTarget',{url,forTab:true})).targetId;
    const page=await until(async()=>(await targets('page')).find(one=>!before.includes(one.targetId))?.targetId,'new page');
    tabs.set(page,tab);
    await until(()=>evaluate(page,"document.readyState==='complete' && location.href!=='about:blank'"),'load '+url);
    return page;
  }
  // Real input, the way a person at this Chrome gives it.
  async function person(page) {
    const sessionId=await session(page), numbers={Enter:13,Tab:9,Backspace:8,Delete:46,Escape:27,Space:32,PageUp:33,PageDown:34,End:35,Home:36,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40}, written={Enter:'\r',Space:' '};
    await send('Emulation.setFocusEmulationEnabled',{enabled:true},sessionId);
    async function mouse(id,...rows) {
      const [x,y]=await evaluate(page,`(()=>{const el=document.getElementById('${id}');el.scrollIntoViewIfNeeded();const box=el.getBoundingClientRect();return [box.x+box.width/2,box.y+box.height/2];})()`);
      await point(x,y,...rows);
    }
    async function point(x,y,...rows) {
      for(const [type,button,buttons,clickCount=1,more] of [['mouseMoved','none',0,0],...rows]) await send('Input.dispatchMouseEvent',{type,x,y,button,buttons,clickCount,...more},sessionId);
    }
    return {
      // A hand never moves just once.
      hover:async id=>{ await mouse(id); await sleep(20); await mouse(id); },
      leave:async id=>point(...await evaluate(page,`(()=>{const {right,y,height}=document.getElementById('${id}').getBoundingClientRect();return [right+2,y+height/2];})()`)),
      click:id=>mouse(id,['mousePressed','left',1],['mouseReleased','left',0]),
      double_click:id=>mouse(id,...[1,2].flatMap(count=>[['mousePressed','left',1,count],['mouseReleased','left',0,count]])),
      right_click:id=>mouse(id,['mousePressed','right',2],['mouseReleased','right',0]),
      wheel:(id,deltaY)=>mouse(id,['mouseWheel','none',0,0,{deltaX:0,deltaY}]),
      async press(name,code=name,number=numbers[name]) {
        const shift=name.startsWith('Shift+'), key=name.replace('Shift+',''), text=code===name || shift ? written[key] : name;
        const shared={key:key==='Space'?' ':key,code:shift?key:code,windowsVirtualKeyCode:shift?numbers[key]:number,modifiers:shift || /^[A-Z&]$/.test(name) ? 8 : 0};
        await send('Input.dispatchKeyEvent',{type:text?'keyDown':'rawKeyDown',text,...shared},sessionId);
        await sleep(20);
        await send('Input.dispatchKeyEvent',{type:'keyUp',...shared},sessionId);
      },
    };
  }
  const clickIcon=page=>send('Extensions.triggerAction',{id:ID,targetId:tabs.get(page)});
  const call=(name,params={})=>mcp.ask('tools/call',{name:'browser_'+name,arguments:params});
  // What an AI app does when its user stops it.
  const cancel=({id})=>mcp.tell('notifications/cancelled',{requestId:id});
  async function tool(name,params) {
    const {content,isError}=await call(name,params);
    if(isError) return {error:content[0].text};
    return content[0].type==='image' ? {image:content[0].data} : JSON.parse(content[0].text);
  }

  try {
    await mcp.ask('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'live',version:'1'}});
    mcp.tell('notifications/initialized');
    const {id}=await send('Extensions.loadUnpacked',{path});
    if(id!==ID) throw Error('Unexpected extension ID '+id);
    // Chrome drops an icon click that comes before the worker has run for the first time.
    await worker('1');
  } catch(error) { await stop(); throw error; }
  return {ID,call,cancel,clickIcon,evaluate,heard:browser.heard,open,person,send,session,stop,targets,tool,worker};
}
