// Real Chrome check: node tests/live/check.mjs [part of a case name]. Needs Chrome and `uv sync`.
// node --test does not run it.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {serve,sleep,start,until} from './chrome.mjs';

// Every page file here is served under its own name.
const files=readdirSync(import.meta.dirname).filter(name=>name.endsWith('.html')).map(name=>['/'+name.replace('.html',''),readFileSync(join(import.meta.dirname,name),'utf8')]);
const pages={
  ...Object.fromEntries(files),
  '/':readFileSync(join(import.meta.dirname,'page.html'),'utf8'),
  '/strict':'<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="script-src \'nonce-a\'"><title>엄한 화면</title><a href="javascript:document.title=\'실행됨\'">조회</a> <a href="javascript:void(0)">빈 주소</a>',
  '/approved':'<!doctype html><meta charset=utf-8><title>옮긴 화면</title><h1>옮겨 왔습니다</h1><p id=log>준비됨</p><button onclick="log.textContent=\'발송됨\'">발송 처리</button>',
  ...Object.fromEntries([1,2,3].map(n=>['/of/'+n,`<!doctype html><meta charset=utf-8><title>${n}번 가게</title><h1>${n}번 가게의 청구서</h1>`])),
  '/slowly':'<!doctype html><meta charset=utf-8><title>느린 화면</title><h1>느리게 왔습니다</h1><p id=log>준비됨</p><button onclick="log.textContent=\'발송됨\'">발송 처리</button>',
  '/next':'<!doctype html><meta charset=utf-8><title>다음</title><h1>다음 화면입니다</h1><button onclick="document.title=\'눌림\'">다음 버튼</button> <button onclick="window.close()">창 닫기</button>',
  '/sso':'<!doctype html><script>location.href=`http://elsewhere.localhost:${location.port}/login`</script>',
  '/login':'<!doctype html><script>setTimeout(()=>{location.href=`http://127.0.0.1:${location.port}/next`},300)</script>',
  '/saved':'<!doctype html><meta charset=utf-8><script>alert("저장되었습니다");location.href="/next"</script>',
  '/later':'<!doctype html><meta charset=utf-8><title>나중</title><h1>나중에 알리는 화면</h1><p id=log></p><script>setTimeout(()=>{alert("늦은 알림");log.textContent="알림 뒤의 글"},300)</script>',
  '/filled':`<!doctype html><meta charset=utf-8><title>채운 뒤</title><h1 id=title>제목</h1><button id=add>담기</button> <form id=seek><input aria-label="찾기" id=word></form> <input aria-label="할 일" id=todo onchange="log.push('바뀜 '+value)"> <input type=number aria-label="수량" id=count> <input aria-label="첫 번호" id=first> <input aria-label="둘째 번호" id=second> <form id=sorted><select aria-label="정렬" id=order><option>최신<option>오래된</select><button>적용</button></form> <input aria-label="말" id=chat onchange="log.push('바뀜 '+value)"> <div id=redrawn><input aria-label="새 칸" id=fresh oninput="redrawn.innerHTML=redrawn.innerHTML"></div> <div id=ask><input aria-label="별명" id=nick onchange="ask.hidden=true"></div><script>addEventListener('keydown',event=>{ if(event.target===document.body) log.push('허공 '+event.key); });
   const log=[]; add.onclick=()=>log.push('담기'); seek.onsubmit=()=>{ log.push('찾기 '+word.value); return false; }; sorted.onsubmit=()=>{ log.push('정렬 '+order.value); return false; };
   todo.onkeydown=event=>{ if(event.key==='Enter') { log.push('할 일 '+todo.value); todo.value=''; } }; chat.onkeydown=event=>{ if(event.key==='Enter') { event.preventDefault(); log.push('말 '+chat.value); chat.value=''; } }; first.oninput=()=>second.focus();</script>`,
  '/answered':`<!doctype html><meta charset=utf-8><title>늦은 답</title><a href="javascript:goPage(2)" onclick="return confirm('2쪽으로 갈까요?')">둘째 쪽</a> <div role=checkbox aria-checked=false tabindex=0 id=box>고객에게 알리기</div><p id=log>1쪽</p><script>
   log.dataset.presses=sessionStorage.presses||0; function goPage(n) { log.textContent=n+'쪽'; } box.onclick=()=>{ sessionStorage.presses=+(sessionStorage.presses||0)+1; location.reload(); };</script>`,
  '/regions':`<!doctype html><meta charset=utf-8><title>지역</title><select aria-label="도" id=province><option>고르세요<option>경기</select> <select aria-label="시군" id=city><option>고르세요</select><script>province.onchange=async()=>{ await fetch('/after3000'); city.append(new Option('수원'),new Option('성남')); };</script>`,
  '/menus':'<!doctype html><meta charset=utf-8><title>메뉴</title><a href="#" onclick="panel.hidden=false">필터</a> <div id=panel hidden><button onclick="log.textContent=\'추려 봄\'">추리기</button></div> <a href="#faq">자주 묻는 것</a> <a href="#/orders">주문 화면</a><p id=log>준비됨</p><p id=faq>답</p>',
  '/taken':'<!doctype html><meta charset=utf-8><title>글</title><input aria-label="제목" onkeydown="if(event.key===\'Enter\'){event.preventDefault();document.getElementById(\'body\').focus()}"> <div contenteditable id=body aria-label="본문"></div>'+'<p><button onclick="this.parentNode.remove()">줄 숨기기</button></p>'.repeat(3),
  '/amount':'<!doctype html><meta charset=utf-8><title>금액</title><input aria-label="보낼 금액" id=amount onkeydown="if(event.key===\'Enter\'){sure.hidden=false;pay.focus()}" onkeyup="ups.push(event.key)"> <div id=sure hidden><button id=pay onclick="log.textContent=\'보냄\'" onkeyup="ups.push(event.key)">송금하기</button></div> <input aria-label="받는 사람" id=who onkeydown="if(event.key===\'Enter\'){look.focus()}"> <button id=look onclick="log.textContent=\'찾음\'">계좌 조회</button><p id=log>준비됨</p><script>const ups=[]</script>',
  // A list that loads more at its end, a button for more that goes away, and one that is switched off on the last page.
  '/more':`<!doctype html><meta charset=utf-8><title>이어지는 목록</title><div id=feed style="height:120px;overflow:auto"></div><p id=said>후기 1</p><button id=more>더 보기</button> <span id=page>1쪽</span> <button id=next>다음</button><script>
   let rows=0; const add=()=>{ for(const end=Math.min(rows+5,30);rows<end;) feed.append(Object.assign(document.createElement('p'),{textContent:'줄 '+(++rows)})); }; add();
   feed.onscroll=()=>{ if(feed.scrollTop+feed.clientHeight>feed.scrollHeight-2) setTimeout(add,300); };
   let told=1, at=1; more.onclick=()=>{ more.disabled=true; setTimeout(()=>{ said.textContent='후기 '+(++told); more.disabled=false; if(told===4) more.remove(); },200); };
   next.onclick=()=>{ page.textContent=(++at)+'쪽'; next.disabled=at===4; };</script>`,
  '/many':'<!doctype html><meta charset=utf-8><title>많은 화면</title><p id=log>준비됨</p>'+Array.from({length:3000},(_,n)=>`<div><input type=checkbox aria-label="행 ${n}"> 주문 ${n} <button onclick="log.textContent='열림 ${n}'">열기 ${n}</button></div>`).join('')+`<pre>${'x'.repeat(400000)}</pre>`,
  '/drafts':'<!doctype html><meta charset=utf-8><title>초안</title><p>공개한 글</p><p>연락처 010 - 2222 - 3333</p><nav><a href="/help/faq">도움말</a> <a href="tel:01012345678" title="kim@example.com">전화 걸기</a> <a href="mailto:kim@example.com">편지 쓰기</a> <a href="/me?mail=kim%40example.com">내 정보</a> <a href="/@channel">채널</a></nav><iframe srcdoc="<meta charset=utf-8><body contenteditable=true>맨 앞 초안<p>틀 속 초안</p>"></iframe><iframe id="design" srcdoc="<meta charset=utf-8><p>설계 초안</p>" onload="contentDocument.designMode=\'on\'"></iframe><div contenteditable="plaintext-only" aria-label="평문 칸">평문 초안</div><div id="reply">댓글 <div contenteditable>비밀 초안</div></div><form id="account"><input name="matches" aria-label="별명"><input type="password" value="s3cret" aria-label="암호"></form><textarea aria-label="채팅" onkeydown="if(event.keyCode===13&&!event.shiftKey)document.title=\'보냄\'"></textarea><div id="live" aria-live="polite"><p>저장 상태</p><div contenteditable>처음 초안</div></div><button onclick="document.title=\'눌림\'">그냥 버튼</button> <label>남길 말 <span>(선택) <textarea id="memo">쓰던 초안</textarea></span><!--숨은 말--></label>',
  '/orders':'<!doctype html><meta charset=utf-8><title>주문</title><p id=total>합계 <b>3,000</b>원</p><p>지난 합계 10,000원</p><p id=log>준비됨</p><button onclick="log.textContent=\'저장 눌림\'"><span>저장</span></button> <a href="#help">저장 안내</a> <button aria-label="상자 닫기" onclick="log.textContent=\'닫힘\'"><span>엑스</span></button><table><tr><td>주문 1</td><td>완료</td></tr><tr><td>주문 2</td><td>대기</td></tr></table><button aria-label="진행 상태">배송 중</button>',
  '/switches':'<!doctype html><meta charset=utf-8><title>스위치</title><label><input type=checkbox id=slow> 느린 상자</label> <button role=switch aria-checked=false id=late>늦은 스위치</button> <button role=switch aria-checked=false id=dead>먹통 스위치</button> <button role=checkbox id=mute>상태 없는 상자</button> <label><input type=checkbox id=gone onclick="this.parentNode.remove();return false"> 사라지는 상자</label> <input aria-label="커서를 넘기는 칸" onfocus="other.focus()"> <input id=other aria-label="다른 칸"> <input aria-label="숫자만" oninput="this.value=this.value.replace(/\\D/g,\'\')"> <input aria-label="두 글자에서 끊기는 칸" oninput="if(this.value.length===2) this.blur()"> <select aria-label="되돌리는 목록" onchange="this.value=\'a\'"><option value=a>처음<option value=b>다음</select><script>addEventListener("keydown",event=>{if(event.key==="Enter") document.title="보냄";});slow.onclick=()=>{const want=slow.checked;slow.checked=!want;setTimeout(()=>{slow.checked=want;},400);};late.onclick=()=>setTimeout(()=>late.ariaChecked=String(late.ariaChecked!=="true"),300);for(const one of [slow,late,dead]) one.addEventListener("click",()=>{one.dataset.presses=Number(one.dataset.presses||0)+1;})</script>',
  '/feed':'<!doctype html><meta charset=utf-8><title>목록</title><p id=log></p><div id=feed style="height:80px;overflow:auto"><div id=rows></div></div><script>let count=0;const more=()=>{for(let n=0;n<10;n++) rows.append(Object.assign(document.createElement("div"),{textContent:"줄 "+(++count)}));};more();feed.onscroll=()=>{if(feed.scrollTop+feed.clientHeight>feed.scrollHeight-20) more();};addEventListener("scroll",event=>{log.textContent="화면 스크롤 "+(event.target===document);});</script><div style="height:3000px"></div><p>바닥 글</p>',
  '/long':`<!doctype html><meta charset=utf-8><title>긴 글</title><p>${'a'.repeat(3999)}🎉 끝</p><p id=log role=status></p><button onclick="log.textContent='b'.repeat(199)+'🎉'">긴 알림</button>`,
  '/report':'<!doctype html><meta charset=utf-8><title>보고서</title><h1>늦게 온 보고서</h1>',
  '/cold':'<!doctype html><meta charset=utf-8><title>처음 켠 서버</title><h1>주문 목록</h1><script src="/bundle.js"></script>',
  '/bundle.js':'document.title="준비 끝"',
  '/stream':['<!doctype html><meta charset=utf-8><title>흐르는 화면</title><h1>머리</h1>'+' '.repeat(2000),4000,'<p>꼬리</p>'],
  '/busy':'<!doctype html><meta charset=utf-8><title>바쁜 화면</title><p id=log>준비됨</p><a href="/stream">흐르는 화면</a> <button onclick="log.textContent=confirm(\'지울까요?\')">물어보기</button> <input aria-label="무거운 칸" oninput="for(const end=performance.now()+25;performance.now()<end;);"> <input aria-label="찾기" placeholder="낱말" oninput="if(!palette.open) {palette.showModal();word.focus()}"><dialog id=palette><input id=word aria-label="창의 찾기"></dialog> <div role=checkbox aria-checked=false tabindex=0 onclick="setTimeout(()=>this.ariaChecked=\'true\',11500)">아주 느린 상자</div>',
  '/frameset':'<!doctype html><meta charset=utf-8><title>옛 관리 화면</title><frameset cols="300,*"><frame src="/next"><frame src="/tall"></frameset>',
  '/tall':'<!doctype html><meta charset=utf-8><p>틀의 처음</p><div style=height:2000px></div><button>틀의 끝</button>',
  '/framed':'<!doctype html><meta charset=utf-8><title>틀</title><iframe id=inner style="width:600px;height:300px" srcdoc="<meta charset=utf-8><p>틀의 처음</p><div style=height:2000px></div><button>틀의 끝</button>"></iframe>',
  '/frame':'<!doctype html><meta charset=utf-8><button onclick="parent.postMessage(\'틀 안 눌림\',\'*\')" id="inside">틀 안 버튼</button>',
};
const only=process.argv[2] || '';
const web=await serve({...pages,...Object.fromEntries([400,600,1700,3000].map(ms=>['/after'+ms,'왔다']))},{'/report':11000,'/bundle.js':21000,'/slowly':2500,'/after400':400,'/after600':600,'/after1700':1700,'/after3000':3000});
const allowed=`http://127.0.0.1:${web.port}/`, plain=`http://localhost:${web.port}/`, second=`http://second.localhost:${web.port}/`, elsewhere=`http://elsewhere.localhost:${web.port}/`;
// Without the address that follows on local pages.
const reasonOf=({failed})=>failed[0].error.replace(/ The page is at .*/,'');
const passes=result=>assert.equal(result.ok,true,JSON.stringify(result));
let failures=0;

// Runs a line where Chrome keeps the scripts of the extension, apart from those of the page.
async function isolated(chrome,page) {
  const session=await chrome.session(page), contexts=[];
  chrome.heard.push(({method,params,sessionId})=>{ if(method==='Runtime.executionContextCreated' && sessionId===session && params.context.origin.startsWith('chrome-extension:')) contexts.push(params.context.id); });
  await chrome.send('Runtime.enable',{},session);
  return async expression=>{
    for(const contextId of contexts) {
      const {result,exceptionDetails}=await chrome.send('Runtime.evaluate',{contextId,expression,returnByValue:true,awaitPromise:true},session);
      if(!exceptionDetails) return result.value;
    }
    throw Error('Nowhere to run '+expression);
  };
}

