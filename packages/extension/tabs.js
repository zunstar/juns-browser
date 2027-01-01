// Lists, opens, groups and closes tabs.
import './private.js';
import {BROKEN,Refused,approve,checked,classify,control,grants,interrupted,isAllowed,isLocal,pathOf,sites} from './access.js';
import {opened} from './popups.js';
import {settings} from './settings.js';
import {TAKEN,busy,changed,isTaken,reserve} from './turns.js';
import {hold} from './waiting.js';

export const PATIENCE=5000;
const COLORS=['grey','blue','red','yellow','green','pink','purple','cyan','orange'];
const some=ids=>Array.isArray(ids) && ids.length>0 && ids.length<=20 && ids.every(Number.isInteger) && new Set(ids).size===ids.length;

// What the user sees on the tab. Chrome puts the address there if the page has no title.
function titleOf({title='',url}) {
  return title.toLowerCase().startsWith(new URL(url).host.replace(/^www\./,'')) || !title ? {} : {title:hidePrivate(shorten(title,60))};
}
export async function directory(api) {
  const tabs=[];
  await Promise.all(Array.from(grants.values(),grant=>grant.doubt));
  for(const [id,g] of [...grants]) {
    const tab=await api.tabs.get(id).catch(()=>null);
    const row={tab:id,site:new URL(g.url).origin,scope:g.scope,...(tab && titleOf({...tab,url:g.url})),...(tab?.active && {front:true})};
    if(isLocal(g.url)) row.path=pathOf(g.url);
    if(tab?.groupId>=0) {
      const {id:group,title='',color,collapsed}=await api.tabGroups.get(tab.groupId);
      row.group={id:group,title:hidePrivate(title),color,collapsed};
    }
    tabs.push(row);
  }
  const {pace,typing,keepSite,capture}=settings;
  return {tabs,siteGuard:true,api:2,options:{pace,typing,keepSite,capture,sites:sites()}};
}

// The delay that the user chose comes before everything a client does, so that there is time to step in.
async function giveTime() {
  const {takeovers}=control;
  await hold(settings.pace);
  if(control.takeovers!==takeovers) throw new Refused(BROKEN);
}

const FOREIGN='Join only a group in the same window that already holds an approved tab.';
// Other groups belong to the user, so a client joins only one that already holds an approved tab.
async function windowOf(api,group,windowId) {
  const members=Number.isInteger(group) && group>=0 ? await api.tabs.query({groupId:group}) : [];
  return members.find(tab=>grants.has(tab.id) && (windowId===undefined || tab.windowId===windowId))?.windowId;
}

export function arrange(api,req,onTargets) {
  const {tabs:ids,title,color,collapsed,group,remove}=req;
  const named=title!==undefined, joining=group!==undefined;
  if(!some(ids) || (named && (typeof title!=='string' || !title.trim() || title.length>60)) || (!named && !joining && !remove) ||
     (color!==undefined && !COLORS.includes(color)) || (collapsed!==undefined && typeof collapsed!=='boolean')) 
    throw new Refused('Give 1 to 20 different tabs with a title of up to 60 characters, an existing group or remove.');
  return reserve(api,ids,req,onTargets,async()=>{
    const until=Date.now()+PATIENCE;
    const targets=await Promise.all(ids.map(id=>checked(api,id,'browser',until)));
    if(targets.some(({tab})=>tab.windowId!==targets[0].tab.windowId || tab.pinned)) throw new Refused('Use approved, unpinned tabs in one window.');
    // A page may load again meanwhile, as long as its tab stays approved.
    const stillApproved=()=>{ for(const id of ids) if(interrupted(id) || !grants.has(id)) throw new Refused(changed(id)); };
    await giveTime();
    stillApproved();
    if(remove) { await api.tabs.ungroup(ids); return {ungrouped:ids}; }
    if(joining && await windowOf(api,group,targets[0].tab.windowId)===undefined) return {error:FOREIGN};
    const made=await api.tabs.group({tabIds:ids,...(joining && {groupId:group})});
    stillApproved();
    await api.tabGroups.update(made,{...(named && {title}),...(color && {color}),...(collapsed!==undefined && {collapsed})});
    return {group:made};
  });
}

// Right after the tab, like a link that opens a new one, but behind those that were opened there before. Chrome
// takes a tab between two of one group into that group.
async function placeAfter(api,{id,index,windowId},joins) {
  const row=await api.tabs.query({windowId});
  let at=index+1;
  const isChild=one=>opened.has(one.id) && one.openerTabId===id, isWithin=one=>one.groupId>=0 && one.groupId===row[at-1].groupId;
  while(row[at] && (isChild(row[at]) || (!joins && isWithin(row[at])))) at++;
  return {index:at,openerTabId:id};
}

export async function open(api,{url:address,group},beside,onTargets) {
  if(!classify(address)) throw new Refused('Only HTTPS and local development addresses without credentials are supported.');
  const url=new URL(address).href, joins=group!==undefined;
  await giveTime();
  if(beside===undefined && !isAllowed(url)) throw new Refused('Name an approved tab to open this next to. Without one, only sites that the user always allows can be opened.');
  const tab=beside===undefined ? undefined : await api.tabs.get(beside);
  const home=joins ? await windowOf(api,group,tab?.windowId) : tab?.windowId;
  if(joins && home===undefined) return {error:FOREIGN};
  const place=tab && (!joins || tab.groupId===group) && await placeAfter(api,tab,joins);
  const created=await api.tabs.create({windowId:home,url,active:false,...place});
  opened.add(created.id);
  onTargets([created.id]);
  if(isAllowed(url)) approve(created.id,url);
  if(joins) await api.tabs.group({tabIds:[created.id],groupId:group});
  return {tab:created.id,approved:grants.has(created.id)};
}

export async function close(api,{tabs:ids,run},onTargets) {
  const theirs={error:'Only tabs opened by JUNS Browser can be closed.'};
  if(!some(ids)) return theirs;
  // Those that are gone already are no reason to leave the others open.
  const present=async()=>{
    const found=await Promise.all(ids.map(id=>api.tabs.get(id).then(()=>true,()=>false)));
    return ids.filter((_,at)=>found[at]);
  };
  if(!(await present()).every(id=>opened.has(id))) return theirs;
  if(ids.some(id=>isTaken(id,run))) return {error:TAKEN};
  onTargets(ids);
  for(const id of ids) busy.add(id);
  try {
    await giveTime();
    const closed=await present();
    if(!closed.every(id=>opened.has(id))) return theirs;
    await api.tabs.remove(closed);
    return {closed,...(closed.length<ids.length && {already_closed:ids.filter(id=>!closed.includes(id))})};
  } finally { for(const id of ids) busy.delete(id); }
}
