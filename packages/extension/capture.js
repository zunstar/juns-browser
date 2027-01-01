// Chrome captures whichever tab is in front, so the picture counts only if the approved tab
// was there before and after.
import {bringForward,checked,grants,sleep} from './access.js';
import {settings} from './settings.js';

const WIDEST=1280;
const HEAVIEST=600000;
const PAUSE=400;
const TRIES=5;

function reasonOf(message) {
  if(/permission/i.test(message)) return 'Chrome allows capture only in tabs where the user clicked the JUNS Browser icon. Ask the user to click it off and on in this tab.';
  if(/quota/i.test(message)) return 'Chrome takes only two pictures a second. Try again in a moment.';
  return 'Chrome could not capture this tab. Its window must be open and not minimized.';
}

async function shrink(picture) {
  const bitmap=await createImageBitmap(await (await fetch(picture)).blob());
  const scale=Math.min(1,WIDEST/bitmap.width);
  const canvas=new OffscreenCanvas(Math.round(bitmap.width*scale),Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  let blob;
  for(let quality=.75;quality>.2;quality-=.15) {
    blob=await canvas.convertToBlob({type:'image/jpeg',quality});
    if(blob.size<=HEAVIEST) break;
  }
  let binary='';
  for(const byte of new Uint8Array(await blob.arrayBuffer())) binary+=String.fromCharCode(byte);
  return {image:btoa(binary),width:canvas.width,height:canvas.height};
}

export async function capture(api,id,{show},until,toJpeg=shrink) {
  if(!settings.capture) return {error:'Screen capture is off. The user can turn it on in the side panel.'};
  const {grant,tab}=await checked(api,id,'browser',until);
  if(!tab.active && show!==true) return {error:'This tab is behind another one. Set show to switch to it, or ask the user to bring it forward.'};
  await bringForward(api,id);
  const inFront=async()=>{
    const now=await api.tabs.get(id);
    await grant.doubt;
    return grants.get(id)===grant && now.active && now.windowId===tab.windowId;
  };
  let picture;
  for(let tries=1;!picture;tries++) {
    if(!await inFront()) return {error:'Another tab came forward. Nothing was captured.'};
    try { picture=await api.tabs.captureVisibleTab(tab.windowId,{format:'jpeg',quality:92}); }
    catch({message}) {
      if(!/quota/i.test(message) || tries===TRIES) return {error:reasonOf(message)};
      await sleep(PAUSE);
    }
  }
  if(!await inFront()) return {error:'Another tab came forward. The picture was discarded.'};
  return toJpeg(picture);
}