// Each suite gets its own Chrome, so options changed by one never reach another.
async function suite(cases,args) {
  const names=Object.keys(cases).filter(name=>name.includes(only));
  if(!names.length) return;
  const chrome=await start({sites:['http://127.0.0.1/*','http://second.localhost/*'],args});
  try {
    const panel=await chrome.open(`chrome-extension://${chrome.ID}/panel.html`);
    await chrome.evaluate(panel,"new MutationObserver(()=>{ window.reached+=busy.textContent; }).observe(document.getElementById('busy'),{childList:true});0");
    const tabs=async()=>(await chrome.tool('tabs')).tabs || [];
    const t={
      chrome, panel, tabs,
      run:(tab,steps,options)=>chrome.tool('run',{tab,steps,...options}),
      // On a busy computer a run begins late. The panel names the tab once its first request is there.
      async begin(tab,steps,options,start=t.run) {
        await chrome.evaluate(panel,'window.reached=""');
        const going=start(tab,steps,options);
        await until(()=>chrome.evaluate(panel,`reached.includes('#${tab}')`),'the first request');
        return {going};
      },
      log:page=>chrome.evaluate(page,"document.getElementById('log').textContent"),
      press:id=>chrome.evaluate(panel,`document.getElementById('${id}').click()`),
      async option(id,value) {
        await chrome.evaluate(panel,`(()=>{const el=document.getElementById('${id}'),value=${JSON.stringify(value)};if(el.type==='checkbox')el.checked=value;else el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
        await sleep(100);
      },
      async approve(url=plain) {
        const before=(await tabs()).map(one=>one.tab);
        const page=await chrome.open(url);
        await chrome.clickIcon(page);
        return {page,...await until(async()=>(await tabs()).find(one=>!before.includes(one.tab)),'approval')};
      },
      // Native dialogs that a page really shows. They are closed after a while.
      async dialogsOf(page,after=0) {
        const session=await chrome.session(page), shown=[];
        await chrome.send('Page.enable',{},session);
        chrome.heard.push(({method,params,sessionId})=>{ if(method==='Page.javascriptDialogOpening' && sessionId===session) { shown.push(params.message); setTimeout(()=>chrome.send('Page.handleJavaScriptDialog',{accept:true},session).catch(()=>{}),after); } });
        return shown;
      },
      // The same pages under an internet address that never leaves this computer.
      async approveShop(path='/') {
        const before=(await tabs()).map(one=>one.tab), page=await chrome.open('about:blank#shop'), session=await chrome.session(page);
        await chrome.send('Fetch.enable',{patterns:[{urlPattern:'https://shop.example/*'}]},session);
        chrome.heard.push(({method,params,sessionId})=>{ if(method==='Fetch.requestPaused' && sessionId===session) chrome.send('Fetch.fulfillRequest',{requestId:params.requestId,responseCode:200,
          responseHeaders:[{name:'content-type',value:'text/html; charset=utf-8'}],body:Buffer.from(pages[new URL(params.request.url).pathname] || '').toString('base64')},sessionId); });
        await chrome.send('Page.navigate',{url:'https://shop.example'+path},session);
        await until(()=>chrome.evaluate(page,"document.readyState==='complete' && location.host==='shop.example'"),'shop');
        await chrome.clickIcon(page);
        return {page,...await until(async()=>(await tabs()).find(one=>one.site==='https://shop.example' && !before.includes(one.tab)),'shop approval')};
      },
    };
    for(const name of names) {
      const begun=Date.now();
      try { await cases[name](t); console.log('✔',name,`(${Date.now()-begun}ms)`); }
      catch(error) { failures++; console.log('✖',name,'\n  ',String(error.stack).split('\n').slice(0,12).join('\n   ')); }
    }
  } finally { await chrome.stop(); }
}

// Chrome gives a click on the icon to the tab in front, whichever one is meant.
async function clickIconOf(chrome,url) {
  const {targetId}=(await chrome.targets('tab')).find(one=>one.url===url);
  await chrome.send('Target.activateTarget',{targetId});
  await chrome.send('Extensions.triggerAction',{id:chrome.ID,targetId});
}

// The same deeds by JUNS Browser and by a person's hand, and what the page heard of each.
async function compare(chrome,run,{tab,page},twin) {
  const click=id=>[{do:'click',css:'#'+id},one=>one.click(id)], press=(key,...native)=>[{do:'press',key},one=>one.press(key,...native)];
  const deeds=[
    [[{do:'hover',css:'#inner'},one=>one.hover('inner')]],[click('one'),click('one')],[press('d','KeyD',68),press('&','Digit7',55),press('.','Period',190),press('A','KeyA',65),press('7','Digit7',55)],[press('Backspace'),press('ArrowLeft'),press('Space')],
    [click('plain'),click('one'),press('Tab'),press('z','KeyZ',90),press('Shift+Tab')],[click('field'),press('q','KeyQ',81),press('Enter'),click('plain')],[click('role'),press('Enter'),press('Space')],[click('box'),press('Enter'),press('Space')],[click('news'),press('Enter')],
    [click('send'),press('Space'),press('Enter')],[click('small'),press('ArrowDown'),press('ArrowRight'),press('ArrowUp'),press('Tab')],[press('ArrowUp'),press('ArrowUp'),press('ArrowDown'),press('Tab'),press('ArrowRight'),press('ArrowDown'),press('End'),press('Home')],
    [[{do:'right_click',css:'#last'},one=>one.right_click('last')]],
  ];
  const hand=await chrome.person(twin);
  // The side panel takes a moment to open and makes every page narrower.
  const width=()=>Promise.all([page,twin].map(one=>chrome.evaluate(one,'innerWidth'))).then(String);
  await until(async()=>{ const before=await width(); await sleep(150); const [one,other]=before.split(','); return one===other && before===await width(); },'steady width');
  const heard=page=>chrome.evaluate(page,'log.splice(0)'), state=page=>chrome.evaluate(page,"[...document.querySelectorAll('input,textarea')].map(el=>el.id+' '+el.value+' '+el.checked).join()+document.activeElement.id+dialog.open");
  for(const deed of deeds) {
    // Chrome moves the pointer once more by itself where a page shifts under it.
    const told=rows=>deed===deeds[0] ? rows : rows.filter(one=>!/ (pointer|mouse)move /.test(one));
    for(const [,native] of deed) await native(hand);
    passes(await run(tab,deed.map(([step])=>step)));
    const [ours,theirs]=[[...told(await heard(page)),await state(page)],[...told(await heard(twin)),await state(twin)]], at=ours.findIndex((one,n)=>one!==theirs[n]), near=one=>one.slice(Math.max(0,at-2),at+5).join(' | ');
    assert.ok(at<0 && ours.length===theirs.length,`${deed.map(([step])=>step.key || step.css)}: JUNS ${near(ours)} / 사람 ${near(theirs)}`);
  }
}

// The same deeds by JUNS Browser and by a person's hand, and what they leave on a page that reacts to
// events in its own ways. Each row says what to do in steps, how by hand, and where to look. The tab is behind
// others unless it is told to be in front.
async function repeat({chrome,approve,run},rowsOf,{path='habits',front=false}={}) {
  const click=id=>({do:'click',css:'#'+id}), press=key=>({do:'press',key}), type=(id,value)=>({do:'type',css:'#'+id,value});
  const {tab,page}=await approve(plain+path), twin=await chrome.open(plain+path), hand=await chrome.person(twin), differ=[];
  if(front) await chrome.person(page);
  const keys=async text=>{ for(const key of text) await hand.press(key,/\d/.test(key) ? 'Digit'+key : 'Key'+key.toUpperCase(),key.toUpperCase().charCodeAt()); };
  const over=async(id,text)=>{ await hand.click(id); await sleep(30); await chrome.evaluate(twin,id+'.select()'); await keys(text); };
  // Deeds that both do in the same way: '#a' is a click, '#a Tab' a key in that control, and 'Tab' a key where the cursor is.
  const same=(what,deeds,see)=>{
    const parts=deeds.map(deed=>deed.match(/^(?:#(\w+) ?)?(\S+)?$/).slice(1));
    return [what,parts.map(([id,key])=>key ? {...press(key),...(id && {css:'#'+id})} : click(id)),async()=>{
      for(const [id,key] of parts) {
        if(!key) await hand.click(id);
        else if(id) await chrome.evaluate(twin,`document.getElementById('${id}').focus()`);
        if(key) await (key.length===1 ? keys(key) : hand.press(key));
      }
    },see];
  };
  for(const [what,steps,person,see] of rowsOf({click,press,type,hand,keys,over,same,twin,at:'document.activeElement.id'})) {
    const {ok,failed}=await run(tab,steps,{timeout_ms:1500});
    await person();
    await sleep(60);
    const [ours,theirs]=[await chrome.evaluate(page,see),await chrome.evaluate(twin,see)];
    if(!ok || ours!==theirs) differ.push([what,ok ? ours : failed[0].error,theirs]);
  }
  assert.ok(!differ.length,(front ? '앞에서 ' : '')+'JUNS / 사람: '+differ.map(one=>one.join(' / ')).join('; '));
  return {tab,page};
}

const operating={
  async '개발 화면(localhost)을 아이콘으로 승인한다'({approve}) {
    const {site,path}=await approve();
    assert.deepEqual([site,path],[plain.slice(0,-1),'/']);
  },

  async '화면 요소 확인은 이름과 상태만 짧게 준다'({chrome,approve,run}) {
    const {tab}=await approve();
    const {items}=await chrome.tool('inspect',{tab});
    const named=name=>items.find(one=>one.name===name);
    for(const name of ['다음 화면','이메일','비밀번호','지역','알림 받기','어두운 화면','상품명','가격','메모','그림자 버튼','틀 안 버튼']) assert.ok(named(name),name+' 없음');
    assert.equal(named('저장').disabled,true);
    assert.ok(named('전화 [hidden]'),'이름에 있는 전화번호가 가려지지 않았다');
    assert.deepEqual(Object.keys(named('다음 화면')),['index','kind','name']);
    assert.equal(named('맨 아래 버튼'),undefined);
    const found=await chrome.tool('inspect',{tab,find:'맨 아래',whole_page:true});
    assert.deepEqual(found.items.map(one=>[one.name,one.offscreen]),[['맨 아래 버튼',true]]);
    assert.deepEqual(await chrome.tool('click',{tab,snapshot:found.snapshot,index:0}),{dispatched:true});
    passes(await run(tab,[{do:'expect',text:'맨 아래 눌림'}]));
    // A step lists the whole page, the same names as above and nothing that only a click by number needs.
    const {controls}=await run(tab,[{do:'inspect'},{do:'inspect',kind:'checkbox'},{do:'inspect',name:'맨 아래'},{do:'inspect',name:'010-1234'}]);
    const [{items:all},{items:boxes},{items:last},{items:none}]=controls;
    for(const {name} of items) assert.ok(all.some(one=>one.name===name),name+' 없음');
    assert.ok(boxes.length>1 && boxes.every(one=>/checkbox/.test(one.kind) && 'checked' in one),JSON.stringify(boxes));
    assert.deepEqual([last,none],[[{kind:'button',name:'맨 아래 버튼',focused:true}],[]]);
  },

  async '폼을 채우고 저장 결과까지 한 번에 확인한다'({approve,run}) {
    const {tab}=await approve();
    passes(await run(tab,[
      {do:'expect',name:'저장',state:'disabled'},
      {do:'fill',name:'이메일',value:'a@example.com'},{do:'fill',name:'비밀번호',value:'test-pass'},{do:'fill',name:'수량',value:'3'},{do:'fill',name:'날짜',value:'2026-12-31'},
      {do:'select',name:'지역',value:'부산'},{do:'check',text:'알림 받기'},{do:'check',name:'어두운 화면'},{do:'check',name:'알림 받기'},{do:'expect',text:'알림 받기',state:'checked'},
      {do:'click',name:'저장'},{do:'expect',gone:'저장 중'},{do:'expect',text:'저장됨 13 3 2026-12-31 부산 true true 9'},
    ]));
    const {read}=await run(tab,[{do:'read',text:'저장됨'},{do:'click',name:'결제하기'},{do:'read'}]);
    assert.deepEqual([read[0],read[1].step,read[1].text.includes('결제됨')],[{step:1,text:'저장됨 13 3 2026-12-31 부산 true true 9'},3,true]);
  },

  async '누르기, 두 번, 오른쪽, 올리기, 메뉴, 그림자, 틀, 화면 밖'({approve,run}) {
    const {tab}=await approve();
    passes(await run(tab,[
      {do:'click',name:'메뉴 열기'},{do:'expect',name:'메뉴 열기',state:'expanded'},{do:'click',name:'첫 항목'},{do:'expect',text:'첫 항목 고름'},
      {do:'double_click',name:'두 번 누르기'},{do:'expect',text:'두 번 눌림'},{do:'right_click',name:'오른쪽 누르기'},{do:'expect',text:'오른쪽 눌림'},
      {do:'hover',name:'올려 보기'},{do:'expect',text:'올라옴'},{do:'click',name:'그림자 버튼'},{do:'expect',text:'그림자 버튼 눌림'},
      {do:'click',name:'틀 안 버튼'},{do:'expect',text:'틀 안 눌림'},{do:'click',text:'맨 아래 버튼'},{do:'expect',text:'맨 아래 눌림'},
    ]));
  },

  async '가려지거나 움직이는 버튼은 준비될 때까지 기다렸다가 누른다'({chrome,approve,run,log}) {
    const {tab,page}=await approve();
    passes(await run(tab,[{do:'click',name:'움직이는 버튼'},{do:'expect',text:'움직이는 버튼 눌림'},{do:'click',name:'가려진 버튼'},{do:'expect',text:'가려진 버튼 눌림'}]));
    // What changes between the outline and the press is looked for again.
    for(const [upset,undo] of [['window.kept=pay;pay.remove()','document.body.append(kept)'],['pay.disabled=true','pay.disabled=false'],["document.body.append(Object.assign(document.createElement('div'),{id:'lid',style:'position:fixed;inset:0'}))",'lid.remove()']]) {
      await chrome.evaluate(page,`say('준비됨');setTimeout(()=>{${upset}},250);void setTimeout(()=>{${undo};say('다시 됨')},1000)`);
      passes(await run(tab,[{do:'click',name:'결제하기'}],{delay_ms:500}));
      assert.equal(await log(page),'결제됨',upset);
    }
    // A key waits for its control just like a click.
    for(const [upset,undo] of [["document.body.append(Object.assign(document.createElement('div'),{id:'lid',style:'position:fixed;inset:0'}))",'lid.remove()'],['pay.disabled=true','pay.disabled=false']]) {
      await chrome.evaluate(page,`${upset};window.free=window.pressed=false;pay.addEventListener('click',()=>{pressed=free},{once:true});void setTimeout(()=>{${undo};free=true},600)`);
      passes(await run(tab,[{do:'press',name:'결제하기',key:'Enter'}]));
      assert.ok(await chrome.evaluate(page,'pressed'),upset);
    }
    // Whoever reads this knows what to close.
    await chrome.evaluate(page,"document.body.append(Object.assign(document.createElement('div'),{id:'lid',style:'position:fixed;inset:0',innerHTML:'<p>새해 쿠폰</p> 문의 010-1234-5678 <button>닫기</button>'}))");
    assert.equal(reasonOf(await run(tab,[{do:'click',name:'결제하기'}],{timeout_ms:100})),'button "결제하기" is covered by div "새해 쿠폰 문의 [hidden] 닫기".');
    await chrome.evaluate(page,"lid.remove()");
    // The button in a frame is free there, but not in the page around it.
    await chrome.evaluate(page,"(()=>{const {top,left,width,height}=document.querySelector('iframe').getBoundingClientRect();document.body.append(Object.assign(document.createElement('div'),{style:`position:absolute;top:${top+scrollY}px;left:${left}px;width:${width}px;height:${height}px`}));})()");
    assert.match((await run(tab,[{do:'click',name:'틀 안 버튼'}],{timeout_ms:100})).failed[0].error,/covered by something else/);
  },

  async '글자를 하나씩 넣어 자동 완성을 고른다'({chrome,approve,run}) {
    const {tab,page}=await approve();
    passes(await run(tab,[{do:'type',name:'검색',value:'운동'},{do:'click',text:'운동화'},{do:'expect',text:'고름 운동화'}],{typing_ms:200}));
    const {typed,gap}=await chrome.evaluate(page,"({...document.getElementById('search').dataset})");
    assert.equal(typed,'2');
    assert.ok(gap>=195,gap);
    passes(await run(tab,[{do:'type',name:'검색',value:'다시 a1'},{do:'type',name:'메모',value:'한 줄\n두 줄'},{do:'type',name:'본문',value:'편집기 글'},{do:'type',name:'수량',value:'42'}]));
    assert.deepEqual(await chrome.evaluate(page,"[search.value,document.querySelector('textarea').value,editor.textContent,amount.value]"),['다시 a1','한 줄\n두 줄','편집기 글','42']);
  },

  async '키보드: Enter, Tab, Escape, 지우기, 단축키'({chrome,approve,run}) {
    const {tab,page}=await approve();
    passes(await run(tab,[
      {do:'fill',name:'이메일',value:'b@example.com'},{do:'press',name:'이메일',key:'Enter'},{do:'expect',text:'저장됨 13'},
      {do:'type',name:'상품명',value:'신발끈'},{do:'press',key:'Backspace'},{do:'press',key:'Tab'},{do:'press',key:'9'},
      {do:'press',key:'Control+k'},{do:'expect',text:'단축키'},{do:'click',name:'창 띄우기'},{do:'expect',text:'알림 창'},{do:'press',key:'Escape'},{do:'expect',text:'창 닫힘'},
      {do:'press',name:'지역',key:'ArrowDown'},
    ]));
    assert.deepEqual(await chrome.evaluate(page,'[goods.value,price.value,area.value]'),['신발','9','부산']);
    passes(await run(tab,[{do:'type',name:'상품명',value:'끈'},{do:'press',name:'이메일',key:'x'},{do:'expect',name:'이메일',value:'b@example.comx'},{do:'expect',name:'상품명',value:'끈'},{do:'press',text:'가격',key:'7'},
      {do:'press',name:'본문',key:'a'},{do:'press',name:'이메일',key:'Backspace'},{do:'press',name:'본문',key:'b'}]));
    assert.deepEqual(await chrome.evaluate(page,'[email.value,price.value,editor.textContent]'),['b@example.com','97','ab']);
    passes(await run(tab,[{do:'press',name:'본문',key:'Shift+Enter'},{do:'press',key:'c'}]));
    assert.equal(await chrome.evaluate(page,'editor.innerHTML'),'ab<br>c');
    passes(await run(tab,[{do:'press',key:'ArrowLeft'},{do:'press',key:'d'},{do:'press',name:'이메일',key:'Home'},{do:'press',key:'x'},{do:'press',key:'End'},{do:'press',key:'y'},{do:'press',key:'Shift+z'}]));
    assert.deepEqual(await chrome.evaluate(page,'[editor.innerHTML,email.value]'),['ab<br>dc','xb@example.comyZ']);
    passes(await run(tab,[{do:'press',name:'이메일',key:'Control+a'},{do:'press',key:'새'},{do:'expect',name:'이메일',value:'새'}]));
  },

  async '누르거나 채울 수 있는 것만 종류와 상태를 붙여 보여 준다'({chrome,approve}) {
    const {tab}=await approve(plain+'inventory');
    const seen=async more=>(await chrome.tool('inspect',{tab,...more})).items.map(({index,kind,name,...states})=>[kind,name,...(Object.keys(states).length ? [states] : [])]);
    const here=[['heading','큰 제목'],['heading','가운데 제목'],['heading','작은 제목'],['link','연결'],['input:checkbox','켠 상자',{checked:true}],['input:radio','안 고른 것',{checked:false}],['input:text','글'],['input:search','찾기'],['select','고르기',{options:['하나']}],['textarea','긴 글'],['textbox','편집기'],
      ['button','단추',{disabled:true,expanded:false,pressed:'mixed'}],['tab','탭',{selected:true}],['span','누르는 글'],['button','안쪽'],['span','물려받은 글'],['input:text','수량'],['input:text','second'],['input:text','배송지']];
    assert.deepEqual(await seen(),here);
    assert.deepEqual(await seen({whole_page:true}),[...here,...['왼쪽 밖','오른쪽 밖','위쪽 밖','아래쪽 밖'].map(name=>['button',name,{offscreen:true}])]);
  },

  async '다른 동작을 하고 나면 앞서 본 목록으로는 누르지 못한다'({chrome,approve,run,log}) {
    const {tab,page}=await approve();
    const {snapshot}=await chrome.tool('inspect',{tab,find:'결제하기'});
    passes(await run(tab,[{do:'fill',name:'이메일',value:'c@example.com'}]));
    assert.match((await chrome.tool('click',{tab,snapshot,index:0})).error,/Stale snapshot/);
    assert.equal(await log(page),'준비됨');
  },

  async '누르기와 자판이 페이지에 보내는 사건은 사람이 한 것과 같다'({chrome,approve,run}) {
    const front=await approve(plain+'events');
    await chrome.person(front.page);
    await compare(chrome,run,front,await chrome.open(plain+'events'));
  },

  async '뒤에 있는 탭에도 사람이 앞에서 했을 때와 같은 사건을 보낸다'({chrome,approve,run}) {
    await compare(chrome,run,await approve(plain+'events'),await chrome.open(plain+'events'));
  },

  async '페이지가 사건에 어떻게 답하든 사람이 했을 때와 같은 결과가 남는다'(t) {
    const {chrome,run}=t, {tab,page}=await repeat(t,({click,press,type,hand,keys,over,twin,at})=>[
      ['칸을 떠나며 고친 값을 저장한다',[type('cell','new'),click('save')],async()=>{ await over('cell','new'); await hand.click('save'); },'saved.value'],
      ['커서가 오면 열리고 누르면 바뀐다',[click('menu')],()=>hand.click('menu'),'opened.value'],
      ['두 번 누르면 제자리다',[{do:'double_click',css:'#toggle'}],()=>hand.double_click('toggle'),'toggle.textContent'],
      ['칸을 떠나면 사라지는 목록은 못 고른다',[click('city'),click('hint')],async()=>{ await hand.click('city'); await hand.click('hint'); },'chosen.value+hint.hidden'],
      ['비울 수 없는 칸의 수를 바꾼다',[type('count','5')],()=>over('count','5'),'count.value'],
      ['커서를 늦게 옮기는 칸의 글을 바꾼다',[type('caret','new')],()=>over('caret','new'),'caret.value'],
      ['조금 늦게 다음 칸으로 넘어가는 번호',[type('late0','123')],()=>over('late0','123'),"[late0,late1,late2].map(one=>one.value).join('|')"],
      ['어느 칸인지 외우는 번호',[type('index0','123')],()=>over('index0','123'),"[index0,index1,index2].map(one=>one.value).join('|')"],
      ['잠시 뒤 다음 칸으로 넘어가는 번호',[type('timer0','123')],()=>over('timer0','123'),"[timer0,timer1,timer2].map(one=>one.value).join('|')"],
      ['Tab 은 편집기로',[click('title'),press('Tab')],async()=>{ await hand.click('title'); await hand.press('Tab'); },at],
      ['Tab 은 틀 안으로',[click('after'),press('Tab')],async()=>{ await hand.click('after'); await hand.press('Tab'); },at+"+frame.contentDocument.activeElement.id"],
      ['Tab 은 틀 밖으로',[press('Shift+Tab')],()=>hand.press('Shift+Tab'),at],
      ['Shift+Tab 은 영상으로',[click('beyond'),press('Shift+Tab')],async()=>{ await hand.click('beyond'); await hand.press('Shift+Tab'); },at],
      ['메뉴가 커서를 돌려준 뒤의 Tab',[click('more'),press('Tab')],async()=>{ await hand.click('more'); await hand.press('Tab'); },at],
      ['Escape 는 찾던 글을 지운다',[click('search'),press('Escape'),press('Escape')],async()=>{ await hand.click('search'); await hand.press('Escape'); await hand.press('Escape'); },'search.value+found.value'],
      ['소리는 크게 움직인다',[click('level'),press('Home'),press('PageUp')],async()=>{ await hand.click('level'); await hand.press('Home'); await hand.press('PageUp'); },'level.value'],
      ['도움말은 바깥을 누르면 닫힌다',[click('opener'),click('inside'),click('outside')],async()=>{ for(const id of ['opener','inside','outside']) await hand.click(id); },"hint2.matches(':popover-open')"],
      ['도움말은 연 단추로도 닫힌다',[click('opener'),click('opener')],async()=>{ await hand.click('opener'); await hand.click('opener'); },"hint2.matches(':popover-open')"],
      ['빈 검색 칸의 Escape 는 도움말을 닫는다',[click('opener'),click('seek'),press('Escape')],async()=>{ for(const id of ['opener','seek']) await hand.click(id); await hand.press('Escape'); },"hint2.matches(':popover-open')"],
      ['도움말은 안쪽을 눌러도 남는다',[click('opener'),click('inside')],async()=>{ await hand.click('opener'); await hand.click('inside'); },"hint2.matches(':popover-open')"],
      ['커서를 안 뺏는 단추',[click('top'),click('tool')],async()=>{ await hand.click('top'); await hand.click('tool'); },'heard.value+'+at],
      ['서식 단추는 편집기에서 커서를 안 뺏는다',[click('body'),click('bold')],async()=>{ await hand.click('body'); await hand.click('bold'); },'styled.value'],
      ['첫 번에 사라지는 단추를 두 번 누른다',[{do:'double_click',css:'#once'}],()=>hand.double_click('once'),'counted.value+slot.children.length'],
      ['빈 글을 넣으면 칸이 빈다',[type('note',''),press('x')],async()=>{ await hand.click('note'); await chrome.evaluate(twin,'note.select()'); await hand.press('Backspace'); await hand.press('x','KeyX',88); },'note.value'],
      ['Escape 는 쓰던 글을 남긴다',[type('title','new'),press('Escape')],async()=>{ await over('title','new'); await hand.press('Escape'); },'title.value'],
      ['Shift 와 화살표로 고른 글자를 바꾼다',[type('title','new'),press('Shift+ArrowLeft'),press('Shift+ArrowLeft'),press('x')],async()=>{ await over('title','new'); await hand.press('Shift+ArrowLeft'); await hand.press('Shift+ArrowLeft'); await keys('x'); },'title.value'],
      ['커서가 온 것을 알고 받는 키',[{do:'press',css:'#ready',key:'ArrowDown'}],async()=>{ await hand.click('ready'); await hand.press('ArrowDown'); },'readied.value'],
      ['커서가 온 것을 알고 받는 글',[click('top'),{do:'fill',css:'#ready',value:'a'}],async()=>{ await hand.click('top'); await over('ready','a'); },'readied.value'],
      ['커서가 오면 비우는 편집기',[{do:'fill',css:'#fresh',value:'a'}],async()=>{ await hand.click('fresh'); await keys('a'); },'fresh.textContent'],
      ['숫자만 받는 칸',[type('digits','1a2'),type('ones','1a2')],async()=>{ await over('digits','1a2'); await over('ones','1a2'); },"digits.value+' '+ones.value"],
      ['칸에 있는 채로 고쳐도 떠났다고 하지 않는다',[type('seen','a'),{do:'fill',css:'#seen',value:'b'},click('top')],async()=>{ await over('seen','b'); await hand.click('top'); },'visits.value'],
      ['고치고 Enter 를 누르면 한 번 알린다',[type('note','a'),{do:'fill',css:'#note',value:'c'},press('Enter')],async()=>{ await over('note','c'); await hand.press('Enter'); },'changed.value'],
      ['되돌린 칸 다음에 고친 칸도 알린다',[type('cell','z'),{do:'fill',css:'#cell',value:'new'},type('memo','q'),click('top')],async()=>{ await over('memo','q'); await hand.click('top'); },'noted.value'],
      ['Enter 는 방금 고친 이름으로 보낸다',[type('who','kim'),press('Enter')],async()=>{ await over('who','kim'); await hand.press('Enter'); },'posted.value'],
      ['막은 Enter 는 보내지 않는다',[click('guard'),press('Enter')],async()=>{ await hand.click('guard'); await hand.press('Enter'); },'posted.value'],
      ['칸이 둘이고 단추가 없으면 보내지 않는다',[click('left'),press('Enter')],async()=>{ await hand.click('left'); await hand.press('Enter'); },'posted.value'],
      ['날짜 하나뿐인 폼',[click('day'),press('Enter')],async()=>{ await hand.click('day'); await hand.press('Enter'); },'posted.value'],
      ['글 하나와 날짜가 있는 폼',[click('both'),press('Enter')],async()=>{ await hand.click('both'); await hand.press('Enter'); },'posted.value'],
      ['다른 곳으로 옮기면 사라지는 도움말',[{do:'hover',css:'#tip'},{do:'hover',css:'#aside'}],async()=>{ await hand.hover('tip'); await hand.leave('tip'); await sleep(30); await hand.hover('aside'); },'hinted.hidden'],
      ...['keep','bolder','never','quiet','spent','lost'].map(id=>['누른 대로 보내는 '+id,[click(id)],()=>hand.click(id),'sent2.value']),
      ['폼마다 한 번만 보낸다',[click('keep')],()=>hand.click('keep'),'posts.value'],
      ['컴포넌트 속의 폼',[{do:'click',name:'속에서 보내기'}],()=>chrome.evaluate(twin,"document.querySelector('x-post').id='inner2'").then(()=>hand.click('inner2')),'sent2.value'],
      ...['Enter','Space'].flatMap(name=>['keep','publish','never','quiet'].map(id=>[name+' 로 보내는 '+id,[{do:'press',css:'#'+id,key:name}],async()=>{ await chrome.evaluate(twin,id+'.focus()'); await hand.press(name); },'sent2.value'])),
      ['올리면 바뀌는 단추',[click('edit')],()=>hand.click('edit'),'edited.value'],
      ['Enter 가 커서를 단추로 옮긴다',[click('jump'),press('Enter')],async()=>{ await hand.click('jump'); await hand.press('Enter'); },'went.value'],
      ['Enter 가 고른 낱말로 찾는다',[click('query'),press('Enter')],async()=>{ await hand.click('query'); await hand.press('Enter'); },'sent.value'],
      ['고치고 떠나면 한 번 알린다',[type('note','a'),{do:'fill',css:'#note',value:'b'},click('top')],async()=>{ await over('note','b'); await hand.click('top'); },'changed.value'],
    ]);
    passes(await run(tab,[{do:'select',css:'#size',value:'작게'}]));
    assert.equal(await chrome.evaluate(page,'sized.value'),'');
    passes(await run(tab,[{do:'select',css:'#size',value:'크게'}]));
    assert.equal(await chrome.evaluate(page,'sized.value'),'옴 크게 감 ');
  },

  async '모든 기호와 기능 키가 미국 자판의 번호로 간다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'events');
    const keys=[['`~','Backquote',192],['-_','Minus',189],['=+','Equal',187],['[{','BracketLeft',219],[']}','BracketRight',221],['\\|','Backslash',220],[';:','Semicolon',186],['\'"','Quote',222],[',<','Comma',188],['.>','Period',190],['/?','Slash',191],
      ['1!','Digit1',49],['2@','Digit2',50],['3#','Digit3',51],['4$','Digit4',52],['5%','Digit5',53],['6^','Digit6',54],['7&','Digit7',55],['8*','Digit8',56],['9(','Digit9',57],['0)','Digit0',48],['aA','KeyA',65],['zZ','KeyZ',90]];
    const pressed=async step=>{ await chrome.evaluate(page,'log.splice(0)'); passes(await run(tab,[step])); return (await chrome.evaluate(page,'log.splice(0)')).filter(one=>/ (keydown|keypress) /.test(one)).map(one=>one.split(' ').slice(1,7).join(' ')); };
    const expected=keys.flatMap(([signs,code,number])=>[...signs].flatMap((sign,shifted)=>[`keydown ${sign} ${code} ${number} 0 ${!!shifted}`,`keypress ${sign} ${code} ${sign.charCodeAt()} ${sign.charCodeAt()} ${!!shifted}`]));
    assert.deepEqual(await pressed({do:'type',css:'#one',value:keys.map(([signs])=>signs).join('')}),expected);
    for(const [key,...rows] of [['F1','keydown F1 F1 112 0 false'],['F12','keydown F12 F12 123 0 false'],['Escape','keydown Escape Escape 27 0 false'],['Delete','keydown Delete Delete 46 0 false'],['PageDown','keydown PageDown PageDown 34 0 false'],['Control+S','keydown s KeyS 83 0 false'],['Control+Shift+s','keydown S KeyS 83 0 true'],['Shift+1','keydown ! Digit1 49 0 true','keypress ! Digit1 33 33 true'],['한','keydown 한  229 0 false','keypress 한  54620 54620 false'],['Control++','keydown + Equal 187 0 true'],['Alt+s','keydown s KeyS 83 0 false'],['Control+Enter','keydown Enter Enter 13 0 false','keypress Enter Enter 13 13 false'],['Meta+Enter','keydown Enter Enter 13 0 false']]) assert.deepEqual(await pressed({do:'press',css:'#one',key}),rows,key);
  },

  async '자판 번호를 보는 칸에도 모두 들어가고, 한 글자씩 받지 않는 칸은 비우지 않는다'({chrome,approve,run,log}) {
    const {tab,page}=await approve(plain+'fields');
    const typed=await run(tab,[{do:'type',name:'숫자 칸',value:'123'},{do:'expect',name:'숫자 칸',value:'123'},{do:'type',name:'회사 이름',value:"AT&T (KR). '%#$!"},{do:'expect',name:'회사 이름',value:"AT&T (KR). '%#$!"},
      {do:'press',name:'지우는 칸',key:'Backspace'},{do:'expect',name:'지우는 칸',value:'1'},{do:'press',name:'본문',key:'/'},{do:'expect',name:'본문',value:'긴 초안'},
      {do:'type',name:'첫 자리',value:'481'},{do:'press',name:'무게',key:'ArrowUp'},{do:'expect',name:'무게',value:'2.5'},{do:'press',key:'ArrowUp'},{do:'expect',name:'무게',value:'3'},{do:'press',name:'달',key:'ArrowDown'},{do:'expect',name:'달',value:'3'},
      {do:'type',name:'스스로 쓰는 편집기',value:'가나'},{do:'expect',name:'스스로 쓰는 편집기',value:'가나'},{do:'type',name:'커서를 지우는 편집기',value:'다 라'},{do:'expect',name:'커서를 지우는 편집기',value:'다 라'},{do:'type',name:'커서를 지우는 칸',value:'마바'},{do:'expect',name:'커서를 지우는 칸',value:'마바'},{do:'press',name:'작은 것',key:'ArrowDown'},{do:'expect',name:'큰 것',state:'checked'},{do:'click',name:'누르면 꺼지는 단추'}]);
    passes(typed);
    // Step 8 makes sure that nothing changed.
    assert.deepEqual([typed.notes,await log(page)],[['Step 8: this was already so before step 7, so it does not prove that step 7 worked.','Step 24: the control was switched off while it was pressed, so it was not clicked. Check with expect what came of it.'],'준비됨']);
    assert.equal(await chrome.evaluate(page,"[...code.children].map(box=>box.value).join('')"),'481');
    const why=async step=>(await run(tab,[step],{timeout_ms:100})).failed[0].error;
    for(const [step,reason] of [[{do:'type',name:'날짜',value:'2026-12-31'},/Use fill/],[{do:'type',name:'색',value:'#ff0000'},/Use fill/],[{do:'type',name:'쿠폰',value:'1234567890'},/at most 5/],[{do:'fill',name:'날짜',value:'내일'},/did not accept.*YYYY/],[{do:'fill',name:'무게',value:'무거움'},/did not accept/]]) assert.match(await why(step),reason);
    assert.deepEqual(await chrome.evaluate(page,"['날짜','색','쿠폰','무게'].map(name=>document.querySelector(`[aria-label=${name}]`).value)"),['2026-01-01','#112233','','3']);
    passes(await run(tab,[{do:'type',name:'숫자만',value:'12e'},{do:'type',name:'숫자만',value:'3'},{do:'expect',name:'숫자만',value:'3'}]));
    const changed=await run(tab,[{do:'type',name:'쿠폰',value:'AB12'},{do:'type',name:'전화 틀',value:'0101234'},{do:'fill',name:'색',value:'#FF0000'},{do:'fill',name:'값을 외우는 칸',value:'나중'},{do:'expect',text:'바뀜 처음 나중'}]);
    passes(changed);
    assert.equal(changed.notes?.length,1,JSON.stringify(changed.notes));
    assert.match(changed.notes[0],/^Step 2: the page changed the value/);
  },

  async 'Enter는 바뀐 값을 한 번만 알리고, 상자와 날짜에서는 폼을 보낸다'({chrome,approve,run,log}) {
    const {tab,page}=await approve(plain+'fields');
    passes(await run(tab,[{do:'type',name:'할 일',value:'우유'},{do:'press',key:'Enter'},{do:'expect',text:'준비됨 + 우유'},{do:'press',key:'Enter'},{do:'click',css:'#log'}]));
    assert.equal(await log(page),'준비됨 + 우유');
    passes(await run(tab,[{do:'type',name:'할 일',value:'빵'},{do:'press',key:'Enter'},{do:'type',name:'할 일',value:'달걀'},{do:'click',css:'#log'}]));
    assert.equal(await log(page),'준비됨 + 우유 + 빵 + 달걀');
    for(const [name,said] of [['소식','보냄'],['받는 날','보냄'],['단추 없는 상자','준비됨'],['단추 없는 칸','단추 없이 보냄'],['그림 폼 칸','그림으로 보냄']]) {
      await chrome.evaluate(page,"log.textContent='준비됨'");
      passes(await run(tab,[{do:'press',name,key:'Enter'}]));
      assert.equal(await log(page),said,name);
    }
    assert.deepEqual(await chrome.evaluate(page,'[mail.checked,lonely.checked]'),[false,false]);
  },

  async '올리면 둘레의 메뉴도 열리고, Escape는 맨 위의 창만 닫고, Tab은 있던 자리에서 이어진다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'fields');
    passes(await run(tab,[{do:'hover',name:'제품'},{do:'click',name:'신발'},{do:'expect',text:'신발 고름'},{do:'hover',name:'다음 단추'},{do:'expect',css:'#shoes',count:0}]));
    passes(await run(tab,[{do:'hover',name:'제품'},{do:'expect',name:'신발'}]));
    await chrome.evaluate(page,'void (shoes.hidden=true)');
    passes(await run(tab,[{do:'hover',name:'제품'},{do:'expect',name:'신발'}]));
    const open=()=>chrome.evaluate(page,"[outer.open,inner.open,hint.matches(':popover-open'),side.open]");
    passes(await run(tab,[{do:'click',name:'바깥 창'},{do:'click',name:'안쪽 창'}]));
    for(const expected of [[true,true,false,true],[true,false,false,true],[false,false,false,true],[false,false,false,true]]) {
      assert.deepEqual(await open(),expected);
      passes(await run(tab,[{do:'press',key:'Escape'}]));
    }
    passes(await run(tab,[{do:'click',name:'도움말'},{do:'expect',text:'도움말 글'},{do:'press',key:'Escape'}]));
    assert.deepEqual(await open(),[false,false,false,true]);
    passes(await run(tab,[{do:'press',name:'속 첫 칸',key:'가'},{do:'press',key:'Tab'},{do:'press',key:'나'},{do:'expect',name:'속 둘째 칸',value:'나'},{do:'press',key:'Tab'}]));
    assert.equal(await chrome.evaluate(page,'document.activeElement.id'),'after');
    passes(await run(tab,[{do:'press',key:'Shift+Tab'},{do:'press',key:'다'},{do:'expect',name:'속 둘째 칸',value:'다'},{do:'click',name:'바깥 창'},...Array(3).fill({do:'press',key:'Tab'})]));
    assert.equal(await chrome.evaluate(page,'outer.contains(document.activeElement)'),true);
  },

  async '뒤에 있는 탭에서도 페이지가 커서를 옮긴 것을 안다'({chrome,approve,run}) {
    const {tab}=await approve(plain+'fields');
    await chrome.open('about:blank#front');
    passes(await run(tab,[{do:'click',name:'나중에 옮기기'},{do:'expect',text:'늦은 칸에 옴'},{do:'click',css:'#log'},{do:'expect',text:'늦은 칸에서 떠남'},{do:'press',name:'나중에 옮기기',key:'Enter'},{do:'expect',text:'늦은 칸에 옴'}]));
  },

  async '어떤 글을 가리키는 주소로 들어온 화면도 쓴다'({chrome,approve,run}) {
    const {tab}=await approve(plain+'next#:~:text=%EB%8B%A4%EC%9D%8C%20%ED%99%94%EB%A9%B4');
    passes(await run(tab,[{do:'expect',text:'다음 화면입니다'},{do:'click',name:'다음 버튼'},{do:'reload'},{do:'read'}]));
    const {snapshot,items}=await chrome.tool('inspect',{tab,find:'다음 버튼'});
    assert.equal(items.length,1);
    assert.deepEqual(await chrome.tool('click',{tab,snapshot,index:0}),{dispatched:true});
  },

  async '키는 가리킨 단추에 커서를 두고 누른다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'orders');
    passes(await run(tab,[{do:'press',text:'엑스',key:'Enter'},{do:'expect',text:'닫힘'},{do:'press',name:'저장',kind:'button',key:'Space'},{do:'expect',text:'저장 눌림'}]));
    assert.equal(await chrome.evaluate(page,'document.activeElement.textContent'),'저장');
  },

  async '입력칸은 이름 대신 보이는 글로도 가리킨다'({chrome,approve,run}) {
    const {tab,page}=await approve();
    passes(await run(tab,[{do:'fill',text:'이메일',value:'c@example.com'},{do:'expect',text:'이메일',value:'c@example.com'},{do:'type',text:'상품명',value:'신발'},{do:'select',text:'지역',value:'부산'},{do:'expect',text:'지역',value:'부산'}]));
    assert.deepEqual(await chrome.evaluate(page,'[email.value,goods.value,area.value]'),['c@example.com','신발','부산']);
  },

  async '같은 이름이 여럿이면 떠 있는 창에 가려진 것은 빼고 고른다'({approve,run}) {
    const {tab}=await approve();
    passes(await run(tab,[
      {do:'click',name:'확인'},{do:'expect',text:'뒤의 확인 눌림'},{do:'click',name:'덮개 띄우기'},{do:'click',name:'확인'},{do:'expect',text:'앞의 확인 눌림'},
      {do:'click',name:'창 띄우기'},{do:'click',name:'저장'},{do:'expect',text:'창 안의 저장 눌림'},{do:'expect',name:'저장',state:'enabled'},
    ]));
  },

  async '누르기 전부터 있던 글로는 성공을 말하지 않는다'({approve,run}) {
    const {tab}=await approve();
    const weak=await run(tab,[{do:'click',name:'결제하기'},{do:'expect',text:'결제'}]);
    passes(weak);
    assert.match(weak.notes[0],/^Step 2: "결제" was already shown before step 1/);
    const proven=await run(tab,[{do:'click',name:'오른쪽 누르기'},{do:'right_click',name:'오른쪽 누르기'},{do:'expect',text:'오른쪽 눌림'}]);
    passes(proven);
    assert.equal(proven.notes,undefined);
  },

  async '단계에 적은 조건이 모두 맞아야 통과하고, 겹쳐 적어 하나로 좁힌다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'orders');
    const why=async step=>{ const {ok,failed}=await run(tab,[step],{timeout_ms:100}); return ok || failed[0].error; };
    for(const step of [{css:'#total',text:'합계 3,000원'},{css:'tr',text:'완료',count:1},{css:'table,tr',text:'대기',count:1},{css:'tr',nth:2},{text:'주문',nth:2},{name:'진행 상태',text:'배송 중'},{text:'저장',kind:'button'},{css:'button',name:'진행',kind:'button'}])
      assert.equal(await why({do:'expect',...step}),true,JSON.stringify(step));
    for(const [step,reason] of [
      [{css:'#total',text:'10,000원'},/^"#total" with "10,000원" is not shown\. The page is at \/orders\.$/],[{css:'tr',nth:3},/^"tr" is shown 2 times, not 3/],[{text:'완료',nth:2},/shown 1 times?, not 2/],
      [{text:'완료',kind:'button'},/^button "완료" is not shown/],[{name:'진행 상태',text:'배송 끝'},/is not shown/],[{css:'button',name:'없는 이름'},/is not shown/],[{css:'tr',text:'주문',count:3},/Found 2, expected 3/],
    ]) assert.match(String(await why({do:'expect',...step})),reason);
    await chrome.evaluate(page,"document.title='파일';total.textContent='보고서 최종.pdf'.normalize('NFD');void document.body.append(Object.assign(document.createElement('input'),{ariaLabel:'파일 이름',value:'보고서'.normalize('NFD')}))");
    for(const step of [{text:'보고서 최종.pdf'},{css:'#total',text:'보고서'},{name:'파일 이름',value:'보고서'}]) assert.equal(await why({do:'expect',...step}),true,JSON.stringify(step));
    assert.equal((await chrome.tool('read',{tab,find:'보고서'})).text,'보고서 최종.pdf');
    for(const [step,log] of [[{text:'저장',kind:'button'},'저장 눌림'],[{css:'button',text:'엑스'},'닫힘'],[{css:'button,a',name:'저장'},'저장 눌림'],[{css:'button,a',text:'저장'},'저장 눌림'],[{name:'상자 닫기',text:'엑스'},'닫힘']]) {
      assert.equal(await why({do:'click',...step}),true,JSON.stringify(step));
      assert.equal(await chrome.evaluate(page,'log.textContent'),log);
    }
  },

  async '나란히 놓인 글은 한 줄로, 줄을 바꾼 글은 나눠 읽는다'({approve,run}) {
    const {tab}=await approve(plain+'shown'), {read:[{text}]}=await run(tab,[{do:'read'}]), all=text.split('\n');
    for(const line of ['고정된 알림줄','상품 금액 30,000원','34,000원','총 3 건','받는 분 홍길동','연락처 없음','위에 있는 줄','아래에 있는 줄','왼쪽 글','오른쪽 글','1002 | 이영희 | 환불 요청','월 | 비어 있음 | 마감 | 비어 있음 | 비어 있음','공지사항','점검 중에는 주문을 받지 않습니다.','[hidden]','Run actions/checkout@v4, react@18.2.0, 주간 회의@3층','12:09 ERROR GET /orders/31 500','12:14 INFO retry 200','주문 1001 배송이 언제 되나요?'])
      assert.ok(all.includes(line),line+' 없음: '+text);
    for(const part of ['cheolsu','younghee','1234','초안']) assert.ok(!text.includes(part),part+' 이 보인다');
    const one=async(step)=>(await run(tab,[{do:'read',...step}])).read[0].text;
    assert.deepEqual([await one({text:'이영희'}),await one({text:'ERROR'})],['1002 | 이영희 | 환불 요청','12:09 ERROR GET /orders/31 500']);
    passes(await run(tab,[{do:'expect',css:'#price',text:'34,000원'},{do:'expect',text:'총 3건'},{do:'expect',text:'상품 금액 30,000원'},{do:'expect',text:'비어 있음',count:4},{do:'expect',text:'INFO',count:3}]));
    const {controls:[{items}]}=await run(tab,[{do:'inspect',kind:'link'}]);
    assert.equal(items[0].name,'[hidden]');
  },

  async '숫자와 낱말의 한 부분은 확인한 것으로 치지 않는다'({approve,run}) {
    const {tab}=await approve(plain+'shown'), holds=async step=>(await run(tab,[{do:'expect',...step}],{timeout_ms:0})).ok;
    for(const step of [{css:'#left',text:'0건'},{css:'#sum',text:'3,000원'},{css:'#status',text:'Paid'},{css:'#tested',text:'완료'},{text:'cheolsu'},{text:'5678'},{text:'초안'},{gone:'10건'}]) assert.equal(await holds(step),false,JSON.stringify(step));
    for(const step of [{css:'#left',text:'10건'},{css:'#sum',text:'13,000'},{css:'#status',text:'unpaid'},{css:'#tested',text:'미완료'},{gone:'0건'},{gone:'3,000원'},{text:'cheolsu.kim@example.com'}]) assert.equal(await holds(step),true,JSON.stringify(step));
  },

  async '창 밖에서 기다리는 글과 흐려진 창은 보인다고 하지 않는다'({chrome,approve,run}) {
    for(const front of [true,false]) {
      const {tab}=await approve(plain+'shown'), holds=async step=>(await run(tab,[{do:'expect',...step}],{timeout_ms:0})).ok;
      if(!front) await chrome.open('about:blank#other');
      for(const step of [{text:'서랍 속 안내'},{text:'장바구니가 비어 있습니다'},{text:'담았습니다'},{text:'배송지 고르기'},{css:'.modal'},{name:'창 닫기'}]) assert.equal(await holds(step),false,`${front} ${JSON.stringify(step)}`);
      passes(await run(tab,[{do:'click',name:'전체 메뉴'},{do:'expect',text:'서랍 속 안내'},{do:'click',name:'메뉴 닫기'}]));
      if(front) passes(await run(tab,[{do:'expect',gone:'서랍 속 안내'},{do:'click',name:'배송지 바꾸기'},{do:'expect',css:'.modal'},{do:'expect',name:'창 닫기'},{do:'click',name:'창 닫기'},{do:'expect',css:'.modal',count:0},{do:'expect',gone:'배송지 고르기'}]));
    }
  },

  async '겉모습으로만 나타낸 상태는 안다고 하지 않는다'({approve,run}) {
    const {tab}=await approve(plain+'shown'), why=async step=>reasonOf(await run(tab,[{do:'expect',...step}],{timeout_ms:0}));
    assert.deepEqual([await why({text:'홈',state:'unselected'}),await why({text:'그냥 글',state:'enabled'}),await why({text:'전체 글',state:'unselected'})],
      ['a "홈" has no such state. Name the control itself.','p "그냥 글" has no such state. Name the control itself.','a "전체 글" is not unselected.']);
    passes(await run(tab,[{do:'expect',text:'전체 글',state:'selected'},{do:'expect',text:'내 글',state:'unselected'},{do:'expect',name:'전체 메뉴',state:'enabled'}]));
  },

  async '말한 이름이 다른 낱말의 한 부분이면 누르지 않고 비슷한 이름을 알려 준다'({approveShop,run,log}) {
    const {tab,page}=await approveShop('/meant'), why=async step=>(await run(tab,[{do:'click',...step}],{timeout_ms:100})).failed?.[0].error;
    for(const [step,similar] of [[{name:'활성화'},'button "비활성화"'],[{name:'알림 받기'},'button "알림 받기 해제"'],[{name:'Follow'},'button "Following"'],[{name:'Order'},'button "Cancel order"'],[{name:'저장'},'button "임시저장", link "저장소 목록"'],[{text:'공개',css:'span'},'span "비공개"'],[{text:'활성화'},'button "비활성화"']])
      assert.match(await why(step),new RegExp(`^Nothing matches .*\\. Similar: ${similar}`),JSON.stringify(step));
    assert.equal(await log(page),'준비됨');
    for(const [step,said] of [[{name:'공개'},'공개로 바꾸기'],[{name:'임시저장'},'임시저장'],[{text:'비공개'},'비공개'],[{name:'cancel',confirmed:true},'Cancel order']]) {
      passes(await run(tab,[{do:'click',...step}]));
      assert.equal(await log(page),said);
    }
  },

  async '포인터가 오자 이름이 위험한 말로 바뀌는 단추는 누르지 않고 묻는다'({chrome,approveShop,run,log}) {
    const {tab,page}=await approveShop('/meant'), store={do:'click',name:'보관 중'}, agree={do:'check',name:'보기 설정'};
    for(const [step,said] of [[store,'모두 삭제'],[agree,'약관에 모두 동의']]) assert.match((await run(tab,[step])).failed[0].error,new RegExp(`^"${said}" may be hard to undo`));
    const {snapshot}=await chrome.tool('inspect',{tab,find:'보관 중',whole_page:true});
    assert.match((await chrome.tool('click',{tab,snapshot,index:0})).error,/^"모두 삭제" may be hard to undo/);
    assert.equal(await log(page),'준비됨');
    for(const [step,said] of [[store,'모두 지움'],[agree,'동의함']]) {
      passes(await run(tab,[{...step,confirmed:true}]));
      assert.equal(await log(page),said);
    }
  },

  async 'Enter 가 내려간 사이 커서가 결제 같은 단추로 옮겨 가면, 그 단추도 먼저 묻는다'({chrome,approveShop,run,log}) {
    const {tab,page}=await approveShop('/amount'), enter=(name,more)=>({do:'press',name,key:'Enter',...more});
    assert.match((await run(tab,[enter('보낼 금액')])).failed[0].error,/^The page got the key and moved the cursor .*"송금하기" may be hard to undo/);
    // The page still hears that the key was let go.
    assert.deepEqual([await log(page),await chrome.evaluate(page,'ups')],['준비됨',['Enter']]);
    passes(await run(tab,[enter('받는 사람'),{do:'expect',text:'찾음'},enter('보낼 금액',{confirmed:true}),{do:'expect',text:'보냄'}]));
  },

  async '페이지가 Enter 를 가져가 편집기로 커서를 옮기면 그대로 두고, 정한 순번이 없어지면 되풀이를 마친다'({chrome,approveShop,run}) {
    const {tab,page}=await approveShop('/taken');
    passes(await run(tab,[{do:'press',name:'제목',key:'Enter'}]));
    assert.equal(await chrome.evaluate(page,'document.activeElement.id'),'body');
    const {ok,repeated}=await run(tab,[{do:'click',name:'줄 숨기기',nth:2,repeat:5}],{timeout_ms:500});
    assert.deepEqual([ok,repeated?.[0].times],[true,2]);
    assert.equal((await run(tab,[{do:'read'}])).ok,true,'the tab was not given back');
  },

  async '창이 어두운 막과 따로 놓여 있어도 앞의 단추를 누른다'({approve,run,log}) {
    const {tab,page}=await approve(plain+'meant');
    passes(await run(tab,[{do:'click',name:'마침'},{do:'expect',text:'뒤의 마침'},{do:'click',name:'종이 띄우기'},{do:'click',name:'마침'}]));
    assert.equal(await log(page),'앞의 마침');
  },

  async '비밀번호와 카드번호는 이름이 비슷한 다른 칸에도 넣지 않는다'({chrome,approveShop,run}) {
    const {tab,page}=await approveShop('/meant'), values=()=>chrome.evaluate(page,"[pass,hint,pin,again,card,point].map(el=>el.value).join()");
    const why=async step=>(await run(tab,[step],{timeout_ms:300})).failed?.[0].error, secret=/^Passwords and codes can be entered only on local development pages/;
    await chrome.evaluate(page,"pass.value='abc'");
    for(const name of ['비밀번호','결제 비밀번호','새 암호 확인','카드번호']) for(const step of [{do:'fill',name,value:'1'},{do:'type',name,value:'1'},{do:'press',name,key:'1'},{do:'click',name}]) assert.match(await why(step),secret,JSON.stringify(step));
    // It is there, but what it holds is nobody's business.
    passes(await run(tab,[{do:'expect',name:'비밀번호',count:1},{do:'expect',css:'input[type=password]'},{do:'expect',css:'#pass',state:'enabled'}]));
    for(const step of [{do:'expect',name:'비밀번호',value:'abc'},{do:'expect',css:'#pass',value:'x'}]) assert.match(await why(step),/^What a password or code field holds is never compared/);
    assert.match(await why({do:'expect',css:'#pass[value=abc]'}),/^"#pass\[value=abc]" is not shown\./);
    // The parts of a number stand in fields of their own.
    await chrome.evaluate(page,"document.body.insertAdjacentHTML('beforeend','<p>카드번호 <input id=n1 name=cardNo1 maxlength=4> - <input id=n2 maxlength=4> - <input id=n3 maxlength=4></p><p>전화 <input id=t1 maxlength=3> - <input id=t2 maxlength=4></p>')");
    for(const css of ['#n1','#n2','#n3']) assert.match(await why({do:'fill',css,value:'1'}),secret,css);
    passes(await run(tab,[{do:'fill',css:'#t2',value:'1'}]));
    // Frameworks repeat it in an attribute, and what stands around the field would tell.
    await chrome.evaluate(page,"pass.setAttribute('value','abc');pass.dataset.typed='abcd';pass.insertAdjacentHTML('afterend','<i id=beside>옆</i><input type=hidden value=7><label><input type=radio value=7>칠</label>');0");
    for(const css of ['body:has(#pass[value=abc])','#pass[value="abc"] + #beside','body:has(input[ VALUE = "\\61 bc" i])']) assert.match(await why({do:'expect',css}),/is not shown\./,css);
    passes(await run(tab,[{do:'expect',css:'body:has(#pass[value])'},{do:'expect',css:'input[value="7"]'},{do:'expect',css:'label:has([value="7"])'}]));
    // The eye button makes it a plain field, but it stays what it was.
    passes(await run(tab,[{do:'click',name:'비밀번호 보기'}]));
    assert.match(await why({do:'fill',css:'#pass',value:'1'}),secret);
    assert.match(await why({do:'expect',css:'#pass',value:'abc'}),/^What a password or code field holds is never compared/);
    // A page may turn a field into a password field while something is typed.
    assert.match(await why({do:'type',name:'메모지',value:'가나다'}),secret);
    assert.equal(await chrome.evaluate(page,'turns.value'),'가');
    assert.equal(await why({do:'click',name:'첨부'}),'Only the user can choose a file here.');
    assert.equal(await values(),'abc,,,,,');
    passes(await run(tab,[{do:'fill',name:'비밀번호 힌트',value:'고향'},{do:'fill',name:'포인트 카드번호',value:'7'}]));
    assert.equal(await values(),'abc,고향,,,,7');
  },

  async '칸의 이름은 옆에 적힌 말이고, 한 줄에 여럿이면 칸 안의 말이 뒤에 붙는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'meant');
    passes(await run(tab,[{do:'fill',name:'주소',value:'세종대로'},{do:'fill',name:'휴대폰',value:'1'},{do:'fill',name:'팩스',value:'2'},{do:'fill',name:'우편번호',value:'3'},{do:'fill',name:'배송지 상세 주소',value:'4'},{do:'fill',name:'담당자',value:'5'}]));
    assert.equal(await chrome.evaluate(page,"[mail,street,phone,fax,zip,more,owner].map(el=>el.value).join()"),',세종대로,1,2,3,4,5');
  },

  async '그 일을 할 수 있는 것이 하나면 묻지 않는다'({chrome,approve,run,log}) {
    const {tab,page}=await approve(plain+'meant');
    passes(await run(tab,[{do:'fill',name:'검색',value:'운동화'},{do:'fill',name:'소식',value:'가'},{do:'check',name:'소식'},{do:'select',name:'지점',value:'부산'}]));
    assert.equal(await chrome.evaluate(page,"[words.value,news.value,letter.checked,branch.value].join()"),'운동화,가,true,부산');
    // The address of both links is the same, so either will do.
    for(const [step,said] of [[{text:'로그인'},'로그인함'],[{name:'여름 세일'},'여름'],[{name:'요금제 A'},'요금제 고름'],[{name:'12'},'12일'],[{name:'검색',kind:'button'},'검색함 운동화'],[{text:'자리를 고르세요'},'자리 목록 열림'],[{text:'다음 쪽으로'},'다음 쪽'],[{name:'지역'},'지역 목록 열림'],[{name:'운송장'},'운송장 열림']]) {
      passes(await run(tab,[{do:'click',...step}]));
      assert.equal(await log(page),said);
    }
    passes(await run(tab,[{do:'click',name:'들어가기'},{do:'click',name:'등산 양말'}]));
    const {controls:[{items}]}=await run(tab,[{do:'inspect',name:'12'}]);
    assert.deepEqual(items,[{kind:'button',name:'12'}]);
  },

  async '라이브러리가 감춘 목록도 이름으로 고르고, 보이는 값을 확인한다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'meant');
    passes(await run(tab,[{do:'expect',name:'지역',value:'제주'},{do:'select',name:'등급',value:'단골'},{do:'expect',name:'등급',kind:'select',value:'단골'}]));
    assert.equal(await chrome.evaluate(page,'grade.value'),'단골');
    passes(await run(tab,[{do:'hover',name:'맡기기'},{do:'expect',text:'필수 항목이 비어 있습니다'},{do:'expect',name:'다음 단계',state:'disabled'}]));
    assert.match((await run(tab,[{do:'click',name:'다음 단계'}],{timeout_ms:100})).failed[0].error,/^link "다음 단계" is disabled\./);
  },

  async '꾸민 상자는 사람이 누르는 그림을 눌러 고른다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'meant'), names=['숨긴 상자','멀리 둔 상자','그린 상자'], checked=()=>chrome.evaluate(page,"[...boxes.querySelectorAll('input')].map(one=>one.checked).join()");
    for(const [how,expected] of [['check','true,true,true'],['uncheck','false,false,false'],['click','true,true,true']]) {
      passes(await run(tab,names.map(name=>({do:how,name}))));
      assert.equal(await checked(),expected,how);
    }
    const seen=await chrome.tool('inspect',{tab,find:'숨긴 상자',whole_page:true});
    assert.deepEqual([(await chrome.tool('click',{tab,snapshot:seen.snapshot,index:0})).dispatched,await checked()],[true,'false,true,true']);
  },

  async '창 위에 뜬 작은 창과 창의 단추가 이름이 같으면 묻는다'({chrome,approve,run,log}) {
    const {tab,page}=await approve(plain+'meant');
    await chrome.evaluate(page,'openWindow()');
    passes(await run(tab,[{do:'click',name:'빼기'},{do:'expect',text:'볼펜을 뺄까요?'}]));
    const {failed}=await run(tab,[{do:'click',name:'확인'}],{timeout_ms:100});
    assert.match(failed[0].error,/^2 matches\. Set nth or kind: 1 button "확인", 2 button "확인"/);
    passes(await run(tab,[{do:'click',name:'확인',within:'볼펜을 뺄까요?'}]));
    assert.equal(await log(page),'뺌');
  },

  async '기다리는 동안 다른 줄이 그 자리에 오면 다시 가리킨 뒤에 누른다'({chrome,approve,run,log}) {
    const {tab,page}=await approve(plain+'meant');
    await chrome.evaluate(page,`void (()=>{ globalThis.marked=[]; new MutationObserver(()=>{}).observe(document.body,{childList:true}); setTimeout(arrive,600); setInterval(()=>marked.push([...orders.rows].map(row=>getComputedStyle(row.cells[1].firstChild).outlineStyle==='solid' ? row.cells[0].textContent : '').join('')),50); })()`);
    passes(await run(tab,[{do:'click',name:'접수',nth:1}],{delay_ms:900}));
    assert.equal(await log(page),'주문 22 접수');
    const {length}=(await chrome.evaluate(page,'marked')).filter(one=>one==='주문 22');
    assert.ok(length>=10,`주문 22 를 보인 때가 ${length}번뿐이다`);
  },

  async '같은 단추가 줄마다 있으면 그 줄의 글로 가리키고, 그 줄에 없으면 누르지 않는다'({chrome,approve,run,log}) {
    const {tab,page}=await approve(plain+'rows');
    const why=async step=>{ await chrome.evaluate(page,"log.textContent='준비됨'"); const {ok,failed}=await run(tab,[step],{timeout_ms:100}); return ok ? log(page) : failed[0].error; };
    for(const [step,said] of [
      [{name:'삭제',within:'1013'},'삭제 1013'],[{text:'영수증',within:'1012'},'영수증 1012'],[{css:'button',within:'겨울 장갑'},'삭제 1011'],[{name:'삭제',within:'010-1234-5678'},'삭제 1013'],
      // The same words win over a longer text.
      [{name:'영수증',within:'101'},'영수증 101'],[{name:'영수증',within:'러닝화 C'},'영수증 1013'],
      [{css:'#asked button',within:'최지우'},'접수 취소 접수 접수 취소'],[{css:'#asked tr',text:'최지우'},'준비됨'],[{text:'주문 77'},'주문 77 열림'],
      [{name:'담기',within:'방한 조끼'},'담기 방한 조끼'],[{name:'옮기기',within:'대구 창고'},'옮기기 대구 창고'],[{name:'고치기',within:'받는 사람'},'고치기 받는 사람'],[{name:'고치기',within:'세종대로'},'고치기 배송지'],
      [{name:'삭제',within:'1012'},'Nothing matches "삭제" within "1012".'],[{name:'담기',within:'니트 모자'},'Nothing matches "담기" within "니트 모자".'],[{name:'옮기기',within:'부산 창고'},'Nothing matches "옮기기" within "부산 창고".'],
      [{name:'삭제',within:'없는 글'},'Nothing matches "삭제" within "없는 글".'],[{name:'삭제',within:'010-1234'},'Nothing matches "삭제" within "010-1234".'],
    ]) assert.ok((await why({do:'click',...step})).startsWith(said),JSON.stringify(step)+' '+await log(page)+' '+await why({do:'click',...step}));
    assert.match(await why({do:'click',css:'button',within:'배송지'}),/^2 matches/);
    // A row says the name of the link inside it, but is not called so.
    assert.match(await why({do:'click',css:'#orders tr',text:'1013',name:'영수증'}),/^Nothing matches .*To find a control by the row or card around it, set within\./);
    assert.equal(await why({do:'click',css:'#orders a',text:'영수증',within:'1013'}),'영수증 1013');
    // Many tables have boxes and fields without a name.
    passes(await run(tab,[{do:'check',kind:'checkbox',within:'겨울 장갑'},{do:'fill',kind:'textbox',within:'러닝화 C',value:'5'},{do:'expect',kind:'checkbox',within:'1011',state:'checked'},{do:'expect',kind:'checkbox',within:'1013',state:'unchecked'},{do:'expect',css:'input[type=number]',within:'1013',value:'5'}]));
    assert.deepEqual(await chrome.evaluate(page,"[...orders.rows].slice(1).map(row=>[row.querySelector('[type=checkbox]').checked,row.querySelector('[type=number]').value])"),[[false,'5'],[false,'2'],[true,'3'],[false,'4']]);
    passes(await run(tab,[{do:'expect',text:'완료',within:'1012'},{do:'expect',text:'대기',within:'1012',count:0},{do:'expect',name:'삭제',within:'1012',count:0}]));
    const {controls}=await run(tab,[{do:'inspect',within:'1012'},{do:'inspect',within:'배송지',kind:'button'}]);
    // The first row names the columns, as in many tables without a thead.
    assert.deepEqual(controls.map(({items})=>items.map(one=>one.name)),[['','수량','영수증'],['고치기','지도']]);
  },

  async '통째로 눌리는 카드와 목록의 선택지도 보여 준다'({chrome,approve,run,log}) {
    const {tab,page}=await approve(plain+'rows');
    const {controls:[{items}]}=await run(tab,[{do:'inspect'}]), same=(await chrome.tool('inspect',{tab,whole_page:true})).items;
    for(const shown of [items,same]) {
      const named=name=>shown.find(one=>one.name===name);
      assert.equal(named('겨울 이불 61,000원')?.kind,'div');
      assert.deepEqual([named('정렬').options,named('태어난 해').options],[['추천순','담당 [hidden]'],undefined]);
      assert.equal(shown.filter(one=>one.kind==='div').length,1,JSON.stringify(shown.filter(one=>one.kind==='div')));
    }
    // The name fits the card as well as the button in it.
    assert.match((await run(tab,[{do:'click',name:'겨울 이불'}],{timeout_ms:0})).failed[0].error,/^2 matches/);
    for(const [step,said] of [[{name:'겨울 이불 61,000원'},'이불 열림'],[{name:'겨울 이불 찜하기'},'찜함'],[{text:'겨울 이불'},'이불 열림']]) {
      passes(await run(tab,[{do:'click',...step}]));
      assert.equal(await log(page),said);
    }
  },

  async '더 보기와 긴 목록은 글이 나오거나 끝날 때까지 되풀이한다'({chrome,approve,run}) {
    const {tab}=await approve(plain+'more'), late={timeout_ms:900};
    const {repeated,...done}=await run(tab,[{do:'scroll',css:'#feed',delta:100,until:'줄 18'},{do:'scroll',css:'#feed',delta:500,repeat:50},{do:'expect',text:'줄 30'},{do:'click',name:'더 보기',repeat:20},{do:'expect',text:'후기 4'},{do:'click',name:'다음',repeat:20},{do:'expect',text:'4쪽'}],late);
    passes(done);
    assert.deepEqual(repeated.slice(2),[{step:4,times:3,ended:'Nothing matches "더 보기". The page is at /more.'},{step:6,times:3,ended:'button "다음" is disabled. The page is at /more.'}]);
    assert.match((await run(tab,[{do:'scroll',css:'#feed',delta:-500,until:'줄 99'}],late)).failed[0].error,/^"줄 99" did not show\. The step ran \d+ times\. Nothing scrolls any more\.$/);
  },

  async '되풀이는 누른 것이 오기를 보고 나서 다음을 누르고, 글이 나오면 더 누르지 않는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'again'), click=(name,more)=>({do:'click',name,...more}), told=[];
    for(const [step,id,options] of [
      // The page shows nothing meanwhile, shows that it is busy, switches the button off, or takes it away in the end.
      [click('더 불러오기',{until:'묶음 1'}),'silent'],[click('다음 쪽',{until:'3쪽'}),'open'],[click('다음 표',{until:'표 3'}),'held'],[click('남은 것 보기',{until:'남은 6'}),'last'],
      // The text comes while the step waits for its delay.
      [click('늦은 쪽',{until:'늦은 2'}),'late',{delay_ms:1500}],
      // A heading says the same words, and this one is no button to Chrome.
      [click('줄 더하기',{repeat:3}),'add'],[{do:'click',text:'펼치기',repeat:3},'plain'],
      [click('이름 더하기',{repeat:3}),'asks',{dialogs:'accept',prompt_text:'우유'}],
    ]) {
      const {ok,failed,repeated}=await run(tab,[step,{do:'wait',ms:600}],options);
      told.push([id,ok ? repeated[0].times : failed[0].error,await chrome.evaluate(page,`presses.${id}`)]);
    }
    assert.deepEqual(told,[['silent',1,1],['open',2,2],['held',2,2],['last',3,3],['late',1,1],['add',3,3],['plain',3,3],['asks',3,3]]);
    assert.deepEqual(await chrome.evaluate(page,'[sheet,table,names].map(one=>one.textContent)'),['3쪽','표 3','우유 우유 우유 ']);
    assert.match((await run(tab,[click('치우기',{repeat:4})],{timeout_ms:300})).failed[0].error,/^button "치우기" is covered by .*The step ran 2 times\.$/);
  },

  async '이름표가 코드로 이어지지 않은 칸은 짐작하지 않고, 옆에 있는 칸과 찾는 길을 알려 준다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'captions'), fill=(name,value)=>({do:'fill',name,value});
    const {controls:[{items}]}=await run(tab,[{do:'inspect'}]);
    assert.deepEqual(items.filter(one=>/^(input|select|text)/.test(one.kind)).map(one=>one.name),['shown','language','least','most','예: 세종대로 1','phone1','phone2','milk','bread','news','remark','q','blank']);
    // It may stand before one field and behind another.
    assert.match((await run(tab,[fill('최대','9')],{timeout_ms:300})).failed[0].error,/^Nothing matches "최대"\. It stands beside input:text "least", input:text "most"\./);
    passes(await run(tab,[{do:'fill',kind:'textbox',within:'보이는 이름',value:'김'},{do:'check',kind:'checkbox',within:'빵 사기'}]));
    assert.deepEqual(await chrome.evaluate(page,'[shown.value,milk.checked,bread.checked]'),['김',false,true]);
    const step=fill('주소','서울'), {failed}=await run(tab,[step],{timeout_ms:300});
    assert.match(failed[0].error,/^Nothing matches "주소"\. It stands beside input:text "예: 세종대로 1"\. Set within to it, with the kind or css of the control\./);
    passes(await run(tab,[{do:'fill',kind:'textbox',within:'주소',value:'서울'}]));
    assert.equal(await chrome.evaluate(page,'address.value'),'서울');
  },

  async '글이 여러 조각으로 나뉘거나 상자 없는 요소에 싸여 있어도 바로 그 단추를 누른다'({chrome,approve,run,log}) {
    const {tab,page}=await approve(plain+'finding');
    for(const [text,said] of [['장바구니 (3)','장바구니 열림'],['주문 2건 보기','주문 열림'],['담기','담음'],['다시 시도','다시 함'],['기본 도구','도구 눌림'],['저장 도구','도구 눌림'],['쪽지 열기','쪽지 열림'],['김 고객','고객 열림'],['요금 안내','요금 열림'],['찾기','찾음']]) {
      await chrome.evaluate(page,"say('준비됨')");
      passes(await run(tab,[{do:'click',text}],{timeout_ms:300}));
      assert.equal(await log(page),said,text);
    }
    for(const text of ['안녕하세요, 김 님','들여 쓴 글'])
      assert.ok((await run(tab,[{do:'expect',text,state:'checked'}],{timeout_ms:0})).failed[0].error.startsWith(`p "${text}" has no such state`),text);
  },

  async '라이브러리가 그린 화면에서도 가리킨 것만 누르고, 헷갈리면 묻는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'libraries');
    const told=async(...steps)=>{
      await chrome.evaluate(page,"scrollTo(0,0);log.value=''");
      const done=await run(tab,steps,{timeout_ms:0});
      return done.ok ? await chrome.evaluate(page,'log.value') || 'ok' : reasonOf(done);
    };
    const click=(name,more)=>({do:'click',name,...more}), expect=(aim,more)=>({do:'expect',...aim,...more}), two=/^2 matches\. Set nth or kind/, wrong=[];
    const veil=()=>chrome.evaluate(page,'void (veil.hidden=!veil.hidden)');
    for(const [step,answer] of [
      [click('Project A'),two],[click('Project A',{nth:1}),'A 열림'],[{do:'click',text:'Project A'},'A 열림'],[click('Reports 2026'),'보고서 고름'],[click('파일'),'파일 열림'],[click('모두 보관'),'모두 보관'],[{do:'click',text:'메모'},'메모 열림'],[{do:'click',text:'할 일'},two],[{do:'click',text:'할 일 지우기'},'할 일 지움'],[{do:'click',text:'새 글'},'새 글 열림'],[click('정리하기'),'정리'],[expect({name:'정리하기'},{count:2}),'ok'],[expect({name:'정리하기',kind:'heading'}),'ok'],[click('눌러 보기'),'눌러 봄'],[click('보관함'),two],
      
      [click('치우기'),two],[click('보내기'),two],[click('끝내기'),two],[click('끝내기',{nth:2}),'둘'],[expect({name:'끝내기'},{count:2}),'ok'],[click('끝내기',{nth:3}),/^Only 2 match "끝내기"/],[click('적용'),'위 적용'],[click('적용',{nth:2}),'위 적용'],[{do:'click',css:'.wrapper,.only'},two],[{do:'click',css:'#kept,.only'},'머리글의 저장'],[{do:'click',css:'.only'},/covered/],[expect({css:'.only'}),'ok'],[expect({css:'.bare'}),'ok'],[{do:'check',css:'#blocks'},'div "첫 묶음 둘째 묶음" is not a checkbox. Use click.'],[click('ㅎㅎㅎ'),'Nothing matches "ㅎㅎㅎ".'],
      [click('붙이기'),'붙이기'],[expect({css:'#price',text:'34,000원'}),'ok'],
      [{do:'fill',name:'Email',value:'a'},two],[{do:'fill',name:'Email',value:'a',nth:1},'ok'],[expect({css:'#mail'},{value:'a'}),'ok'],[{do:'fill',name:'coupon',value:'SALE'},'ok'],
      [click('Age'),'나이 목록'],[expect({name:'Age'},{value:'Ten'}),'ok'],[expect({name:'Age'},{value:''}),/another value/],[expect({name:'단위'},{value:''}),'ok'],[expect({name:'Country'},{value:'Korea'}),'ok'],[expect({name:'Country'},{value:''}),/another value/],[expect({name:'bin'},{value:''}),/has no value/],[expect({name:'밝기'},{value:'보통'}),'ok'],[expect({name:'볼륨'},{value:'30'}),'ok'],[expect({name:'없는 칸'},{value:'a'}),/^Nothing matches "없는 칸"/],
      [expect({name:'맨 칸',kind:'textbox'}),'ok'],[expect({name:'맨 칸',kind:'input'}),'ok'],[expect({name:'맨 칸',kind:'text'}),'ok'],[expect({name:'맨 칸',kind:'button'}),/not shown/],[expect({css:'a,button',kind:'link',name:'여기'},{count:1}),'ok'],[expect({css:'nav a,#kept',kind:'link'},{count:2}),'ok'],[expect({name:'여기',text:'요금제 B'}),/not shown/],
      [expect({text:'Age'},{count:1}),'ok'],
      [{do:'check',name:'Terms'},'ok'],[expect({name:'Terms of use'},{state:'checked'}),'ok'],[click('bin'),'지움'],[click('Print'),'인쇄'],
      [expect({text:'홈 화면'},{state:'selected'}),'ok'],[expect({text:'홈 화면'},{state:'unselected'}),/is not unselected/],[expect({name:'설정 화면',kind:'tab'},{state:'unselected'}),'ok'],[expect({text:'고치기'},{state:'selected'}),'ok'],[expect({text:'고치기'},{state:'disabled'}),'ok'],[expect({name:'고치기'},{state:'selected'}),/no such state/],
      [expect({text:'어두운 색'},{state:'unchecked'}),/has no such state/],[expect({text:'요금제 B'},{state:'unselected'}),/has no such state/],[expect({text:'첫째 묶음'},{state:'collapsed'}),/has no such state/],[expect({text:'저기'},{state:'unselected'}),'ok'],[expect({text:'여기'},{state:'selected'}),'ok'],[expect({name:'바탕'},{state:'checked'}),'ok'],
      [expect({text:'주문을 저장함'}),/not shown/],[expect({},{gone:'주문을 저장함'}),'ok'],[expect({text:'내려가면 나오는 요금'}),'ok'],
      ...['영상을 못 봅니다','그림을 못 봅니다','칠 할','숨은 틀의 글','틀을 못 봅니다'].map(gone=>[expect({},{gone}),'ok']),
      [expect({css:'.wrapper'},{count:1}),'ok'],[expect({css:'.wrapper',text:'감싼'}),'ok'],[expect({text:'12'}),/not shown/],[expect({css:'#spread',text:'천천히'}),'ok'],[expect({text:'첫 줄 둘째 줄'}),'ok'],[expect({text:'꾸미는 글'}),'ok'],[click('1월 5일'),'닷새'],
    ]) {
      const got=await told(step);
      if(answer instanceof RegExp ? !answer.test(got) : got!==answer) wrong.push([JSON.stringify(step),got,String(answer)]);
    }
    assert.ok(!wrong.length,'한 것 / 나온 것 / 바란 것: '+wrong.map(one=>one.join(' / ')).join('; '));
    const {text}=await chrome.tool('read',{tab});
    for(const line of ['보관 버림 1 2','긴 이름 다음','천천히','내려가면 나오는 요금']) assert.ok(text.split('\n').includes(line),line);
    assert.equal(text.split('\n').filter(line=>line==='Age').length,1,'안 보이는 글도 읽는다');
    assert.equal(await told(click('옮기기')),'아래의 옮기기');
    await chrome.evaluate(page,'scrollTo(0,0);sheet.showModal()');
    assert.equal(await told(click('옮기기')),'창의 옮기기');
    await chrome.evaluate(page,'sheet.close();sheet.show()');
    assert.match(await told(click('옮기기')),two);
    await chrome.evaluate(page,'sheet.close()');
    await veil();
    assert.equal(await told(click('다 읽음')),'창의 다 읽음');
    assert.equal(await told(click('보내기')),'창의 보내기');
    await veil();
  },

  async '보이는 글은 모두 읽고, 보이지 않는 글은 있다고 하지 않는다'({chrome,approve,run}) {
    const {tab}=await approve(plain+'finding');
    const {text}=await chrome.tool('read',{tab}), shown=['바로 쓴 안내','결제 실패','다시 시도','기본 도구','입력칸 단추','펼친 답','속 글','속 줄','맨 글','접힌 질문','줄 안에 놓인 고리'], hidden=['사흘 걸립니다','창 닫기','감춘 탭의 글','접힌 답','접힌 단추','접힌 줄','숨은 메뉴','숨은 줄','끼우지 않은 글','안 보이는 틀의 글'];
    const holds=async step=>(await run(tab,[{do:'expect',...step}],{timeout_ms:0})).ok;
    for(const [words,expected] of [[shown,true],[hidden,false]]) for(const one of words)
      assert.deepEqual([one,text.includes(one),await holds({text:one}),await holds({gone:one})],[one,expected,expected,!expected]);
    assert.equal(await holds({css:'#ship',text:'집'}),false,'목록의 선택지를 화면의 글로 본다');
    passes(await run(tab,[{do:'click',text:'환불은 언제'},{do:'expect',text:'사흘 걸립니다'},{do:'click',text:'환불은 언제'},{do:'expect',gone:'사흘 걸립니다'},{do:'click',text:'창 닫기'},{do:'expect',text:'창 닫힘'}]));
    assert.match((await run(tab,[{do:'click',text:'바로 적은 안내'}],{timeout_ms:0})).failed[0].error,/^Nothing matches/);
    assert.deepEqual([await holds({css:'.menu'}),await holds({css:'.menu',count:0}),await holds({name:'접힌 단추'}),await holds({css:'details button'}),await holds({name:'안 보이는 틀의 단추'})],[false,true,false,false,false]);
  },

  async '화면의 한 부분만 읽고, 그 부분이 아직 없으면 기다린다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'finding');
    await chrome.evaluate(page,"void setTimeout(()=>document.body.insertAdjacentHTML('beforeend','<div role=dialog><h2>정말 지울까요?</h2><p>되돌릴 수 없습니다</p><button>지우기</button></div>'),500)");
    // A line comes whole. Otherwise a number could be read in pieces.
    const {read,controls}=await run(tab,[{do:'read',css:'[role=dialog]'},{do:'read',css:'#faq',text:'답'},{do:'read',css:'.phone b',nth:2},{do:'read',css:'x-note'},{do:'inspect',css:'[role=dialog]',kind:'button'}]);
    assert.deepEqual(read.map(one=>one.text),['정말 지울까요?\n되돌릴 수 없습니다\n지우기','펼친 답','전화 [hidden]','쪽지 열기']);
    assert.deepEqual(controls,[{step:5,items:[{kind:'button',name:'지우기'}]}]);
    for(const [css,reason] of [['#none',/^Nothing matches "#none"/],['.phone b',/^3 matches/]]) assert.match((await run(tab,[{do:'read',css}],{timeout_ms:0})).failed[0].error,reason);
  },

  async '글로 가리킨 상태는 그 글을 담은 컨트롤의 것이다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'finding');
    const holds=async step=>(await run(tab,[{do:'expect',...step}],{timeout_ms:0})).ok;
    for(const [aim,yes,no] of [[{text:'계정'},'selected','unselected'],[{text:'지금 항목'},'selected','unselected'],[{text:'기억하기'},'checked','unchecked'],[{text:'폴더'},'expanded','collapsed'],[{text:'파일'},'collapsed','expanded'],
      [{text:'못 고르는 상자'},'disabled','enabled'],[{text:'펼친 질문'},'expanded','collapsed'],[{css:'#faq'},'expanded','collapsed'],[{text:'접힌 질문'},'collapsed','expanded'],[{text:'꾸민 상자'},'unchecked','checked']])
      assert.deepEqual([aim,await holds({...aim,state:yes}),await holds({...aim,state:no})],[aim,true,false]);
    for(const text of ['일부만 고른 상자','일부만 고른 줄']) for(const state of ['checked','unchecked']) assert.equal(await holds({name:text,state}),false,text+' '+state);
    passes(await run(tab,[{do:'check',name:'일부만 고른 상자'},{do:'expect',name:'일부만 고른 상자',state:'checked'},{do:'uncheck',text:'일부만 고른 묶음'},{do:'expect',text:'일부만 고른 묶음',state:'unchecked'},{do:'check',name:'굵게'},{do:'expect',name:'굵게',state:'checked'},{do:'uncheck',name:'굵게'},{do:'expect',name:'굵게',state:'unchecked'}]));
    passes(await run(tab,[{do:'uncheck',text:'기억하기'},{do:'expect',text:'기억하기',state:'unchecked'},{do:'check',text:'꾸민 상자'},{do:'expect',name:'꾸민 상자',state:'checked'},{do:'expect',css:'.styled',state:'checked'},{do:'click',name:'잠금 풀기'},{do:'fill',name:'잠긴 칸',value:'열림'},{do:'fill',name:'가격',value:'5'},{do:'select',name:'배송지',value:'회사'},{do:'fill',name:'요청 사항',value:'문 앞'}]));
    assert.equal((await chrome.tool('read',{tab,find:'배송지'})).text,'배송지 | 어제 바꿈');
    assert.match((await run(tab,[{do:'click',text:'못 고르는 상자'}],{timeout_ms:0})).failed[0].error,/is disabled/);
    assert.deepEqual(await chrome.evaluate(page,"['from','to','price','stock'].map(name=>document.getElementsByName(name)[0].value)"),['','','5','']);
  },

  async '여러 요소에 나뉜 개인정보와 다른 속성에 비친 초안도 조금씩 새지 않는다'({chrome,approve,run,begin}) {
    const {tab,page}=await approve(plain+'finding');
    const holds=async step=>(await run(tab,[{do:'expect',...step}],{timeout_ms:0})).ok, why=async step=>reasonOf(await run(tab,[{do:'expect',...step}],{timeout_ms:0}));
    for(const [step,expected] of [[{css:'.mail'},'p "[hidden] 담당" has no such state. Name the control itself.'],[{css:'.mail span'},'2 matches. Set nth or kind: 1 span "[hidden]", 2 span "[hidden]".'],[{css:'.phone'},'p "전화 [hidden]" has no such state. Name the control itself.'],[{css:'.phone b',nth:2},'b "[hidden]" has no such state. Name the control itself.'],[{css:'.chip'},'span "" is not disabled.']])
      assert.equal(await why({...step,state:'disabled'}),expected);
    for(const step of [{text:'john'},{css:'.mail span',text:'joh'},{css:'.mail span',name:'joh'},{css:'.phone b',text:'1234'},{css:'[data-replicated-value^="아직"]'},{css:'[data-draft*="비밀"]'},{css:'[data-grown^="자라"]'},{css:'div:has(>[data-replicated-value*="비밀"])'},{css:'.chip',text:'김'},{css:':host([data-owner^="ho"]) div'},{css:':host-context([data-owner*="@ex"]) div'}]) assert.equal(await holds(step),false,JSON.stringify(step));
    for(const text of ['john','1234']) assert.match((await run(tab,[{do:'hover',text}],{timeout_ms:0})).failed[0].error,/^Nothing matches/);
    for(const step of [{text:'john.doe@example.com 담당'},{text:'담당'},{css:'.mail',text:'john.doe@example.com'},{css:'.mail',text:'담당'},{css:'[data-replicated-value="아직 쓰는 비밀 초안"]'},{css:'[data-grown="자라는 칸의 초안"]'},{name:'언급 지우기'},{css:':host([data-owner]) div'},{css:':host([data-owner="host@example.com"]) div'},{css:'svg[viewBox^="0 0"]'},{css:'[aria\\-label^="언급"]'}]) assert.equal(await holds(step),true,JSON.stringify(step));
    passes(await run(tab,[{do:'fill',name:'편지',value:'스무 글자가 넘는 긴 초안을 여기에 써 둡니다'},{do:'expect',css:'[role^="tree"]'}]));
    const begun=Date.now();
    assert.match((await run(tab,[{do:'expect',css:'['+'/**/'.repeat(200)}],{timeout_ms:0})).failed[0].error,/not a valid CSS selector/);
    assert.ok(Date.now()-begun<1500,`${Date.now()-begun}ms`);
    const {going}=await begin(tab,[{do:'hover',name:'잠금 풀기'},{do:'wait',ms:500}]);
    await sleep(300);
    await chrome.evaluate(page,"note.innerHTML='<b>kim</b><b>@example.com</b> 님에게 보냄'");
    assert.deepEqual((await going).messages,['[hidden] 님에게 보냄']);
    const names=(await chrome.tool('inspect',{tab,whole_page:true})).items.map(one=>one.name);
    assert.ok(names.includes('언급 지우기'),names.join());
    assert.doesNotMatch(names.join(),/김민수|비밀/);
    // A list of controls gives no part of it away either, nor does a search in that list.
    const listed=async name=>[(await run(tab,[{do:'inspect',kind:'link',name}])).controls[0].items,(await chrome.tool('inspect',{tab,whole_page:true,...(name && {find:name})})).items.filter(one=>one.kind==='link')].map(items=>items.map(one=>one.name).filter(one=>/hidden|2345|hong|오시는/.test(one)));
    for(const [name,expected] of [[undefined,['[hidden]','[hidden]','오시는 길']],['2345',[]],['hong',[]],['오시는',['오시는 길']]]) assert.deepEqual(await listed(name),[expected,expected],name);
  },

  async '금방 사라진 알림도 결과에 담고, 끝나면 지켜보기를 멈춘다'({chrome,approve,run}) {
    const {tab,page}=await approve();
    const result=await run(tab,[{do:'click',name:'잠깐 알리기'},{do:'wait',ms:400}]);
    passes(result);
    assert.deepEqual(result.messages,['[hidden] 님에게 보냈습니다']);
    assert.deepEqual((await run(tab,[{do:'click',name:'결제하기'},{do:'expect',text:'결제됨'}])).messages,['결제됨']);
    await chrome.evaluate(page,"say('실행이 끝난 뒤의 알림')");
    assert.equal((await run(tab,[{do:'hover',name:'결제하기'}])).messages,undefined);
  },

  async '도중에 끝난 실행은 15초 뒤부터 알림을 모으지 않는다'({chrome,approve,run}) {
    const {tab,page}=await approve();
    const evaluate=await isolated(chrome,page);
    passes(await run(tab,[{do:'click',name:'결제하기'}]));
    assert.equal(await evaluate("pageTools.attend(Date.now());junsNotices.heard.length"),0);
    await chrome.evaluate(page,"say('첫 알림')");
    await sleep(50);
    assert.equal(await evaluate('junsNotices.heard.length'),1);
    await chrome.evaluate(page,"say('첫 알림')");
    await sleep(50);
    assert.deepEqual(await evaluate('junsNotices.until=Date.now()+50;[pageTools.notices(),junsNotices.until>Date.now()+10000]'),[['첫 알림'],true]);
    await evaluate('junsNotices.until=Date.now()-1');
    await chrome.evaluate(page,"say('늦은 알림')");
    await sleep(50);
    assert.equal(await evaluate('junsNotices'),null);
  },

  async '역할 표시가 없는 목록도 보여 주고, 고른 값을 드러내지 않고 확인한다'({chrome,approve,run}) {
    const {tab}=await approve();
    passes(await run(tab,[{do:'type',name:'도시',value:'부'},{do:'expect',text:'부천시'}]));
    const {items}=await chrome.tool('inspect',{tab,find:'부',whole_page:true});
    assert.deepEqual(items.filter(one=>one.kind==='li').map(one=>one.name),['부산시','부천시']);
    passes(await run(tab,[{do:'click',name:'부산시'},{do:'expect',name:'도시',value:'부산시'},{do:'select',name:'지역',value:'부산'},{do:'expect',name:'지역',value:'부산'},
      {do:'fill',name:'본문',value:'편집기 글'},{do:'expect',name:'본문',value:'편집기 글'},{do:'fill',name:'비밀번호',value:'test-pass'},{do:'expect',name:'비밀번호',value:'test-pass'}]));
    const {failed}=await run(tab,[{do:'expect',name:'도시',value:'부천시'}],{timeout_ms:200});
    assert.match(failed[0].error,/"도시" has another value/);
    assert.doesNotMatch(failed[0].error,/부산시/);
  },

  async '쓰던 글은 틀 속 편집기, 평문 편집기, 오류 문구, 알림 어디로도 나가지 않는다'({chrome,approve,run,begin}) {
    const {tab,page}=await approve(plain+'drafts');
    const {text}=await chrome.tool('read',{tab});
    assert.match(text,/공개한 글/);
    assert.doesNotMatch(text,/초안|2222/);
    const {going}=await begin(tab,[{do:'hover',name:'그냥 버튼'},{do:'wait',ms:500}]);
    await sleep(300);
    await chrome.evaluate(page,"live.firstChild.textContent='저장됨';live.lastChild.textContent='고친 초안'");
    assert.deepEqual((await going).messages,['저장됨']);
    const {failed}=await run(tab,[{do:'expect',css:'#reply',state:'checked'}],{timeout_ms:100});
    assert.match(failed[0].error,/"댓글" has no such state/);
    const names=(await chrome.tool('inspect',{tab,whole_page:true})).items.map(one=>one.name);
    assert.ok(names.includes('별명') && names.includes('남길 말 (선택)'),names.join());
    assert.doesNotMatch(names.join(),/초안|숨은/);
    passes(await run(tab,[{do:'press',name:'남길 말',key:'!'},{do:'expect',name:'남길 말',value:'쓰던 초안!'},{do:'type',name:'평문 칸',value:'새 글'},{do:'expect',name:'평문 칸',value:'새 글'}]));
  },

  async '가린 값과 비밀번호는 조금씩 맞혀 볼 수 없고, 다 아는 값만 확인할 수 있다'({chrome,approve,run}) {
    const {tab}=await approve(plain+'drafts');
    const found=async step=>(await run(tab,[{do:'expect',...step}],{timeout_ms:0})).ok;
    assert.deepEqual([await found({text:'010 - 2'}),await found({text:'2222'}),await found({text:'010 - 2222 - 3333'}),await found({text:'연락처'})],[false,false,true,true]);
    assert.equal((await chrome.tool('read',{tab,find:'010 - 2'})).text,'');
    assert.equal((await chrome.tool('read',{tab,find:'010 - 2222 - 3333'})).text,'연락처 [hidden]');
    for(const css of ['#account:has([type=password][value^="s"])','[ value *= "s3" ]','input[value$=t i]','[value/* */^="s"]','[\\76 alue^="s"]','[\\76\r\nalue^="s"]','[VALUE^="s"]','\\[x,input[value^="s"]','\\[x,#account:has([value^="s"][type=password])',':is(\'["\'),input[value^="s"],:is(\'"]\')',':is("\n),input[value^=\'s\'],:is("\n)',':is([a="\n],input[value^=s],b"])','//**/*[*/input[value^="s"]','/*[*/input[value^="s"]']) assert.match((await run(tab,[{do:'expect',css}])).failed[0].error,/part of a value/);
    assert.equal(await found({css:'[type=password][value="s3cret"]'}),true);
    for(const css of ['a[href^="tel:0101"]','A[ href *= "2345" i ]','p:has(a[title$="example.com"])','a[hr\\65 f^="tel:0"]','a[title="/*"],a[href^="tel:01"],a[title="*/"]','a[href^="mailto:k"]','a[href*="m%40"]','a[href*="kim@"]']) assert.equal(await found({css}),false,css);
    assert.equal(await found({css:'a:not([href^="tel:0101"])',count:5}),true);
    for(const css of ['a[href^="tel:"]','a[href="tel:01012345678"]','a[href^="/help"]','nav a[href*="help"]','a[title="kim@example.com"]','a[href$="[hidden]"],a[href$="/faq"]','a[href^="/me?mail="]','a[href^="/@ch"]','a:not(:is([href^="tel:"],[href^="mailto:"])):nth-child(1)',':is(a,button)[href*="help" i]','/* 도움말 */ a[ href ^= \'/help\' ]']) assert.equal(await found({css}),true,css);
    for(const css of [':is(url([x=")),input[value^=\'s\'],:is(url("]))',':is(\\75rl([x=")),input[value^=\'s\'],:is(\\75rl("]))',':is(\'[x="\'),input[value^=\'s\'],:is(\'"]\')','[x|value^="s"]','a:lang("ko")','a[href^="tel:0"','a[href^="tel:0101','html:has(meta[content^="a"])']) assert.match((await run(tab,[{do:'expect',css}])).failed[0].error,/not a valid CSS selector|part of a value/,css);
  },

  async '줄을 바꿔 써도 보내지 않고, 체크는 체크 상자에만 한다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'drafts');
    passes(await run(tab,[{do:'type',name:'채팅',value:'한 줄\r\n두 줄\r세 줄'},{do:'expect',name:'채팅',value:'한 줄 두 줄 세 줄'},{do:'press',name:'채팅',key:'Shift+Enter'},{do:'press',key:'끝'}]));
    assert.equal(await chrome.evaluate(page,"document.querySelector('[aria-label=채팅]').value"),'한 줄\n두 줄\n세 줄\n끝');
    const why=async step=>(await run(tab,[step],{timeout_ms:100})).failed[0].error;
    assert.match(await why({do:'type',name:'별명',value:'김\n'}),/press step with Enter/);
    assert.match(await why({do:'check',name:'그냥 버튼'}),/not a checkbox/);
    assert.equal(await chrome.evaluate(page,'document.title+account.matches.value'),'초안');
  },

  async '늦게 바뀌는 상자는 바뀔 때까지 기다리고, 끝내 바뀌지 않으면 한 번만 누른 채 실패를 알린다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'switches');
    passes(await run(tab,[{do:'check',name:'느린 상자'},{do:'check',name:'늦은 스위치'},{do:'uncheck',name:'늦은 스위치'},{do:'check',name:'상태 없는 상자'},{do:'check',name:'사라지는 상자'}]));
    assert.deepEqual(await chrome.evaluate(page,'[slow.checked,slow.dataset.presses,late.ariaChecked,late.dataset.presses]'),[true,'1','false','2']);
    const {failed}=await run(tab,[{do:'check',name:'먹통 스위치'}],{timeout_ms:400});
    assert.match(failed[0].error,/pressed once.*did not change/);
    assert.equal(await chrome.evaluate(page,'dead.dataset.presses'),'1');
  },

  async '글자를 넣다가 끊기면 성공이라 하지 않고 다음 단계로 가지 않는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'switches');
    for(const typing_ms of [0,20]) {
      const {ok,done,failed}=await run(tab,[{do:'type',name:'두 글자에서 끊기는 칸',value:'10000'},{do:'press',key:'Enter'}],{typing_ms});
      assert.deepEqual([ok,done,failed],[false,0,[{step:1,do:'type',error:'The field lost focus while typing.'}]]);
    }
    assert.equal(await chrome.evaluate(page,'document.title'),'스위치');
  },

  async '그림 글자 한가운데서 잘려도 결과를 읽을 수 있고, 다음 쪽에서 이어진다'({chrome,approve,run}) {
    const {tab}=await approve(plain+'long');
    const first=await chrome.tool('read',{tab});
    assert.deepEqual([first.text.length,first.next],[3999,3999]);
    assert.match((await chrome.tool('read',{tab,start:first.next})).text,/^🎉 끝/);
    const result=await run(tab,[{do:'click',name:'긴 알림'},{do:'wait',ms:100}]);
    passes(result);
    assert.match(result.messages[0],/^b{199}\ufffd$/);
  },

  async '바뀌지 않은 상자는 다음 단계에 책임을 넘기지 않는다'({approve,run}) {
    const {tab}=await approve(plain+'switches');
    assert.match((await run(tab,[{do:'check',name:'먹통 스위치'}],{timeout_ms:100})).failed[0].error,/pressed once/);
    passes(await run(tab,[{do:'press',name:'되돌리는 목록',key:'ArrowDown'},{do:'press',key:'End'}]));
  },

  async '사용자가 끊었다가 다시 승인하거나 멈췄다 이은 탭에서 앞의 실행은 이어지지 않는다'({chrome,approve,run,begin,press,log}) {
    const {tab,page}=await approve(), steps=[{do:'wait',ms:1500},{do:'click',name:'결제하기'}];
    for(const interrupt of [async()=>{ await chrome.clickIcon(page); await chrome.clickIcon(page); },async()=>{ await press('pause'); await sleep(200); await press('pause'); }]) {
      const {going}=await begin(tab,steps);
      await sleep(400);
      await interrupt();
      const {ok,failed}=await going;
      assert.deepEqual([ok,failed[0].step],[false,2]);
      assert.match(failed[0].error,/during the run/);
      assert.equal(await log(page),'준비됨');
    }
    passes(await run(tab,steps));
  },

  async '못 받는 칸은 까닭을 알려 주고, 목록과 단축키는 정한 것만 바꾼다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'inputs');
    const value=name=>chrome.evaluate(page,`document.querySelector('[aria-label="${name}"]').value`), said=()=>chrome.evaluate(page,"log.value.trim()");
    const fill=(name,value)=>({do:'fill',name,value}), type=(name,value)=>({do:'type',name,value}), select=(name,value)=>({do:'select',name,value}), press=(key,name)=>({do:'press',key,name});
    for(const [step,reason,kept] of [
      [fill('읽기 전용','새 글'),/read-only/,'고정'],[type('읽기 전용','새 글'),/read-only/,'고정'],[fill('단추','글'),/^Unsupported control$/],[fill('소리','글'),/^This control takes keys/],[type('소리','글'),/^This control takes keys/],[fill('섞인 목록','하나'),/Use select/,'x'],[select('쿠폰','하나'),/^Not a list\. Click it/,''],
      [fill('쿠폰','123456'),/at most 5/,''],[fill('수량','셋'),/did not accept the value\.$/,''],...['2','Backspace','ArrowUp'].map(key=>[press(key,'날짜'),/whole value/,'2026-01-01']),[type('넘기는 글','가\n나'),/single-line/i,'가'],
    ]) {
      assert.match((await run(tab,[step],{timeout_ms:100})).failed[0].error,reason);
      if(kept!==undefined) assert.equal(await value(step.name),kept,JSON.stringify(step));
    }
    assert.equal(await said(),'','글 대신 Enter 가 나갔다');
    for(const [steps,name,wanted] of [
      [[fill('색','#FF0000')],'색','#ff0000'],[[select('섞인 목록','하나')],'섞인 목록','b'],[[select('섞인 목록','c')],'섞인 목록','c'],[[select('섞인 목록','더')],'섞인 목록','하나'],
      [[press('ArrowDown','단계 목록')],'단계 목록','셋'],[[press('ArrowDown'),press('ArrowUp'),press('ArrowUp')],'단계 목록','하나'],[[press('ArrowLeft'),press('End')],'단계 목록','하나'],
      [[press('Control+Enter','쪽지')],'쪽지','한 줄'],[[press('Alt+s')],'쪽지','한 줄'],[[press('Control+b'),press('x')],'쪽지','한 줄x'],[[press('Meta+a'),press('y')],'쪽지','y'],
    ]) {
      const result=await run(tab,steps);
      passes(result);
      assert.deepEqual([JSON.stringify(steps),await value(name),result.notes],[JSON.stringify(steps),wanted,undefined]);
    }
    await chrome.evaluate(page,"document.activeElement.blur();log.value=''");
    passes(await run(tab,[select('단계 목록','넷')]));
    assert.equal(await said(),'넷 저장');
    await chrome.evaluate(page,"log.value=''");
    passes(await run(tab,[{do:'press',css:'#words',key:'Enter'}]));
    assert.equal(await said(),'아래 눌림 위');
    for(const step of [type('대문자 글','ab'),fill('금액','1000')]) assert.match((await run(tab,[step])).notes?.[0],/^Step 1: the page changed the value/,JSON.stringify(step));
  },

  async '페이지가 채운 값을 고치거나 지우면 결과에 적는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'switches');
    const picked=await run(tab,[{do:'select',name:'되돌리는 목록',value:'다음'},{do:'select',name:'되돌리는 목록',value:'처음'}]);
    passes(picked);
    assert.match(picked.notes.join(),/^Step 1: the page changed the value[^,]*, to format or refuse it. Check it with expect\.$/);
    const result=await run(tab,[{do:'fill',name:'숫자만',value:'12a'},{do:'expect',name:'숫자만',value:'12'},{do:'fill',name:'숫자만',value:'34'}]);
    passes(result);
    assert.match((await run(tab,[{do:'press',name:'커서를 넘기는 칸',key:'x'}])).failed[0].error,/moved the cursor/);
    const passed=await run(tab,[{do:'expect',name:'다른 칸',value:''},{do:'fill',name:'다른 칸',value:'있던 글'},{do:'fill',name:'커서를 넘기는 칸',value:'처음'},{do:'type',name:'커서를 넘기는 칸',value:'새 글'}]);
    passes(passed);
    assert.match(passed.notes[0],/^Step 4: the page changed the value/);
    assert.match(await chrome.evaluate(page,'other.value'),/있던 글/);
    assert.deepEqual(result.notes,['Step 1: the page changed the value after it was filled in, to format or refuse it. Check it with expect.']);
  },

  async '웹 컴포넌트도 겉에 쓴 이름과 글로 누르고 채운다'({chrome,approve,run,log}) {
    const {tab,page}=await approve(plain+'components');
    assert.deepEqual((await chrome.tool('inspect',{tab})).items.map(one=>one.name),['둘 든 칸','끼운 단추','저장','닫기','결제하기','선택한 상품 세 개를 지금 이 카드로 한꺼번에 결제하기 (취소는 고객센터에서만 됩니다)','이메일','메모','새 소식 받기','앞','뒤','넓은 단추']);
    for(const [said,...steps] of [
      ['빈 곳 눌림',{do:'click',name:'둘 든 칸'}],['wide 눌림',{do:'click',css:'#wide'}],['끼운 단추 눌림',{do:'click',css:'#wrap'}],
      ['폼 제출',{do:'click',name:'저장'}],['폼 제출',{do:'click',text:'저장'}],['close 눌림',{do:'click',css:'#close'}],['close 눌림',{do:'click',text:'닫기'}],['close 눌림',{do:'press',text:'닫기',key:'Enter'}],['pay 눌림',{do:'press',css:'#pay',key:'Enter'}],
      ['상자 true',{do:'check',text:'새 소식 받기'},{do:'expect',name:'새 소식 받기',state:'checked'}],['상자 false',{do:'uncheck',name:'새 소식 받기'}],
      ['준비됨',{do:'fill',name:'이메일',value:'a'},{do:'type',text:'메모',value:'b'},{do:'expect',css:'x-field[data-value=a]'},{do:'expect',css:'#memo[data-value=b]'}],
    ]) {
      await chrome.evaluate(page,"log.textContent='준비됨'");
      passes(await run(tab,steps,{timeout_ms:500}));
      assert.equal(await log(page),said,JSON.stringify(steps[0]));
    }
    passes(await run(tab,[{do:'scroll',delta:200},{do:'scroll',text:'선반의 처음',delta:100}]));
    assert.equal(await chrome.evaluate(page,'shelf.shadowRoot.firstChild.scrollTop'),300);
  },

  async '선택자는 틀과 그림자 안에서도 찾는다'({approve,run}) {
    const {tab}=await approve();
    passes(await run(tab,[{do:'click',css:'#inside'},{do:'expect',text:'틀 안 눌림'},{do:'click',css:'#shade'},{do:'expect',text:'그림자 버튼 눌림'}]));
  },

  async '화면을 움직이는 키는 화면을 움직이고, 다른 키는 두고, 가리킨 곳은 보이게 한다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'tall'), y=()=>chrome.evaluate(page,'scrollY'), {height,end}=await chrome.evaluate(page,'({height:innerHeight-40,end:document.documentElement.scrollHeight-innerHeight})');
    for(const [key,wanted] of [['x',0],['PageDown',height],['PageUp',0],['Space',height],['Shift+Space',0],['ArrowDown',40],['ArrowUp',0],['End',end],['Home',0]]) {
      passes(await run(tab,[{do:'press',key}]));
      assert.ok(Math.abs(await y()-wanted)<=2,`${key}: ${await y()}, ${wanted}`);
    }
    passes(await run(tab,[{do:'scroll',text:'틀의 끝'}]));
    assert.ok(await chrome.evaluate(page,"(({top,bottom})=>top>0 && bottom<innerHeight)(document.querySelector('button').getBoundingClientRect())"));
    passes(await run(tab,[{do:'press',key:'Tab'},{do:'press',key:'Tab'}]));
  },

  async '요소가 수천 개인 화면에서도 맨 뒤의 버튼을 찾고 글을 읽는다'({chrome,approve,run}) {
    const {tab}=await approve(plain+'many');
    const result=await run(tab,[{do:'click',name:'열기 2999'},{do:'expect',text:'열림 2999'},{do:'check',name:'행 2998'}]);
    passes(result);
    const begun=Date.now();
    assert.equal((await chrome.tool('read',{tab,find:'주문 2999'})).text.split(' ')[0],'주문');
    assert.equal((await run(tab,[{do:'click',name:'없는 행'}],{timeout_ms:0})).failed[0].error.split('Similar: ')[1].split(', ').length,5);
    assert.deepEqual([(await chrome.tool('inspect',{tab,whole_page:true})).truncated],[true]);
    assert.ok(Date.now()-begun<5000 && Math.max(...result.ms)<3000,`읽기 ${Date.now()-begun}ms, 단계 ${result.ms}`);
    console.log('   단계마다',result.ms,'ms, 읽기',Date.now()-begun,'ms');
  },

  async '고를 수 없다고 할 때도 선택지의 개인정보는 가린다'({chrome,approve,run}) {
    const {tab,page}=await approve();
    await chrome.evaluate(page,"area.add(new Option('김 010-1234-5678'));area.add(Object.assign(new Option('kim@example.com 담당'),{disabled:true}))");
    const why=async value=>(await run(tab,[{do:'select',name:'지역',value}],{timeout_ms:100})).failed[0].error;
    assert.match(await why('없는 곳'),/Options: .*김 \[hidden\], \[hidden\] 담당/);
    assert.equal(await why('담당'),'"[hidden] 담당" is disabled.');
    assert.match(await why('010-1'),/^No single option matches/);
    assert.equal((await run(tab,[{do:'select',name:'지역',value:'김 010-1234-5678'}])).ok,true);
  },

  async '화면 끝에 걸친 버튼도 끌어와서 누른다'({chrome,approve,log}) {
    const {tab,page}=await approve();
    await chrome.evaluate(page,"(()=>{const one=document.getElementById('pay');scrollTo(0,0);one.style.marginTop='2000px';one.style.display='block';scrollTo(0,one.getBoundingClientRect().top-innerHeight+3);})()");
    const {snapshot,items}=await chrome.tool('inspect',{tab,find:'결제하기'});
    assert.equal(items[0].offscreen,undefined);
    assert.deepEqual(await chrome.tool('click',{tab,snapshot,index:0}),{dispatched:true});
    assert.equal(await log(page),'결제됨');
  },

  async '안쪽 칸을 스크롤한다'({chrome,approve,run}) {
    const {tab,page}=await approve();
    passes(await run(tab,[{do:'scroll',css:'#pane',delta:200}]));
    assert.equal(await chrome.evaluate(page,'pane.scrollTop'),200);
    await chrome.evaluate(page,'pane.tabIndex=0;pane.focus()');
    passes(await run(tab,[{do:'scroll',delta:100}]));
    assert.deepEqual(await chrome.evaluate(page,'[scrollY,pane.scrollTop]'),[100,200]);
    passes(await run(tab,[{do:'click',css:'#pane'}]));
    assert.equal(await chrome.evaluate(page,'scrollY'),100,'보이는 곳을 누르는데 화면이 움직였다');
    const {notes}=await run(tab,[{do:'scroll',css:'#pane',delta:2000},{do:'scroll',css:'#pane',delta:200},{do:'scroll',css:'#pane',delta:-100}]);
    assert.deepEqual(notes,['Step 2: nothing scrolled. This may be the end.']);
  },

  async '뒤에 있는 탭에서도 스크롤하면 다음 줄을 불러온다'({chrome,approve,run}) {
    const {tab}=await approve(plain+'feed');
    await chrome.open('about:blank#front');
    passes(await run(tab,[{do:'scroll',css:'#feed',delta:1000},{do:'expect',text:'줄 15'},{do:'scroll',text:'줄 20'},{do:'expect',text:'줄 25'},{do:'scroll',delta:500},{do:'expect',text:'화면 스크롤 true'}]));
  },

  async '틀만 있는 화면에서는 틀 안을 스크롤한다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'framed');
    const top=()=>chrome.evaluate(page,'inner.contentDocument.scrollingElement.scrollTop');
    passes(await run(tab,[{do:'scroll',delta:200}]));
    assert.equal(await top(),200);
    passes(await run(tab,[{do:'scroll',text:'틀의 처음',delta:100}]));
    assert.equal(await top(),300);
    // Old consoles divide the whole window among frames.
    const old=await approve(plain+'frameset');
    passes(await run(old.tab,[{do:'expect',text:'틀의 처음'},{do:'click',name:'다음 버튼'},{do:'scroll',text:'틀의 처음',delta:100},{do:'press',name:'다음 버튼',key:'Tab'},{do:'expect',css:'button',count:3}]));
    assert.deepEqual(await chrome.evaluate(old.page,'[frames[0].document.title,frames[0].document.activeElement.textContent,frames[1].scrollY]'),['눌림','창 닫기',100]);
    assert.deepEqual((await chrome.tool('inspect',{tab:old.tab})).items.map(one=>one.name),['다음 화면입니다','다음 버튼','창 닫기']);
  },

  async '실패하면 까닭과 비슷한 이름을 알려 주고 멈춘다'({approve,run}) {
    const {tab}=await approve();
    const missing=await run(tab,[{do:'click',name:'다음 단계'},{do:'click',name:'결제하기'}],{timeout_ms:300});
    assert.deepEqual([missing.ok,missing.done],[false,0]);
    assert.match(missing.failed[0].error,/Nothing matches "다음 단계".*다음 화면/);
    for(const [step,reason] of [
      [{do:'click',css:'button'},/matches\. Set nth or kind: 1 button/],
      [{do:'click',name:'저장'},/"저장" is disabled/],
      [{do:'select',name:'지역',value:'제주'},/"제주" is disabled/],
      [{do:'fill',name:'날짜',value:'내일'},/YYYY-MM-DD/],
      [{do:'expect',css:'#orders tr',count:3},/Found 2, expected 3/],
    ]) assert.match((await run(tab,[step],{timeout_ms:200})).failed[0].error,reason);
  },

  async '화면 글을 읽되 이메일, 전화번호, 입력값은 뺀다'({chrome,approve,run}) {
    const {tab}=await approve();
    passes(await run(tab,[{do:'fill',name:'본문',value:'쓰던 초안'},{do:'fill',name:'상품명',value:'쓰던 초안'}]));
    const {text}=await chrome.tool('read',{tab});
    assert.match(text,/주문 1 \| 완료\n주문 2 \| 대기/);
    assert.match(text,/그림자 글/);
    assert.match(text,/담당자 \[hidden\] \[hidden\]/);
    assert.doesNotMatch(text,/kim@|1234|초안/);
    assert.equal((await chrome.tool('read',{tab,find:'주문 2'})).text,'주문 2 | 대기');
    const short=await chrome.tool('read',{tab,limit:100});
    assert.deepEqual([short.text.length,short.next],[100,100]);
  },
};

