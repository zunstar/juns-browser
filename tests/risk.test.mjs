import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {FILES} from '../packages/extension/inpage.js';

const page=createContext({getComputedStyle:el=>({position:el.position || 'static'})});
for(const name of FILES) runInContext(readFileSync('packages/extension/'+name,'utf8'),page);

// Just enough of an element to be asked what it is.
function element(tag,text,attributes={},form) {
 const el={tagName:tag.toUpperCase(),textContent:text,type:attributes.type || (tag==='button'?'submit':'text'),value:attributes.value || '',form,isContentEditable:false,outerHTML:attributes.html || '',getRootNode:()=>({}),querySelector:()=>null,querySelectorAll:()=>[],ownerDocument:{URL:'https://shop.example/list?page=2',getElementById:()=>null},
  attributes:Object.keys(attributes).map(name=>({name})),href:attributes.href===undefined ? undefined : new URL(attributes.href,'https://shop.example/list?page=2').href,
  getAttribute:name=>attributes[name] ?? null, hasAttribute:name=>name in attributes,
  matches:selector=>selector.split(',').some(one=>{ const known=one.trim().match(/^(\w*)(?:\[([\w-]+)(?:(\^?)=(\w+))?\])?$/); if(!known) return false; const [,name='',key,start,value]=known, own=attributes[key]; return (!name || name===tag) && (!key || (own!==undefined && (!value || (start ? own.startsWith(value) : own===value)))); }),
  closest:selector=>el.matches(selector) ? el : el.around?.closest(selector) ?? null, contains:other=>{ for(let one=other;one;one=one.around) if(one===el) return true; return false; }};
 return el;
}
const within=(around,el)=>Object.assign(el,{around,parentElement:around});
function formOf(...buttons) {
 const form={elements:buttons.filter(one=>one.type!=='image'),getRootNode:()=>({querySelectorAll:()=>buttons})};
 for(const one of buttons) one.form=form;
 return form;
}
const stops=(el,step={do:'click'},local=false)=>!!runInContext('pageGuards',page).warning(el,{name:el.textContent},step,local);
const button=text=>element('button',text);

test('buttons that spend, send or delete stop, whatever element they are',()=>{
 for(const name of ['결제하기','주문하기','주문 취소','구매 확정','삭제','선택 삭제','회원 탈퇴','보내기','게시','글 게시하기','제출','동의하고 계속','승인','운영 배포','게시글 등록','댓글 등록','리뷰 남기기','주문 확인','Pay by card','Delete list','Delete history','Submit details','Confirm payment','Save and send','Post comment','Pay now','Place order','Delete','Remove item','Send','Submit','Deploy','I agree',
  '주문 일괄 취소','주문 건 전체 취소','발송 일괄 처리','환불 일괄 처리','송금 일괄 실행','주문 자동 취소','환불 완료 처리','게시 중지','배포 중단','현금매수','매도','입찰하기','입사지원','지원하기','납부하기','입금 확인','후원하기','기부하기','선물하기','구독하기','구독 취소','투표하기','서명하기','급여 확정','결재 올리기','반려','롤백','Rollback',
  '휴지통 비우기','장바구니 비우기','채팅방 나가기','데이터 초기화','계정 정지','멤버 내보내기','기록 지우기','항목 제거','네, 삭제할게요','결제할게요','정말 삭제할까요?','구독해지','계약 해지','결제하고 내역 보기','10,000원 결제하기 결제 수단',
  'Book now','Book a table','Reserve','Donate','Place bid','Subscribe','Cancel subscription','Cancel my order','Upgrade now','Close account','Deactivate account','Erase all data','Empty trash','Discard draft','Apply now','Sign document','Sign and send','Vote','Drop table','Reset password','Leave group','Really delete?','delete_forever','delete_outline',
  'Place your order','Place an order','Place your bid','Complete your purchase','Complete order','Confirm your booking','Confirm booking','Confirm order #1001','Finish payment','Make a payment','Make a donation','Renew my subscription','Order 2 items','Order 3 more','Transfer 500 USD','Transfer 500','Refund 20,000원','Start my paid plan','Start membership',
  'Approve time off','Submit time card','Approve date change','Submit status report','Confirm shipping and payment','Process return and refund','세금계산서 발행 및 인쇄','결제 및 영수증 출력','삭제 및 편집','결제 수정 저장','예약 수정 완료','발송 엑셀 업로드','삭제 엑셀 업로드','게시 페이지로 공개'])
  for(const tag of ['button','div','span']) assert.ok(stops(element(tag,name)),tag+' '+name);
 assert.ok(stops(element('input','',{type:'submit',value:'결제'})));
 assert.ok(stops(element('button','',{'aria-label':'삭제'})));
 assert.ok(stops(element('button','',{title:'Delete'})));
});

