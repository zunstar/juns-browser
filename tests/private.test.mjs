import test from 'node:test';
import assert from 'node:assert/strict';
import '../packages/extension/private.js';

test('personal numbers and addresses are hidden, ordinary numbers stay',()=>{
 for(const text of ['kim@example.com','010-1234-5678','01012345678','010 123 4567','+82 10-1234-5678','900101-1234567','1234-5678-9012-3456','1234 5678 9012 345','010 - 1234 - 5678','(010)1234-5678','(+82)10-1234-5678','+82(0)10-1234-5678','HP010-1234-5678','010.1234.5678','0507-1234-5678','(+82)507-1234-5678','900101 1234567','3782 822463 10005',
  '821012345678','82-10-2222-3333','82 10 1234 5678','+8201012345678','00821012345678','010)1234-5678','900101 - 1234567','1234 - 5678 - 9012 - 3456','kim @ example.com','kim.cheolsu @naver.com','kim@회사.한국','kim@exam…','kim@exam...'])
  assert.equal(hidePrivate(`(${text})`).includes('[hidden]'),true,text);
 for(const text of ['2026-12-31','8801234567890','12,345원','02-123-4567','주문 20261231-0001','v1.2.3','127.0.0.1:3000','1010-1234-5678','2026-01-10 1234-5678','010-12-3456','https://video.example/@channel/live','(@kim)','202613 1234567','1577-1234',
  'actions/checkout@v4','react@18.2.0','+ lodash@4.17.21','postgres@15','주간 회의@3층','저녁 7시@홍대입구역','@angular/core','문의 @kim','thanks @john.doe','123456 - 7890123','8212345678','주문 82112345678']) assert.equal(hidePrivate(text),text);
 assert.equal(hidePrivate('담당 010-1234-5678, 010-9876-5432'),'담당 [hidden], [hidden]');
});

test('marks without a width, other hyphens and other blanks do not lay a value open',()=>{
 for(const text of ['010\u200b-1234-5678','010-12\u200b34-5678','010\u2060-1234-5678','\u200e010\u20111234\u20115678','010\u20131234\u20135678','010\u00a01234\u00a05678','900101\u200b-1234567','900101\u22121234567','1234\u20115678\u20119012\u20113456','010\u31641234\u28005678','ki\u200bm@exam\u00adple.com'])
  assert.equal(hidePrivate(`(${text})`),text.includes('@') ? '[hidden]' : '([hidden])',text);
 for(const text of ['저\u200b장 12\u201334쪽','👩\u200d💻 개발자\u00a01명','2026\u201312\u201331']) assert.equal(hidePrivate(text),text);
 assert.equal(showsText('전화 010\u20111234\u20115678','010-1234-5678'),true);
 assert.equal(showsText('전화 010\u20111234\u20115678','010-12'),false);
});

test('a text that is cut short shows neither a part of a hidden value nor half an emoji',()=>{
 const k='k'.repeat(188);
 assert.equal(shorten(k+' 010-1234-5678',200),k+' ');
 assert.equal(shorten(k+' 010-1234-5678 more',202),k+' 010-1234-5678');
 assert.equal(shorten(k+' 010\u200b-1234-5678',200),k+' ');
 assert.equal(shorten(k+' long.name.of.someone@example.com',200),k+' ');
 assert.equal(shorten('x'.repeat(199)+'😀',200),'x'.repeat(199));
 assert.equal(shorten('x'.repeat(198)+'😀!',200),'x'.repeat(198)+'😀');
 for(const text of ['',k,'👩\u200d💻']) assert.equal(shorten(text,200),text);
});

test('a hidden value is found only by someone who knows all of it',()=>{
 const text='담당 Kim 010-1234-5678, kim@example.com';
 for(const wanted of ['','담당','kim 0','010-1','1234','kim@','example.com','없는 글']) assert.equal(showsText(text,wanted),['','담당'].includes(wanted),wanted);
 for(const wanted of ['010-1234-5678','KIM@example.com','담당 kim 010-1234-5678, kim@example.com']) assert.equal(showsText(text,wanted),true,wanted);
 for(const wanted of ['m@e','m@example.com','kim@example.co','kim@example.com 010-1','010-1234-5678, k']) assert.equal(showsText('kim@example.com 010-1234-5678, kim@example.com',wanted),false,wanted);
 assert.equal(showsText('이메일:kim@example.com님, 안녕하세요','kim@example.com'),true);
 assert.equal(showsText(text,'010-9999-9999'),false);
});

test('of several values that stand together none is confirmed in part',()=>{
 for(const [text,...whole] of [['kim@shop.example,lee@mall.example','kim@shop.example','lee@mall.example'],['kim@shop.example/010-1234-5678','010-1234-5678'],['kim@shop.example,홍길동@회사.한국','kim@shop.example,홍길동@회사.한국']]) {
  assert.equal(hidePrivate(`담당 (${text}) 님`),'담당 [hidden] 님');
  for(const known of whole) assert.equal(showsText(text,known),true,known);
  for(const part of [',l',',lee','lee@',',홍','/010','/010-12','mall.example','회사']) if(text.includes(part)) assert.equal(showsText(text,part),false,part);
 }
 // A selector with the letters of the word that clients see must not match a hidden value.
 assert.match(maskPrivate('tel:010-1234-5678'),/^tel:[^ -~]$/);
 assert.equal(maskPrivate('/me?mail=kim@shop.example&page=2').replace(/[^ -~]/,''),'/me?mail=&page=2');
});

