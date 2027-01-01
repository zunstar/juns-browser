import {isLocal,siteOf} from './access.js';

const ko=chrome.i18n.getUILanguage().startsWith('ko');
document.documentElement.lang=ko?'ko':'en';
const strings={
 expand:['새 탭 ↗','Expand ↗'],
 help:['앱별 MCP 설정','MCP setup by app'],
 approve:['일반 HTTPS 탭이나 이 컴퓨터의 개발 화면(localhost)에서 강아지 아이콘을 누르세요. 다시 누르면 해제됩니다.','Click the dog icon on a regular HTTPS page or a local development page. Click again to revoke.'],
 notice:['민감한 페이지는 연결하지 마세요. 결과가 AI 제공자에게 전송될 수 있습니다.','Avoid sensitive pages. Your AI provider may receive tool results.'],
 docs:['설치 안내 열기 ↗','Open setup guide ↗'],
 approved:['승인한 탭','Approved tabs'],activity:['최근 활동','Recent activity'],clear:['기록 지우기','Clear log'],
 checks:['화면 확인','Inspections'],clicks:['클릭','Clicks'],fills:['입력','Text entries'],
 options:['동작 옵션','Options'],
 pace:['동작 전 대기','Delay before each action'],
 paceHint:['누를 곳을 먼저 표시하고, 이만큼 기다린 뒤 실행합니다. 탭을 열고 묶고 닫을 때도 기다립니다.','Outlines the target, waits this long, then acts. Opening, grouping and closing tabs wait too.'],
 typing:['글자 사이 간격','Delay between characters'],
 typingHint:['AI가 글자를 하나씩 입력할 때 씁니다. 자동 완성이 뜨는 입력칸에 맞습니다.','Used when AI types one character at a time, for fields that suggest results.'],
 keepSite:['같은 사이트에서는 승인 유지','Keep approval within the site'],
 keepSiteHint:['새로고침하거나 같은 사이트의 다른 화면으로 이동해도 승인이 풀리지 않습니다. 개발 화면은 이 옵션과 상관없이 유지됩니다.','Reloading or moving to another page of the same site keeps access. Local development pages always keep it.'],
 allowCapture:['화면 캡처 허용','Allow screen capture'],
 allowCaptureHint:['보이는 화면이 그림으로 AI에 전달됩니다. 화면에 있는 개인정보도 함께 전달됩니다.','Your AI receives the visible page as a picture, including any personal data on it.'],
 highlights:['페이지에서 동작 위치 표시','Highlight actions on the page'],
 sites:['계속 허용한 사이트','Allowed sites'],
 sitesHint:['AI가 이 사이트를 새 탭으로 열어 바로 쓸 수 있습니다. 이미 열어 둔 탭은 아이콘을 눌러야 연결됩니다.','AI can open these sites in new tabs and use them at once. Tabs you opened yourself still need the icon.'],
 noSites:['허용한 사이트가 없습니다.','No allowed sites.'],
 allow:['계속 허용','Always allow'],forget:['허용 취소','Remove'],
 none:['없음','None'],atOnce:['한 번에','All at once'],
 privacy:['현재 세션의 성공 횟수와 최근 50건입니다. 입력 내용은 기록하지 않습니다.','Successful actions this session and the last 50 requests. No input text is logged.'],
 pause:['일시정지','Pause'],resume:['재개','Resume'],stop:['전체 해제','Revoke all'],
 revoke:['해제','Revoke'],current:['현재 탭','Current tab'],unshared:['현재 탭 미승인','Current tab not shared'],
 paused:['일시정지됨','Paused'],ready:['탭 승인됨','Access granted'],idle:['승인 대기','Waiting for approval'],
 error:['연결 끊김','Disconnected'],retry:['MCP 서버를 시작한 뒤 강아지 아이콘을 다시 누르세요.','Start the MCP server, then click the dog icon again.'],
 waiting:['승인하려면 HTTPS 탭이나 개발 화면에서 강아지 아이콘을 누르세요.','Click the dog icon on an HTTPS or local development tab to share it.'],
 active:['아이콘을 다시 누르거나 새로고침하면 해제됩니다.','Click the icon again or reload to revoke.'],
 staying:['같은 사이트 안에서는 승인이 유지됩니다. 아이콘을 다시 누르면 해제됩니다.','Access continues within this site. Click the icon again to revoke.'],
 blocked:['새 요청을 차단했습니다. 이미 실행된 동작은 취소되지 않습니다.','New requests are blocked. Actions already dispatched cannot be undone.'],
 empty:['아직 승인한 탭이 없습니다.','No approved tabs.'],quiet:['아직 표시할 활동이 없습니다.','No recent requests.'],
 inspect:['화면 요소 확인','Inspect controls'],fill:['텍스트 입력','Enter text'],click:['클릭','Click'],
 scroll:['스크롤','Scroll'],group:['탭 그룹 정리','Arrange tab group'],open:['새 탭 열기','Open tab'],tabs:['탭 조회','List tabs'],
 read:['화면 글 읽기','Read text'],close:['탭 닫기','Close tab'],capture:['화면 캡처','Capture screen'],
 double_click:['두 번 클릭','Double click'],right_click:['오른쪽 클릭','Right click'],hover:['마우스 올리기','Hover'],
 type:['글자 입력','Type'],select:['목록에서 선택','Select option'],check:['체크','Check'],uncheck:['체크 해제','Uncheck'],
 press:['키 누르기','Press key'],goto:['주소로 이동','Go to address'],back:['뒤로','Back'],forward:['앞으로','Forward'],
 reload:['새로고침','Reload'],expect:['결과 확인','Check result'],finish:['마무리','Finish'],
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
const seconds=ms=>ms/1000+(ko?'초':' s');
for(const [name,values,zero] of [['pace',[0,300,500,1000,2000,3000,5000],'none'],['typing',[0,30,80,150,300],'atOnce']]){
 by(name).append(...values.map(value=>{const option=make('option',value?seconds(value):t(zero));option.value=value;return option;}));
 by(name).onchange=e=>send('setting',{name,value:Number(e.target.value)});
}
const switches=['keepSite','capture','highlights'];
for(const name of switches) by(name).onchange=e=>send('setting',{name,value:e.target.checked});
const total=(counts,...ops)=>String(ops.reduce((sum,op)=>sum+(counts[op]||0),0));
const stays=site=>state.settings.keepSite || isLocal(site) || state.sites.includes(siteOf(site));
function render(){
 if(!state) return;
 const {tabs,paused,failure,counts,history,pending,settings,sites}=state;
 const current=tabs.find(item=>item.id===activeId);
 const status=failure?'error':paused?'paused':current?'ready':'idle';
 put('status',t(status));
 put('local',state.received?t('local'):'LOCAL');
 by('local').className=state.received?'good':'';
 by('status').className=failure?'bad':status==='ready'?'good':'';
 put('current',current?.site||t('unshared'));
 put('hint',t(failure?'retry':paused?'blocked':!current?'waiting':stays(current.site)?'staying':'active'));
 if(failure || first) by('help').open=failure || !tabs.length;
 else if(tabs.length && !hadTabs) by('help').open=false;
 first=false;
 hadTabs=tabs.length>0;
 put('amount',String(tabs.length));
 const key=JSON.stringify([activeId,tabs,sites]);
 if(lastTabs!==key){
  lastTabs=key;
  const rows=tabs.map(({site,id})=>{
   const row=make('li',''),name=make('span',site),button=make('button',t('revoke'));
   name.append(make('small',(id===activeId?t('current')+' · ':'')+'#'+id));
   button.setAttribute('aria-label',t('revoke')+' '+site+' #'+id);
   button.onclick=()=>send('revoke',{id});
   row.append(name);
   if(!sites.includes(siteOf(site))){
    const allow=make('button',t('allow'));
    allow.setAttribute('aria-label',t('allow')+' '+site);
    // Chrome shows its own prompt, and only for a click in this panel.
    allow.onclick=()=>chrome.permissions.request({origins:[siteOf(site)+'/*']});
    row.append(allow);
   }
   row.append(button);
   return row;
  });
  by('tabs').replaceChildren(...(rows.length?rows:[make('li',t('empty'))]));
  const kept=sites.map(site=>{
   const row=make('li',''),button=make('button',t('forget'));
   button.setAttribute('aria-label',t('forget')+' '+site);
   button.onclick=()=>send('forget',{site});
   row.append(make('span',site),button);
   return row;
  });
  by('sites').replaceChildren(...(kept.length?kept:[make('li',t('noSites'))]));
 }
 put('inspect',total(counts,'inspect','read','capture','expect'));
 put('click',total(counts,'click','double_click','right_click','check','uncheck'));
 put('fill',total(counts,'fill','type','select'));
 const running=pending.map(({op,tabIds})=>t(op)+' '+tabIds.map(id=>'#'+id).join(' '));
 put('busy',running.length?t('busy')+' · '+running.join(' / '):'');
 const entries=history.map(({time,op,ok,tabIds=[]})=>{
  const row=make('li','');
  const label=make('span',t(op));
  if(tabIds.length) label.append(make('small',tabIds.map(id=>'#'+id).join(' ')));
  row.append(label,make('time',new Date(time).toLocaleTimeString([], {hour12:false})),
    make('small',t(ok?'ok':'failed'),ok?'good':'bad'));
  return row;
 });
 by('history').replaceChildren(...(entries.length?entries:[make('li',t('quiet'))]));
 by('clear').disabled=!entries.length;
 by('pause').disabled=by('stop').disabled=!state.linked;
 put('pause',t(paused?'resume':'pause'));
 for(const name of switches) by(name).checked=settings[name];
 for(const name of ['pace','typing']) by(name).value=String(settings[name]);
}
let selectionVersion=0;
async function activeTab(){
 const version=++selectionVersion;
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 if(version!==selectionVersion) return;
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
