const BAN_API = 'https://mez-backend.zalupamusic.workers.dev';

async function getBrowserFingerprintForBan() {
  try {
    const cached = localStorage.getItem('mezets_fp');
    if (cached) return cached;
  } catch(e) {}

  let canvasHash = '';
  try {
    const c = document.createElement('canvas');
    const cx = c.getContext('2d');
    cx.textBaseline = 'top';
    cx.font = "14px 'Arial'";
    cx.fillText('mezets-fp-🔥', 2, 2);
    canvasHash = c.toDataURL();
  } catch(e) {}

  const raw = [
    navigator.userAgent, navigator.language, navigator.hardwareConcurrency || '',
    navigator.deviceMemory || '', screen.width + 'x' + screen.height + 'x' + screen.colorDepth,
    (Intl.DateTimeFormat().resolvedOptions().timeZone) || '', canvasHash
  ].join('###');

  let hash = '';
  try {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      const enc = new TextEncoder().encode(raw);
      const digest = await crypto.subtle.digest('SHA-256', enc);
      hash = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2,'0')).join('');
    }
  } catch(e) {}

  if (!hash) {
    let h = 0x811c9dc5;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    hash = 'fnv' + (h >>> 0).toString(16);
  }

  try { localStorage.setItem('mezets_fp', hash); } catch(e) {}
  return hash;
}

let banEnforced = false;
let banPreviousOverflow = '';
let banInert = [];
let banObserver = null, banMonitor = 0, banElement = null, banGestureCleanup = null;
let banOpenSamples = 0, banClosedSamples = 0, banSoundAttempt = false;
const BAN_DEV_KEY='mezets_ban_devtools_reloaded';
const BAN_TAMPER_KEY='mezets_ban_overlay_reload_at';
const BAN_AUDIO_KEY='mezets_ban_audio_played';
function readBanFlag(key){try{return sessionStorage.getItem(key);}catch{return null;}}
function writeBanFlag(key,value){try{sessionStorage.setItem(key,String(value));return sessionStorage.getItem(key)===String(value);}catch{return false;}}
function clearBanFlag(key){try{sessionStorage.removeItem(key);}catch{}}
function banMarkInert(overlay){
 for(const el of Array.from(document.body.children)){
  if(el!==overlay&&el.id!=='banSound'&&!el.inert){el.inert=true;banInert.push(el);}
 }
}
function banKeyboard(e){
 if(!banEnforced)return;
 const key=String(e.key||'').toUpperCase();
 if(key==='F12'||((e.ctrlKey||e.metaKey)&&e.shiftKey&&['I','J','C','K'].includes(key))||((e.ctrlKey||e.metaKey)&&key==='U')||(e.metaKey&&e.altKey&&['I','J','C'].includes(key))){
  e.preventDefault();e.stopImmediatePropagation();
 }
}
function banContext(e){if(banEnforced){e.preventDefault();e.stopImmediatePropagation();}}
function banReload(reason){
 if(!banEnforced)return;
 // Persist the guard across reloads. If storage is disabled, leave the ban
 // overlay enforced rather than risk a reload loop.
 if(reason==='devtools'){
  if(readBanFlag(BAN_DEV_KEY)==='1'||!writeBanFlag(BAN_DEV_KEY,'1'))return;
 }else{
  const time=Date.now(),before=Number(readBanFlag(BAN_TAMPER_KEY)||0);
  if(time-before<15000||!writeBanFlag(BAN_TAMPER_KEY,time))return;
 }
 location.reload();
}
function banRestoreOverlay(){
 if(!banEnforced||!banElement)return;
 const ov=banElement;
 const missing=!ov.isConnected;
 let style=null;try{style=getComputedStyle(ov);}catch{}
 const obscured=missing||ov.hidden||ov.style.display!=='flex'||style?.display==='none'||style?.visibility==='hidden'||style?.opacity==='0';
 if(missing)document.body.appendChild(ov);
 if(obscured){ov.hidden=false;ov.style.setProperty('display','flex','important');ov.style.setProperty('visibility','visible','important');ov.style.setProperty('opacity','1','important');document.body.style.overflow='hidden';banReload('overlay');}
 banMarkInert(ov);
}
function banCheckDevtools(){
 if(!banEnforced)return;
 // This is only a desktop viewport heuristic, not a way to disable DevTools.
 // Two consecutive large differences trigger one refresh per opening.
 if(!window.matchMedia?.('(pointer: fine)').matches||window.innerWidth<480||!window.outerWidth||!window.outerHeight)return;
 const open=window.outerWidth-window.innerWidth>180||window.outerHeight-window.innerHeight>250;
 if(open){banClosedSamples=0;if(++banOpenSamples>=2)banReload('devtools');}
 else{banOpenSamples=0;if(++banClosedSamples>=3)clearBanFlag(BAN_DEV_KEY);}
}
function stopBanSound(){
 banGestureCleanup?.();banGestureCleanup=null;banSoundAttempt=false;
 document.getElementById('banSoundEnable')?.remove();
 const sound=document.getElementById('banSound');if(sound){try{sound.pause();sound.currentTime=0;}catch{}}
}
function startBanSound(overlay){
 const sound=document.getElementById('banSound');
 if(!sound||readBanFlag(BAN_AUDIO_KEY)==='1'||banSoundAttempt)return;
 let pending=false;
 const removeGestures=()=>{for(const t of ['pointerdown','keydown','touchstart'])document.removeEventListener(t,retry,true);};
 const retry=()=>{if(banEnforced)attempt();};
 const showButton=()=>{
  if(!banEnforced||sound.error)return;
  if(!document.getElementById('banSoundEnable')){
   const b=document.createElement('button');b.type='button';b.id='banSoundEnable';b.textContent='🔊 Включить звук';
   b.style.cssText='font:inherit;font-size:10px;padding:12px 16px;margin-top:18px;border:1px solid #e33;border-radius:8px;color:#ffe1e1;background:#390606;cursor:pointer';
   b.addEventListener('click',retry);overlay.appendChild(b);
  }
  removeGestures();for(const t of ['pointerdown','keydown','touchstart'])document.addEventListener(t,retry,true);
  banGestureCleanup=removeGestures;
 };
 const attempt=()=>{
  if(!banEnforced||pending||banSoundAttempt)return;
  pending=true;try{sound.currentTime=0;Promise.resolve(sound.play()).then(()=>{
    pending=false;if(!banEnforced){sound.pause();return;}banSoundAttempt=true;writeBanFlag(BAN_AUDIO_KEY,'1');
    removeGestures();banGestureCleanup=null;document.getElementById('banSoundEnable')?.remove();
  },()=>{pending=false;showButton();});}catch{pending=false;showButton();}
 };
 attempt();
}
function enforceBanOverlay(reason) {
 const overlay=document.getElementById('banOverlay')||banElement,reasonLine=document.getElementById('banReasonLine');
 if(!overlay)return;
 const first=!banEnforced;
 if(first){banEnforced=true;banPreviousOverflow=document.body.style.overflow;banElement=overlay;banInert=[];banOpenSamples=banClosedSamples=0;banMarkInert(overlay);}
 overlay.hidden=false;overlay.style.setProperty('display','flex','important');overlay.setAttribute('role','alert');document.body.style.overflow='hidden';
 if(reasonLine){reasonLine.textContent=reason?'Причина: '+reason:'';reasonLine.style.display=reason?'block':'none';}
 if(first){
  document.addEventListener('keydown',banKeyboard,true);document.addEventListener('contextmenu',banContext,true);
  if(typeof MutationObserver!=='undefined'){banObserver=new MutationObserver(banRestoreOverlay);banObserver.observe(overlay,{attributes:true,attributeFilter:['style','class','hidden']});banObserver.observe(document.body,{childList:true});}
  banMonitor=setInterval(()=>{banRestoreOverlay();banCheckDevtools();},1000);
  startBanSound(overlay);
 }
}
function clearBanOverlay(){
 // Only reached on a verified server response saying the user is not banned.
 clearBanFlag(BAN_DEV_KEY);clearBanFlag(BAN_TAMPER_KEY);clearBanFlag(BAN_AUDIO_KEY);
 if(!banEnforced)return;
 banEnforced=false;banObserver?.disconnect();banObserver=null;clearInterval(banMonitor);banMonitor=0;
 document.removeEventListener('keydown',banKeyboard,true);document.removeEventListener('contextmenu',banContext,true);
 stopBanSound();
 const overlay=document.getElementById('banOverlay')||banElement;if(overlay)overlay.style.setProperty('display','none','important');banElement=null;
 for(const el of banInert)el.inert=false;banInert=[];document.body.style.overflow=banPreviousOverflow;
}
function hideLoadingGate(){const gate=document.getElementById('loadingGate');if(gate)gate.style.display='none';}
async function checkSiteBanOnLoad(){
 const session=localStorage.getItem('mezets_session')||'';
 try{
  const res=await fetch(BAN_API+'/check-ban',{mode:'cors',cache:'no-store',headers:session?{'X-Session-Token':session}:{}});
  if(!res.ok)throw Error('check_failed');const data=await res.json();
  if(data.banned)enforceBanOverlay(data.reason);else clearBanOverlay();hideLoadingGate();
 }catch{hideLoadingGate();} // A network failure does not clear a previously verified ban.
}

