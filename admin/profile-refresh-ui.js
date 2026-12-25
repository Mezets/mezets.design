/* Batch avatar refresh; no token storage or direct API requests to Discord. */
(function(){
 'use strict';
 const translate={discord_404:'Профиль не найден',discord_429:'Лимит запросов Discord',discord_403:'Бот не имеет доступа к профилям',discord_401:'Discord отклонил токен бота',discord_not_configured:'Токен бота не настроен',discord_profile_identity_mismatch:'Discord вернул другой ID',discord_avatar_invalid:'Некорректный аватар',discord_profile_name_missing:'Имя профиля недоступно',discord_network_error:'Discord недоступен',profile_refresh_failed:'Ошибка обновления',profile_database_error:'Ошибка базы при обновлении. Прогресс сохранён, попробуй повторить.',internal_error:'Внутренняя ошибка сервера',unknown_profile:'Профиль больше не найден в базе',profile_report_capacity_exceeded:'Слишком много записей. Выбери конкретный раздел и фильтр.',master_key_invalid:'Неверный мастер-ключ'};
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
      if(!st.running&&!st.busy){completed=await readStatus();render(completed);for(const b of bindings){if(typeof b.onFinished==='function')await b.onFinished(completed);}return completed;}
      next=true;
      const delay=Math.max(1250,Number(st.retry_after_ms)||0,st.busy?2500:0);
      if(delay>60000||Date.now()+delay-start>5*60*1000){broadcast('Discord временно ограничил обновление. Прогресс сохранён; нажми кнопку позже.','info');return st;}
      await wait(delay);
    }
    broadcast('Проверка продолжается. Прогресс сохранён; нажми кнопку ещё раз.','info');return completed;
   }catch(e){broadcast('Ошибка: '+e.message,'err');window.loadProfileGaps?.();return null;}
   finally{setDisabled(false);bindings=[];running=null;}
  })();
  return running;
 };
 // A tab open may display persistence status without consuming Discord API requests.
 window.readProfilesRefreshAllStatus=async function(options={}){const binding={status:elem(options.status||options.statusId,'profilesStatus'),button:null};try{const st=await readStatus();const previous=bindings;bindings=[binding];render(st);bindings=previous;return st;}catch(e){putStatus(binding,'Ошибка: '+e.message,'err');return null;}};

 let gaps=null;
 const sources={all:'Все разделы',users:'Пользователи сайта',orders:'Заказы',reviews:'Отзывы',roulette:'Рулетка',portfolio:'Заказчики работ',portfolio_reviews:'Отзывы у работ'};
 const reasons={all:'Все пропуски',missing_id:'Нет Discord ID',missing_avatar:'Нет аватарки',default_avatar:'Стандартная аватарка',conflict:'Аватар другого ID'};
 const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;if(cls)a.className=cls;return a;};
 function buildGaps(root){
   root.replaceChildren();
   const title=el('div','🔎 ПРОПУСКИ ПРОФИЛЕЙ','ptitle');root.append(title,el('div','Стандартная аватарка означает, что пользователь не установил свою. Старые или чужие ID автоматически не подставляются.','db-info'));
   const controls=el('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0';
   function select(entries,labelText){const a=el('select');a.setAttribute('aria-label',labelText);a.style.cssText='flex:1 1 200px;width:auto;margin:0';for(const [v,t] of Object.entries(entries)){const o=el('option',t);o.value=v;a.append(o);}controls.append(a);return a;}
   const source=select(sources,'Раздел'),reason=select(reasons,'Что отсутствует'),reload=el('button','↻ Обновить список','btn btn-sm');reload.type='button';reload.style.width='auto';controls.append(reload);root.append(controls);const status=el('div','','db-info');const list=el('div');root.append(status,list);
   const actions=el('div');actions.style.cssText='display:flex;gap:10px;justify-content:space-between;margin-top:12px;align-items:center';const prev=el('button','‹ Назад','btn btn-sm'),next=el('button','Вперёд ›','btn btn-sm'),page=el('span','','db-info');for(const b of [prev,next]){b.type='button';b.style.width='auto';b.disabled=true;}actions.append(prev,page,next);root.append(actions);
   let offset=0,serial=0;const limit=40;
   async function load(){const n=++serial;status.textContent='Загружаю записи…';reload.disabled=true;list.replaceChildren();try{
      const p=new URLSearchParams({source:source.value,reason:reason.value,offset:String(offset),limit:String(limit)});
      const r=await adminFetch(BOT_API+'/admin/profiles/gaps?'+p);const d=await r.json();if(!r.ok)throw Error(label(d.error||'HTTP '+r.status));if(n!==serial)return;
      status.textContent='Найдено записей: '+d.total;page.textContent=d.total?(offset+1)+'–'+Math.min(offset+limit,d.total)+' из '+d.total:'0';prev.disabled=offset===0;next.disabled=offset+limit>=d.total;
      if(!d.rows.length){list.append(el('div','Нет записей по этому фильтру.','db-info'));return;}
      for(const row of d.rows){const box=el('div',undefined,'pmiss'),name=el('div',row.nickname||'Без ника','pmiss-name');const flags=['missing_id','missing_avatar','default_avatar','conflict'].filter(k=>row[k]).map(k=>reasons[k]);name.append(el('small',sources[row.source]+' · #'+row.record_id+' · '+(row.discord_id||'ID не указан')),el('small',flags.join(' · ')));box.append(name);
        if(row.missing_id&&row.nickname){const b=el('button','Найти ID','btn btn-sm');b.type='button';b.style.width='auto';b.onclick=()=>{if(!document.getElementById('tabDb')?.classList.contains('active'))switchTab('db');if(window.openProfileGapLookup)window.openProfileGapLookup(row.nickname);else setTimeout(()=>{if(window.openProfileGapLookup)window.openProfileGapLookup(row.nickname);else document.getElementById('dataSearchMount')?.scrollIntoView({behavior:'smooth'});},100);};box.append(b);}
        else if(!row.missing_id){const b=el('button','Обновить аватар','btn btn-sm');b.type='button';b.style.width='auto';b.onclick=async()=>{b.disabled=true;try{const key=await master();if(key===null||key==='')return;const rr=await adminFetch(BOT_API+'/admin/profiles/refresh-one',{method:'POST',master:true,body:{discord_id:row.discord_id},...(key?{masterKey:key}:{})});const a=await rr.json();if(!rr.ok)throw Error(label(a.error||'HTTP '+rr.status));status.textContent='Профиль проверен: '+a.username;await load();}catch(e){status.textContent='Не удалось обновить: '+e.message;}finally{b.disabled=false;}};box.append(b);}
        list.append(box);
      }
    }catch(e){if(n===serial){status.textContent='Ошибка поиска: '+e.message;prev.disabled=true;next.disabled=true;}}finally{if(n===serial)reload.disabled=false;}}
   source.onchange=reason.onchange=()=>{offset=0;load();};reload.onclick=()=>{offset=0;load();};prev.onclick=()=>{offset=Math.max(0,offset-limit);load();};next.onclick=()=>{offset+=limit;load();};
   return {load};
 }
 window.loadProfileGaps=function(){const root=document.getElementById('profilesGaps');if(!root)return Promise.resolve();if(!gaps)gaps=buildGaps(root);return gaps.load();};
})();
