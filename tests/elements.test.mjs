import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=['private.js','page/elements.js'].map(name=>readFileSync('packages/extension/'+name,'utf8')).join('\n');
class Control {
  nodeType=1;
  constructor(tag,props={}) { Object.assign(this,{tagName:tag,type:'text',ownerDocument:{body:{},defaultView:{scrollX:0,scrollY:0}}},props); }
  getAttribute(key){ return this[key]??null; }
  matches(selector){ return selector!==':disabled'; }
  closest(){ return null; }
  hasAttribute(key){ return key in this; }
  checkVisibility(){ return true; }
  getClientRects(){return [{left:1,right:50,top:1,bottom:20,width:49,height:19,...this.rect}];}
}
const inspect=(...controls)=>inspectWith({},...controls);
function inspectWith(options,...controls){
 const document={createTreeWalker:()=>({currentNode:nullRoot,nextNode:()=>controls.shift()})};
 const nullRoot={};
 return runInNewContext(source+`\nlistPageElements(150, [], ${JSON.stringify(options)})`,{
   document,window:{innerWidth:640,innerHeight:400},location:{href:'https://example.org/'},
   Element:Control,NodeFilter:{SHOW_ELEMENT:1},getComputedStyle:node=>({cursor:node.cursor,webkitTextSecurity:node.security ?? 'none'})
 });
}
test('inspection never reads form values or unused page metadata',()=>{
 const input=new Control('INPUT',{placeholder:'Search'});
 Object.defineProperty(input,'value',{get(){throw Error('read form value')}});
 const result=inspect(input);
 assert.equal(result.items[0].name,'Search');
 assert.deepEqual(Object.keys(result).sort(),['items','truncated']);
});
test('editable drafts are not labels, explicit labels remain available',()=>{
 const draft=new Control('DIV',{isContentEditable:true,innerText:'private draft'});
 const named=new Control('DIV',{isContentEditable:true,'aria-label':'Editor',innerText:'draft'});
 const result=inspect(draft,named,new Control('BUTTON',{innerText:'Save'}));
 assert.deepEqual(Array.from(result.items,i=>i.name),['','Editor','Save']);
});
test('skip secrets and offscreen nodes before reading their names',()=>{
 const secret=new Control('INPUT',{type:'password'});
 const hidden=new Control('BUTTON',{rect:{top:600,bottom:620}});
 for(const node of [secret,hidden]) Object.defineProperty(node,'aria-label',{get(){throw Error('read excluded label')}});
 assert.equal(inspect(secret,hidden).items.length,0);
});
test('fields for codes and cards open up only on local pages, like passwords',()=>{
 const fields=()=>[{type:'password'},{autocomplete:'one-time-code'},{autocomplete:'cc-number'},{maxLength:1}].map((more,n)=>new Control('INPUT',{placeholder:'code '+n,...more}));
 assert.deepEqual([inspect(...fields()).items.length,inspectWith({local:true},...fields()).items.length],[0,4]);
 assert.equal(inspect(new Control('INPUT',{placeholder:'City',autocomplete:'address-level2',maxLength:20})).items.length,1);
});

test('a password field is known by its name, by its dots and by what it was before',()=>{
 const listed=(props,options)=>inspectWith(options,new Control('INPUT',props)).items.length;
 for(const props of [{placeholder:'비밀번호'},{placeholder:'새 비밀번호 확인 *'},{'aria-label':'결제 암호'},{placeholder:'New password'},{placeholder:'Password again'},{name:'user_pw'},{id:'newPwd'},{name:'passwordConfirm'},{placeholder:'PIN',security:'disc'}])
  assert.deepEqual([listed(props),listed(props,{local:true})],[0,1],JSON.stringify(props));
 for(const props of [{placeholder:'비밀번호 힌트'},{placeholder:'비밀번호 찾기 답'},{placeholder:'암호화폐'},{placeholder:'Password hint'},{name:'password_hint'},{name:'pwr'},{placeholder:'메모',type:'search'}]) assert.equal(listed(props),1,JSON.stringify(props));
 const eye=new Control('INPUT',{type:'password',placeholder:'PIN'});
 const [before,after,kept]=runInNewContext(source+`\n[()=>{},()=>{ eye.type='text'; }].map(change=>{ change(); return pageSecret(eye,false); }).concat(listPageElements(9,[],{secrets:true}).items[0].secret)`,{eye,document:{createTreeWalker:()=>({currentNode:eye,nextNode:()=>null})},window:{innerWidth:640,innerHeight:400},NodeFilter:{SHOW_ELEMENT:1},getComputedStyle:()=>({webkitTextSecurity:'none'})});
 assert.deepEqual([before,after,kept],[true,true,true]);
});

