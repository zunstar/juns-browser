// Which tabs a client may use. Only the toolbar icon, the side panel and Chrome's own
// permission prompt widen this. A request from a client never does.
import './private.js';
import {settings} from './settings.js';

// Its message goes to the client. Chrome's own errors do not, because they can name an address.
export class Refused extends Error {}
// Only for a request that has sent nothing yet, so that its client may go on waiting.
export class Loading extends Refused {}
export const LOADING='The page is still loading, or a dialog is open there that only the user can close.';
// A script that starts later than this was held up by a dialog, and the client may have given up.
export const PROMPT=2000;
export const PAUSED='JUNS Browser paused. Resume in the side panel and inspect again.';
export const UNAPPROVED='This tab is not approved, or its approval ended when the page moved. The user can click the JUNS Browser icon in it. Turning on "Keep approval within the site" in the side panel prevents this.';
const STOPPED='The run was stopped. Nothing more was sent.';
export const BROKEN='The user paused JUNS Browser or ended the approval of this tab during the run. Nothing more was sent.';
const TAKEN_BACK='The user ended the approval of this tab. Nothing was sent. Use it again only if the user asks for that and clicks the JUNS Browser icon in it.';
const missing=id=>`There is no tab ${id}. It was closed, or Chrome put it to sleep and gave it another number. Call browser_tabs for the approved tabs.`;
const LEFT='The page moved to another address, which ended its approval. The user has to click the JUNS Browser icon in the tab again. With "Keep approval within the site" turned on in the side panel it lasts from then on.';
const AWAY='The page moved to a site that is not approved. The user can click the JUNS Browser icon there. To skip this next time, the user can then choose "Always allow" for that site in the side panel.';
// Chrome shows the address only while the tab stays on a site the user approved.
export const departed=tab=>tab.url ? LEFT : AWAY;
export const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// For a script that may be set off by a click on the icon. While Chrome still handles the click, it takes the script
// for something the user did in the page, which could then open pop-ups.
export const quietly=async(api,script)=>{
  await null;
  return api.scripting.executeScript(script);
};
export const grants=new Map();
// takeovers counts how often everything was paused, resumed or ended, also by the end of the local program.
export const control={paused:false,takeovers:0};
// Tabs whose approval the user ended, not the page. Clients are not told to ask for those again.
export const takenBack=new Set();
const allowed=new Set();

export const isLocal=url=>/^(localhost|127\.0\.0\.1|\[::1\]|.+\.(localhost|test))$/.test(new URL(url).hostname);

export function classify(url) {
  let u;
  try {u=new URL(url);} catch {return null;}
  if (u.username || u.password || !(u.protocol==='https:' || (u.protocol==='http:' && isLocal(url)))) return null;
  // Keep protocol 1 labels for older clients. New service routes belong in the apps.
  if (u.origin==='https://labs.google' && /^\/fx\/(?:[\w-]+\/)?tools\/flow(?:\/|$)/.test(u.pathname)) return 'flow';
  if (['https://www.flowmusic.app','https://flowmusic.google'].includes(u.origin)) return 'music';
  return 'web';
}

export function siteOf(url) {
  const {protocol,hostname}=new URL(url);
  return protocol+'//'+hostname;
}
const decoded=part=>{ try { return decodeURIComponent(part); } catch { return part; } };
// Clients see paths only on development pages, to tell tabs apart.
export const pathOf=url=>new URL(url).pathname.split('/').map(part=>hidePrivate(decoded(part))).join('/');
export const sites=()=>[...allowed];
export const isAllowed=url=>allowed.has(siteOf(url));
export function allowSites(patterns) {
  allowed.clear();
  for(const pattern of patterns) allowed.add(pattern.replace(/\/\*$/,''));
}