test('consent stops at every kind of box, however long its text is',()=>{
 const text='[필수] 개인정보 수집 및 이용에 동의합니다. 수집 항목은 이름, 연락처, 주소이며 5년간 보관합니다.';
 for(const role of ['checkbox','switch','menuitemcheckbox']) for(const tag of ['div','button']) {
  assert.equal(stops(element(tag,text,{role}),{do:'check'}),true,role);
  assert.equal(stops(element(tag,text,{role})),true,role);
  assert.equal(stops(element(tag,text,{role}),{do:'uncheck'}),false,role);
  assert.equal(stops(element(tag,'결제 알림 받기',{role}),{do:'check'}),false,role);
 }
});

test('a misleading or missing name does not hide what a button does',()=>{
 assert.ok(stops(element('button','결제하기',{'aria-label':'버튼'})));
 assert.ok(stops(element('button','Go',{title:'Delete'})));
 assert.ok(stops(element('button','',{html:'<button class="b"><i class="icon-trash"></i></button>'})));
 assert.equal(stops(element('button','저장',{html:'<button class="btn-remove-margin">저장</button>'})),false);
});

test('a box that reacts to clicks is not judged by all the text inside it',()=>{
 assert.equal(stops(element('div','고른 상품을 주문하기 전에 배송지와 연락처가 맞는지 한 번 더 확인해 주세요.')),false);
 const box=element('div','주문 관리 결제하기 '+'글'.repeat(60),{onclick:'open()'});
 for(const [name,expected] of [['전체',false],['삭제',true]]) {
  assert.equal(stops(within(box,element('span',name))),expected,name);
 }
});

test('ticking a box stops only for consent, and never presses anything else unasked',()=>{
 const tick=(el,step='check')=>stops(el,{do:step});
 assert.ok(tick(button('결제하기')));
 assert.ok(tick(element('div','삭제',{role:'button'}),'uncheck'));
 const box=name=>element('input','',{type:'checkbox','aria-label':name});
 assert.deepEqual([tick(box('약관에 동의합니다')),tick(box('I agree to the terms')),tick(box('주문 1001')),tick(box('삭제된 항목 보기'))],[true,true,false,false]);
});

test('what is typed in a field neither stops a press nor shows up in the reason',()=>{
 const field=element('input','',{type:'text',value:'결제 부탁드립니다'});
 for(const step of [{do:'click'},{do:'double_click'},{do:'press',key:'Space'}]) assert.equal(stops(field,step),false,step.do);
 for(const more of [{'aria-label':'결제 메모'},{html:'<input class="delete-reason">'}]) assert.equal(stops(element('input','',{type:'text',...more})),false);
 assert.ok(stops(element('input','',{type:'submit',value:'결제'})));
});

test('consent stops whether the box or its label is pressed, however long the text',()=>{
 const text='개인정보 수집 및 이용에 동의합니다. '+'자세한 내용은 아래와 같습니다. '.repeat(5);
 const box=element('input','',{type:'checkbox','aria-label':text}), label=element('label',text), inside=within(label,element('span',text));
 label.control=box;
 for(const el of [box,label,inside]) assert.ok(stops(el),el.tagName);
 const mail=element('label','결제 메모');
 mail.control=element('input','',{type:'text'});
 assert.equal(stops(mail),false);
});

test('a button inside a label is judged by itself',()=>{
 const label=element('label','국민카드 삭제'), inside=element('button','삭제'), icon=element('span','삭제',{onclick:'remove()'});
 label.control=element('input','',{type:'radio'});
 for(const el of [inside,icon]) assert.ok(stops(within(label,el)),el.tagName);
});

test('a button inside a card that can be chosen is judged, and so is the consent around a link',()=>{
 for(const role of ['radio','checkbox','switch','menuitemcheckbox']) {
  const card=element('div','우리집 삭제',{role});
  assert.ok(stops(within(card,button('삭제'))),role);
  assert.equal(stops(within(card,element('span','우리집'))),false,role);
  assert.equal(stops(within(card,button('주소 보기'))),false,role);
 }
 const terms=element('div','이용약관 동의',{role:'checkbox'}), link=within(terms,element('a','이용약관 동의',{href:'/terms'}));
 assert.ok(stops(link));
 assert.equal(stops(within(element('div','결제 메뉴',{onclick:'close()'}),element('div','결제 알림 받기',{role:'checkbox'}))),false);
});