test('a field for a code or a card is known by what the page or its code calls it',()=>{
 const listed=(props,options)=>inspectWith(options,new Control('INPUT',props)).items.length;
 for(const props of [{placeholder:'카드번호'},{placeholder:'카드 번호 (- 없이)'},{placeholder:'Card number'},{placeholder:'CVC'},{'aria-label':'CVC 번호 3자리',type:'tel'},{placeholder:'인증번호 6자리 입력'},{placeholder:'문자로 받은 인증 코드'},{placeholder:'OTP 번호'},{placeholder:'PIN번호'},{placeholder:'간편결제 비밀번호 6자리'},{placeholder:'회원 비밀번호'},{placeholder:'비밀번호 (숫자 4자리)'},{placeholder:'보안카드 앞 두 자리'},{placeholder:'Verification code'},{placeholder:'One-time password'},{placeholder:'Passcode'},
  {name:'cardNo'},{name:'card_number'},{id:'cardnumber'},{name:'cvc'},{id:'txtCVV'},{name:'otp'},{name:'user[otp]'},{id:'simplePin'},{name:'authCode'},{name:'auth_no'},{name:'smsCode'},{name:'verification-code'},
  {name:'pwd2'},{name:'newPw1'},{name:'otp1'},{name:'cvc2'},{name:'cardNo1'},{name:'cardNumber1'},{placeholder:'회원님의 휴대폰으로 받은 인증번호'},{placeholder:'비회원 인증번호 입력'},{placeholder:'Member PIN'},{placeholder:'패스워드'},{placeholder:'비번'},{placeholder:'핀번호'},{placeholder:'확인 코드'},{placeholder:'SMS code'},{placeholder:'Login code'},{placeholder:'2FA code'},{placeholder:'Backup code'},{placeholder:'Enter the 6-digit code'},{placeholder:'CVV2'},{placeholder:'Card No.'}])
  assert.deepEqual([listed(props),listed(props,{local:true})],[0,1],JSON.stringify(props));
 for(const props of [{placeholder:'주문번호나 카드번호로 검색'},{placeholder:'카드번호 조회',name:'keyword'},{placeholder:'Search card number'},{placeholder:'인증번호 받을 이메일'},{placeholder:'포인트 카드번호'},{placeholder:'회원 카드번호',name:'cardNo'},{placeholder:'카드 이름'},{placeholder:'카드 별명',name:'cardName'},{placeholder:'우편번호',name:'zipcode'},{placeholder:'Promo code',name:'couponCode'},{placeholder:'주문 번호',name:'orderNo'},{name:'spin'},{name:'pinned'},{id:'authorNo'},{placeholder:'Country code'},{placeholder:'코드'},{placeholder:'KC 인증번호'},{placeholder:'HACCP 인증번호'},{placeholder:'사업자 인증번호'},{name:'certNo'},{placeholder:'사원 카드번호'},{placeholder:'출입카드번호'},{placeholder:'ID card number'},{placeholder:'Pin title'},{id:'mapPin'},{placeholder:'Shopping list'}])
  assert.equal(listed(props),1,JSON.stringify(props));
});

test('a hint inside a field stands behind the words beside it, and alone only where they are missing',()=>{
 const cell=(header,...fields)=>{ const td={tagName:'TD',closest:()=>null,previousElementSibling:header && text(header),querySelectorAll:()=>fields}; for(const one of fields) one.closest=selector=>selector.split(',').includes('td') ? td : null; return fields; };
 const names=(...fields)=>Array.from(inspect(...fields).items,i=>i.name), hinted=(hint,more)=>new Control('INPUT',{placeholder:hint,...more});
 assert.deepEqual(names(...cell('휴대폰',hinted('- 없이 입력'))),['휴대폰']);
 assert.deepEqual(names(...cell('주소',hinted('우편번호'),hinted('상세 주소'),new Control('INPUT',{name:'etc'}))),['주소 우편번호','상세 주소','주소']);
 assert.deepEqual(names(...cell(null,hinted('- 없이 입력'))),['- 없이 입력']);
 assert.deepEqual(names(...cell('선택',new Control('INPUT',{type:'checkbox',title:'1013 선택'}))),['1013 선택']);
});

