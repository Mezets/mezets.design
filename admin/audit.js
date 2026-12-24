(()=>{
 'use strict';
 const labels={orders:'Заказы',discounts:'Скидки и рулетка',reviews:'Отзывы',users:'Пользователи',catalog:'Каталог и портфолио',bot:'Discord-бот',settings:'Настройки'};
 const actions={maintenance:'Изменение режима обслуживания',gateway_start:'Запуск бота',gateway_stop:'Остановка бота',gateway_restart:'Перезапуск бота',gateway_register:'Обновление команд',reviews_sync:'Синхронизация отзывов',recovery_sync:'Синхронизация истории',roulette_sync:'Синхронизация рулетки',online_refresh:'Обновление онлайна',order_sequence:'Изменение номера следующего заказа',identity_edit:'Изменение имени администратора',user_ban:'Блокировка пользователя',user_unban:'Разблокировка пользователя',watchlist_add:'Добавление в список наблюдения',watchlist_remove:'Удаление из списка наблюдения',ip_ban:'Блокировка IP',ip_unban:'Разблокировка IP',category_add:'Добавление категории',category_delete:'Удаление категории',category_toggle:'Изменение активности категории',rules_save:'Сохранение правил',portfolio_save:'Сохранение работы',portfolio_review:'Изменение отзыва на работе',portfolio_delete:'Удаление работы',portfolio_move:'Перемещение работы',portfolio_group_add:'Создание группы работ',portfolio_group_rename:'Переименование группы работ',portfolio_group_dissolve:'Роспуск группы работ',portfolio_group_remove:'Удаление работы из группы',profiles_refresh:'Обновление профилей',discount_edit:'Изменение скидки',discount_hide:'Скрытие выигрыша',discount_reset:'Сброс рулетки участника',discount_announce:'Запрос отправки объявления',order_edit:'Изменение заказа',order_upload:'Загрузка файла заказа',order_delete:'Удаление заказа',order_status:'Изменение статуса заказа',order_price:'Изменение цены заказа',order_discount:'Изменение скидки заказа',order_owner:'Привязка владельца заказа',order_channel:'Создание канала заказа',order_message:'Отправка сообщения в заказ',discord_panel:'Публикация панели тикетов',discord_order_clone:'Перенос заказа из Discord',discord_order_edit:'Изменение заказа',discord_order_item:'Изменение позиции заказа',discord_order_formed:'Формирование заказа',discord_order_done:'Завершение заказа',discord_wait_payment:'Уведомление об ожидании оплаты',discord_payment_received:'Уведомление о получении оплаты',discord_review_publish:'Публикация отзыва администратором',discord_review_delete:'Удаление отзыва',backup_export:'Экспорт резервной копии',identity_link:'Привязка Discord ID к историческим данным',db_row_edit:'Редактирование записи в БД'};
 const make=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt!=null)a.textContent=txt;if(cls)a.className=cls;return a;};
 const dateFmt=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'medium',timeStyle:'short'});
 function formatDate(v){const d=new Date(v);return Number.isNaN(d.getTime())?'—':dateFmt.format(d);}
 window.mountAudit=function(container){
  if(typeof container==='string')container=document.getElementById(container);
  if(!container)return;
  container.replaceChildren();
  const card=make('section',null,'card');
  const css=make('style');css.textContent='.mz-audit-controls{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin:16px 0}.mz-audit-field{display:flex;flex:1 1 155px;flex-direction:column;gap:6px;min-width:0}.mz-audit-field input,.mz-audit-field select{width:100%;margin:0}.mz-audit-table{overflow:auto;max-width:100%;border:1px solid rgba(255,60,60,.18);border-radius:10px}.mz-audit-table table{min-width:620px;width:100%;border-collapse:collapse;font:13px/1.5 system-ui,sans-serif}.mz-audit-table th,.mz-audit-table td{padding:10px 12px;border-bottom:1px solid rgba(255,60,60,.12);text-align:left;color:#f2dedc;vertical-align:top}.mz-audit-table th{color:#ff7373;font-weight:600;background:rgba(255,0,0,.045)}.mz-audit-table td small{color:#bd9d9a}.mz-audit-note{font:12px/1.55 system-ui,sans-serif;color:#c5a5a2}.mz-audit-pager{display:flex;gap:10px;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap}.mz-audit-status{min-height:1.55em;margin:8px 0;color:#d9b8b5}.mz-audit-controls button,.mz-audit-pager button{width:auto;min-width:92px;margin:0}';card.append(css);
  card.append(make('h2','Журнал действий','card-title'),make('p','История успешных административных запросов и подтверждённых действий в Discord с момента подключения журнала. Веб-ключ общий, поэтому отдельную личность веб-администратора определить нельзя. Содержимое заказов, пароли и IP здесь не хранятся.','mz-audit-note'));
  const controls=make('div',null,'mz-audit-controls');
  function input(label,type,values){const l=make('label',label,'mz-audit-field');const field=make(values?'select':'input');if(values){for(const [v,t] of values){const o=make('option',t);o.value=v;field.append(o);}}else field.type=type;l.append(field);controls.append(l);return field;}
  const category=input('Раздел','',[['','Все'],...Object.entries(labels)]);
  const source=input('Источник','',[['','Все'],['web','Админка'],['discord','Discord']]);
  const from=input('С даты (МСК)','date');const to=input('По дату (МСК)','date');
  const refresh=make('button','Обновить','btn btn-sm');refresh.type='button';controls.append(refresh);card.append(controls);
  const status=make('div',null,'mz-audit-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');card.append(status);
  const box=make('div',null,'mz-audit-table');const table=make('table');const head=make('thead');const hrow=make('tr');for(const h of ['Дата (МСК)','Источник','Действие','Объект'])hrow.append(make('th',h));head.append(hrow);table.append(head);const tbody=make('tbody');table.append(tbody);box.append(table);card.append(box);
  const pager=make('div',null,'mz-audit-pager'),prev=make('button','← Назад','btn btn-sm'),next=make('button','Вперёд →','btn btn-sm'),count=make('span','—','mz-audit-note');prev.type=next.type='button';pager.append(prev,count,next);card.append(pager);container.append(card);
  let offset=0,total=0,serial=0;prev.disabled=next.disabled=true;
  async function load(){
   const request=++serial;
   if(from.value&&to.value&&from.value>to.value){status.textContent='Начальная дата должна быть раньше конечной.';return;}
   status.textContent='Загрузка…';tbody.replaceChildren();prev.disabled=next.disabled=true;
   try{
    const p=new URLSearchParams({limit:'50',offset:String(offset)});for(const [k,v] of [['category',category.value],['source',source.value],['from',from.value],['to',to.value]])if(v)p.set(k,v);
    const response=await adminFetch(BOT_API+'/admin/audit?'+p);if(!response.ok)throw Error('HTTP '+response.status);const data=await response.json();if(request!==serial)return;
    total=Number(data.total)||0;const items=Array.isArray(data.items)?data.items:[];
    for(const entry of items){const tr=make('tr');tr.append(make('td',formatDate(entry.created_at)));const ac=make('td');ac.append(make('div',entry.source==='discord'?'Discord':'Админка'));ac.append(make('small',entry.source==='discord'&&entry.actor_discord_id?'ID администратора: '+entry.actor_discord_id:'Общий ключ администратора'));tr.append(ac);const action=make('td',actions[entry.action]||'Административный запрос');action.append(make('br'),make('small',labels[entry.category]||'—'));tr.append(action);tr.append(make('td',entry.target?'#'+entry.target:'—'));tbody.append(tr);}
    status.textContent=items.length?'':'За выбранный период действий нет.';count.textContent=total?`${offset+1}–${Math.min(offset+items.length,total)} из ${total}`:'0 записей';prev.disabled=offset===0;next.disabled=offset+items.length>=total;
   }catch(e){if(request!==serial)return;status.textContent='Не удалось загрузить журнал: '+e.message;count.textContent='—';}
  }
  const reset=()=>{offset=0;load();};for(const f of [category,source,from,to])f.addEventListener('change',reset);refresh.onclick=reset;prev.onclick=()=>{offset=Math.max(0,offset-50);load();};next.onclick=()=>{offset+=50;load();};
  return load();
 };
})();