test('a button that is named by a picture, by another element or by Chrome stops too',()=>{
 const picture=(alt,text='',more)=>Object.assign(element('button',text,more),{querySelectorAll:()=>[element('img','',{alt})]});
 const pay=picture('결제하기'), image=within(pay,element('img','',{alt:'결제하기'}));
 for(const el of [pay,image]) assert.ok(stops(el),el.tagName);
 assert.equal(stops(picture('장바구니 보기')),false);
 assert.ok(stops(picture('결제하기','10,000원')));
 // A picture called "bin" says less than the code of the button around it.
 assert.ok(stops(picture('bin','',{html:'<button class="btn-trash"><span role="img" aria-label="bin"></span></button>'})));
 const labelled=Object.assign(element('button','',{'aria-labelledby':'pay'}),{ownerDocument:{getElementById:()=>element('span','결제하기')}});
 assert.ok(stops(within(labelled,element('span',''))));
 const press=button=>stops(element('input','',{type:'text'},formOf(button)),{do:'press',key:'Enter'});
 for(const one of [pay,labelled,element('input','',{type:'image',alt:'결제하기'}),element('input','',{type:'submit'})]) assert.ok(press(one),one.tagName);
 assert.ok(stops(element('input','',{type:'submit'})));
 for(const one of [element('input','',{type:'submit',value:''}),element('input','',{type:'reset'}),element('input','',{type:'submit',value:'검색'})]) assert.equal(stops(one),false);
});

test('a component with its name on the outside and an icon inside stops',()=>{
 const host=name=>{
  const icon=button(''), root={elementsFromPoint:()=>[icon],querySelectorAll:()=>[icon],contains:()=>true};
  return Object.assign(element('pay','',{role:'button'}),{textContent:name,shadowRoot:root,checkVisibility:()=>true,getClientRects:()=>[{x:0,y:0,width:20,height:20}]});
 };
 assert.ok(stops(host('결제하기')));
 for(const name of ['결제 내역','장바구니와 결제하기를 한 화면에서 볼 수 있는 새로운 주문 화면을 지금 바로 열어 보세요']) assert.equal(stops(host(name)),false,name);
});

test('a picture that is a component of its own does not hide the button around it',()=>{
 const picture=around=>{ const host=within(around,element('my-icon','')), inner=Object.assign(element('svg',''),{getRootNode:()=>({host})}); return [host,inner]; };
 for(const [around,expected] of [[button('결제하기'),true],[button('저장'),false],[element('div','전체 동의',{role:'checkbox'}),true]])
  for(const el of picture(around)) assert.equal(stops(el),expected,around.textContent+' '+el.tagName);
});

test('marks without a width do not hide what a button does',()=>{
 for(const name of ['Dele\u00adte account','삭\u200b제','Pay\u00a0now']) assert.ok(stops(button(name)),name);
 assert.ok(stops(element('input','',{type:'text',placeholder:'메\u200b시지 입력'}),{do:'press',key:'Enter'}));
});

test('Korean words that are spread out stop as well',()=>{
 for(const name of ['결 제 하 기','삭 제','삭\u3164제','이 글 삭 제','주 문']) assert.ok(stops(button(name)),name);
 for(const name of ['확 인','취 소','주문 이 력','저 장']) assert.equal(stops(button(name)),false,name);
});

test('a picture in an element with a handler of its own is judged by the words around it',()=>{
 const icon=(...around)=>around.reduceRight((inside,one)=>within(one,inside),element('svg',''));
 for(const [name,expected] of [['구매하기',true],['계정 삭제',true],['장바구니',false],['고른 상품을 주문하기 전에 배송지와 연락처가 맞는지 한 번 더 확인해 주세요.',false]]) {
  assert.equal(stops(icon(element('div',name))),expected,name);
  assert.equal(stops(icon(element('li',name,{role:'option'}),element('i',''))),expected,name);
 }
 const trash=within(element('div','우리집'),element('i','',{html:'<i class="icon-trash"></i>'}));
 assert.ok(stops(trash));
 assert.equal(stops(within(element('td','주문 1001'),button(''))),false);
});