test('draft text is never read through containers, labels, or label references',()=>{
 for(const selector of ['textarea','[contenteditable]']){
  const parent=new Control('DIV',{role:'dialog',querySelector:q=>q.includes(selector)?{}:null});
  for(const prop of ['innerText','textContent'])
   Object.defineProperty(parent,prop,{get(){throw Error('read nested draft')}});
  const ref=new Control('INPUT',{'aria-labelledby':'name','aria-label':'Prompt',
    ownerDocument:{getElementById:()=>parent}});
  const wrapped=new Control('TEXTAREA',{labels:[parent],placeholder:'Notes'});
  assert.deepEqual(Array.from(inspect(parent,ref,wrapped).items,i=>i.name),['','Prompt','Notes']);
 }
});
test('inspection distinguishes mixed, selected, and pressed states',()=>{
 const toggle=new Control('BUTTON',{'aria-checked':'mixed','aria-pressed':'false'});
 const tab=new Control('BUTTON',{role:'tab','aria-selected':'true'});
 const {items}=inspect(toggle,tab);
 assert.equal(items[0].checked,'mixed');
 assert.equal(items[0].pressed,false);
 assert.equal(items[1].selected,true);
});
test('controls out of view, a name search and local passwords come only on request',()=>{
 const save=new Control('BUTTON',{'aria-label':'Save'});
 const below=new Control('BUTTON',{'aria-label':'Pay later',rect:{top:600,bottom:620}});
 const secret=new Control('INPUT',{type:'password','aria-label':'Password'});
 const names=options=>Array.from(inspectWith(options,save,below,secret).items,i=>i.name);
 assert.deepEqual(names({}),['Save']);
 assert.deepEqual(names({whole:true}),['Save','Pay later']);
 assert.deepEqual(names({local:true}),['Save','Password']);
 assert.deepEqual(names({whole:true,local:true,find:' LATER'}),['Pay later']);
});
test('plain elements that show a hand cursor are listed only when asked, once and by their own words',()=>{
 const plain=(tag,text,props)=>new Control(tag,{matches:()=>false,innerText:text,parentElement:{cursor:'auto'},cursor:'pointer',querySelector:()=>null,...props});
 const row=plain('LI','Busan'), inner=plain('SPAN','Busan',{parentElement:row}), text=plain('P','Read me',{cursor:'auto'});
 const holding=(text,...childNodes)=>plain('DIV',text,{querySelector:()=>({}),childNodes});
 const wrapper=holding('Save'), card=holding('Shoes Save',{nodeType:3,data:' Shoes\n'},{nodeType:8,data:'note'}), nameless=plain('DIV','');
 const names=options=>Array.from(inspectWith(options,row,inner,text,wrapper,card,nameless).items,i=>i.kind+' '+i.name);
 assert.deepEqual(names({}),[]);
 assert.deepEqual(names({loose:true}),['li Busan','div Shoes']);
 // A day of a calendar is a button, whatever else it says it is.
 const days=()=>[new Control('BUTTON',{role:'gridcell',innerText:'12'}),new Control('TD',{role:'gridcell',innerText:'13',matches:selector=>!/button/.test(selector) || selector.includes('[role]')})];
 assert.deepEqual([{},{loose:true}].map(options=>Array.from(inspectWith(options,...days()).items,i=>i.kind+' '+i.name)),[[],['button 12']]);
});
test('files and hidden fields are never listed, not even locally',()=>{
 const hidden=['file','hidden'].map(type=>new Control('INPUT',{type,'aria-label':type}));
 assert.equal(inspectWith({whole:true,local:true},...hidden).items.length,0);
});
const text=textContent=>({tagName:'TH',textContent});
const field=(cell,props)=>new Control('INPUT',{closest:selector=>selector==='td'?cell:null,...props});
// Cells as [text, columns], the way a table row holds them.
function cells(head,...spans) {
 const row={parentElement:{querySelector:()=>null}}, headers=head && {cells:head.map(([textContent,colSpan=1])=>({...text(textContent),colSpan}))};
 const table={tHead:head && {rows:[headers]},rows:head ? [headers,row] : [row]};
 row.cells=spans.map((colSpan,cellIndex)=>({tagName:'TD',colSpan,cellIndex,parentElement:row,closest:()=>table}));
 return row.cells;
}
test('a field without a label is named after its row, its column or its own name',()=>{
 const beside=cells([['Wrong']],1)[0];
 beside.previousElementSibling=text('Product');
 assert.deepEqual(Array.from(inspect(field(beside),field(cells([['Color'],['Size']],1,1)[1]),field(cells(null,1)[0],{name:'stock'})).items,i=>i.name),['Product','Size','stock']);
});
test('a field stands under the header of its own column, whatever cells are merged',()=>{
 const names=row=>Array.from(inspect(...row.map((cell,n)=>field(cell,{name:'own '+n}))).items,i=>i.name);
 assert.deepEqual(names(cells([['Period',2],['Price'],['Stock']],1,1,1,1)),['Period','Period','Price','Stock']);
 assert.deepEqual(names(cells([['From'],['To'],['Price']],2,1)),['From','Price']);
 assert.deepEqual(names(cells([['Name'],['Price']],1,1,1)),['Name','Price','own 2']);
 const flat=cells([['Color'],['Size']],1,1);
 flat[0].closest().tHead=null;
 assert.deepEqual(names(flat),['Color','Size']);
 const below=cells([['Shop'],['Name'],['Price']],1,1);
 below[0].parentElement.parentElement.querySelector=selector=>selector==='[rowspan]' ? {} : null;
 assert.deepEqual(names(below),['own 0','own 1']);
});
test('a field in a table cell without its table does not break the list',()=>{
 const cell={tagName:'TD',closest:()=>null,previousElementSibling:null};
 assert.deepEqual(Array.from(inspect(field(cell,{name:'memo'}),new Control('BUTTON',{innerText:'Save'})).items,one=>one.name),['memo','Save']);
});

