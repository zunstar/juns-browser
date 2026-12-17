const ko=chrome.i18n.getUILanguage().startsWith('ko');
document.documentElement.lang=ko?'ko':'en';
const strings={
 expand:['새 탭 ↗','Expand ↗'],
 help:['설치 및 연결 확인','Setup and diagnostics'],
 install:['Node.js를 설치하고 아래 명령으로 설치 경로와 확장 ID를 확인하세요.','Install Node.js and run the command below to check the installation path and extension ID.'],
 start:['AI 앱에 MCP 서버를 등록하고 시작하세요. 명령은 npx, 인수는 -y @zunstar/browser@alpha 입니다.','Add and start the MCP server in your AI app. Command: npx. Arguments: -y @zunstar/browser@alpha.'],
 approve:['일반 HTTPS 탭에서 강아지 아이콘을 누르세요. 다시 누르거나 새로고침하면 해제됩니다.','Click the dog icon on a regular HTTPS page. Click again or reload to revoke.'],
 verify:['AI 앱에 browser_tabs 실행을 요청하고 아래 활동에 탭 조회가 표시되는지 확인하세요.','Ask your AI app to run browser_tabs and check for a tab list request below.'],
 notice:['민감한 페이지는 연결하지 마세요. 결과가 AI 제공자에게 전송될 수 있습니다.','Avoid sensitive pages. Your AI provider may receive tool results.'],
 docs:['설치 안내 열기 ↗','Open setup guide ↗'],
 approved:['승인한 탭','Approved tabs'],activity:['최근 활동','Recent activity'],clear:['기록 지우기','Clear log'],
 checks:['화면 확인','Inspections'],clicks:['클릭','Clicks'],fills:['입력','Text entries'],
 highlight:['페이지에서 동작 위치 표시','Highlight actions on the page'],
 privacy:['현재 세션의 성공 횟수와 최근 50건입니다. 입력 내용은 기록하지 않습니다.','Successful actions this session and the last 50 requests. No input text is logged.'],
 pause:['일시정지','Pause'],resume:['재개','Resume'],stop:['전체 해제','Revoke all'],
 revoke:['해제','Revoke'],current:['현재 탭','Current tab'],unshared:['현재 탭 미승인','Current tab not shared'],
 paused:['일시정지됨','Paused'],ready:['탭 승인됨','Access granted'],idle:['승인 대기','Waiting for approval'],
 error:['연결 끊김','Disconnected'],retry:['MCP 서버를 시작한 뒤 강아지 아이콘을 다시 누르세요.','Start the MCP server, then click the dog icon again.'],
 waiting:['승인하려면 HTTPS 탭에서 강아지 아이콘을 누르세요.','Click the dog icon on an HTTPS tab to share it.'],
 active:['아이콘을 다시 누르거나 새로고침하면 해제됩니다.','Click the icon again or reload to revoke.'],
 blocked:['새 요청을 차단했습니다. 이미 실행된 동작은 취소되지 않습니다.','New requests are blocked. Actions already dispatched cannot be undone.'],
 empty:['아직 승인한 탭이 없습니다.','No approved tabs.'],quiet:['아직 표시할 활동이 없습니다.','No recent requests.'],
 inspect:['화면 요소 확인','Inspect controls'],fill:['텍스트 입력','Enter text'],click:['버튼 클릭','Click button'],
 scroll:['스크롤','Scroll'],group:['탭 그룹 만들기','Group tabs'],open:['새 탭 열기','Open tab'],tabs:['탭 조회','List tabs'],
 unknown:['알 수 없는 요청','Unknown request'],ok:['성공','Done'],failed:['실패','Failed'],busy:['처리 중','Running'],
 offline:['패널 다시 연결 중','Reconnecting panel'],local:['요청 수신됨','Request received']
};
const t=key=>strings[key][ko?0:1];
const by=id=>document.getElementById(id);
const put=(id,text)=>{by(id).textContent=text;};
function make(tag,text,cls=''){
 const node=document.createElement(tag);
 node.textContent=text;
 node.className=cls;
 return node;
}
for(const n of document.querySelectorAll('[data-t]')) n.textContent=t(n.dataset.t);
put('version','v'+chrome.runtime.getManifest().version);
let state,activeId,port,first=true,lastTabs,hadTabs=false;
function send(op,extra={}){port?.postMessage({op,...extra});}
by('pause').onclick=()=>send(state.paused?'resume':'pause');
by('stop').onclick=()=>send('stop');
by('clear').onclick=()=>send('clear');
by('highlights').onchange=e=>send('highlights',{enabled:e.target.checked});
function render(){
 if(!state) return;
 const {tabs,paused,failure,counts,history,pending}=state;
 const current=tabs.find(item=>item.id===activeId);
 const status=failure?'error':paused?'paused':tabs.length?'ready':'idle';
 put('status',t(status));
 put('local',state.received?t('local'):'LOCAL');
 by('local').className=state.received?'good':'';
 by('status').className=failure?'bad':status==='ready'?'good':'';
 put('current',current?.site||t('unshared'));
 put('hint',t(failure?'retry':paused?'blocked':current?'active':'waiting'));
 if(failure || first) by('help').open=failure || !tabs.length;
 else if(tabs.length && !hadTabs) by('help').open=false;
 first=false;
 hadTabs=tabs.length>0;
 put('amount',String(tabs.length));
 const key=JSON.stringify([activeId,tabs]);
 if(lastTabs!==key){
  lastTabs=key;
  const rows=tabs.map(({site,id})=>{
   const row=make('li',''),name=make('span',site),button=make('button',t('revoke'));
   name.append(make('small',(id===activeId?t('current')+' · ':'')+'#'+id));
   button.setAttribute('aria-label',t('revoke')+' '+site+' #'+id);
   button.onclick=()=>send('revoke',{id});
   row.append(name,button);
   return row;
  });
  by('tabs').replaceChildren(...(rows.length?rows:[make('li',t('empty'))]));
 }
 for(const op of ['inspect','click','fill']) put(op,String(counts[op]||0));
 put('busy',pending.length?t('busy')+' · '+t(pending[0]):'');
 const entries=history.map(({time,op,ok})=>{
  const row=make('li','');
  row.append(make('span',t(op)),make('time',new Date(time).toLocaleTimeString([], {hour12:false})),
    make('small',t(ok?'ok':'failed'),ok?'good':'bad'));
  return row;
 });
 by('history').replaceChildren(...(entries.length?entries:[make('li',t('quiet'))]));
 by('clear').disabled=!entries.length;
 by('pause').disabled=by('stop').disabled=!tabs.length;
 put('pause',t(paused?'resume':'pause'));
 by('highlights').checked=state.highlights;
}
async function activeTab(){
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 activeId=tab?.id;
 render();
}
chrome.tabs.onActivated.addListener(activeTab);
activeTab();
function connect(){
 port=chrome.runtime.connect({name:'panel'});
 port.onMessage.addListener(next=>{state=next;render();});
 port.onDisconnect.addListener(()=>{
  port=null;
  state=null;
  put('status',t('offline'));
  by('pause').disabled=by('stop').disabled=true;
  setTimeout(connect,1000);
 });
}
connect();