test('consent stops when only another label or element names the box',()=>{
 const box=element('input','',{type:'checkbox'}), labels=[element('label','약관에 동의합니다'),element('label','보기')];
 Object.assign(box,{labels});
 for(const label of labels) { label.control=box; assert.ok(stops(label),label.textContent); }
 const drawn=Object.assign(element('div','',{role:'checkbox','aria-labelledby':'terms'}),{ownerDocument:{getElementById:()=>element('p','약관에 동의합니다')}});
 assert.ok(stops(within(drawn,element('i',''))));
});

test('taking a mark away stops where it may set all of them first',()=>{
 const all=more=>Object.assign(element('input','',{type:'checkbox','aria-label':'전체 동의'}),more);
 assert.deepEqual([{checked:true},{checked:false},{checked:false,indeterminate:true}].map(more=>stops(all(more),{do:'uncheck'})),[false,false,true]);
 assert.deepEqual(['true','mixed'].map(state=>stops(element('div','전체 동의',{role:'checkbox','aria-checked':state}),{do:'uncheck'})),[false,true]);
});

test('an arrow key stops where it may choose a consent',()=>{
 const group=names=>{ const all=names.map(name=>element('input','',{type:'radio',name:'terms','aria-label':name})); for(const one of all) { one.name='terms'; one.matches=selector=>selector==='input[type=radio]'; one.getRootNode=()=>({querySelectorAll:()=>all}); } return all; };
 for(const [names,expected] of [[['아니요','약관에 동의'],true],[['카드','계좌'],false]]) for(const key of ['ArrowRight','ArrowUp']) assert.equal(stops(group(names)[0],{do:'press',key}),expected,names[1]);
 assert.equal(stops(group(['아니요','약관에 동의'])[0],{do:'press',key:'Tab'}),false);
 const drawn=['아니요','동의함'].map(name=>element('div',name,{role:'radio'})), around=element('div','',{role:'radiogroup'});
 around.querySelectorAll=()=>drawn;
 assert.ok(stops(within(around,drawn[0]),{do:'press',key:'ArrowDown'}));
});

test('names of lists, states and menus do not stop',()=>{
 for(const name of ['주문 관리','주문 목록','결제 내역','결제수단','게시판','게시글 12','발송 대기','승인된 요청','삭제된 항목','신청서 작성','주문번호','결제일','구매후기','구매 후기','결제완료','환불 완료','미승인','주문/배송','Order ID','Next post','View post','Payment method','저장','검색','다음','취소','닫기','Order history','Order details','Save','Cancel','Next','Sort order by','Postpone','Payments',
  '엑셀 내보내기','내보내기','주문배송조회','주문 취소 내역','환불 신청 내역 보기','환불 정책','주문 많은 순','예약 가능한 날짜','충전기','결제 예정','검색어 삭제','필터 삭제','필터 초기화','초기화','지우기','교환/환불','취소·교환·반품','배송/교환/환불','구독 관리','구독자 12명','구독 중','투표 결과','입금 계좌','출금 한도','후원 내역','미확정','탈퇴 회원 12명','발송 중인 상품','결제일을 고르세요','반려동물 용품','고객 지원','로그아웃','일시정지','나가기',
  'View order','Track order','My order','Order #1001','Order 1001','Refund policy','File transfer','Bank transfer','Remove filter','Remove all filters','Sign in','Sign up','Sign-out','Current bid','Bid history','Apply filters','Reset','Booking','Book list','Empty','Leave a review',
  '주문 검색','예약 검색','주문 찾기','주문 엑셀 다운로드','결제 내역 다운로드','신청 내역 엑셀','주문 필터','삭제된 글 보기','결제창 닫기','결제 화면으로','신청 페이지','Search order','Publish date','Approve date','Submit status','Order 2','Order 1001 details','Your order','Complete order history','Confirm payment method','Payment #12','Refund #3','Complete profile','Confirm email','Make a plan','Back to order','Payment and shipping','Shipping & payment','구매 가이드','주문 수정','주문 수정하기','신청서 편집','주문 내역 인쇄','발송 출력','Start my plan','Start'])
  for(const tag of ['button','div']) assert.equal(stops(element(tag,name)),false,tag+' '+name);
});

test('a link stops only when it deletes or acts like a button',()=>{
 const link=(text,more)=>element('a',text,{href:'/x',...more});
 for(const name of ['주문하기','Buy']) assert.equal(stops(link(name)),false,name);
 assert.ok(stops(link('삭제')));
 assert.ok(stops(link('Delete')));
 assert.ok(stops(link('주문하기',{onclick:'order()'})));
 assert.ok(stops(link('구매',{href:'#'})));
 assert.ok(stops(link('결제',{href:'javascript:pay()'})));
 for(const more of [{href:''},{href:'?page=2'},{href:'https://shop.example/list?page=2#'},{'data-turbo-method':'post'},{'ng-click':'pay()'},{'data-confirm':'결제할까요?'}]) assert.ok(stops(link('결제하기',more)),JSON.stringify(more));
 for(const more of [{href:'?page=3'},{class:'button'}]) assert.equal(stops(link('결제하기',more)),false,JSON.stringify(more));
});