test('a label around a field carries neither its options nor its draft',()=>{
 for(const [tag,held] of [['SELECT','Seoul Busan'],['TEXTAREA','private draft']]) {
  const field={textContent:held,matches:selector=>selector.includes(tag.toLowerCase())};
  const label={tagName:'LABEL',textContent:'Region '+held,childNodes:[{nodeType:3,textContent:'Region '},field,{nodeType:8,textContent:'note'}],querySelector:selector=>field.matches(selector)?field:null};
  assert.equal(inspect(new Control(tag,{labels:[label]})).items[0].name,'Region');
 }
});

test('a name that is cut short shows no part of a hidden number, and nobody can search for one',()=>{
 const name='k'.repeat(188), link=()=>new Control('A',{innerText:name+' 010-1234-5678'});
 assert.equal(inspect(link()).items[0].name.trim(),name);
 assert.deepEqual(['010-12','010-13','kk'].map(find=>inspectWith({find},link()).items.length),[0,0,1]);
});
test('what does not show is not listed, but a box stays with its visible label',()=>{
 const away=(text,...labels)=>new Control('INPUT',{type:'checkbox',labels:labels.map(one=>new Control('LABEL',{innerText:text,matches:()=>false,...one})),rect:{left:-9999,right:-9950}});
 assert.deepEqual([away('Far',{}),away('Gone')].map(one=>Array.from(inspectWith({whole:true},one).items,({name,x})=>name+' '+x)),[['Far 1'],[' -9999']]);
 const hidden={checkVisibility:()=>false}, label=new Control('LABEL',{textContent:'News',matches:()=>false});
 const box=props=>new Control('INPUT',{type:'checkbox',...hidden,...props});
 assert.deepEqual(Array.from(inspect(new Control('BUTTON',{innerText:'Contact',...hidden}),box({'aria-label':'Gone',labels:[]}),box({labels:[label]}),box({'aria-label':'Gone too',labels:[new Control('LABEL',hidden)]})).items,i=>i.name),['News']);
});
test('a disabled fieldset leaves the controls in its legend usable',()=>{
 const inside=disabled=>new Control('BUTTON',{innerText:'Unlock',matches:selector=>selector!==':disabled' || disabled,
  closest:selector=>selector.includes(':disabled') && !selector.includes(':not(fieldset)') ? {} : null});
 assert.deepEqual(Array.from(inspect(inside(false),inside(true)).items,i=>i.disabled),[false,true]);
});
test('buttons made of inputs are named by what they show',()=>{
 const input=(type,props={})=>new Control('INPUT',{type,value:'',hasAttribute:key=>key in props,...props});
 assert.deepEqual(Array.from(inspect(input('submit',{value:'Log in'}),input('submit'),input('reset'),input('button'),input('submit',{value:''}),input('image',{alt:'Pay',title:'Go'})).items,i=>i.name),['Log in','Submit','Reset','','','Pay']);
});
test('a chip in a draft belongs to the draft, but a labelled button there can be found',()=>{
 const chip=props=>new Control('SPAN',{role:'button',innerText:'@Kim Minsu',closest:selector=>selector.startsWith('[contenteditable]') ? {} : null,...props});
 assert.deepEqual(Array.from(inspect(chip(),chip({'aria-label':'Remove mention'})).items,i=>i.name),['','Remove mention']);
});