const moving={
  async '확인 창에는 아니요로 답하고 물어본 글을 알려 주며, 끝나면 페이지에 돌려준다'({chrome,approve,run}) {
    const {tab,page}=await approve();
    const result=await run(tab,[{do:'click',name:'행 삭제'},{do:'expect',text:'취소됨'}]);
    passes(result);
    assert.deepEqual(result.dialogs,['confirm: [hidden] 고객의 행을 삭제할까요?']);
    assert.match(result.notes[0],/the answer was no/);
    const agreed=await run(tab,[{do:'click',name:'행 삭제'},{do:'expect',text:'삭제됨'}],{dialogs:'accept'});
    passes(agreed);
    assert.equal(agreed.notes,undefined);
    const printed=await run(tab,[{do:'click',name:'영수증 인쇄'},{do:'expect',text:'인쇄 끝'}]);
    passes(printed);
    assert.deepEqual([printed.dialogs,printed.notes],[['print'],undefined]);
    assert.match(await chrome.evaluate(page,'confirm.toString()+print.toString()'),/native code.*native code/s);
    assert.equal(await chrome.evaluate(page,'typeof junsWatch'),'undefined');
  },

  async '앞 실행이 도중에 끝나도 확인 창은 다음 실행이 고른 대로 답한다'({approve,run,begin,press}) {
    const {tab}=await approve();
    const {going}=await begin(tab,[{do:'click',name:'행 삭제'},{do:'expect',text:'삭제됨'},{do:'expect',text:'없는 글'}],{dialogs:'accept'});
    await sleep(700);
    await press('pause');
    assert.match((await going).failed[0].error,/paused/);
    await press('pause');
    passes(await run(tab,[{do:'click',name:'행 삭제'},{do:'expect',text:'취소됨'}]));
  },

  async '실행하는 동안 페이지가 스스로 바꾼 확인 창은 그대로 둔다'({chrome,approve,run,begin}) {
    const {tab,page}=await approve();
    const {going}=await begin(tab,[{do:'hover',name:'행 삭제'},{do:'wait',ms:500}],{watch_errors:true});
    await sleep(300);
    await chrome.evaluate(page,"window.confirm=()=>'페이지의 것';console.error=()=>'페이지의 것'");
    passes(await going);
    assert.deepEqual(await chrome.evaluate(page,'[confirm(),console.error()]'),['페이지의 것','페이지의 것']);
  },

  async '계속 허용한 사이트에서는 새 화면이 뜨자마자 띄우는 알림에도 답하고, 사람이 연 탭은 그대로 둔다'({chrome,approve,run,begin,dialogsOf}) {
    await approve();
    const {tab}=await chrome.tool('new_tab',{url:allowed}), mine=await chrome.open(allowed);
    const shown=await dialogsOf(mine);
    const {going}=await begin(tab,[{do:'goto',url:allowed+'saved'},{do:'expect',text:'다음 화면입니다'},{do:'wait',ms:600}]);
    await sleep(200);
    await chrome.evaluate(mine,"location.href='/saved'");
    const result=await going;
    passes(result);
    assert.deepEqual(result.dialogs,['alert: 저장되었습니다']);
    await until(()=>shown.length,'own dialog');
    assert.deepEqual(shown,['저장되었습니다']);
  },

  async '한참 뒤에 옮겨 간 화면의 알림에도 답한다'({chrome,approve,run,dialogsOf}) {
    const {tab,page}=await approve();
    const shown=await dialogsOf(page);
    await chrome.evaluate(page,"document.querySelector('a').onclick=e=>{e.preventDefault();setTimeout(()=>{location.href='/later';},500);}");
    const result=await run(tab,[{do:'click',name:'다음 화면'},{do:'expect',text:'알림 뒤의 글'}]);
    passes(result);
    assert.deepEqual([result.dialogs,shown],[['alert: 늦은 알림'],[]]);
  },

  async '첫 단계가 기다리기여도 그동안 뜬 창에 답한다'({chrome,approve,run,begin,dialogsOf}) {
    const {tab,page}=await approve();
    const shown=await dialogsOf(page);
    const {going}=await begin(tab,[{do:'wait',ms:900},{do:'expect',name:'결제하기'}]);
    await sleep(300);
    await chrome.evaluate(page,"void setTimeout(()=>alert('기다리는 동안'),100)");
    const result=await going;
    passes(result);
    assert.deepEqual([result.dialogs,shown],[['alert: 기다리는 동안'],[]]);
  },

  async '일시정지하거나 해제하면 확인 창을 바로 사람에게 돌려준다'({chrome,panel,tabs,approve,run,press}) {
    const {tab,page}=await approve();
    // During a request, and while the run only waits.
    const own=()=>chrome.evaluate(page,"/native code/.test(confirm.toString()) && !sessionStorage.length");
    const button=label=>chrome.evaluate(panel,`document.querySelector('button[aria-label$="${label}"]').click()`);
    for(const later of [0,400]) for(const stop of ['pause','remove']) {
      const going=run(tab,[{do:'hover',name:'결제하기'},{do:'wait',ms:1200},{do:'read'}],{dialogs:'accept'});
      await until(async()=>!await own(),'answers');
      await sleep(later);
      await (stop==='pause' ? press('pause') : button('#'+tab));
      await until(own,'dialogs of the page',500);
      assert.equal((await going).ok,false);
      await (stop==='pause' ? press('pause') : chrome.clickIcon(page));
      await until(async()=>(await tabs()).length,'approval');
    }
  },

  async '주소가 바뀌어 승인이 끝나도 확인 창을 바로 사람에게 돌려준다'({chrome,approveShop,run}) {
    const {tab,page}=await approveShop();
    const own=()=>chrome.evaluate(page,"/native code/.test(confirm.toString()) && typeof junsWatch==='undefined'");
    const {left,ok}=await run(tab,[{do:'click',name:'주소만 바꾸기'}],{dialogs:'accept'});
    assert.ok(ok && /moved to another address/.test(left),left);
    await until(own,'dialogs of the page',500);
    // During a request, and while the run only waits.
    for(const later of [0,400]) {
      await chrome.clickIcon(page);
      const going=run(tab,[{do:'hover',name:'결제하기'},{do:'wait',ms:1200},{do:'read'}],{dialogs:'accept'});
      await until(async()=>!await own(),'answers');
      await sleep(later);
      await chrome.evaluate(page,`history.pushState(0,'','/more${later}')`);
      await until(own,'dialogs of the page',500);
      assert.match((await going).failed[0].error,/not approved|ended its approval/);
    }
  },

  async '서버가 꺼져 있으면 이동했다고 하지 않는다'({chrome,approve,run}) {
    await approve();
    const {tab}=await chrome.tool('new_tab',{url:allowed}), gone=await serve({});
    gone.stop();
    for(const step of [{do:'goto',url:`http://127.0.0.1:${gone.port}/`},{do:'reload'}]) assert.equal((await run(tab,[step])).failed[0].error,'The page failed to load.');
    passes(await run(tab,[{do:'goto',url:allowed+'next'},{do:'expect',text:'다음 화면입니다'}]));
    await chrome.tool('close',{tabs:[tab]});
  },

  async '사이트 허용을 취소해도 확인 창을 바로 사람에게 돌려준다'({chrome,panel,approve,run}) {
    await approve();
    const {tab}=await chrome.tool('new_tab',{url:allowed});
    const page=(await chrome.targets('page')).filter(one=>one.url===allowed).at(-1).targetId;
    // The new page may not be there yet.
    const own=()=>chrome.evaluate(page,"/native code/.test(confirm.toString()) && !sessionStorage.length").catch(()=>true);
    const going=run(tab,[{do:'hover',name:'결제하기'},{do:'wait',ms:900}],{dialogs:'accept'});
    await until(async()=>!await own(),'answers');
    await chrome.evaluate(panel,"document.querySelector('button[aria-label$=\"http://127.0.0.1\"]').click()");
    await until(own,'dialogs of the page',500);
    assert.match((await going).failed[0].error,/ended the approval of this tab during the run/);
    await chrome.tool('close',{tabs:[tab]});
  },

  async '실행이 다음 화면에서 끝난 뒤 앞 화면으로 돌아가도 확인 창은 사람의 것이다'({chrome,approve,run}) {
    const {tab,page}=await approve();
    await chrome.evaluate(page,"addEventListener('pageshow',event=>{document.title='되살아남 '+event.persisted})");
    passes(await run(tab,[{do:'click',name:'다음 화면'},{do:'expect',text:'다음 화면입니다'}],{dialogs:'accept'}));
    await chrome.evaluate(page,'void history.back()');
    await until(()=>chrome.evaluate(page,"document.title==='되살아남 true'"),'page from the cache');
    assert.deepEqual(await chrome.evaluate(page,"[/native code/.test(confirm.toString()),typeof junsWatch,sessionStorage.length]"),[true,'undefined',0]);
  },

  async '실행 중에 페이지가 연 창의 확인 창에는 예라고 답하지 않고, 곧 사람에게 돌려준다'({chrome,approve,run,dialogsOf}) {
    await approve();
    const {tab}=await chrome.tool('new_tab',{url:allowed});
    const {opened:[{tab:child}]}=await run(tab,[{do:'click',name:'스크립트로 새 창'},{do:'wait',ms:1200}],{dialogs:'accept'});
    const page=(await chrome.targets('page')).filter(one=>one.url===allowed+'next').at(-1).targetId;
    const shown=await dialogsOf(page);
    await chrome.evaluate(page,"confirm('사람의 창')");
    assert.deepEqual(shown,['사람의 창']);
    await chrome.tool('close',{tabs:[child]});
  },

  async '페이지 오류를 모아 알려 준다'({approve,run}) {
    const {tab}=await approve();
    const result=await run(tab,[{do:'click',name:'오류 내기'},{do:'wait',ms:100}],{watch_errors:true});
    passes(result);
    assert.deepEqual(result.errors.map(one=>one.replace(/ at \/:\d+:\d+$/,' 자리')).sort(),['Uncaught Error: 터진 오류 자리','기록된 오류']);
  },

  async '기본값에서는 개발 화면만 이동해도 이어지고, 인터넷 사이트는 승인이 끝난다'({approve,approveShop,run,tabs}) {
    const dev=await approve();
    passes(await run(dev.tab,[{do:'click',name:'다음 화면'},{do:'click',name:'다음 버튼'},{do:'reload'},{do:'back'},{do:'expect',name:'다음 화면'}]));
    const {tab}=await approveShop();
    assert.match((await run(tab,[{do:'reload'}])).failed[0].error,/Keep approval within the site/);
    const result=await run(tab,[{do:'click',name:'다음 화면'},{do:'click',name:'다음 버튼'}]);
    assert.equal(result.ok,false,JSON.stringify(result));
    assert.match(result.failed[0].error,/Keep approval within the site/);
    assert.equal((await tabs()).some(one=>one.tab===tab),false);
  },

  async '승인 유지를 켜면 인터넷 사이트도 이어지고, 이동 단계가 모두 된다'({chrome,approve,approveShop,run,tabs,option}) {
    await option('keepSite',true);
    const shop=await approveShop();
    passes(await run(shop.tab,[{do:'click',name:'다음 화면'},{do:'click',name:'다음 버튼'},{do:'reload'},{do:'goto',url:'https://shop.example/'},{do:'expect',name:'다음 화면'}]));
    const {tab,page}=await approve();
    const moved=await run(tab,[
      {do:'click',name:'주소만 바꾸기'},{do:'expect',url:'/routed'},{do:'expect',text:'주소 바뀜'},{do:'back'},{do:'forward'},{do:'expect',url:'/routed'},
      {do:'goto',url:plain},{do:'click',name:'다음 화면'},{do:'expect',text:'다음 화면입니다'},{do:'click',name:'다음 버튼'},
      {do:'back'},{do:'expect',name:'다음 화면'},{do:'reload'},{do:'goto',url:plain+'next'},{do:'expect',url:'/next'},
    ]);
    passes(moved);
    assert.ok(Math.max(...moved.ms)<3000,moved.ms.join());
    await run(tab,[{do:'goto',url:plain}]);
    passes(await run(tab,[{do:'type',name:'주소에 남는 검색',value:'운동화 끈'},{do:'expect',url:'?q=운동화'}],{typing_ms:30}));
    assert.equal(await chrome.evaluate(page,'linked.value'),'운동화 끈');
    passes(await run(tab,[{do:'goto',url:plain+'next'}]));
    const refused=async(step,reason)=>assert.match((await run(tab,[step])).failed[0].error,reason);
    await refused({do:'forward'},/no page in that direction/);
    await refused({do:'goto',url:'http://192.0.2.1/'},/HTTPS/);
    await refused({do:'goto',url:'https://elsewhere.example/'},/another site/);
    passes(await run(tab,[{do:'back'}]));
    await chrome.evaluate(page,`document.querySelector('a[href^=https]').href='${elsewhere}'`);
    const left=await run(tab,[{do:'click',name:'바깥 사이트'}]);
    passes(left);
    assert.match(left.left,/not approved/);
    assert.equal((await tabs()).some(one=>one.tab===tab),false,'다른 사이트로 나갔는데 승인이 남았다');
  },

  async '뒤에 있는 탭에서 누른 링크, 폼, 스크립트의 새 창을 알아보고 이어서 쓴다'({chrome,run,tabs,approve}) {
    await approve();
    await chrome.open('about:blank#front');
    const {tab}=await chrome.tool('new_tab',{url:allowed});
    for(const name of ['새 창으로 열기','출처 없는 새 창','폼으로 새 창','스크립트로 새 창']) {
      const result=await run(tab,[{do:'click',name}]);
      assert.equal(result.opened?.length,1,name+' '+JSON.stringify(result));
      const [{tab:child,approved}]=result.opened;
      assert.equal(approved,true);
      passes(await run(child,[{do:'click',name:'다음 버튼'}]));
      if(name==='새 창으로 열기') assert.deepEqual((await chrome.tool('close',{tabs:[child]})).closed,[child]);
      else assert.equal((await run(child,[{do:'click',name:'창 닫기'}])).left,'The tab was closed.');
    }
    const pressing=run(tab,[{do:'click',name:'움직이는 버튼'},{do:'wait',ms:500}]);
    const mine=await chrome.worker(`chrome.tabs.create({url:'${allowed}next'}).then(tab=>tab.id)`);
    assert.ok(!(await pressing).opened?.some(one=>one.approved));
    assert.equal((await tabs()).some(one=>one.tab===mine),false,'사람이 연 탭이 승인되었다');
  },

  async '허용한 사이트가 로그인 서버를 거쳐 돌아와도 이어서 쓴다'({chrome,run,tabs}) {
    const {tab}=await chrome.tool('new_tab',{url:allowed+'sso'});
    await until(async()=>(await tabs()).find(one=>one.tab===tab)?.path==='/next','return from login');
    passes(await run(tab,[{do:'click',name:'다음 버튼'}]));
  },

  async '승인하지 않은 새 탭과 사람이 연 탭은 건드리지 않고, 새 창이 열렸다고만 알린다'({chrome,approve,run}) {
    const {tab}=await approve();
    assert.match((await chrome.tool('close',{tabs:[tab]})).error,/opened by JUNS/);
    const {approved,tab:other}=await chrome.tool('new_tab',{url:plain,tab});
    assert.equal(approved,false);
    assert.ok((await chrome.tool('inspect',{tab:other})).error);
    const {opened}=await run(tab,[{do:'click',name:'새 창으로 열기'},{do:'expect',name:'새 창으로 열기'}]);
    assert.deepEqual(opened.map(one=>one.approved),[false]);
  },
};