test('a link to another page of an app that keeps its pages behind the number sign only leads there',()=>{
 const link=(text,href,more)=>stops(element('a',text,{href,...more}));
 for(const href of ['#','#!','#/','#!/']) assert.equal(link('결제하기',href),true,href);
 for(const href of ['#/orders','#!/orders','/list?page=2#/orders']) assert.deepEqual([link('주문',href),link('주문 삭제',href),link('주문',href,{onclick:'order()'})],[false,true,true],href);
});

test('keys stop only where they would press such a button',()=>{
 const pay=button('결제하기'), form=formOf(pay), field=element('input','',{type:'text'},form);
 const press=(el,key)=>stops(el,{do:'press',key});
 assert.deepEqual([press(pay,'Enter'),press(pay,'Space'),press(pay,'Tab'),press(field,'Enter'),press(field,'Space')],[true,true,false,true,false]);
 const letter=element('textarea','');
 assert.deepEqual(['Enter','Control+Enter','Meta+Enter','Alt+Enter','Control+Shift+Enter','Shift+Meta+Enter','Shift+Enter','Space','Control+a'].map(key=>press(letter,key)),[true,true,true,true,true,true,false,false,false]);
 assert.equal(press(element('input','',{type:'text',placeholder:'메시지 입력'}),'Shift+Enter'),true);
 assert.equal(press(element('input','',{type:'text'}),'Enter'),false);
 assert.equal(press(element('input','',{type:'text'}),'Control+Enter'),true);
 for(const [name,expected] of [['메시지 입력',true],['댓글을 남겨 주세요',true],['Write a reply',true],['상품명 검색',false],['Search messages',false],['이름',false]])
  assert.equal(press(element('input','',{type:'text',placeholder:name}),'Enter'),expected,name);
 assert.equal(stops(pay,{do:'hover'}),false);
});

test('Enter submits from boxes, dates and lists as well, but not from buttons',()=>{
 const press=(el,key)=>stops(el,{do:'press',key}), form=formOf(button('결제하기'));
 for(const [tag,type] of [...['checkbox','radio','date','number','range'].map(type=>['input',type]),['select']]) {
  assert.equal(press(element(tag,'',{type},form),'Enter'),true,type);
  assert.equal(press(element(tag,'',{type},formOf(button('검색'))),'Enter'),false,type);
  assert.equal(press(element(tag,'',{type},form),'Space'),false,type);
 }
 assert.equal(press(element('select',''),'Enter'),false);
 const consent=element('input','',{type:'checkbox','aria-label':'약관에 동의합니다'});
 assert.deepEqual([press(consent,'Enter'),press(consent,'Space'),press(consent,'Control+Enter')],[false,true,false]);
 for(const el of [element('input','',{type:'button',value:'닫기'},form),element('button','닫기',{type:'button'},form)]) assert.equal(press(el,'Enter'),false,el.tagName);
});

test('consent and local pages lift the stop, and the name shows no personal data',()=>{
 assert.equal(stops(button('결제하기'),{do:'click',confirmed:true}),false);
 assert.equal(stops(button('결제하기'),{do:'click',confirmed:'yes'}),true);
 assert.equal(stops(button('결제하기'),{do:'click'},true),false);
 const text=runInContext('pageGuards',page).warning(button('kim@example.com 삭제'),{name:'kim@example.com 삭제'},{do:'click'},false);
 assert.match(text,/"\[hidden\] 삭제" may be hard to undo/);
});

test('an icon without words is judged by the hint of the box that reacts to it',()=>{
 for(const hint of ['title','aria-label']) {
  assert.ok(stops(within(element('div','',{onclick:'go()',[hint]:'삭제'}),element('svg',''))),hint);
  assert.equal(stops(within(element('div','',{onclick:'go()',[hint]:'펼치기'}),element('svg',''))),false,hint);
 }
});

