/* MEZ admin bot monitoring. Status reads are passive; restart requires explicit master-key confirmation. */
(function(){
 'use strict';
 const timeFormat=new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'medium',timeZone:'Europe/Moscow'});
 const time=value=>{try{return timeFormat.format(new Date(value))+' МСК';}catch{return '—';}};
 const safeCode=value=>typeof value==='string'&&/^[a-z0-9_]{1,60}$/i.test(value)?value:null;
 const knownErrors={gateway_upgrade_failed:'Не удалось открыть WebSocket Discord',gateway_upgrade_timeout:'Истекло время открытия соединения',gateway_socket_error:'Ошибка WebSocket',gateway_handshake_timeout:'Discord не подтвердил вход в течение 30 секунд',gateway_heartbeat_timeout:'Нет ответа на heartbeat',gateway_bad_hello:'Некорректный приветственный пакет Discord',gateway_dispatch_failed:'Ошибка при обработке события Gateway',gateway_invalid_session:'Discord отклонил сессию; она сброшена',gateway_resume_retry:'Discord попросил повторить восстановление сессии',gateway_reconnect_requested:'Discord запросил переподключение',discord_close_4004:'Discord не принял токен',discord_close_4013:'Некорректные Gateway intents',discord_close_4014:'Запрошенные intents не разрешены в Discord Developer Portal',discord_close_4007:'Discord отклонил номер события сессии',discord_close_4009:'Сессия Discord истекла',interaction_failed:'Команда Discord завершилась ошибкой',registration_failed:'Не удалось зарегистрировать команды',master_key_invalid:'Неверный мастер-ключ',forbidden:'Неверный ключ администратора'};
 const labelError=code=>knownErrors[code]||safeCode(code)||'Неизвестная ошибка';
 const make=(tag,label=null,style=null)=>{const e=document.createElement(tag);if(label!==null)e.textContent=String(label);if(style)e.style.cssText=style;return e;};
 async function read(response){
  let data;try{data=await response.json();}catch{throw Error('HTTP '+response.status);}
  if(!response.ok)throw Error(data?.error?labelError(data.error):'HTTP '+response.status);
  return data;
 }
 function gatewayState(g){
  if(!g)return {label:'Нет данных',color:'#b8a4ab',detail:'Не удалось запросить состояние Gateway. Это не доказывает, что бот выключен.'};
  if(!g.enabled)return {label:'Отключён',color:'#b8a4ab',detail:'Переменная GATEWAY_ENABLED выключена.'};
  if(g.configured===false)return {label:'Не настроен',color:'#ff7777',detail:'Секрет Discord не настроен в Worker.'};
  if(g.stopped)return {label:'Остановлен',color:'#ff7777',detail:'Автоподключение остановлено. После устранения причины можешь перезапустить бота.'};
  if(g.ready&&g.connected)return {label:'В сети',color:'#7ee2a8',detail:'Discord подтвердил READY или RESUMED; соединение открыто.'};
  if(g.connected)return {label:'Подключается',color:'#ffd282',detail:g.ready===undefined?'WebSocket открыт. В старой версии Gateway нет признака готовности.':'WebSocket открыт, ожидаем подтверждение Discord.'};
  if(g.connecting||g.restarting)return {label:'Подключается',color:'#ffd282',detail:'Устанавливается соединение с Discord.'};
  return {label:'Не подключён',color:'#ff7777',detail:'Нет открытого WebSocket. Gateway может ждать автоматического повтора.'};
 }
 function mountMonitor(container){
  if(!container)throw Error('monitor container required');
  container.replaceChildren();let refreshing=false,restarting=false,rev=0,latest={};
  const shell=make('section',null,'display:grid;gap:20px;min-width:0;color:#ead5d5');shell.className='card';
  const header=make('div',null,'display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap');
  const intro=make('div');intro.append(make('h2','🤖 МОНИТОРИНГ БОТА','margin:0 0 5px;color:#ff6666;font-size:17px'),make('div','Discord Gateway • Cloudflare Worker • D1','font-size:11px;color:#b29b9b;line-height:1.6'));
  const controls=make('div',null,'display:flex;align-items:center;gap:8px;flex-wrap:wrap');
  const refresh=make('button','⟳ Обновить');refresh.className='btn btn-sm';refresh.type='button';refresh.style.cssText='width:auto;min-width:100px';
  const restart=make('button','↻ Перезапустить бота');restart.className='btn btn-sm';restart.type='button';restart.style.cssText='width:auto;border-color:#b74a4a;background:rgba(125,20,20,.36)';restart.disabled=true;
  controls.append(refresh,restart);header.append(intro,controls);shell.append(header);
  const activity=make('div','Загрузка состояния…','font-size:11px;line-height:1.5;color:#bca2a2;min-height:16px');activity.setAttribute('role','status');activity.setAttribute('aria-live','polite');shell.append(activity);
  const cards=make('div',null,'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:12px');cards.className='mz-monitor-grid';shell.append(cards);
  const versions=make('div',null,'padding:12px;border:1px solid rgba(255,60,60,.2);border-radius:11px;line-height:1.6;font-size:11px;background:rgba(100,0,0,.10)');shell.append(versions);
  const events=make('div',null,'border:1px solid rgba(255,60,60,.2);border-radius:12px;padding:12px;line-height:1.6;font-size:11px');shell.append(events);
  shell.append(make('p','Статус проверяется по запросу, без постоянного опроса. Количество участников онлайн — приблизительная последняя сводка Discord (если она доступна).','font-size:10px;color:#ac9292;margin:0;line-height:1.5'));container.append(shell);
  const signal=(txt,error=false)=>{activity.textContent=txt;activity.style.color=error?'#ff8b8b':'#bca2a2';};
  function buttonState(){refresh.disabled=refreshing||restarting;restart.disabled=refreshing||restarting||!latest.gateway?.enabled||latest.gateway?.configured===false;}
  const card=(title,value,color,details)=>{const item=make('div',null,'padding:12px;border:1px solid rgba(255,60,60,.23);border-radius:12px;background:linear-gradient(145deg,rgba(80,0,0,.28),rgba(17,0,0,.4));min-width:0');item.className='mz-monitor-metric';const number=make('div',value,'font-size:16px;margin:8px 0;color:'+color+';overflow-wrap:anywhere');number.className='mz-monitor-value';item.append(make('div',title,'font-size:10px;color:#bba3a3'),number,make('div',details,'font-size:10px;line-height:1.5;color:#ab9595;overflow-wrap:anywhere'));cards.append(item);};
  function render(){
   const {health,gateway:g,stats,errors}=latest;const state=gatewayState(g);cards.replaceChildren();
   card('DISCORD BOT',state.label,state.color,state.detail);
   card('CLOUDFLARE WORKER',health?.ok?'Доступен':'Нет данных',health?.ok?'#7ee2a8':'#ff7777',health?.version?'Версия '+health.version:(errors?.health||'Проверка API не ответила'));
   card('БАЗА D1',health?.database===true?'Доступна':health?.database===false?'Ошибка':'Нет данных',health?.database===true?'#7ee2a8':health?.database===false?'#ff7777':'#b8a4ab','Проверка чтения через Worker');
   const online=Number.isInteger(stats?.online)&&stats.online>=0?String(stats.online):'—';card('ОНЛАЙН НА СЕРВЕРЕ',online,'#ead5d5',online==='—'?'Нет свежей сводки Discord':'Приблизительно, по Discord');
   versions.replaceChildren(make('strong','Версии сервисов','font-size:12px;color:#ead5d5'),make('div','Worker: '+(health?.version||'—')+'   ·   Gateway: '+(g?.version||'—'),'margin:5px 0;overflow-wrap:anywhere'));if(health?.version&&g?.version&&health.version!==g.version)versions.append(make('div','Версии расходятся. Gateway может оставаться на старой версии после обычного deploy до 5 минут; если необходимо немедленное обновление, используй команду:','color:#ffd282'),make('code','npx wrangler deploy --durable-objects-code-update-mode immediate','display:block;color:#ffb1b1;overflow-wrap:anywhere;margin-top:6px'));else if(health?.version&&g?.version)versions.append(make('span','Версии совпадают.','color:#7ee2a8'));
   events.replaceChildren(make('h3','Последние события','font-size:12px;margin:0 0 6px;color:#ead5d5'));
   function line(title,main,when,extra=null){const row=make('div',null,'display:grid;grid-template-columns:minmax(105px,.7fr) minmax(0,1.3fr);gap:10px;padding:8px 0;border-top:1px solid rgba(150,80,80,.18)');const val=make('div',main,'overflow-wrap:anywhere;color:'+(extra==='error'?'#ff8b8b':'#ead5d5'));if(when)val.append(make('div',time(when),'font-size:10px;color:#a98d8d;margin-top:2px'));row.append(make('div',title,'color:#aa9393'),val);events.append(row);}
   line('WebSocket открыт',g?.last_connected?'Соединение установлено':'—',g?.last_connected);
   line('Discord READY',g?.last_ready?'Вход подтверждён':'—',g?.last_ready);
   line('Discord RESUMED',g?.last_resumed?'Сессия восстановлена':'—',g?.last_resumed);
   const c=g?.last_close;line('Последний разрыв',c?('Код '+c.code+(c.fatal?' · требует внимания':'')):'—',c?.at,c?.fatal?'error':null);
   const i=g?.last_interaction;let name=typeof i?.name==='string'&&/^[a-zа-яё0-9_]{1,40}$/iu.test(i.name)?i.name:'компонент';line('Последняя команда',i?(name+' · '+(i.status==='error'?labelError(i.error):i.status==='handled'?'обработана':'статус неизвестен')+(i.version?' · v'+i.version:'')):'—',i?.at,i?.status==='error'?'error':null);
   const e=g?.last_error;line('Последняя ошибка',e?labelError(e.code)+(safeCode(e.code)?' ('+e.code+')':''):'Не зарегистрировано',e?.at,e?'error':null);
   const reg=g?.last_registration;line('Последняя регистрация',reg?(reg.status==='ok'?'Глобальных: '+(reg.count??'—')+' · серверных: '+(reg.guildCount??0):labelError(reg.error)):'—',reg?.at,reg?.status==='error'?'error':null);
   if(errors?.gateway)line('Ошибка запроса Gateway',errors.gateway,null,'error');if(errors?.health)line('Ошибка проверки Worker',errors.health,null,'error');
  }
  async function load({quiet=false}={}){
   if(refreshing)return;refreshing=true;buttonState();if(!quiet)signal('Проверяю состояние…');const n=++rev;
   try{
    const api=(path,admin=false)=>Promise.resolve().then(()=>admin?adminFetch(BOT_API+path):fetch(BOT_API+path,{cache:'no-store'})).then(read);
    const result=await Promise.allSettled([api('/health'),api('/admin/gateway/status',true),api('/stats')]);if(n!==rev)return;
    latest={errors:{}};['health','gateway','stats'].forEach((key,i)=>{const entry=result[i];if(entry.status==='fulfilled')latest[key]=entry.value;else latest.errors[key]=entry.reason?.message||'Ошибка запроса';});
    render();if(!quiet)signal('Обновлено: '+time(Date.now()),!!latest.errors.gateway||!!latest.errors.health);
   }finally{refreshing=false;buttonState();}
  }
  async function doRestart(){
   if(restarting||refreshing||restart.disabled)return;restarting=true;buttonState();
   try{
    const key=await winnerDialog({title:'Перезапустить Discord-бота',message:'Соединение Discord на короткое время прервётся. Заказы, файлы и база D1 останутся без изменений. Введи мастер-ключ, чтобы продолжить.',secret:true,confirmText:'Перезапустить',danger:true});
    if(!key)return;
    signal('Перезапускаю Discord Gateway…');
    // One atomic request: closing the browser midway cannot leave the bot intentionally stopped.
    const g=await read(await adminFetch(BOT_API+'/admin/gateway/restart',{master:true,masterKey:key,method:'POST'}));latest.gateway=g;render();
    // Only a couple of status reads, not a background timer or paid dependency.
    if(!g.ready&&!g.stopped&&g.enabled){for(let i=0;i<2;i++){await new Promise(r=>setTimeout(r,2000));await load({quiet:true});if(latest.gateway?.ready||latest.gateway?.stopped)break;}}
    const final=latest.gateway||g;
    if(final.ready&&final.connected)signal('Перезапуск завершён: Discord подтвердил подключение.');
    else if(final.stopped)signal('Discord Gateway не подключился и остановлен. Проверь последнюю ошибку.',true);
    else signal('Запрос перезапуска выполнен, готовность Discord пока не подтверждена. Нажми «Обновить».',!final.connected);
   }catch(e){signal('Не удалось подтвердить перезапуск: '+(e?.message||'Ошибка запроса')+'. Обнови состояние перед повторной попыткой.',true);}
   finally{restarting=false;buttonState();}
  }
  refresh.onclick=()=>load();restart.onclick=doRestart;void load();return {refresh:load,restart:doRestart};
 }
 globalThis.mountMonitor=mountMonitor;
})();