const managing={
  // A run waits for a page that is about to go, however late a busy Chrome begins with it.
  async '누른 뒤에 탭이 다른 화면으로 떠나는 것과 머무는 것을 가려 안다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'leaving');
    passes(await run(tab,[{do:'hover',name:'보통 단추'}]));
    const evaluate=await isolated(chrome,page), tried=list=>evaluate(`(async()=>{
      const seen=[];
      for(const el of document.querySelectorAll('#${list} :is(a,button)')) seen.push([el.textContent,(await pagePointer.press(pageReach.touched(el),'click',()=>false)).leaves===true]),await new Promise(resolve=>setTimeout(resolve,50));
      return seen;
    })()`);
    assert.deepEqual((await tried('leaves')).filter(([,leaves])=>!leaves),[]);
    assert.deepEqual((await tried('stays')).filter(([,leaves])=>leaves),[]);
    assert.equal(await chrome.evaluate(page,"document.title+document.querySelectorAll('#leaves li,#stays li').length"),'떠나는 것과 머무는 것17');
  },

  async '그룹: 만들고, 더하고, 색과 접기를 바꾸고, 함께 실행하고, 뺀다'({chrome,approve,tabs}) {
    const outside=await approve();
    const made=[];
    for(let n=0;n<3;n++) made.push((await chrome.tool('new_tab',{url:allowed})).tab);
    const {group}=await chrome.tool('group',{tabs:made.slice(0,2),title:'시험',color:'green'});
    assert.ok(group>=0);
    assert.equal((await chrome.tool('group',{tabs:[made[2]],group,color:'purple'})).group,group);
    const groupOf=async tab=>(await tabs()).find(one=>one.tab===tab).group;
    assert.deepEqual(await groupOf(made[2]),{id:group,title:'시험',color:'purple',collapsed:false});
    const added=await chrome.tool('new_tab',{url:allowed+'next',tab:made[0],group});
    assert.equal((await groupOf(added.tab)).id,group);
    await chrome.tool('group',{tabs:[added.tab],remove:true});
    assert.equal(await groupOf(added.tab),undefined);
    const begun=Date.now();
    const together=await chrome.tool('run',{group,dialogs:'accept',steps:[{do:'type',name:'검색',value:'운동'},{do:'click',text:'운동복'},{do:'expect',text:'고름 운동복'},
      {do:'click',name:'행 삭제'},{do:'expect',text:'삭제됨'},{do:'wait',ms:500}]});
    assert.equal(together.ok,true,JSON.stringify(together));
    assert.deepEqual(Object.keys(together.tabs).map(Number).sort(),[...made].sort());
    assert.ok(Date.now()-begun<4000,`동시에 돌지 않음: ${Date.now()-begun}ms`);
    await chrome.tool('group',{tabs:made,group,collapsed:true});
    assert.equal((await groupOf(made[0])).collapsed,true);
    const stranger=await chrome.worker(`chrome.tabs.create({url:'about:blank',active:false}).then(tab=>chrome.tabs.group({tabIds:[tab.id]}))`);
    assert.match((await chrome.tool('group',{tabs:[outside.tab],group:stranger})).error,/already holds an approved tab/);
    assert.deepEqual((await chrome.tool('close',{tabs:made})).closed,made);
  },

  async '패널의 대기 시간은 AI가 줄일 수 없고, 기다리는 동안 누를 곳을 보며 멈출 수 있다'({chrome,approve,run,begin,option,press,log}) {
    const {tab,page}=await approve();
    await option('pace',1000);
    const begun=Date.now();
    passes(await run(tab,[{do:'click',name:'결제하기'}],{delay_ms:0}));
    assert.ok(Date.now()-begun>=1000);
    const {going}=await begin(tab,[{do:'click',name:'움직이는 버튼'}]);
    await sleep(800);
    assert.match(await chrome.evaluate(page,"getComputedStyle(document.getElementById('mover')).outline"),/solid rgba?\(255, 202, 40/,'기다리는 동안 누를 곳이 노랗게 보이지 않는다');
    await press('pause');
    const stopped=await going;
    assert.equal(stopped.ok,false);
    assert.match(stopped.failed[0].error,/paused/);
    assert.equal(await log(page),'결제됨');
    await press('pause');
    const outline=()=>chrome.evaluate(page,"getComputedStyle(document.getElementById('pay')).outline");
    await until(async()=>!/solid/.test(await outline()),'no outline');
    const {snapshot}=await chrome.tool('inspect',{tab,find:'결제하기'});
    await sleep(700);
    const pressing=chrome.tool('click',{tab,snapshot,index:0});
    await sleep(500);
    assert.match(await outline(),/solid/,'기다리는 동안 누를 곳이 보이지 않는다');
    assert.equal((await pressing).dispatched,true);
    const blue=run(tab,[{do:'fill',name:'이메일',value:'b'}]);
    await sleep(600);
    assert.match(await chrome.evaluate(page,'getComputedStyle(email).outline'),/66, 133, 255/,'채울 곳이 파랗게 보이지 않는다');
    passes(await blue);
    await chrome.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]},await chrome.session(page));
    await until(async()=>!/solid/.test(await outline()),'no outline');
    const filling=run(tab,[{do:'fill',name:'이메일',value:'a'}]);
    await sleep(600);
    assert.doesNotMatch(await chrome.evaluate(page,'getComputedStyle(email).outline'),/66, 133, 255/);
    passes(await filling);
    const calm=run(tab,[{do:'click',name:'결제하기'}]);
    await sleep(600);
    assert.doesNotMatch(await outline(),/solid/,'움직임을 줄인 화면에서 테두리가 움직인다');
    passes(await calm);
    await option('pace',0);
  },

  async '인터넷 사이트에서는 되돌리기 어려운 버튼 앞에서 멈춘다'({chrome,approveShop,run,log,tabs}) {
    const {page,tab}=await approveShop();
    const refused=await run(tab,[{do:'click',name:'결제하기'}]);
    assert.match(refused.failed[0].error,/"결제하기" may be hard to undo/);
    assert.match(await chrome.evaluate(page,'getComputedStyle(pay).outline'),/255, 82, 82/,'멈춘 단추가 빨갛게 보이지 않는다');
    assert.match((await run(tab,[{do:'click',name:'카드 삭제'}])).failed[0].error,/"카드 삭제" may be hard to undo/);
    assert.equal(await log(page),'준비됨');
    passes(await run(tab,[{do:'click',name:'결제하기',confirmed:true},{do:'expect',text:'결제됨'}]));
    const {items}=await chrome.tool('inspect',{tab,whole_page:true});
    assert.equal(items.some(one=>one.name==='비밀번호'),false,'인터넷 사이트의 비밀번호 칸이 보인다');
    const press=async options=>{ const seen=await chrome.tool('inspect',{tab,find:'결제하기',whole_page:true}); return chrome.tool('click',{tab,snapshot:seen.snapshot,index:0,...options}); };
    assert.match((await press()).error,/"결제하기" may be hard to undo/);
    assert.equal((await press({confirmed:true})).dispatched,true);
    assert.match((await run(tab,[{do:'fill',css:'#secret',value:'x'}],{timeout_ms:100})).failed[0].error,/only on local development pages/);
    assert.match((await run(tab,[{do:'press',text:'비밀번호',key:'a'}])).failed[0].error,/only on local development pages/);
    await chrome.evaluate(page,'secret.focus()');
    for(const key of ['b','Shift+b','Space','Backspace','Shift+Backspace']) assert.match((await run(tab,[{do:'press',key}])).failed[0].error,/only on local development pages/,key);
    passes(await run(tab,[{do:'press',key:'Tab'}]));
    assert.equal(await chrome.evaluate(page,'secret.value'),'');
    // A picture names the button, a component its button inside, and a card can be chosen around its button.
    await chrome.evaluate(page,`void (()=>{
      document.body.insertAdjacentHTML('afterbegin','<form onsubmit="say(this.id);return false" id=shot><input id=coupon><input type=image alt="결제하기" width=60 height=20 src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></form><button id=photo onclick="say(this.id)"><img alt="결제하기" width=60 height=20 src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></button><div role=radio aria-checked=false tabindex=0 id=card>우리집 <button onclick="say(1)">삭제</button></div><div id=host role=button tabindex=0 aria-label="결제하기" onclick="say(2)" style="display:inline-block"></div><div onclick="say(3)" style="cursor:pointer"><svg id=cart width=20 height=20></svg> 구매하기</div><a href="" id=again onclick="say(4);return false">결제하기</a><input id=masked aria-label="잠금 숫자" onfocus="this.type=&quot;password&quot;">');
      host.attachShadow({mode:'open'}).innerHTML='<button><svg width=20 height=20></svg></button>';
      say('준비됨');
    })()`);
    for(const step of [{do:'press',css:'#coupon',key:'Enter'},{do:'click',css:'#photo img'},{do:'click',css:'#card button'},{do:'click',css:'#host'},{do:'click',css:'#cart'},{do:'click',css:'#again'},{do:'press',name:'메모',key:'Control+Shift+Enter'}]) assert.match((await run(tab,[step])).failed[0].error,/may be hard to undo|may send/,JSON.stringify(step));
    assert.equal(await log(page),'준비됨');
    assert.match((await run(tab,[{do:'fill',name:'잠금 숫자',value:'0000'}])).failed[0].error,/only on local development pages/);
    assert.equal(await chrome.evaluate(page,'masked.value'),'');
    // What a control is may change while the delay runs, or while a key goes down.
    await chrome.evaluate(page,`void document.body.insertAdjacentHTML('afterbegin','<button id=turns onclick="say(5)">다음</button><input id=turning><input id=passes onkeydown="secret.focus()"><input type=radio name=deal id=yes aria-label="동의" checked><input type=radio name=deal id=no aria-label="거절">')`);
    for(const [change,step,reason] of [["turns.textContent='결제하기'",{do:'click',css:'#turns'},/"결제하기" may be hard to undo/],["turning.type='password'",{do:'fill',css:'#turning',value:'0000'},/^Passwords and codes can be entered only/]]) {
      await chrome.evaluate(page,`void setTimeout(()=>{${change}},250)`);
      assert.match((await run(tab,[step],{delay_ms:600,timeout_ms:300})).failed[0].error,reason);
    }
    await run(tab,[{do:'type',css:'#passes',value:'7'}]);
    assert.deepEqual([await log(page),...await chrome.evaluate(page,'[turning.value,secret.value]')],['준비됨','','']);
    passes(await run(tab,[{do:'press',css:'#yes',key:'ArrowDown'},{do:'expect',css:'#no',state:'checked'}]));
    assert.match((await run(tab,[{do:'press',css:'#no',key:'ArrowUp'}])).failed[0].error,/"동의" may be hard to undo/);
    await chrome.evaluate(page,"void (location.href='/components')");
    await until(async()=>!(await tabs()).some(one=>one.tab===tab),'end of approval');
    await chrome.clickIcon(page);
    for(const step of [{name:'결제하기'},{text:'결제하기'},{css:'#pay'},{css:'#all'}]) assert.match((await run(tab,[{do:'click',...step}])).failed[0].error,/결제하기.*" may be hard to undo/);
    assert.equal(await log(page),'준비됨');
  },

  async '화면 캡처는 꺼져 있고, 켜면 앞에 있는 승인한 탭만 찍는다'({chrome,approve,option}) {
    const back=await approve(), {tab}=await approve();
    assert.match((await chrome.tool('capture',{tab})).error,/off/);
    await option('capture',true);
    const {image,error}=await chrome.tool('capture',{tab});
    assert.ok(image,error);
    const jpeg=Buffer.from(image,'base64');
    assert.equal(jpeg.subarray(0,2).toString('hex'),'ffd8');
    assert.ok(jpeg.length<600000,String(jpeg.length));
    assert.match((await chrome.tool('capture',{tab:back.tab})).error,/behind/);
    assert.ok((await chrome.tool('capture',{tab:back.tab,show:true})).image);
    await option('capture',false);
  },

  async '뒤에 있는 탭은 그림이 멈춘다고 알려 주고, 앞으로 꺼내 이어 간다'({approve,run}) {
    const {tab}=await approve();
    await approve();
    const steps=[{do:'click',name:'그리기'},{do:'expect',text:'그려짐'}];
    assert.match((await run(tab,steps,{timeout_ms:300})).failed[0].error,/"그려짐" is not shown\. .*Set show if/);
    passes(await run(tab,steps,{show:true,timeout_ms:300}));
    // Nothing fades there either, so a text without color still counts.
    const faded=await approve(plain+'libraries');
    await approve();
    passes(await run(faded.tab,[{do:'expect',text:'주문을 저장함'}]));
  },

  async '한 탭에서 두 실행이 섞이지 않는다'({approve,run}) {
    const {tab}=await approve();
    const first=run(tab,[{do:'fill',name:'이메일',value:'a@example.com'},{do:'wait',ms:500},{do:'expect',name:'이메일',value:'a@example.com'}]);
    await sleep(250);
    const second=await run(tab,[{do:'fill',name:'이메일',value:'b@example.com'}]);
    assert.match(second.failed[0].error,/^Tab busy/);
    assert.equal(second.notes,undefined);
    passes(await first);
    passes(await run(tab,[{do:'fill',name:'이메일',value:'b@example.com'}]));
  },

  async 'AI 앱에서 중단하면 기다리던 단추를 누르지 않고, 탭을 바로 다시 쓸 수 있다'({chrome,approve,run,begin,log}) {
    const {tab,page}=await approve();
    const {going}=await begin(tab,[{do:'click',name:'저장'}],{timeout_ms:20000},(tab,steps,options)=>chrome.call('run',{tab,steps,...options}));
    await sleep(500);
    chrome.cancel(going);
    await assert.rejects(going);
    await sleep(300);
    await chrome.evaluate(page,"for(const one of document.querySelectorAll('button')) one.disabled=false");
    const begun=Date.now();
    passes(await run(tab,[{do:'wait',ms:300},{do:'expect',text:'준비됨'},{do:'click',name:'결제하기'}]));
    assert.ok(Date.now()-begun<1500,`${Date.now()-begun}ms`);
    assert.equal(await log(page),'결제됨');
  },

  async '패널에서 고른 옵션은 저장되고 AI에게 보인다'({chrome,option}) {
    await option('typing',80);
    assert.deepEqual((await chrome.tool('tabs')).options,{pace:0,typing:80,keepSite:false,capture:false,sites:['http://127.0.0.1','http://second.localhost']});
    assert.equal(await chrome.worker("chrome.storage.local.get('settings').then(one=>one.settings.typing)"),80);
  },
};