test('a field whose name sounds like a purchase can be opened and moved through',()=>{
 for(const type of ['date','color','range','number']) assert.equal(stops(element('input','',{type,'aria-label':'발송 예정'})),false,type);
 assert.equal(stops(within(element('div','결제',{onclick:'go()'}),element('textarea','')),{do:'press',key:'Space'}),false);
 for(const key of ['ArrowDown','ArrowUp']) assert.equal(stops(element('div','결제 내역'),{do:'press',key}),false,key);
});

test('a field with a harmless button of its own is no chat',()=>{
 assert.equal(stops(element('input','',{type:'text',placeholder:'메시지 제목'},formOf(button('저장'))),{do:'press',key:'Enter'}),false);
});

test('the reason tells how to break a line only where that is possible, and keeps names short',()=>{
 const why=(el,step)=>runInContext('pageGuards',page).warning(el,{name:el.textContent},step,false);
 assert.match(why(element('textarea',''),{do:'press',key:'Enter'}),/^Enter may send .*For a line break, press Shift\+Enter\.$/);
 assert.match(why(element('input','',{type:'text',placeholder:'메시지 입력'}),{do:'press',key:'Enter'}),/^Enter may send .*then repeat this with confirmed\.$/);
 assert.equal(why(button('결제하기 '+'가'.repeat(100)),{do:'click'}).split('"')[1].length,60);
});

test('words that only begin or end like a risky one do not stop, not even at a link or a box',()=>{
 for(const name of ['건강해지는 아침 습관','영어와 친해지기','깨끗해지는 세제','얼룩 제거 세제']) assert.equal(stops(element('a',name,{href:'/x'})),false,name);
 const box=name=>stops(element('input','',{type:'checkbox','aria-label':name}),{do:'check'});
 for(const name of ['겨울 운동의 효과','아동의 권리','활동의 기록','공동의 목표']) assert.equal(box(name),false,name);
 for(const name of ['약관동의','개인정보 제공동의','전체동의','필수동의','보호자동의','결제동의','동의함','I consent','Accept all']) assert.equal(box(name),true,name);
});

test('questions and the choice of no do not stop',()=>{
 for(const name of ['환불은 언제 되나요?','주문을 취소하고 싶어요','결제는 어떻게 하나요?','How do I cancel my order?','Can I delete my account?']) assert.equal(stops(button(name)),false,name);
 for(const name of ['동의하지 않고 계속','삭제하지 않기','삭제 안 함','보내지 않기','미동의','동의 거부',"Don't delete",'Don\u2019t send','Do not agree','I disagree']) assert.equal(stops(button(name)),false,name);
 for(const name of ['동의하지 않음','동의 안 함','미동의','비동의','부동의','I disagree','I do not agree','I don\u2019t accept']) for(const step of ['check','click']) assert.equal(stops(element('input','',{type:'radio','aria-label':name}),{do:step}),false,name);
 // The other half of the text still counts.
 for(const name of ['보내지 않은 메시지 삭제','동의하지 않으면 탈퇴',"Don't wait, buy now"]) assert.ok(stops(button(name)),name);
});

test('what only opens something does not stop',()=>{
 for(const more of [{role:'tab'},{'aria-expanded':'false'},{'aria-haspopup':'dialog'}]) assert.equal(stops(element('button','주문하기',more)),false,JSON.stringify(more));
 assert.equal(stops(element('summary','환불')),false);
 const jump=(href,more)=>Object.assign(element('a','환불',{href,...more}),{ownerDocument:{URL:'https://shop.example/list?page=2',getElementById:id=>id==='refund' ? {} : null}});
 assert.deepEqual([stops(jump('#refund')),stops(jump('#other')),stops(jump('#refund',{onclick:'refund()'})),stops(jump('#%'))],[false,true,true,true]);
});

test('a button without letters is judged by the code around its icon',()=>{
 const drawn=(text,html,more)=>stops(element('button',text,{html,...more}));
 for(const [text,html] of [['\u{1F5D1}\uFE0F','<button>\u{1F5D1}\uFE0F</button>'],['×','<button class="btn-delete">×</button>'],['','<button class="btn_del"></button>'],['','<button class="btnDel"></button>'],['','<button><i class="icon-bin"></i></button>'],['','<button><img src="/img/btn_del.gif"></button>'],['','<button wire:click="delete(3)"><svg></svg></button>'],
  ['','<button class="send-btn"><svg></svg></button>'],['','<button><svg class="lucide lucide-send"></svg></button>'],['➤','<button class="fa fa-paper-plane">➤</button>'],['×','<button onclick="removeItem(3)">×</button>']]) assert.ok(drawn(text,html),html);
 for(const [text,html] of [['×','<button class="close" onclick="this.closest(\'.pop\').remove()">×</button>'],['','<button onclick="removeFilter()"><svg></svg></button>'],['','<button class="model-viewer"></button>'],['','<button class="cabin"></button>'],['','<button class="sender"></button>'],['','<button style="background:url(data:image/png;base64,AA+del+bin/9)"></button>'],['3','<button class="btn-delete">3</button>']]) assert.equal(drawn(text,html),false,html);
});