test('a name can be given the way clients see it',()=>{
 const text='전화 010-1234-5678 상담';
 for(const wanted of ['전화 [hidden] 상담','[HIDDEN]','전화 [hidden]']) assert.equal(showsText(text,wanted),true,wanted);
 assert.equal(sameText(text,'전화 [hidden] 상담'),true);
 for(const wanted of ['전화 [hidden] 문의','010-1 [hidden]','hidden']) assert.equal(showsText(text,wanted),false,wanted);
 assert.equal(showsText('전화 상담','전화 [hidden]'),false);
});

test('words that look the same are the same',()=>{
 const file='보고서 최종.pdf'.normalize('NFD');
 for(const [text,wanted] of [[file,'보고서 최종.pdf'],['저\u200b장\u00ad하기','저장하기'],['주문\u00a0\n 내역','주문 내역'],['Save','save'],['1\u20132쪽','1-2쪽']]) {
  assert.equal(sameText(text,wanted),true,wanted);
  assert.equal(showsText('앞 '+text,wanted),true,wanted);
 }
 assert.equal(sameText('저장하기','저장'),false);
});

test('a long text without spaces takes no noticeable time',()=>{
 // Its own time, so that a busy computer does not count.
 const begun=process.cpuUsage();
 assert.equal(hidePrivate('x'.repeat(60000)).length,60000);
 for(const end of ['','.com']) assert.equal(showsText('a@'+'a'.repeat(160000)+end,'b'),false);
 assert.equal(showsText('a@'+'a'.repeat(160000)+'.com','a'),false);
 assert.equal(hidePrivate('a@'.repeat(30000)).length,60000);
 assert.equal(timesIn('1,'.repeat(3000)+'10건 0건','0건'),1);
 const {user}=process.cpuUsage(begun);
 assert.ok(user<1e6,`${user/1000}ms`);
});

test('blanks around a text do not matter, and a text is never longer than asked for',()=>{
 assert.equal(sameText(' 저장\n','저장'),true);
 assert.equal(showsText('파일 저장',' 저장 '),true);
 const text='가'.repeat(300)+' 010-1234-5678';
 for(const most of [100,200,299]) assert.equal(shorten(text,most),'가'.repeat(most));
});

test('a check takes numbers, English words and opposites only as a whole',()=>{
 const said=(text,wanted)=>timesIn(text,wanted);
 for(const [text,wanted] of [['10건','0건'],['11건','1건'],['13,000원','3,000원'],['1,500','500'],['19:00','9:00'],['11.5','1.5'],['11.5','5'],['2026-12-31','2026-12-3'],['1.50','1.5'],['v10','v1'],['Unpaid','Paid'],['Inactive','active'],['unpublish','Publish'],['미완료','완료'],['비공개','공개'],['상태 불가능','가능'],['무제한','제한']]) assert.equal(said(text,wanted),0,`${wanted} in ${text}`);
 for(const [text,wanted] of [['10건','10건'],['주문 1001 접수','1001'],['주문1001','1001'],['1, 2, 3','2'],['1,2,3','2'],['2026.12.31','12.31'],['3개월','3'],['Paid.','paid'],['Orders','Order'],['준비완료','완료'],['장비 공개','공개'],['결제가 완료되었습니다','완료'],['내비게이션','게이션'],['actions/checkout','checkout'],['가격 3,000원','3,000원'],['12:00','12']]) assert.equal(said(text,wanted),1,`${wanted} in ${text}`);
 assert.deepEqual([said('비어 있음 | 마감 | 비어 있음 | 비어 있음','비어 있음'),said('1 11 1','1'),said('아무거나',''),said('','없음')],[3,2,1,0]);
 // What a hidden value holds does not count, not even as a number.
 assert.deepEqual([said('010-1234-5678 뒤 1234','1234'),said('010-1234-5678','1234'),said('전화 010-1234-5678','010-1234-5678'),said('전화 010-1234-5678','전화 [hidden]')],[1,0,1,1]);
});

test('a name is meant only by whole words, with the endings that Korean puts behind them',()=>{
 for(const [text,wanted] of [['비활성화','활성화'],['임시저장','저장'],['저장소','저장'],['회원가입','회원'],['내보내기','보내기'],['Following','Follow'],['Saved','Save'],['Unpublish','Publish'],['주문서','주문'],['1012','101'],['101','01'],['3개월','3개']]) assert.equal(namesIt(text,wanted),false,`${wanted} in ${text}`);
 for(const [text,wanted] of [['저장하기','저장'],['저장','저장'],['장바구니에 담기','장바구니'],['장바구니에 담기','담기'],['공개로 바꾸기','공개'],['결제합니다','결제'],['Save changes','save'],['장바구니 (3)','장바구니'],['이메일 *','이메일'],['[저장]','저장'],['로그인으로 가기','로그인'],['Login으로','login'],['3개월','3'],['3개월','개월'],['주문1001호','1001'],['주문 1001 자세히','1001'],['임시저장 저장','저장'],['아무거나','']]) assert.equal(namesIt(text,wanted),true,`${wanted} in ${text}`);
 assert.deepEqual([namesIt('담당 010-1234-5678','5678'),namesIt('담당 010-1234-5678','010-1234-5678')],[false,true]);
});