const slow={
  async '늦게 오는 화면은 정한 시간까지 기다리고, 이동은 한 번만 보낸다'({chrome,approve,run}) {
    const seen=[];
    for(let n=0;n<4;n++) seen.push(await approve());
    const [goto,click,cold,short]=seen.map(({tab})=>tab);
    // Chrome loads one address for one tab after the other, so each tab gets its own.
    await chrome.evaluate(seen[1].page,"document.querySelector('a').href='/report?click'");
    const results=await Promise.all([
      run(goto,[{do:'goto',url:plain+'report?goto'},{do:'read'}],{timeout_ms:30000}),
      run(click,[{do:'click',name:'다음 화면'},{do:'wait',ms:11000},{do:'read'}],{timeout_ms:1000}),
      run(cold,[{do:'goto',url:plain+'cold'},{do:'expect',text:'주문 목록',timeout_ms:30000}]),
      run(short,[{do:'goto',url:plain+'report?short'}],{timeout_ms:2000}),
    ]);
    results.slice(0,3).forEach(passes);
    assert.deepEqual(results.slice(0,2).map(({read})=>read[0].text),['늦게 온 보고서','늦게 온 보고서']);
    assert.match(results[3].failed[0].error,/still loading/);
    assert.deepEqual(web.asked.filter(url=>url.startsWith('/report')).sort(),['/report?click','/report?goto','/report?short']);
    console.log('   단계마다',results.map(({ms})=>ms.join('+')).join(', '),'ms');
  },

  async '페이지가 바빠도 끝까지 넣고, 오래 걸리는 상자를 기다리고, 알림에는 정한 대로 답한다'({chrome,approve,run}) {
    const seen=[];
    for(let n=0;n<4;n++) seen.push(await approve(plain+'busy'));
    const [heavy,long,box,busy]=seen, text='가나다라마바사아자차'.repeat(12);
    const results=await Promise.all([
      run(heavy.tab,[{do:'type',name:'무거운 칸',value:'x'.repeat(580)},{do:'expect',name:'무거운 칸',value:'x'.repeat(580)}]),
      run(long.tab,[{do:'type',css:'input:placeholder-shown',value:text}],{typing_ms:100}),
      run(box.tab,[{do:'check',name:'아주 느린 상자'}],{timeout_ms:20000}),
      chrome.evaluate(busy.page,'void setTimeout(()=>{for(const end=Date.now()+3500;Date.now()<end;);})').then(()=>run(busy.tab,[{do:'click',name:'물어보기'},{do:'expect',text:'false'}])),
    ]);
    results.forEach(passes);
    assert.equal(await chrome.evaluate(long.page,"document.querySelector('[placeholder]').value+word.value"),text);
    assert.deepEqual(results[3].dialogs,['confirm: 지울까요?']);
    console.log('   단계마다',results.map(({ms})=>ms.join('+')).join(', '),'ms');
  },

  async '받는 중인 화면에서도 바로 돌아가고, 실행은 그 화면을 기다리지 않고 끝난다'({approve,run}) {
    const {tab}=await approve(plain+'busy');
    passes(await run(tab,[{do:'click',name:'흐르는 화면'},{do:'back'},{do:'expect',name:'물어보기'}]));
    const begun=Date.now();
    passes(await run(tab,[{do:'click',name:'흐르는 화면'}]));
    assert.ok(Date.now()-begun<2000,`${Date.now()-begun}ms`);
  },

  async '보안 연결이 아닌 http://*.test 개발 주소에서도 살펴보고 누른다'({chrome,approve,log}) {
    const {tab,page}=await approve(`http://shop.test:${web.port}/`);
    assert.equal(await chrome.evaluate(page,'isSecureContext'),false);
    const {snapshot}=await chrome.tool('inspect',{tab,find:'결제하기'});
    assert.deepEqual(await chrome.tool('click',{tab,snapshot,index:0}),{dispatched:true});
    assert.equal(await log(page),'결제됨');
  },
};