test('the icon in the slot of a component counts as well',()=>{
 const inside=(text,html)=>{ const host=element('ion-button',text,{html}); return Object.assign(button(''),{getRootNode:()=>({host})}); };
 assert.ok(stops(inside('','<ion-button><ion-icon name="trash-outline"></ion-icon></ion-button>')));
 assert.equal(stops(inside('','<ion-button><ion-icon name="add"></ion-icon></ion-button>')),false);
 // Beside other words the icon may belong to them.
 assert.equal(stops(inside('할 일 목록','<my-list><i class="icon-trash"></i>할 일 목록</my-list>')),false);
});

test('a link stops when its address is the deed',()=>{
 const link=(text,href)=>stops(element('a',text,{href,html:`<a href="${href}">${text}</a>`}));
 for(const [name,href] of [['주문 취소','/order/cancel.do?no=1001'],['구매 확정','/order/confirm.do?no=1001'],['승인','approve.do?seq=31'],['×','/board/del.php?no=3'],['환불','/admin/refund.php?no=3'],['구독 취소','/mypage/unsubscribe?plan=3'],['장바구니 비우기','/cart/clear'],['주문 취소','/order/orderCancel.do'],['승인','/doc?mode=approve']]) assert.ok(link(name,href),href);
 for(const [name,href] of [['주문하기','/order/new'],['취소/환불 안내','/help/cancel-refund'],['승인','/doc/31'],['주문','/models/delta']]) assert.equal(link(name,href),false,href);
});

test('in a window that says there is no way back only no goes without asking',()=>{
 const around=(tag,text,more,name)=>within(element(tag,text,more),button(name)), said='파일을 지울까요? 이 작업은 되돌릴 수 없습니다. 취소 확인';
 for(const [tag,more] of [['div',{role:'dialog'}],['div',{role:'alertdialog'}],['dialog',{}],['div',{'aria-modal':'true'}]]) {
  assert.ok(stops(around(tag,said,more,'확인')),JSON.stringify(more));
  for(const name of ['취소','닫기','아니요','아니요, 둘게요','Cancel','No','Keep it','×','']) assert.equal(stops(around(tag,said,more,name)),false,name);
 }
 assert.ok(stops(around('div',said,{role:'dialog'},'취소하기')));
 for(const text of ['This action cannot be undone.','You can\u2019t undo this.','It will be permanently removed.','영구적으로 삭제돼요','한 번 지우면 복구할 수 없어요']) assert.ok(stops(around('div',text,{role:'dialog'},'OK')),text);
 assert.equal(stops(around('div','저장할까요?',{role:'dialog'},'확인')),false);
 assert.equal(stops(around('div',said,{},'확인')),false);
 assert.ok(stops(within(Object.assign(element('div',said),{position:'fixed'}),button('확인'))));
 // A page of settings may say so about one of many buttons.
 assert.equal(stops(around('div',said+' 설정'.repeat(200),{role:'dialog'},'확인')),false);
});

test('a button that only says 등록 stops beside something to publish',()=>{
 const beside=(name,...fields)=>{ const form={elements:[],getRootNode:()=>({querySelectorAll:()=>[]}),querySelectorAll:()=>fields}; return Object.assign(button(name),{form}); };
 const letter=element('textarea',''), comment=element('input','',{type:'text',placeholder:'댓글을 입력하세요'}), code=element('input','',{type:'text',placeholder:'쿠폰 번호'});
 for(const name of ['등록','등록하기','남기기','올리기','Comment','Reply']) assert.deepEqual([stops(beside(name,letter)),stops(beside(name,code,comment)),stops(beside(name,code)),stops(beside(name))],[true,true,false,false],name);
 const box=Object.assign(element('div','등록'),{querySelectorAll:()=>[letter]});
 assert.ok(stops(within(box,button('등록'))));
 assert.equal(stops(beside('저장',letter)),false);
});