async function checkMaintenance() {
  const toast = document.getElementById('maintToast');
  if (!toast) return;
  try {
    const res  = await fetch(BAN_API+'/maintenance-status', { mode: 'cors',signal:AbortSignal.timeout(8000) });
    if(!res.ok) throw new Error();
    const data = await res.json();
    window.dispatchEvent(new Event('mez-online'));
    if (data.on) {
      const msgEl   = document.getElementById('maintToastMsg');
      const titleEl = document.getElementById('maintToastTitle');
      if (msgEl)   msgEl.innerHTML = data.msg || '';
      if (titleEl) titleEl.textContent = data.title || 'Тех. неполадки';
      toast.style.transform = 'translateY(0)';
    } else {
      toast.style.transform = 'translateY(140%)';
    }
  } catch(e) { window.dispatchEvent(new Event('mez-offline')); }
}

setTimeout(hideLoadingGate, 6000);
checkSiteBanOnLoad();
setInterval(checkSiteBanOnLoad, 60000);
if(!document.currentScript?.hasAttribute('data-own-maintenance')){
 checkMaintenance();
 setInterval(checkMaintenance, 60000);
}

// --- PAYMENT_METHODS_START ---
var PAYMENT_METHODS = [
  {"key": "sbp", "label": "СБП"},
  {"key": "card", "label": "Карта"},
  {"key": "steam_gift", "label": "Подарок Steam"},
  {"key": "steam_topup", "label": "Пополнение Steam"}
];
// --- PAYMENT_METHODS_END ---