const keyboard={
  async '미끄러지는 화면에서도 Tab 으로 간 칸은 뒤에 있는 탭에서 바로 보인다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'panes?smooth');
    await chrome.open('about:blank#front');
    passes(await run(tab,[{do:'click',css:'#inside'},{do:'press',key:'Tab'},{do:'press',key:'Tab'}]));
    assert.deepEqual(await chrome.evaluate(page,"[document.activeElement.id,document.hidden,scrollY>0,(({top,bottom})=>top>=0 && bottom<=innerHeight)(far.getBoundingClientRect())]"),['far',true,true,true]);
  },

  async '단추, 수, 소리, 창, Tab 순서에서도 사람이 누른 것과 같다'(t) {
    const {chrome}=t;
    await repeat(t,({click,press,type,hand,keys,over,twin,at})=>[
      ['막은 Space',[{do:'press',css:'#hold',key:'Space'}],async()=>{ await chrome.evaluate(twin,'hold.focus()'); await hand.press('Space'); },'held.value+'+at],
      ['커서를 옮긴 Space',[{do:'press',css:'#slip',key:'Space'}],async()=>{ await chrome.evaluate(twin,'slip.focus()'); await hand.press('Space'); },'held.value+'+at],
      ['끝없는 수를 내린다',[click('free'),press('ArrowDown')],async()=>{ await hand.click('free'); await hand.press('ArrowDown'); },'free.value'],
      ['끝없는 수를 올린다',[press('ArrowUp'),press('ArrowUp')],async()=>{ await hand.press('ArrowUp'); await hand.press('ArrowUp'); },'free.value'],
      ['빈 수를 올린다',[click('blank'),press('ArrowUp')],async()=>{ await hand.click('blank'); await hand.press('ArrowUp'); },'blank.value'],
      ['다섯씩 올린다',[click('five'),press('ArrowUp'),press('ArrowLeft')],async()=>{ await hand.click('five'); await hand.press('ArrowUp'); await hand.press('ArrowLeft'); },'five.value'],
      ['못 고치는 수',[click('fixed'),press('ArrowUp')],async()=>{ await hand.click('fixed'); await hand.press('ArrowUp'); },'fixed.value'],
      ...[['plain','Home','PageUp'],['plain','End'],['plain','PageDown'],['high','Home'],['high','PageUp'],['high','Delete'],['high','End']].map(([id,...names])=>['소리 '+id+' '+names,[click(id),press('Home'),...names.map(press)],async()=>{ await hand.click(id); for(const name of ['Home',...names]) await hand.press(name); },id+'.value']),
      ['찾기 칸의 화살표',[type('search','new'),press('ArrowLeft'),press('x')],async()=>{ await over('search','new'); await hand.press('ArrowLeft'); await keys('x'); },'search.value'],
      ['앞 글자를 지운다',[type('title','new'),press('Home'),press('Delete')],async()=>{ await over('title','new'); await hand.press('Home'); await hand.press('Delete'); },'title.value'],
      ['Escape 는 나중에 연 창만 닫는다',[click('opens'),click('again'),press('Escape')],async()=>{ await hand.click('opens'); await hand.click('again'); await hand.press('Escape'); },"over.open+' '+under.open"],
      ['Escape 를 또 누르면 남은 창',[press('Escape')],()=>hand.press('Escape'),"over.open+' '+under.open"],
      ...['r1','ArrowDown','ArrowRight','ArrowDown','ArrowUp','ArrowLeft','Tab','Tab','Tab','Tab','Tab','Tab','Tab','Tab','Tab','Tab','Tab','Shift+Tab','Shift+Tab','Shift+Tab','Shift+Tab','Shift+Tab','Shift+Tab','Shift+Tab','Shift+Tab','Shift+Tab','Shift+Tab','Shift+Tab'].map((name,n)=>[n+' '+name,[n ? press(name) : click(name)],()=>n ? hand.press(name) : hand.click(name),"[...document.querySelectorAll('[type=radio]:checked')].map(one=>one.id).join()+' '+document.activeElement.id+' '+ranks.contentDocument.activeElement.id"]),
    ]);
  },
};

// In a tab behind others and in one in front.
async function onBoth(t,path,rowsOf) {
  for(const front of [false,true]) await repeat(t,rowsOf,{path,front});
}
const onKeys=(t,rowsOf)=>onBoth(t,'keys',rowsOf), times=(key,count)=>Array(count).fill(key);
const typing={
  async 'Enter 와 화살표는 찾기 칸, 목록, 수에서도 사람이 누른 것과 같은 일을 부른다'(t) {
    await onKeys(t,({same})=>[
      ...['find','alone'].map(id=>same('찾는 Enter '+id,['#'+id,'a','Enter','Enter'],"told('sent')")),
      same('못 고치는 찾기 칸',['#locked','Enter','Escape'],"told('sent')+locked.value"),
      ...['shop','floors','free'].map(id=>same('목록의 Enter '+id,['#'+id+' Enter'],"told('sent')")),
      same('고른 뒤의 Enter',['#floors ArrowDown','Enter'],"told('sent')"),
      same('수를 올린 뒤의 Enter',['#qty','ArrowUp','Enter'],"told('sent')"),
      same('소리를 올린 뒤의 Enter',['#wrap ArrowRight','Enter'],"told('sent')"),
    ]);
  },
  async '화살표와 Tab 은 보이지 않는 선택지를 건너뛴다'(t) {
    const see="[...choices.querySelectorAll(':checked')].map(one=>one.id).join()+' '+walked()";
    await onKeys(t,({same})=>[
      ...['#w1 ArrowDown','ArrowDown','ArrowDown','ArrowUp','ArrowUp'].map((deed,n)=>same(n+' '+deed,[deed],see)),
      same('묶음마다 한 번 서는 Tab',['#paid',...times('Shift+Tab',5),...times('Tab',5),...times('Shift+Tab',3)],see),
      same('커서를 넘기는 선택지',['#q1','ArrowDown'],see), same('고르지 않은 선택지의 Shift+Tab',['#w6 Shift+Tab'],see),
      ...['Tab','Shift+Tab'].map(key=>same('아무것도 고르지 않은 묶음 안의 '+key,['#y2 '+key],see)),
    ]);
  },
  async 'Tab 은 커서를 넘기거나 놓는 자리에서도 이어진다'(t) {
    await onKeys(t,({same})=>[
      same('겹 안을 도는 Tab',['#coupon',...times('Tab',5),...times('Shift+Tab',3)],'walked()'),
      same('탭 묶음과 놓는 고리',['#ahead',...times('Tab',3),'Shift+Tab'],'walked()'),
      same('칸으로 바뀌는 단추',['#last',...times('Tab',2),'Shift+Tab'],'walked()'),
    ]);
  },
  async '화면을 움직이는 키는 커서나 누른 곳을 담은 칸부터 바깥으로 움직인다'(t) {
    const see="walked()+' '+heard()", rows=(...lists)=>({same})=>lists.map(deeds=>same(deeds.join(' '),deeds,see));
    await onBoth(t,'panes?app',rows(['PageDown'],['#side','PageDown'],['#row3','PageDown','PageUp','End','Home','Space','Shift+Space','ArrowDown','ArrowUp'],['#row3','ArrowUp'],['#row3',...['PageDown','PageUp','End','ArrowDown'].map(key=>'Shift+'+key)],['#btn End','Home'],
      ['#word PageDown','PageUp','End'],['#long PageDown','PageDown','PageUp','PageUp'],['#inside PageDown','End','PageDown','Home','Home'],['#badge PageDown'],['#btn Tab','PageDown']));
    await onBoth(t,'panes?window',rows(['#open','PageDown','End','PageDown'],['#shut','PageDown'],['#row3','PageDown']));
    await onBoth(t,'panes?lent',rows(['#row3','PageDown']));
  },
  async '스크롤은 사람이 바퀴를 굴린 것과 같고, 페이지가 바퀴를 받으면 페이지에 맡긴다'(t) {
    const turn=(hand,what,step,id,see='at()')=>[what,[{do:'scroll',...step}],()=>hand.wheel(id,step.delta),see];
    await onBoth(t,'panes?app',({hand})=>[turn(hand,'안쪽 칸',{css:'#inner',delta:100},'inner'),turn(hand,'가운데의 칸',{delta:300},'pane'),turn(hand,'거꾸로',{delta:-200},'pane',"at()+' '+heard()")]);
    await onBoth(t,'panes?window',({hand,same})=>[same('창 열기',['#open'],'at()'),turn(hand,'잠근 화면 위의 창',{delta:700},'sheet'),turn(hand,'창의 글에서',{css:'#row230',delta:-200},'row230'),same('화면을 두고 창 열기',['#shut','#peek'],'at()'),turn(hand,'움직이는 화면 위의 창',{delta:300},'sheet')]);
    // Without a target the page moves, and not a list that happens to lie in the middle.
    await onBoth(t,'panes?lent',({hand})=>[turn(hand,'body 의 규칙을 따르는 화면',{delta:300},'btn'),turn(hand,'가운데에 놓인 목록',{delta:100},'row3'),turn(hand,'줄에서',{css:'#row3',delta:100},'row3')]);
    await onBoth(t,'panes?app slim',({hand})=>[turn(hand,'목록 위의 좁은 창',{delta:100},'slim')]);
    await onBoth(t,'panes?app side',({hand})=>[turn(hand,'가운데에 없는 목록',{delta:100},'btn',"at()+' '+wheels")]);
    await onBoth(t,'panes?wheel',({hand})=>[turn(hand,'한 화면씩',{delta:800},'screen1',"turned+' '+wheels"),turn(hand,'되돌아',{delta:-800},'second',"turned+' '+wheels"),turn(hand,'그린 목록',{css:'#drawn',delta:100},'drawn',"turned+' '+wheels+' '+drawnrows.offsetTop")]);
    for(const front of [false,true]) {
      const {tab,page}=await repeat(t,({hand})=>[['미끄러지는 화면',[{do:'scroll',delta:500},{do:'wait',ms:600}],async()=>{ await hand.wheel('row3',500); await sleep(600); },'Math.round(scrollY)']],{path:'panes?glide',front});
      // A window without a scroll bar keeps what is behind it still. That is no end of a list, and neither is a wheel that the page took.
      const {notes}=await t.run(tab,[{do:'goto',url:plain+'panes?app'},{do:'scroll',delta:200},{do:'goto',url:plain+'panes?wheel'},{do:'scroll',delta:200}]);
      assert.equal(notes,undefined);
      passes(await t.run(tab,[{do:'goto',url:plain+'panes?app'}]));
      await t.chrome.evaluate(page,"document.body.className='small'");
      assert.deepEqual((await t.run(tab,[{do:'scroll',delta:200}])).notes,['Step 1: nothing scrolled. An open window may hold the page still. Close it first.']);
      assert.equal(await t.chrome.evaluate(page,'at()'),'0,0,0,0,0 0');
    }
  },
  async 'Tab 으로 간 칸은 보이는 곳으로 온다'(t) {
    await onBoth(t,'panes?window',({same})=>[same('아래의 먼 칸',['#inside','Tab','Tab'],"at()+' '+heard()"),same('위의 먼 단추',['Shift+Tab','Shift+Tab'],"at()+' '+heard()"),same('보이는 칸',['Shift+Tab'],"at()+' '+heard()")]);
    await onBoth(t,'panes?app',({same})=>[same('안쪽 화면의 먼 칸',['#badge','Tab'],"at()+' '+heard()")]);
  },
  async '메뉴는 누른 곳과 이어진 것만 남고, Escape 는 나중에 연 것부터 닫는다'(t) {
    const see="[menu,low,shade.shadowRoot.getElementById('list')].map(one=>one.matches(':popover-open')).join()";
    await onKeys(t,({same})=>[
      same('명령으로 연 단추로 닫기',['#more','#more'],see), same('다른 단추로 닫기',['#more','#also'],see),
      same('아래 메뉴까지 열기',['#more','#export'],see), same('위 메뉴의 글',['#words'],see), same('다시 열고 바깥',['#export','#beside'],see),
      same('나중에 연 것부터',['#more','#export','Escape'],see), same('남은 것',['Escape'],see),
      same('스스로 닫는 알림',['#onward','#more','#beside','Escape'],see+"+toast.matches(':popover-open')"),
      same('컴포넌트에 끼운 단추',['#shade','#put'],see), same('컴포넌트의 바깥',['#beside'],see), same('컴포넌트의 Escape',['#shade','Escape'],see),
    ]);
  },
  async '창은 닫혀도 되는 만큼만 닫히고, 닫힌 것을 페이지가 한 번 듣는다'(t) {
    const see="[terms,help,ask].filter(one=>one.open).map(one=>one.id)+' '+told('ended')";
    const windows=({same})=>[
      same('키로만 여닫는 창',['#asks Enter','Enter'],see), same('Escape 로 못 닫는 창',['#must','Escape'],see), same('단추로 닫는 창',['#agree'],see), same('Escape 로 닫는 도움말',['#tip','Escape'],see),
      same('도움말의 글',['#tip','#advice'],see), same('도움말의 바깥',['#beside'],see), same('대답',['#asks','#yes'],see), same('두 번 대답',['#asks','#yes','#asks','Escape'],see),
      same('컴포넌트 속의 창',['#own','Enter'],see), same('닫은 것이 아닌 창',['#bare','#hinted','#beside'],see),
    ];
    for(const front of [false,true]) {
      const {tab,page}=await repeat(t,windows,{path:'keys',front});
      passes(await t.run(tab,[{do:'click',css:'#soon'},{do:'expect',css:'#ended',text:'답 늦게'}]));
      // Once the tab is shown Chrome tells it as well.
      await t.chrome.evaluate(page,"told('ended')");
      await t.chrome.person(page);
      await sleep(300);
      assert.deepEqual(await t.chrome.evaluate(page,"[document.hidden,told('ended')]"),[false,'']);
      passes(await t.run(tab,[{do:'click',css:'#asks'},{do:'click',css:'#yes'},{do:'expect',css:'#ended',text:'답 예'}]));
    }
  },
  async '커서가 없으면 Tab 은 마지막 자리에서 이어진다'(t) {
    const from=(what,...deeds)=>['Tab','Shift+Tab'].map(key=>({same})=>same(what+' '+key,[...deeds,key],"walked().split(' ').at(-1)"));
    const rows=[from('따라간 고리','#skip Enter'),from('누른 고리','#skip'),from('누른 글','#mid'),from('스크립트로 간 곳','#leads'),from('꺼진 단추','#spent'),from('키로 끈 단추','#spent Enter'),from('사라진 단추','#hides'),from('사라진 줄','#d2'),from('처음 줄','#d1'),from('마지막 줄','#d3'),from('비워진 자리','#empties'),from('맨 끝에 붙었다 사라진 알림','#tells','#hears')].flat();
    // What goes away with the component or the frame around it.
    const inside=[['이름표 g1','Tab'],['이름표 g4','Shift+Tab'],['이름표 g3','Tab'],['이름표 g5','Shift+Tab'],['틀 g7','Tab'],['틀 g9','Shift+Tab'],['틀 g0','Tab']];
    await onKeys(t,({hand,press,...tools})=>[...rows.map(row=>row({hand,press,...tools})),
      ...inside.map(([name,key])=>['사라진 '+name+' '+key,[{do:'click',name},press(key)],async()=>{ await hand.click(name.split(' ')[1]); await hand.press(key); },"walked().split(' ').at(-1)"])]);
    // An address with a place in it, and nobody has pressed anything yet.
    for(const [step,next] of [[{key:'Tab'},'second'],[{css:'#lead',key:'Tab'},'first']]) {
      const {tab,page}=await t.approve(plain+'keys#mid');
      passes(await t.run(tab,[{do:'press',...step}]));
      assert.equal(await t.chrome.evaluate(page,'cursor()'),next);
    }
  },
  async 'Tab 은 컴포넌트, 메뉴, 구르는 상자, 틀을 Chrome 의 차례로 지난다'(t) {
    await onKeys(t,({same})=>[
      // Before any key was pressed on that button.
      same('스크립트가 연 아래 메뉴',['#more','#calls',...times('Shift+Tab',4),'#beside'],'walked()'),
      same('앞으로',['#begin',...times('Tab',17)],'walked()'), same('뒤로',['#stop',...times('Shift+Tab',16)],'walked()'),
      same('메뉴는 연 단추 뒤에',['#more',...times('Tab',4),...times('Shift+Tab',4)],'walked()'), ...['#also','#more','#also Enter'].map(deed=>same(deed+' 로 연 메뉴',['#beside',deed,'Tab','Tab','Tab'],"walked().split(' ').slice(-3).join()")),
      same('안 서는 컴포넌트 안에서',['#lone','Tab'],'walked()'), same('순서 곁의 글에서',['#near','Tab','Tab'],'walked()'),
    ]);
  },
};

