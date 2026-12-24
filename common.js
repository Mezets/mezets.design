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
function enforceBanOverlay(reason) {
  const overlay=document.getElementById('banOverlay'),reasonLine=document.getElementById('banReasonLine');
  if(!overlay)return;
  if(!banEnforced){
    banEnforced=true;banPreviousOverflow=document.body.style.overflow;
    banInert=Array.from(document.body.children).filter(el=>el!==overlay&&el.id!=='banSound'&&!el.inert);
    for(const el of banInert)el.inert=true;
  }
  overlay.style.display='flex';overlay.setAttribute('role','alert');document.body.style.overflow='hidden';
  if(reasonLine){reasonLine.textContent=reason?'Причина: '+reason:'';reasonLine.style.display=reason?'block':'none';}
}
function clearBanOverlay(){
 if(!banEnforced)return;
 const overlay=document.getElementById('banOverlay');if(overlay)overlay.style.display='none';
 for(const el of banInert)el.inert=false;banInert=[];banEnforced=false;document.body.style.overflow=banPreviousOverflow;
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
    const res  = await fetch(`${BAN_API}/maintenance-status`, { mode: 'cors' });
    const data = await res.json();
    if (data.on) {
      const msgEl   = document.getElementById('maintToastMsg');
      const titleEl = document.getElementById('maintToastTitle');
      if (msgEl)   msgEl.innerHTML = data.msg || '';
      if (titleEl) titleEl.textContent = data.title || 'Тех. неполадки';
      toast.style.transform = 'translateY(0)';
    } else {
      toast.style.transform = 'translateY(140%)';
    }
  } catch(e) {}
}

setTimeout(hideLoadingGate, 6000);
checkSiteBanOnLoad();
setInterval(checkSiteBanOnLoad, 60000);
checkMaintenance();
setInterval(checkMaintenance, 60000);

// --- PAYMENT_METHODS_START ---
var PAYMENT_METHODS = [
  {"key": "sbp", "label": "СБП"},
  {"key": "card", "label": "Карта"},
  {"key": "steam_gift", "label": "Подарок Steam"},
  {"key": "steam_topup", "label": "Пополнение Steam"}
];
// --- PAYMENT_METHODS_END ---
