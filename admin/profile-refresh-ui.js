/* Batch avatar refresh; no token storage or direct API requests to Discord. */
(function(){
 'use strict';
 const translate={discord_404:'Профиль не найден',discord_429:'Лимит запросов Discord',discord_403:'Бот не имеет доступа к профилям',discord_401:'Discord отклонил токен бота',discord_not_configured:'Токен бота не настроен',discord_profile_identity_mismatch:'Discord вернул другой ID',discord_avatar_invalid:'Некорректный аватар',discord_profile_name_missing:'Имя профиля недоступно',discord_network_error:'Discord недоступен',profile_refresh_failed:'Ошибка обновления',master_key_invalid:'Неверный мастер-ключ'};
 const label=e=>translate[e]||e||'Неизвестная ошибка';
 const elem=(v,fallback)=>typeof v==='string'?document.getElementById(v):v||document.getElementById(fallback);
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 let running=null,bindings=[];
 function putStatus(binding,message,kind='info'){
  const el=binding.status;if(!el)return;el.textContent=message;el.className='status '+kind;el.style.display='block';el.setAttribute('role','status');el.setAttribute('aria-live','polite');
 }
 function broadcast(message,kind){for(const b of bindings)putStatus(b,message,kind);}
 function setDisabled(value){for(const b of bindings)if(b.button)b.button.disabled=value;}
 function detailLists(st){
  const failed=document.getElementById('profilesFailed');if(failed){failed.replaceChildren();if(st.failed?.length){const h=document.createElement('p');h.textContent='Не удалось обновить '+(st.failed_count||st.failed.length)+' профилей. Старые аватары сохранены.';failed.append(h);for(const r of st.failed){const d=document.createElement('p');d.textContent=r.id+' · '+label(r.reason);failed.append(d);}}}
  const missing=document.getElementById('profilesMissing');if(missing){missing.replaceChildren();if(st.missing_ids?.length){const h=document.createElement('p');h.textContent='У '+st.missing_ids.length+' видимых исторических записей нет подтверждённого ID. Аватары не изменены. Привяжи ID через раздел базы данных вручную.';missing.append(h);}}
 }
 function render(st){
  const msg='Обновлено '+(st.updated||0)+' из '+(st.total||0)+' профилей · записей изменено '+(st.changed_rows||0)+(st.failed_count?' · ошибок '+st.failed_count:'');
  if(st.running){const next=st.retry_after_ms>0?' · повтор через '+Math.ceil(st.retry_after_ms/1000)+' сек.':'';broadcast('Проверено '+(st.done||0)+' из '+(st.total||0)+' · '+msg+next,'info');}
  else broadcast(st.error?msg+' · '+label(st.error):'Готово: '+msg,st.error||st.failed_count?'err':'ok');
  detailLists(st);
 }
 async function master(){
  const current=document.getElementById('masterKeyInput')?.value?.trim();if(current)return current;
  try{const saved=sessionStorage.getItem('mezets_admin_master_key');if(saved)return saved;}catch{}
  if(typeof winnerDialog==='function')return winnerDialog({title:'Обновить аватары Discord',message:'Обновятся только профили с подтверждённым Discord ID. Введи мастер-ключ.',secret:true,confirmText:'Обновить'});
  // adminFetch uses existing master-key flow when not supplied; never persist a master key here.
  return undefined;
 }
 async function readStatus(){const res=await adminFetch(BOT_API+'/admin/profiles/status');if(!res.ok)throw Error('HTTP '+res.status);return res.json();}
 window.startProfilesRefreshAll=function startProfilesRefreshAll(options={}){
  const binding={status:elem(options.status||options.statusId,'profilesStatus'),button:elem(options.button||options.buttonId,'profilesRefreshBtn'),onFinished:options.onFinished};
  if(binding.status||binding.button)bindings.push(binding);
  if(running){if(binding.button)binding.button.disabled=true;putStatus(binding,'Уже обновляю профили…');return running;}
  setDisabled(true);broadcast('Подключаюсь к Discord…');
  running=(async()=>{
   let completed;
   try{
    const key=await master();if(key===null||key===''){broadcast('Обновление отменено.','info');return null;}
    let next=false;const start=Date.now();
    // Persistent server-side cursor permits a safe continuation even after the page is closed.
    for(let i=0;i<100&&Date.now()-start<5*60*1000;i++){
      const opts={master:true,method:'POST',body:{resume:next},...(key?{masterKey:key}:{})};
      const res=await adminFetch(BOT_API+'/admin/profiles/refresh',opts);const st=await res.json().catch(()=>({}));if(!res.ok)throw Error(label(st.error||'HTTP '+res.status));
      render(st);
      if(!st.running&&!st.busy){completed=await readStatus();render(completed);if(!completed.error){for(const b of bindings){if(typeof b.onFinished==='function')await b.onFinished(completed);}}return completed;}
      next=true;
      const delay=Math.max(1250,Number(st.retry_after_ms)||0,st.busy?2500:0);
      if(delay>60000||Date.now()+delay-start>5*60*1000){broadcast('Discord временно ограничил обновление. Прогресс сохранён; нажми кнопку позже.','info');return st;}
      await wait(delay);
    }
    broadcast('Проверка продолжается. Прогресс сохранён; нажми кнопку ещё раз.','info');return completed;
   }catch(e){broadcast('Ошибка: '+e.message,'err');return null;}
   finally{setDisabled(false);bindings=[];running=null;}
  })();
  return running;
 };
 // A tab open may display persistence status without consuming Discord API requests.
 window.readProfilesRefreshAllStatus=async function(options={}){const binding={status:elem(options.status||options.statusId,'profilesStatus'),button:null};try{const st=await readStatus();const previous=bindings;bindings=[binding];render(st);bindings=previous;return st;}catch(e){putStatus(binding,'Ошибка: '+e.message,'err');return null;}};
})();