// What an output says since the last time.
const told=id=>`(()=>{const {value}=${id};${id}.value='';return value;})()`;
const writing={
  async '누른 뒤 페이지가 그린 대로 주소를 따라가고 폼을 보낸다'(t) {
    const {chrome}=t;
    await repeat(t,({click,press,hand,over,twin})=>{
      const pressed=(id,see)=>[id,[click(id)],()=>hand.click(id),told(see)];
      const entered=(id,see)=>['Enter '+id,[{do:'press',css:'#'+id,key:'Enter'}],async()=>{ await chrome.evaluate(twin,id+'.focus()'); await hand.press('Enter'); },told(see)];
      return [
        ...['look','both','barred','made','idle','listed','printed','drawn'].map(id=>pressed(id,'ran')),
        ...['look','both','barred','made','listed','printed','drawn','word'].map(id=>entered(id,'ran')),
        pressed('within','ran'),
        ['쓰는 글 속의 연결은 따라가지 않는다',[click('drafted')],()=>hand.click('drafted'),told('went')],
        ['연결 속 상자',[click('ticked')],()=>hand.click('ticked'),"ticked.checked+went.value"],
        ['페이지가 막은 폼',[{do:'fill',css:'#word',value:'none'},click('listed')],async()=>{ await over('word','none'); await hand.click('listed'); },told('ran')],
        ...['csv','hushed','routed','bold'].map(id=>pressed(id,'went')),
        ...['csv','routed'].map(id=>entered(id,'went')),
        ...['mine','emptied','draft','all'].map(id=>pressed(id,'posted')),
      ];
    },{path:'writing'});
  },

  async '주소가 스크립트인 연결은 그 틀에서 한 번 실행하고, 페이지가 막은 것은 됐다고 하지 않는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'writing'), ran=()=>chrome.evaluate(page,told('ran'));
    passes(await run(tab,[{do:'click',text:'틀의 조회'}]));
    assert.equal(await ran(),'board 안 ');
    const {snapshot,items}=await chrome.tool('inspect',{tab,find:'조회'});
    assert.deepEqual(await chrome.tool('click',{tab,snapshot,index:items[0].index}),{dispatched:true});
    await sleep(60);
    assert.equal(await ran(),'조회 ');
    // A page that allows no scripts in addresses keeps this one back from everybody.
    const strict=await approve(plain+'strict');
    assert.match((await run(strict.tab,[{do:'click',name:'조회'}])).failed[0].error,/^The page does not allow the script/);
    passes(await run(strict.tab,[{do:'click',name:'빈 주소'}]));
    const {snapshot:again}=await chrome.tool('inspect',{tab:strict.tab});
    assert.match((await chrome.tool('click',{tab:strict.tab,snapshot:again,index:0})).error,/^The page does not allow the script/);
    assert.equal(await chrome.evaluate(strict.page,'document.title'),'엄한 화면');
    // Behind an empty script nothing is left to run once the page has moved on.
    passes(await run(tab,[{do:'click',name:'다음 쪽'},{do:'expect',name:'빈 주소'}]));
  },

  async '칸이 바뀌거나 열려도, 키만 듣거나 떠난 것만 보는 페이지에도 쓴 그대로 남는다'(t) {
    const {chrome}=t;
    await repeat(t,({click,press,type,hand,keys,over,twin})=>{
      const fill=(id,value)=>({do:'fill',css:'#'+id,value}), select=(id,value)=>({do:'select',css:'#'+id,value});
      const all=async(id,text)=>{ await hand.click(id); await sleep(30); await chrome.evaluate(twin,`getSelection().selectAllChildren(${id})`); await sleep(30); await keys(text); };
      const letter=async(id,first)=>{ await chrome.evaluate(twin,id+'.focus()'); await sleep(30); await hand.press(first,'KeyQ',81); };
      return [
        ['키를 누르면 열리는 칸',[click('cell'),press('5'),press('0'),click('ground')],async()=>{ await hand.click('cell'); await keys('50'); await hand.click('ground'); },'cell.textContent'],
        ['아무 데서나 쓰면 열리는 찾기',[press('a'),press('b')],()=>keys('ab'),'finder.value'],
        ['커서가 오면 바뀌는 칸을 채운다',[fill('cost','500')],()=>over('cost','500'),'pages.cost'],
        ['커서가 오면 바뀌는 목록',[select('state1','배송')],()=>letter('state1','배'),"state1.value+' '+rows.rows[0].className"],
        ['키를 떼면 날짜를 읽는 칸',[fill('day','20260131'),fill('ship','20260201'),click('ground')],async()=>{ await over('day','20260131'); await over('ship','20260201'); await hand.click('ground'); },"[day.value,ship.value,shipped.value].join(' ')"],
        ['키를 떼면 읽는 칸을 비운다',[type('ship','')],async()=>{ await over('ship',''); await hand.press('Backspace'); },"shipped.value+'/'+ship.value"],
        ['이미 빈 꼬리표 칸을 비운다',[type('tags','')],()=>{},'tagged.value'],
        ['줄 안에서 칸을 옮긴다',[click('named'),fill('tel','2'),select('team','개발')],async()=>{ await hand.click('named'); await over('tel','2'); await letter('team','개'); },"saved.value+'/'+tel.value+team.value"],
        ['줄을 떠나면 한 번 저장한다',[click('ground')],()=>hand.click('ground'),'saved.value'],
        ['창 안에서 칸을 옮긴다',[click('since'),fill('until','b')],async()=>{ await hand.click('since'); await over('until','b'); },'panel.hidden+until.value'],
        ['스스로 쓰는 편집기의 글을 바꾼다',[type('model','good')],()=>all('model','good'),"kept.value+'/'+model.textContent"],
        ['옛 방식으로 듣는 편집기의 글을 바꾼다',[type('older','good')],()=>all('older','good'),"held.value+'/'+older.textContent"],
        ['옛 방식으로 듣는 편집기를 비운다',[type('older','')],async()=>{ await all('older',''); await hand.press('Backspace'); },"held.value+'/'+older.textContent"],
        ['옛 방식으로 듣는 편집기를 빈 글로 채운다',[fill('older','again'),fill('older','')],async()=>{ await all('older','again'); await all('older',''); await hand.press('Backspace'); },"held.value+'/'+older.textContent"],
        ['컴포넌트 속 편집기에서 지운다',[type('note','ab'),press('Backspace'),press('c')],async()=>{ await hand.click('aside'); await chrome.evaluate(twin,"document.execCommand('selectAll')"); await keys('ab'); await hand.press('Backspace'); await keys('c'); },"wiped.value+aside.shadowRoot.textContent"],
        ['스스로 쓰는 편집기를 채운다',[fill('model','again')],()=>all('model','again'),"kept.value+'/'+model.textContent"],
        ['스스로 쓰는 편집기에서 지운다',[press('Backspace')],()=>hand.press('Backspace'),"kept.value+'/'+model.textContent"],
        ['스스로 쓰는 편집기의 줄',[type('model','a\nb')],async()=>{ await all('model','a'); await hand.press('Shift+Enter'); await keys('b'); },"JSON.stringify(kept.value+'/'+model.textContent)"],
        ['넣기 전에 묻는 숫자 칸',[type('digits','1a2'),type('won','3b4')],async()=>{ await over('digits','1a2'); await over('won','3b4'); },"digits.value+' '+won.value"],
        ['같은 금액을 다시 채운다',[fill('amount','12000')],()=>over('amount','12000'),'amount.value'],
        ['같은 글을 두 번 넣는다',[type('scan','880'),press('Enter'),type('scan','880'),click('ground')],async()=>{ await over('scan','880'); await hand.press('Enter'); await keys('880'); await hand.click('ground'); },'list.value+scan.value'],
        ['커서가 오면 열리는 칸',[fill('guarded','kim')],()=>over('guarded','kim'),'guarded.value'],
        ['평문 편집기의 줄',[{do:'press',css:'#slip',key:'End'},press('Enter'),press('b')],async()=>{ await hand.click('slip'); await hand.press('End'); await hand.press('Enter'); await keys('b'); },"JSON.stringify(slip.textContent)+slip.children.length"],
      ];
    },{path:'writing'});
  },

  async '누르면 고른 글과 커서도 사람이 눌렀을 때와 같다'(t) {
    const {chrome,run}=t;
    const {tab,page}=await repeat(t,({click,press,hand,keys})=>{
      const marked=(what,id,see)=>[what,[click('marks'),click(id)],async()=>{ await hand.click('marks'); await hand.click(id); },see];
      return [
        marked('글을 고른 채 이름표를 누른다','agreeing',"agree.checked+String(getSelection())"),
        marked('글을 고른 채 줄을 누른다','detail',told('opened')+'+String(getSelection())'),
        marked('고른 글을 쓰는 단추','copy',told('opened')+'+String(getSelection())'),
        ...[['naming','nick.value'],['holding','inbox.value'],['paper','sheet.textContent'],['shut','document.activeElement.tagName']].map(([id,see])=>[`가운데에 칸이 있는 ${id}`,[click(id),press('x')],async()=>{ await hand.click(id); await keys('x'); },see]),
        ['두 번 눌러 낱말을 고른다',[{do:'double_click',css:'#words'}],()=>hand.double_click('words'),'String(getSelection())'],
        ['고른 적 있는 칸을 다시 누르고 쓴다',[{do:'double_click',css:'#multi'},click('hint'),click('multi'),press('z')],async()=>{ await hand.double_click('multi'); await hand.click('hint'); await hand.click('multi'); await keys('z'); },'multi.value'],
        ['두 번 눌러 고른 낱말을 바꾼다',[{do:'double_click',css:'#multi'},press('x')],async()=>{ await hand.double_click('multi'); await keys('x'); },'multi.value'],
        ['글 옆을 두 번 누르고 이어 쓴다',[{do:'double_click',css:'#closing'},press('x')],async()=>{ await hand.double_click('closing'); await keys('x'); },'closing.textContent'],
        ['가운뎃줄 옆을 두 번 누른다',[{do:'double_click',css:'#rows3'}],()=>hand.double_click('rows3'),"rows3.selectionStart+'-'+rows3.selectionEnd"],
        ['편집기의 첫 줄에만 쓴다',[click('first'),click('heading')],async()=>{ await hand.click('first'); await hand.click('heading'); },'minutes.innerHTML'],
        ['목록의 줄을 누른다',[click('writes')],()=>hand.click('writes'),told('moved')+'+[...rights.selectedOptions].map(one=>one.label)'],
        ['고른 줄을 또 누른다',[click('writes')],()=>hand.click('writes'),told('moved')+'+[...rights.selectedOptions].map(one=>one.label)'],
        ['목록의 줄을 두 번 누른다',[{do:'double_click',css:'#erases'}],()=>hand.double_click('erases'),told('moved')+'+[...rights.selectedOptions].map(one=>one.label)'],
        ['틀 속 편집기를 쓰다가 바깥을 누른다',[{do:'press',name:'편지',kind:'textbox',key:'x'},click('hint'),press('?')],async()=>{ await hand.click('letter'); await hand.press('End'); await keys('x'); await hand.click('hint'); await hand.press('?','Slash',191); },"letter.contentDocument.body.textContent+heard.value+document.activeElement.tagName"],
      ];
    },{path:'writing'});
    // A box with more in it than a field is what the step names.
    passes(await run(tab,[{do:'click',css:'#other'}]));
    assert.deepEqual(await chrome.evaluate(page,"[document.getElementById('else').checked,document.activeElement.id]"),[true,'else']);
  },

  async '앞에 있는 탭에서도 틀에 맞춰 넣고, 칸이 스스로 고른 글을 바꾼다'(t) {
    await repeat(t,({click,press,type,hand,keys,over})=>[
      ['커서를 늦게 고치는 전화 틀',[type('phone','01012345678')],()=>over('phone','01012345678'),'phone.value'],
      ['커서를 늦게 고치는 날짜 틀',[type('birth','19900203')],()=>over('birth','19900203'),'birth.value'],
      ['커서가 오면 스스로 고르는 칸',[click('unit'),press('5')],async()=>{ await hand.click('unit'); await keys('5'); },'unit.value'],
      ['키로 들어가도 스스로 고르는 칸',[click('ground'),{do:'press',css:'#unit',key:'7'}],async()=>{ await hand.click('ground'); await hand.click('unit'); await keys('7'); },'unit.value'],
      ['긴 글의 가운데를 누르면 거기에 쓴다',[type('finder','a'.repeat(60)),click('ground'),click('finder'),press('b')],async()=>{ await over('finder','a'.repeat(60)); await hand.click('ground'); await hand.click('finder'); await keys('b'); },'finder.value'],
    ],{path:'writing',front:true});
  },

  async '목록은 보이는 이름으로만 고르고, 같은 이름이 여럿이면 어느 것인지 묻는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'writing');
    const chosen=id=>chrome.evaluate(page,`[...${id}.selectedOptions].map(one=>(one.parentElement.label ?? '')+one.label).join()`);
    const pick=async(id,value)=>{ const {ok,failed}=await run(tab,[{do:'select',css:'#'+id,value}],{timeout_ms:100}); return ok ? chosen(id) : reasonOf({failed}); };
    for(const [id,value,result] of [
      ['month','3','3월'],['month','2','2월'],['month','12','12월'],['month','0','No single option matches "0". Options: 1월, 2월, 3월, 4월, 5월, 6월, 7월, 8월, 9월, 10월, 11월, 12월.'],['period','3','3개월'],['period','2','No single option matches "2". Options: 1개월, 3개월, 6개월.'],['many10','1','No single option matches "1". Options: 10, 20.'],
      ['area','중구','2 options match "중구": 서울 > 중구, 부산 > 중구. Repeat this with one of these names.'],['area','부산 > 중구','부산중구'],['area','서울 중구','서울중구'],['area','서구','부산서구'],['area','21','부산중구'],
      ['rights','쓰기','쓰기'],['rights','지우기','지우기'],
    ]) assert.equal(await pick(id,value),result,id+' '+value);
  },

  async '늦게 오는 목록과 칸을 기다리고, 커서와 함께 온 위험한 선택지는 다시 묻는다'({chrome,approve,approveShop,run}) {
    const {tab,page}=await approve(plain+'writing');
    passes(await run(tab,[{do:'select',css:'#city',value:'부산'},{do:'select',css:'#town',value:'해운대구'},{do:'select',css:'#shop',value:'홍대'}]));
    // Pages often open something when the cursor comes. That happens once, however long the step waits.
    assert.equal(await chrome.evaluate(page,'asked.value'),'동 ');
    assert.match((await run(tab,[{do:'fill',css:'#sealed',value:'새 글'}],{timeout_ms:400})).failed[0].error,/^This field is read-only/);
    assert.match((await run(tab,[{do:'type',css:'#sealed',value:'새 글'}],{timeout_ms:400})).failed[0].error,/^This field is read-only/);
    assert.match((await run(tab,[{do:'fill',css:'#address',value:'새 글'}],{timeout_ms:400})).failed[0].error,/^This field is read-only/);
    assert.deepEqual(await chrome.evaluate(page,'[sealed.value,asked.value]'),['고정','동 옴 창 ']);
    const shop=await approveShop();
    await chrome.evaluate(shop.page,"void (location.href='/writing')");
    await until(async()=>chrome.evaluate(shop.page,"document.readyState==='complete' && location.pathname==='/writing'").catch(()=>false),'writing');
    await chrome.clickIcon(shop.page);
    assert.match((await run(shop.tab,[{do:'select',css:'#shop',value:'폐점 삭제'}])).failed[0].error,/"폐점 삭제" may be hard to undo/);
    // The words are the same, but what they mean changed with the cursor.
    assert.match((await run(shop.tab,[{do:'select',css:'#bulk',value:'모두'}])).failed[0].error,/"모두 삭제" may be hard to undo/);
    assert.deepEqual(await chrome.evaluate(shop.page,'[shop.selectedIndex,bulk.selectedIndex]'),[0,0]);
  },

  async '보내지 못한 폼과 눌리다 꺼진 단추는 까닭을 적는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'writing'), notes=async(...steps)=>{ const result=await run(tab,steps); passes(result); return result.notes; };
    const missing=await chrome.evaluate(page,'many.validationMessage');
    assert.ok(missing.length>3,missing);
    assert.deepEqual(await notes({do:'click',name:'물어보기'}),[`Step 1: Chrome did not send the form. "수량": ${missing}`]);
    assert.deepEqual(await notes({do:'press',css:'#mail',key:'Enter'}),[`Step 1: Chrome did not send the form. "수량": ${missing}`]);
    // Chrome repeats what stands in the field. That never leaves the page.
    const [,typed]=[await notes({do:'fill',css:'#many',value:'3'},{do:'fill',css:'#mail',value:'kim.secret'}),await notes({do:'click',name:'물어보기'})];
    assert.deepEqual(typed,['Step 1: Chrome did not send the form. "받을 메일": The value is not a valid email.']);
    assert.equal(await chrome.evaluate(page,'posted.value'),'');
    assert.deepEqual(await notes({do:'type',css:'#counted',value:'3'},{do:'click',name:'개수 정하기'}),['Step 2: the control was switched off while it was pressed, so it was not clicked. Check with expect what came of it.']);
    const {snapshot,items}=await chrome.tool('inspect',{tab,find:'물어보기'});
    assert.deepEqual(await chrome.tool('click',{tab,snapshot,index:items[0].index}),{dispatched:true,note:'Chrome did not send the form. "받을 메일": The value is not a valid email.'});
  },

  async '채운 뒤의 키는 방금 채운 칸으로 가고, 그 뒤에 다른 곳을 눌렀거나 페이지가 커서를 옮겼으면 그곳으로 간다'({chrome,approve,run}) {
    const click=css=>({do:'click',css}), fill=(css,value)=>({do:'fill',css,value}), press=key=>({do:'press',key}), told=[];
    for(const front of [false,true]) {
      const {tab,page}=await approve(plain+'filled');
      if(front) await chrome.person(page);
      for(const [steps,see='log.splice(0).join()'] of [
        [[fill('#todo','우유'),press('Enter')]],[[click('#add'),fill('#word','양말'),press('Enter')]],[[fill('#count','5'),press('ArrowUp')],'count.value'],[[{do:'select',css:'#order',value:'오래된'},press('Enter')]],
        [[fill('#todo','빵'),press('Tab'),press('7')],'todo.value+count.value'],[[fill('#word','모자'),click('#add'),press('Enter')]],[[click('#add'),fill('#word','장갑'),click('#add'),press('Enter')]],
        [[fill('#word','신발'),click('#title'),press('Enter')]],[[fill('#first','1'),press('2')],'first.value+second.value'],
        // The page empties the field itself, which is no other change to hear of, neither at once nor when the cursor leaves.
        [[fill('#todo','떡'),press('Enter'),click('#add'),click('#word')]],[[fill('#chat','안녕'),press('Enter'),click('#add'),click('#word')]],
        // A field that went out of sight has no cursor.
        [[click('#title'),fill('#nick','별'),press('Enter')]],[[click('#add'),fill('#fresh','새'),press('Enter')]],
      ]) {
        passes(await run(tab,steps));
        told.push(await chrome.evaluate(page,see));
        await chrome.evaluate(page,"log.length=0;for(const one of [todo,count,first,second]) one.value='';0");
      }
    }
    const each=['바뀜 우유,할 일 우유','담기,찾기 양말','6','정렬 오래된','빵7','담기,담기','담기,담기,담기','허공 Enter','12','바뀜 떡,할 일 떡,담기','바뀜 안녕,말 안녕,담기','허공 Enter','담기,허공 Enter'];
    assert.deepEqual(told,[...each,...each]);
  },

  async '비운 칸에 나중에 쓴 글은 그대로 두고, 여러 줄은 아무것도 보내지 않는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'writing');
    passes(await run(tab,[{do:'type',css:'#finder',value:'old'},{do:'type',css:'#finder',value:''}]));
    await chrome.evaluate(page,"finder.value='kim'");
    passes(await run(tab,[{do:'press',css:'#finder',key:'!'}]));
    assert.equal(await chrome.evaluate(page,'finder.value'),'kim!');
    passes(await run(tab,[{do:'type',css:'#chat',value:'첫 줄\n둘째 줄\n'},{do:'fill',css:'#slip',value:'가\n나'}]));
    assert.deepEqual(await chrome.evaluate(page,'[talk.value,chat.value,slip.textContent,slip.children.length]'),['','첫 줄\n둘째 줄\n','가\n나',0]);
    passes(await run(tab,[{do:'press',css:'#chat',key:'Enter'}]));
    assert.equal(await chrome.evaluate(page,told('talk')),'첫 줄\n둘째 줄\n ');
    passes(await run(tab,[{do:'type',css:'#slip',value:'\n다'}]));
    assert.equal(await chrome.evaluate(page,'slip.textContent'),'\n다');
    // An editor gets Shift+Enter. If the page sends on that too, the rest stays here.
    assert.match((await run(tab,[{do:'type',css:'#talker',value:'첫 줄\n둘째 줄\n끝'}])).failed[0].error,/^The page took the line break for Enter/);
    assert.deepEqual(await chrome.evaluate(page,'[talk.value,talker.textContent]'),['첫 줄 ','']);
  },
};

const results={
  async '상자를 누른 뒤 페이지가 새로 그리거나 다시 뜨면, 지금 있는 상자로 성공을 판단한다'({chrome,approve,run,log}) {
    const {tab}=await approve(plain+'runs');
    for(const [name,ok] of [['새로 그려지며 켜지는 상자',true],['새로 그려지며 안 켜지는 상자',false],['다시 뜨며 켜지는 스위치',true],['다시 뜨며 안 켜지는 스위치',false]]) {
      const result=await run(tab,[{do:'check',name},{do:'click',name:'모두에게 알리기'},{do:'expect',text:'편지 보냄'}],{timeout_ms:1500});
      assert.deepEqual([name,result.ok,result.done,result.notes],[name,ok,ok ? 3 : 0,undefined],JSON.stringify(result));
      if(!ok) assert.equal(reasonOf(result),'The box was pressed once, but it did not change.');
      passes(await run(tab,[{do:'reload'}]));
    }
    const {ok,notes}=await run(tab,[{do:'check',name:'끝내면 사라지는 일'}]);
    assert.deepEqual([ok,notes?.map(one=>one.slice(0,29))],[true,['Step 1: the control went away']]);
  },

  async '늦게 오는 선택지는 기다리고, 목록에 없는 것은 정한 시간이 남아도 곧 알린다'({approve,run}) {
    const {tab}=await approve(plain+'runs'), pick=(name,value)=>({do:'select',name,value});
    passes(await run(tab,[pick('시','부산'),pick('구','해운대구')]));
    const {failed,ms}=await run(tab,[pick('구','없는 구')]);
    assert.equal(failed[0].error,'No single option matches "없는 구". Options: 고르세요, 해운대구. The page is at /runs.');
    assert.ok(ms[0]>=1500 && ms[0]<4000,String(ms));
    // One with nothing to choose from yet is still on its way.
    const slow=await approve(plain+'regions');
    passes(await run(slow.tab,[pick('도','경기'),pick('시군','수원')]));
  },

  async '한 번씩 부르는 도구도 허락을 받은 뒤 같은 목록으로 누르고, 꺼진 단추를 꺼졌다고 하며, 안쪽 칸을 얼마나 굴렸는지 말한다'({chrome,approve,approveShop,log}) {
    const shop=await approveShop(), {snapshot}=await chrome.tool('inspect',{tab:shop.tab,find:'결제하기',whole_page:true}), pay=more=>chrome.tool('click',{tab:shop.tab,snapshot,index:0,...more});
    assert.match((await pay()).error,/^"결제하기" may be hard to undo/);
    assert.deepEqual([await pay({confirmed:true}),await log(shop.page)],[{dispatched:true},'결제됨']);
    assert.match((await pay({confirmed:true})).error,/^Stale snapshot/);

    const {tab,page}=await approve(plain+'runs'), off=await chrome.tool('inspect',{tab,find:'꺼진 단추',whole_page:true});
    assert.deepEqual(await chrome.tool('click',{tab,snapshot:off.snapshot,index:0}),{error:'This control is disabled.'});
    const moved=[];
    for(const delta of [300,2000,100,-250]) moved.push((await chrome.tool('scroll',{tab,delta})).scrolled,await chrome.evaluate(page,'pane.scrollTop'));
    assert.deepEqual(moved,[300,300,600,900,0,900,-250,650]);
  },

  async '알림 창이나 금방 사라진 알림이 한 말도 나온 글로 보되, 앞 단계가 부른 말은 뒤 단계의 증거로 치지 않는다'({approve,run}) {
    const {tab}=await approve(plain+'runs'), said={do:'click',name:'창으로 말하기'}, brief={do:'click',name:'잠깐 말하기'}, ask=text=>({do:'expect',text}), wait={do:'wait',ms:800};
    const begun=Date.now(), first=await run(tab,[said,ask('신청되었습니다')]);
    passes(first);
    assert.deepEqual([first.dialogs,first.notes],[['alert: 신청되었습니다'],undefined]);
    assert.ok(Date.now()-begun<2000,`${Date.now()-begun}ms`);
    passes(await run(tab,[brief,wait,ask('복사했습니다')],{timeout_ms:0}));
    for(const [steps,ok] of [[[said,wait,ask('신청되었습니다')],true],[[said,wait,{do:'click',name:'모두에게 알리기'},ask('신청되었습니다')],false],[[brief,wait,{do:'click',name:'모두에게 알리기'},ask('복사했습니다')],false],[[said,wait,ask('alert')],false],[[said,wait,{do:'expect',css:'#log',text:'신청되었습니다'}],false]])
      assert.equal((await run(tab,steps,{timeout_ms:0})).ok,ok,JSON.stringify(steps));
  },

  async '옮겨 간 화면의 알림과 기다리기만 하는 실행 중의 알림도 듣되, 보기만 하는 화면의 상태 글은 옮기지 않는다'({chrome,approve,run,begin}) {
    const {tab,page}=await approve(plain+'runs'), went={do:'click',name:'폼 보내기'}, wait={do:'wait',ms:900}, standing='저장됨', brief='이미 쓰는 이름입니다';
    for(const steps of [[went,{do:'expect',name:'폼 보내기'},wait],[went,wait],[{do:'reload'},wait],[{do:'wait',ms:10},went,wait,{do:'read'}]]) {
      const result=await run(tab,steps);
      passes(result);
      assert.deepEqual([JSON.stringify(steps),result.messages],[JSON.stringify(steps),[standing,brief]]);
    }
    // Here the page was there before the run.
    for(const steps of [[{do:'read'}],[{do:'expect',url:'/runs'},{do:'inspect'}],[{do:'hover',name:'폼 보내기'},{do:'read'}]]) assert.equal((await run(tab,steps)).messages,undefined,JSON.stringify(steps));
    const {going}=await begin(tab,[{do:'wait',ms:1200}]);
    await sleep(300);
    await chrome.evaluate(page,"flash('동료가 고쳤습니다')");
    assert.deepEqual((await going).messages,['동료가 고쳤습니다']);
    await chrome.tool('read',{tab});
    await chrome.evaluate(page,"flash('실행이 끝난 뒤의 말')");
    await sleep(200);
    assert.equal((await run(tab,[{do:'read'}])).messages,undefined);
  },

  async '글을 묻는 창에는 정한 글로 답하고, 안 정했으면 무엇으로 답했는지 적는다'({approve,run,log}) {
    const {tab,page}=await approve(plain+'runs');
    for(const [name,options,said,note] of [['새 폴더',{},'폴더 null',/answer was no.* repeat .*prompt_text\.$/],['새 폴더',{dialogs:'accept',prompt_text:'영수증'},'폴더 영수증'],['이름 바꾸기',{dialogs:'accept',prompt_text:'영수증'},'이름 영수증'],['이름 바꾸기',{dialogs:'accept'},'이름 계약서',/was in it already/],['새 폴더',{dialogs:'accept'},'폴더 ',/was in it already/]]) {
      const {ok,notes,dialogs}=await run(tab,[{do:'click',name}],options);
      assert.deepEqual([ok,await log(page),notes?.length,dialogs.length],[true,said,note ? 1 : undefined,1],JSON.stringify([name,options,notes]));
      if(note) assert.match(notes[0],note);
    }
    assert.match((await run(tab,[{do:'click',name:'새 폴더'}],{prompt_text:'영수증'})).error,/prompt_text needs dialogs/);
  },

  async '화면이 뜨면서 낸 오류는 계속 허용한 사이트에서만 다 모이고, 아니면 그렇다고 적는다'({chrome,approve,run}) {
    const {tab}=await approve(plain+'runs'), steps=site=>[{do:'goto',url:site+'runs?broken'},{do:'expect',text:'준비됨'}], unheard=['A page was loaded during the run, and its first errors may be missing. A reload shows them all on sites that the user always allows.'];
    assert.deepEqual((await run(tab,steps(plain),{watch_errors:true})).notes,unheard);
    for(const [options,more] of [[{watch_errors:true},[{do:'hover',name:'저장하기'}]],[{},steps(plain)]]) assert.equal((await run(tab,more,options)).notes,undefined,JSON.stringify(more));
    const mine=await chrome.tool('new_tab',{url:allowed+'runs'}), whole=await run(mine.tab,steps(allowed),{watch_errors:true});
    assert.deepEqual([whole.notes,whole.errors?.length,/missing is not defined/.test(whole.errors)],[undefined,1,true]);
    // Even there the first page of another site is heard too late, until it loads again.
    const moved=await run(mine.tab,[...steps(second),{do:'reload'}],{watch_errors:true});
    assert.deepEqual([moved.notes,/missing is not defined/.test(moved.errors)],[unheard,true]);
    await chrome.tool('close',{tabs:[mine.tab]});
  },

  async '누르기 전에도 맞던 확인과 한 번도 안 나온 글이 사라졌다는 확인은 성공의 증거가 아니라고 적는다'({chrome,approve,run}) {
    const {tab,page}=await approve(plain+'runs'), save={do:'click',name:'저장하기'}, before='Step 2: this was already so before step 1, so it does not prove that step 1 worked.';
    const never='Step 2: "보내는 중" was not seen since step 1 and may still come, so this proves nothing. Expect what shows in the end.';
    for(const [first,check,note] of [
      [save,{text:'저장됨'},'Step 2: "저장됨" was already shown before step 1, so it does not prove that step 1 worked.'],[save,{css:'#state',text:'저장됨'},before],[save,{name:'저장하기'},before],[save,{name:'저장하기',state:'enabled'},before],
      [save,{name:'이름',value:'김'},before],[save,{css:'#state',count:1},before],[save,{url:'/runs'},before],[save,{gone:'보내는 중'},never],[save,{text:'저장하지 못했습니다'},undefined],[save,{css:'#log',text:'저장하지'},undefined],
      [{do:'fill',name:'이름',value:'김'},{name:'이름',value:'김'},undefined],[{do:'reload'},{css:'#state',text:'저장됨'},undefined],
    ]) {
      const result=await run(tab,[first,{do:'expect',...check}]);
      passes(result);
      assert.deepEqual([JSON.stringify(check),result.notes?.join()],[JSON.stringify(check),note]);
      await chrome.evaluate(page,"new Promise(done=>setTimeout(done,1200)).then(()=>say('준비됨'))");
    }
    // One that shows with the press is waited for.
    await chrome.evaluate(page,'void (save.dataset.hint=0)');
    const {notes,read}=await run(tab,[save,{do:'expect',gone:'보내는 중'},{do:'read',css:'#log'}]);
    assert.deepEqual([notes,read[0].text],[undefined,'저장하지 못했습니다']);
  },
};

