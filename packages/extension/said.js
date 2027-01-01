// What the pages of a tab said to a run: dialogs, errors and short notices, in the order they came. The line stands
// between what was said before the last action and what came of it. late: errors went unheard.
import './private.js';

const MOST={dialogs:20,errors:20,late:1};
const LATEST=10;
const LONGEST=200;

// The latest notices and the first dialogs and errors tell the most.
function sorted(rows) {
  const {late,...lists}=Object.groupBy(rows,one=>one.kind);
  const texts=Object.entries(lists).map(([kind,some])=>[kind,some.map(one=>one.text).slice(kind==='messages' ? -LATEST : 0)]);
  return {...Object.fromEntries(texts),...(late && {late:true})};
}

// A text that a dialog or a notice said was shown as well. The kind of a dialog stands in front of its text.
export const says=({dialogs=[],messages=[]}={},text)=>[...dialogs.map(one=>one.replace(/^.*?(: |$)/,'')),...messages].some(one=>timesIn(one,text)>0);

export function conversation() {
  let rows=[], line;
  return {
    here:()=>rows.length,
    // From relay.js. A page can put anything in, so nothing is taken for granted.
    hear(said) {
      const [kind,text]=Array.isArray(said) ? said : [];
      if(!Object.hasOwn(MOST,kind) || typeof text!=='string' || rows.filter(one=>one.kind===kind).length>=MOST[kind]) return;
      rows.push({kind,text:hidePrivate(shorten(text,10*LONGEST)).slice(0,LONGEST)});
    },
    // Notices come with the answer of a script that collected them before anything else.
    notice(at,messages) {
      rows.splice(at,0,...messages.slice(-LATEST).map(text=>({kind:'messages',text})));
      return at+Math.min(messages.length,LATEST);
    },
    drawLine(at) { line=at; },
    lately:()=>sorted(rows.slice(line)),
    take() {
      const all={...(line!==undefined && {earlier:sorted(rows.slice(0,line))}),...sorted(rows.slice(line))};
      rows=[];
      line=undefined;
      return all;
    },
  };
}