test('an option that deletes stops where a button would',()=>{
 const list=(name,...labels)=>Object.assign(element('select','',{'aria-label':name}),{options:labels.map((label,at)=>Object.assign(element('option',label),{label,value:String(at)}))});
 const picks=(el,value,more)=>stops(el,{do:'select',value,...more}), bulk=list('벌크 작업 선택','벌크 작업','복구','영구적으로 삭제하기','삭제');
 assert.deepEqual([picks(bulk,'영구적으로 삭제하기'),picks(bulk,'2'),picks(bulk,'삭제'),picks(bulk,'복구'),picks(bulk,'없는 것'),picks(bulk,'삭제',{confirmed:true})],[true,true,true,false,false,false]);
 const state=list('상태','전체','삭제','탈퇴','삭제됨');
 assert.deepEqual(['전체','삭제','탈퇴','삭제됨'].map(value=>picks(state,value)),[false,false,false,false]);
 assert.ok(picks(list('Action','Delete selected orders'),'Delete selected orders'));
});

test('an arrow key on a list stops where it would choose what a step may not choose',()=>{
 const list=(at,name='일괄 작업')=>{ const options=['선택','복사','삭제','옮기기'].map((label,index)=>Object.assign(element('option',label),{label,index,value:label})); return Object.assign(element('select','',{'aria-label':name}),{options,selectedIndex:at}); };
 for(const [at,key,expected] of [[0,'ArrowDown',false],[1,'ArrowDown',true],[1,'ArrowUp',false],[3,'ArrowUp',true],[3,'ArrowDown',false],[1,'Shift+ArrowDown',true],[1,'ArrowRight',false],[1,'Tab',false]]) assert.equal(stops(list(at),{do:'press',key}),expected,at+' '+key);
 assert.equal(stops(list(1),{do:'press',key:'ArrowDown',confirmed:true}),false);
 assert.equal(stops(list(1,'상태'),{do:'press',key:'ArrowDown'}),false);
});

test('a key that goes to a menu is judged by the item it stands on, and one that deletes stops',()=>{
 const items={edit:element('div','수정',{role:'menuitem'}),gone:element('div','삭제',{role:'menuitem'})};
 const menu=at=>Object.assign(element('div','수정 삭제',{role:'menu','aria-activedescendant':at}),{getRootNode:()=>({getElementById:id=>items[id] ?? null})});
 for(const key of ['Enter','Space']) assert.deepEqual([stops(menu('edit'),{do:'press',key}),stops(menu('gone'),{do:'press',key})],[false,true],key);
 // Enter in a field still sends its form, also while a suggestion is marked.
 const city=Object.assign(element('input','',{type:'text','aria-activedescendant':'edit'},formOf(button('결제하기'))),{getRootNode:()=>({getElementById:id=>items[id]})});
 assert.ok(stops(city,{do:'press',key:'Enter'}));
 const file=element('li','계약서.pdf',{role:'option'}), field=element('input','',{type:'text'});
 for(const key of ['Delete','Backspace','Meta+Backspace','Shift+Delete']) assert.deepEqual([stops(file,{do:'press',key}),stops(field,{do:'press',key}),stops(file,{do:'press',key,confirmed:true})],[true,false,false],key);
 assert.match(runInContext('pageGuards',page).warning(file,{name:'계약서.pdf'},{do:'press',key:'Delete'},false),/^Delete may remove what is chosen here, so nothing was pressed\./);
});

test('Enter is held back in a chat whose send button is only an icon, and not in a box for searching',()=>{
 const press=el=>stops(el,{do:'press',key:'Enter'}), field=(hint,form)=>element('input','',{type:'text',placeholder:hint},form);
 const icon=html=>formOf(element('button','',{type:'submit',html}));
 assert.ok(press(field('메시지를 입력하세요',icon('<button><svg></svg></button>'))));
 assert.ok(press(field('이름',icon('<button><svg class="lucide-send"></svg></button>'))));
 assert.equal(press(field('이름',icon('<button><svg class="lucide-arrow"></svg></button>'))),false);
 for(const hint of ['쪽지를 입력하세요','대화를 입력하세요','내용을 입력하세요','무엇이든 물어보세요','한마디 남겨 주세요','Say something...','Ask anything','Type here...','Write something']) assert.ok(press(field(hint)),hint);
 const search=(more,...around)=>within(element('form','',...around),element('textarea','',more));
 for(const el of [search({role:'combobox'}),search({role:'searchbox'}),search({},{role:'search'}),search({'aria-label':'검색'})]) assert.equal(press(el),false);
 assert.ok(press(search({role:'combobox',placeholder:'메시지를 입력하세요'})));
});