const early={
  async '아이콘으로만 승인한 화면이나 옮겨 간 다른 사이트의 첫 화면이 뜨자마자 알림을 띄우면 까닭과 방법을 알려 준다'({chrome,approve,run,dialogsOf}) {
    const mine=await approve(), {tab}=await chrome.tool('new_tab',{url:allowed});
    await until(async()=>(await chrome.targets('page')).some(one=>one.url===allowed),'new tab');
    const other=(await chrome.targets('page')).find(one=>one.url===allowed).targetId;
    await Promise.all([[mine.tab,mine.page,plain],[tab,other,second]].map(async([tab,page,site])=>{
      const shown=await dialogsOf(page,29000);
      const {failed}=await run(tab,[{do:'goto',url:site+'saved'},{do:'expect',text:'다음 화면입니다'}],{timeout_ms:12000});
      assert.match(failed[0].error,/only the user can close.*always allows in the side panel, and not on the first page after a move to another site/);
      assert.deepEqual(shown,['저장되었습니다']);
    }));
  },
};

const dialogs={
  async '사람에게 맡긴 확인 창은 답을 기다리고, 답이 없으면 곧바로 까닭을 알려 준다'({chrome,approve,run,log}) {
    const {tab,page}=await approve();
    const session=await chrome.session(page);
    await chrome.send('Page.enable',{},session);
    let shown=false;
    chrome.heard.push(({method})=>{ if(method==='Page.javascriptDialogOpening') shown=true; });
    const answer=accept=>chrome.send('Page.handleJavaScriptDialog',{accept},session);
    const steps=[{do:'click',name:'행 삭제'},{do:'expect',text:'삭제됨'}];
    const waiting=run(tab,steps,{dialogs:'ask'});
    await until(()=>shown,'dialog');
    await sleep(1000);
    await answer(true);
    passes(await waiting);
    const silent=await run(tab,steps,{dialogs:'ask'});
    assert.match(silent.failed[0].error,/only the user can close it.*may have taken effect/);
    assert.equal(silent.done,0);
    const begun=Date.now();
    assert.match((await run(tab,[{do:'click',name:'결제하기'}])).failed[0].error,/^Nothing was sent.*only the user can close it/);
    assert.match((await run(tab,[{do:'wait',ms:1}])).failed[0].error,/^Nothing was sent/);
    assert.ok(Date.now()-begun<4000,`${Date.now()-begun}ms`);
    await answer(false);
    await sleep(500);
    assert.equal(await log(page),'취소됨','답이 끝난 뒤에 늦은 동작이 나갔다');
    passes(await run(tab,[{do:'click',name:'결제하기'},{do:'expect',text:'결제됨'}]));
  },
};

const asking={
  async '사용자가 확인 창을 오래 읽어도 정한 시간까지 기다렸다가 이어서 하고, 두 번 누르지 않는다'({chrome,approve,run}) {
    const seen=[];
    for(let n=0;n<3;n++) seen.push(await approve(plain+'runs'));
    const [slow,quick,never]=await Promise.all(seen.map(async({tab,page})=>{
      const session=await chrome.session(page), shown=[];
      await chrome.send('Page.enable',{},session);
      chrome.heard.push(({method,sessionId})=>{ if(method==='Page.javascriptDialogOpening' && sessionId===session) shown.push(Date.now()); });
      return {tab,page,shown,answer:accept=>chrome.send('Page.handleJavaScriptDialog',{accept},session)};
    }));
    const remove=[{do:'click',name:'지우기'},{do:'expect',text:'지움 1'},{do:'click',name:'모두에게 알리기'},{do:'expect',text:'편지 보냄'}], ask=(one,steps,options)=>run(one.tab,steps,{dialogs:'ask',...options});
    const [first,second,third]=await Promise.all([
      (async()=>{ const going=ask(slow,remove,{timeout_ms:40000}); await until(()=>slow.shown.length,'dialog'); await sleep(17000); await slow.answer(true); return going; })(),
      // The page asks a moment after the press, and the steps have only the usual time.
      (async()=>{ const going=ask(quick,[{do:'click',name:'나중에 묻기'},{do:'expect',text:'물은 답 true'}]); await until(()=>quick.shown.length,'dialog'); await sleep(8000); await quick.answer(true); return going; })(),
      ask(never,remove,{keep_going:true}),
    ]);
    passes(first);
    assert.deepEqual([slow.shown.length,first.notes,first.ms[0]>17000],[1,undefined,true]);
    passes(second);
    assert.deepEqual([third.ok,third.failed.length,third.notes],[false,1,undefined],JSON.stringify(third));
    assert.match(third.failed[0].error,/^A dialog is probably open in the page, and only the user can close it\. The last action may have taken effect/);
    assert.ok(third.ms[0]>=14000 && third.ms[0]<18000,String(third.ms));
    assert.match((await run(never.tab,[{do:'read'}])).failed[0].error,/^Nothing was sent/);
    await never.answer(false);
    await until(async()=>(await run(never.tab,[{do:'expect',text:'안 지움'}])).ok,'answer');
  },

  async '늦게 답한 확인 창 뒤의 주소 속 스크립트도 실행하고, 누르면 다시 뜨는 화면의 상자는 한 번만 누른다'({chrome,approve,run,log}) {
    const link=await approve(plain+'answered'), box=await approve(plain+'answered?box'), session=await chrome.session(link.page);
    await chrome.send('Page.enable',{},session);
    let shown=false;
    chrome.heard.push(({method,sessionId})=>{ shown ||= method==='Page.javascriptDialogOpening' && sessionId===session; });
    const [went,ticked]=await Promise.all([
      (async()=>{ const going=run(link.tab,[{do:'click',name:'둘째 쪽'},{do:'read'}],{dialogs:'ask'}); await until(()=>shown,'dialog'); await sleep(8000); await chrome.send('Page.handleJavaScriptDialog',{accept:true},session); return going; })(),
      run(box.tab,[{do:'check',name:'고객에게 알리기'}],{dialogs:'ask',timeout_ms:12000}),
    ]);
    passes(went);
    assert.equal(await log(link.page),'2쪽');
    assert.deepEqual([reasonOf(ticked),await chrome.evaluate(box.page,'log.dataset.presses')],['The box was pressed once, but it did not change.','1']);
  },
};

const approving={
  async '무엇을 기다리던 실행이든 사용자가 멈추거나 끊으면, 재개하거나 다시 승인해도 이어지지 않는다'({chrome,approve,run,begin,press,log}) {
    const pause=async()=>{ await press('pause'); await sleep(200); await press('pause'); };
    for(const [name,step,arrival,stepIn] of [
      ['화면을 기다리다 멈춤',{do:'click',name:'느린 화면'},'/slowly',pause],['상자를 기다리다 멈춤',{do:'check',name:'늦은 스위치'},'/approvals',pause],
      ['상자를 기다리다 끊음',{do:'check',name:'늦은 스위치'},'/approvals',async page=>{ await chrome.clickIcon(page); await chrome.clickIcon(page); }],
    ]) {
      const {tab,page}=await approve(plain+'approvals');
      const {going}=await begin(tab,[step,{do:'click',name:'발송 처리'}],{timeout_ms:8000});
      await sleep(700);
      await stepIn(page);
      const {ok,failed}=await going;
      assert.equal(ok,false,name);
      assert.match(failed[0].error,/paused JUNS Browser or ended the approval|JUNS Browser paused/,name);
      await until(()=>chrome.evaluate(page,`location.pathname==='${arrival}' && document.readyState==='complete'`),name);
      await sleep(300);
      assert.equal(await log(page),'준비됨',name);
      passes(await run(tab,[{do:'click',name:'발송 처리'}]));
      await chrome.clickIcon(page);
    }
  },

  async '화면이 떠나거나 승인이 끝나거나 실행이 끊겨도, 대신 답한 창의 글은 그 실행의 결과에만 나온다'({chrome,approve,approveShop,run,press,log}) {
    const kept=page=>chrome.evaluate(page,"JSON.stringify({...sessionStorage})");
    for(const [name,said,stays] of [['주문 지우기','confirm: 12번 주문을 지울까요?',true],['담기','alert: 하나만 남아 하나를 담았습니다',true],['결제 화면으로','alert: 다른 곳으로 갑니다']]) {
      const {tab,page}=await approveShop('/approvals');
      const result=await run(tab,[{do:'click',name,confirmed:true},{do:'wait',ms:900},{do:'read'}],{dialogs:'accept'});
      assert.deepEqual([result.ok,result.dialogs],[false,[said]],name);
      if(!stays) continue;
      assert.equal(await kept(page),'{}',name);
      await chrome.clickIcon(page);
      const next=await run(tab,[{do:'read'}],{dialogs:'accept'});
      passes(next);
      assert.deepEqual([next.dialogs,next.notes],[undefined,undefined],name);
      await chrome.clickIcon(page);
    }
    const {tab,page}=await approve(plain+'approvals');
    const framed=await run(tab,[{do:'click',name:'틀에서 담기'},{do:'expect',text:'옮겨 왔습니다'}]);
    passes(framed);
    assert.deepEqual(framed.dialogs,['alert: 틀에서 알림']);
    const cut=run(tab,[{do:'click',name:'명단 비우기'},{do:'expect',text:'없는 글'}],{dialogs:'accept'});
    await until(async()=>await log(page)==='비움','the page went on');
    assert.doesNotMatch(await kept(page),/명단/);
    await press('pause');
    assert.deepEqual((await cut).dialogs,['confirm: 명단을 비울까요?']);
    await press('pause');
    assert.equal((await run(tab,[{do:'read'}],{dialogs:'accept'})).dialogs,undefined);
  },

  async '멈추거나 끊은 동안 뜬 알림은, 창을 사용자에게 맡긴 실행 뒤에도 다음 실행에 나오지 않는다'({chrome,approve,run,begin,press}) {
    for(const dialogs of ['ask','dismiss']) for(const how of ['pause','icon']) {
      const {tab,page}=await approve(plain+'approvals'), toggle=()=>how==='pause' ? press('pause') : chrome.clickIcon(page);
      const {going}=await begin(tab,[{do:'click',name:'공유'},{do:'wait',ms:1500},{do:'click',name:'공유'}],{dialogs});
      await sleep(700);
      await toggle();
      await sleep(100);
      await chrome.evaluate(page,"say('급여가 바뀌었습니다')");
      await sleep(100);
      await toggle();
      assert.equal((await going).ok,false);
      const next=await run(tab,[{do:'hover',name:'공유'}],{dialogs});
      passes(next);
      assert.equal(next.messages,undefined,`${dialogs} ${how}`);
      await chrome.clickIcon(page);
    }
  },

  async '틀이 새로 뜨거나 페이지가 제 기록만 고치면 승인이 이어지고, 같은 주소라도 화면이 새로 뜨면 끝난다'({chrome,approve,approveShop,run,tabs,log}) {
    const approved=async tab=>(await tabs()).some(one=>one.tab===tab);
    for(const open of [approve.bind(null,plain+'approvals'),approveShop.bind(null,'/approvals')]) {
      const {tab,page}=await open();
      for(const text of ['첫','둘','셋']) passes(await run(tab,[{do:'fill',name:'댓글',value:text},{do:'click',name:'댓글 저장'},{do:'expect',css:'#notes',text},{do:'wait',ms:200}]));
      // What was listed before may still be pressed.
      const {snapshot,items}=await chrome.tool('inspect',{tab,find:'공유',whole_page:true});
      await chrome.evaluate(page,"history.replaceState({at:1},'');document.querySelector('[name=box]').contentWindow.location='/approved?2'");
      await sleep(300);
      assert.deepEqual(await chrome.tool('click',{tab,snapshot,index:items[0].index}),{dispatched:true});
    }
    for(const leave of ['location.reload()','again.click()',"document.querySelector('form').onsubmit=null;document.querySelector('form').action='';document.querySelector('form').submit()"]) {
      const {tab,page}=await approveShop('/approvals');
      await chrome.evaluate(page,'window.before=true');
      await chrome.evaluate(page,leave+';0');
      await until(()=>chrome.evaluate(page,"!window.before && document.readyState==='complete'"),leave);
      await sleep(200);
      assert.equal(await approved(tab),false,leave);
      assert.match((await run(tab,[{do:'click',name:'발송 처리',confirmed:true}])).failed[0].error,/not approved/);
      assert.equal(await log(page),'준비됨');
    }
  },

  async '인터넷 화면에서도 # 로 메뉴를 여는 연결은 승인을 끝내지 않고, 앱이 다른 화면으로 가면 끝난다'({approveShop,run,log}) {
    const {tab,page}=await approveShop('/menus');
    passes(await run(tab,[{do:'click',name:'필터'},{do:'click',name:'추리기'},{do:'expect',text:'추려 봄'},{do:'read'}]));
    assert.equal(await log(page),'추려 봄');
    const {ok,failed}=await run(tab,[{do:'click',name:'주문 화면'},{do:'read'}]);
    assert.equal(ok,false);
    assert.match(failed[0].error,/moved to another address, which ended its approval/);
  },

  async '누르기 전 대기 동안 페이지가 제 기록을 고쳐도 누르고, 화면이 바뀌면 바뀌었다고 말한다'({chrome,approve,approveShop,run,option,log}) {
    await option('pace',1000);
    for(const open of [approve.bind(null,plain+'approvals'),approveShop.bind(null,'/approvals')]) {
      const {tab,page}=await open();
      const press=async(meanwhile='')=>{ const {snapshot,items}=await chrome.tool('inspect',{tab,find:'명단 비우기',whole_page:true}); await chrome.evaluate(page,meanwhile+';0'); return chrome.tool('click',{tab,snapshot,index:items[0].index,confirmed:true}); };
      await chrome.evaluate(page,"window.confirm=()=>true;window.ticks=setInterval(()=>history.replaceState({at:Date.now()},''),250);0");
      assert.deepEqual(await press(),{dispatched:true});
      await until(async()=>await log(page)==='비움','the press');
      passes(await run(tab,[{do:'click',name:'공유'}]));
      const {error}=await press("clearInterval(ticks);log.textContent='준비됨';setTimeout(()=>history.pushState(0,'','/approvals?2'),400)");
      assert.match(error,(await chrome.evaluate(page,'location.host'))==='shop.example' ? /not approved/ : /^The page changed\. Inspect again\.$/);
      await sleep(700);
      assert.equal(await log(page),'준비됨');
    }
    await option('pace',0);
  },

  async '새 탭은 그것을 연 탭과 실행에만 나오고, 사람이 연 탭은 제 것이라 하지 않는다'({chrome,approve,run,begin,tabs}) {
    // Tabs of a group act in the same moment. On the first site the user has to approve what they open.
    for(const [site,approved] of [[plain,false],[allowed,true]]) {
      const shops=[];
      for(const n of [1,2,3]) shops.push(approved ? await chrome.tool('new_tab',{url:`${site}approvals?${n}`}) : await approve(`${site}approvals?${n}`));
      const {group}=await chrome.tool('group',{tabs:shops.map(one=>one.tab),title:'가게'});
      const result=await chrome.tool('run',{group,steps:[{do:'click',name:'새 탭으로 열기'},{do:'wait',ms:300}]});
      assert.equal(result.ok,true,JSON.stringify(result));
      for(const [at,{tab}] of shops.entries()) {
        const {opened,notes}=result.tabs[tab];
        assert.deepEqual(opened?.map(one=>one.approved),[approved],JSON.stringify(result));
        assert.doesNotMatch(String(notes),/came up/);
        if(!approved) await clickIconOf(chrome,`${site}of/${at+1}`);
        const {path}=await until(async()=>(await tabs()).find(one=>one.tab===opened[0].tab && one.path!=='/approvals'),'the new tab');
        assert.equal(path,`/of/${at+1}`);
      }
    }
    const {tab}=await approve(plain+'approvals?1');
    const {going}=await begin(tab,[{do:'click',name:'공유'},{do:'wait',ms:900},{do:'read'}]);
    await sleep(600);
    await chrome.open('about:blank#mine');
    const {opened,notes}=await going;
    assert.equal(opened,undefined);
    assert.equal(notes?.length,1,String(notes));
    assert.match(notes[0],/^Tab \d+ came up around a step\..*the user opened it\.$/);
    // A later run hears nothing of what came up in between.
    passes(await run(tab,[{do:'click',name:'공유'}]));
    await chrome.open('about:blank#mine');
    const next=await run(tab,[{do:'read'}]);
    assert.deepEqual([next.opened,next.notes],[undefined,undefined]);
  },

  async '아직 뜨는 화면은 창이 떴다고 하지 않고, 다 뜨면 이어서 쓴다'({chrome,approve,run}) {
    const tabs=[];
    // Chrome loads one address of a site for one tab after the other.
    for(const [site,op] of [[plain,'read'],[elsewhere,'inspect']]) tabs.push([site,op,(await approve(site+'next')).tab]);
    await Promise.all(tabs.map(async([site,op,tab])=>{
      passes(await run(tab,[{do:'goto',url:site+'cold'}],{timeout_ms:1000}));
      assert.equal((await chrome.tool(op,{tab})).error,'The page is still loading. Give it more time.');
      passes(await run(tab,[{do:'expect',text:'주문 목록'}],{timeout_ms:20000}));
      assert.match(await chrome.tool('read',{tab}).then(one=>one.text),/주문 목록/);
    }));
  },

  async '크롬이 탭을 재워도 계속 허용한 사이트의 승인은 새 번호로 이어지고, 개발 화면은 승인하는 동안 재우지 않는다'({chrome,approve,approveShop,run,tabs}) {
    const {tab}=await approve(plain+'approvals?awake'), sleepy=()=>chrome.worker(`chrome.tabs.get(${tab}).then(one=>one.autoDiscardable)`);
    assert.equal(await sleepy(),false);
    const discard=async tab=>{ await chrome.open('about:blank#front'); return chrome.worker(`chrome.tabs.discard(${tab}).then(one=>one.id)`); };
    for(let n=0;n<4;n++) {
      const {tab}=await chrome.tool('new_tab',{url:allowed+'approvals'}), now=await discard(tab);
      assert.notEqual(now,tab);
      assert.equal((await tabs()).find(one=>one.tab===now)?.path,'/approvals');
      assert.match(reasonOf(await run(tab,[{do:'read'}])),/^There is no tab \d+\. It was closed, or Chrome put it to sleep and gave it another number\. Call browser_tabs/);
      // Whatever comes first wakes the page. Chrome gives it no size before its tab comes to the front.
      const [first]=[()=>chrome.tool('read',{tab:now}),()=>chrome.tool('inspect',{tab:now}),()=>run(now,[{do:'click',name:'발송 처리'}],{timeout_ms:500}).then(({failed})=>failed[0]),()=>({})].slice(n);
      assert.match(JSON.stringify(await first()),[/발송 처리/,/no size before its tab comes to the front\. Use show in browser_run/,/no size before its tab comes to the front/,/{}/][n]);
      passes(await run(now,[{do:'click',name:'발송 처리'},{do:'expect',text:'발송됨'}],{show:true}));
      assert.deepEqual((await chrome.tool('close',{tabs:[now]})).closed,[now]);
    }
    await clickIconOf(chrome,plain+'approvals?awake');
    await until(sleepy,'the choice of Chrome');
    const shop=await approveShop('/approvals'), now=await discard(shop.tab);
    assert.deepEqual((await tabs()).filter(one=>[shop.tab,now].includes(one.tab)),[]);
  },

  async '새 탭은 이름을 댄 탭 바로 옆에 연 순서대로 뜨고, 시키지 않은 그룹에는 들어가지 않는다'({chrome,approve}) {
    const {tab}=await approve(plain+'next'), opens=async options=>(await chrome.tool('new_tab',{url:plain+'next',tab,...options})).tab;
    const row=async()=>(await chrome.worker(`chrome.tabs.get(${tab}).then(({windowId})=>chrome.tabs.query({windowId})).then(all=>all.map(one=>[one.id,one.groupId]))`)).map(([id,group])=>group<0 ? id : id+' '+group);
    for(let n=0;n<2;n++) await chrome.open('about:blank#behind');
    const [first,second]=[await opens(),await opens()];
    let all=await row();
    assert.deepEqual(all.slice(all.indexOf(tab),all.indexOf(tab)+3),[tab,first,second]);
    const {group}=await chrome.tool('group',{tabs:[tab],title:'주문'}), inside=[await opens({group}),await opens({group})], outside=await opens();
    all=await row();
    const from=all.indexOf(tab+' '+group);
    assert.deepEqual(all.slice(from,from+6),[...[tab,...inside].map(one=>one+' '+group),first,second,outside]);
  },

  async '탭을 열고 묶고 닫기 전에도 사용자가 고른 만큼 기다리고, 그동안 멈추면 하지 않으며, 이미 닫힌 탭은 지나친다'({chrome,approve,option,press}) {
    const {tab}=await approve(plain+'next'), all=async()=>(await chrome.worker('chrome.tabs.query({})')).map(one=>one.id);
    const made=[];
    for(let n=0;n<3;n++) made.push((await chrome.tool('new_tab',{url:plain+'next?'+n,tab})).tab);
    await option('pace',1000);
    const before=await all();
    for(const [name,options] of [['new_tab',{url:plain+'next',tab}],['group',{tabs:[tab],title:'주문'}],['close',{tabs:made}]]) {
      const going=chrome.tool(name,options);
      await sleep(400);
      await press('pause');
      assert.match((await going).error,/paused/,name);
      await press('pause');
      await sleep(900);
      assert.deepEqual(await all(),before,name);
      assert.equal(await chrome.worker(`chrome.tabs.get(${tab}).then(one=>one.groupId)`),-1,name);
    }
    await chrome.worker(`chrome.tabs.remove(${made[1]})`);
    const begun=Date.now();
    assert.deepEqual(await chrome.tool('close',{tabs:made}),{closed:[made[0],made[2]],already_closed:[made[1]]});
    assert.ok(Date.now()-begun>=1000);
    await option('pace',0);
    assert.deepEqual((await all()).filter(id=>made.includes(id)),[]);
    assert.deepEqual(await chrome.tool('close',{tabs:[made[0]]}),{closed:[],already_closed:[made[0]]});
    assert.match((await chrome.tool('close',{tabs:[tab]})).error,/opened by JUNS/);
  },

  async '아이콘을 눌러 승인하거나 끊어도, 페이지는 사람이 그 안에서 무언가 한 것으로 여기지 않는다'({chrome,approve,run}) {
    // A page where the user did something may open pop-ups for a moment, and Chrome asks before it leaves.
    const {tab,page}=await approve(plain+'approvals'), touched=async()=>{ await sleep(300); return chrome.evaluate(page,'navigator.userActivation.hasBeenActive'); };
    assert.equal(await touched(),false,'approved');
    passes(await run(tab,[{do:'wait',ms:100}],{dialogs:'accept'}));
    await chrome.clickIcon(page);
    assert.equal(await touched(),false,'taken back');
  },

  async '크롬이 떠나도 되는지 묻는 창은 사용자의 것이라고 알리고, 사용자가 답하면 이어서 쓴다'({chrome,approve,run,dialogsOf}) {
    const maybe='The page is still loading, or a dialog is open there that only the user can close.', silent='The page does not answer. It is probably showing a dialog, and only the user can close it.';
    const leaving=' Chrome may be asking "Leave site?". That window always stays with the user.', sent=' The last action may have taken effect, so inspect before repeating it.';
    const early=' Dialogs that a page opens while it loads can be answered only on sites that the user always allows in the side panel, and not on the first page after a move to another site.';
    const seen=[];
    for(const [step,why,arrival] of [
      [{do:'goto',url:plain+'approved'},maybe+leaving,'/approved'],[{do:'reload'},maybe+leaving,'/approvals'],[{do:'back'},maybe+leaving,'/next'],
      [{do:'click',name:'느린 화면'},silent+leaving+sent,'/slowly'],[{do:'goto',url:plain+'approvals?notice'},maybe+early,'/approvals'],
    ]) {
      const {tab,page}=await approve(plain+'next');
      passes(await run(tab,[{do:'goto',url:plain+'approvals?draft'}]));
      // Chrome asks only where the user did something.
      if(arrival!=='/approvals' || step.do==='reload') await chrome.person(page).then(hand=>hand.click('note'));
      seen.push({tab,page,step,why,arrival,shown:await dialogsOf(page,17000)});
    }
    await Promise.all(seen.map(async({tab,page,step,why,arrival,shown})=>{
      const {ok,failed}=await run(tab,[step,{do:'read'}],{timeout_ms:1000,dialogs:'accept'});
      assert.deepEqual([ok,failed[0].error.replace(/ The page is at .*/,'')],[false,why],step.do);
      assert.equal(shown.length,1,step.do);
      await until(()=>chrome.evaluate(page,`location.pathname==='${arrival}'`).catch(()=>false),'the answer of the user',25000);
      passes(await run(tab,[{do:'expect',url:arrival},{do:'read'}]));
    }));
  },
};

// Every one of them has a Chrome to itself. SUITES=1 helps on a busy computer.
const suites=[[writing],[operating],[moving,['--disable-popup-blocking']],[slow,['--host-resolver-rules=MAP *.test 127.0.0.1']],[keyboard],[typing,['--disable-smooth-scrolling']],[managing],[early],[dialogs],[asking],[results],[approving]];
try { await Promise.all(Array.from({length:Number(process.env.SUITES) || 4},async()=>{ while(suites.length) await suite(...suites.shift()); })); }
finally { web.stop(); }
console.log(failures?`실패 ${failures}`:'모두 통과');
process.exitCode=failures?1:0;