// Chrome keeps from the page which of its words a link points at.
export const addressOf=url=>url.replace(/#(.*?):~:.*$/,(_,rest)=>rest && '#'+rest);

export function approve(id,url) {
  takenBack.delete(id);
  grants.set(id,{scope:classify(url),url,epoch:crypto.randomUUID()});
}

// Development pages reload with every saved file.
const lasts=(grant,url)=>((settings.keepSite || isLocal(url)) && new URL(url).origin===new URL(grant.url).origin) || isAllowed(url);
// What remains of a tab's approval once it moves to url. Every move ends old snapshots.
export function follow(id,url) {
  const grant=grants.get(id), scope=url && classify(url);
  return grant && scope && lasts(grant,url) ? {scope,url,epoch:crypto.randomUUID(),...(grant.holder && {holder:grant.holder})} : null;
}

// Whether only an empty # came or went, as with a link that opens a menu. Anything behind it may be another screen of
// an app, as in #/orders or #inbox.
const pageOf=url=>url.replace(/#[!/]*$/,'');
export const isPart=(grant,url)=>Boolean(grant?.born && url) && url!==grant.url && pageOf(url)===pageOf(grant.url);
// What was listed there before has to be listed again.
export const shifted=(grant,url)=>({...grant,url,epoch:crypto.randomUUID()});

// Every other approval ends with its document. Chrome reports a frame that loads, or an entry of the history
// that the page updates, just like a reload. When a document was born tells it from the next one at the same
// address. Chrome's own names for documents are no help inside the page: a script for one that rests in the
// back and forward cache runs in the page that took its place.
const bornOf=(api,id)=>Promise.race([sleep(PROMPT),quietly(api,{target:{tabId:id},injectImmediately:true,func:()=>performance.timeOrigin}).then(([top])=>top?.result)]);
export async function learn(api,id) {
  const grant=grants.get(id);
  try { grant.born=await bornOf(api,id); } catch { /* Then the next doubt ends the approval. */ }
}
export async function isSame(api,id) {
  const grant=grants.get(id), born=await bornOf(api,id).catch(()=>{});
  // Whatever happened in between has already been dealt with.
  return grants.get(id)!==grant || born===grant.born;
}
// The document that a script has to find itself in, if only that one is approved.
export const onlyIn=grant=>lasts(grant,grant.url) ? null : grant.born ?? null;

// A request holds its tab, and a run keeps it between its steps, so that two runs never mix. One that
// broke off loses it, and so does every one when the user pauses or approves the tab again.
const KEEPS=15000;
export function keep(id,run) {
  const grant=grants.get(id);
  if(grant) grant.holder={run,until:Date.now()+KEEPS};
}
export function release(id) {
  const grant=grants.get(id);
  if(grant) grant.holder=undefined;
}
export function isKept(id,run) {
  const {holder}=grants.get(id);
  return Boolean(holder) && holder.run!==run && holder.until>Date.now();
}
// Why a request has to end although nothing happened to its tab. What the user resumes or approves in the
// middle of it is not meant for it.
export function interrupted(id) {
  const grant=grants.get(id);
  if(control.paused) return PAUSED;
  if(grant ? !grant.holder : takenBack.has(id)) return BROKEN;
  return grant?.holder.stopped && STOPPED;
}
// Why a tab without an approval has none.
export async function whyNot(api,id,going) {
  if(Number.isInteger(id) && !await api.tabs.get(id).catch(()=>null)) return missing(id);
  if(!takenBack.has(id)) return UNAPPROVED;
  return going ? BROKEN : TAKEN_BACK;
}
// Ends what a run is waiting for. The changed grant interrupts it wherever it stands.
export function stopRun(id,run) {
  const grant=grants.get(id);
  if(grant.holder?.run===run) grants.set(id,{...grant,epoch:crypto.randomUUID(),holder:{...grant.holder,stopped:true}});
}

export async function bringForward(api,id) {
  if((await api.tabs.get(id)).active) return;
  await api.tabs.update(id,{active:true});
  await sleep(300);
}

export async function checked(api,id,scope,until=0) {
  for(let renewed=false;;) {
    if(control.paused) throw new Refused(PAUSED);
    const grant=grants.get(id);
    if (!grant) throw new Refused(await whyNot(api,id,true));
    if (scope!=='browser' && scope!==grant.scope) throw new Refused(UNAPPROVED);
    if (grant.holder?.stopped) throw new Refused(STOPPED);
    const tab=await api.tabs.get(id);
    await grant.doubt;
    if (grant===grants.get(id) && tab.url===grant.url && !tab.pendingUrl) return {grant,tab};
    // A page that only started to leave may stay after all, for example when the link was a download.
    const url=tab.url || tab.pendingUrl, next=follow(id,url) || (isPart(grants.get(id),url) ? shifted(grants.get(id),url) : null);
    if (!next && tab.url!==grant.url) throw new Refused(departed(tab));
    if (Date.now()>=until && (renewed || tab.pendingUrl)) throw new Loading(LOADING);
    if (tab.pendingUrl) await sleep(50);
    else if (next) grants.set(id,next);
    renewed=true;
  }
}
