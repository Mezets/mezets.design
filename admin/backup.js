/* Private manual backup tab. The authenticated API never sends backup data to another service. */
function mountBackup(container) {
  if (!container) return;
  container.replaceChildren();
  const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;return x;};
  const card=el('section','section');
  card.style.cssText='max-width:760px;margin:12px auto;padding:18px;border:1px solid rgba(255,60,60,.25);border-radius:16px;background:rgba(48,8,8,.35);line-height:1.55';
  const heading=el('h2','', 'Резервная копия базы');heading.style.cssText='font-size:20px;margin:0 0 12px;color:#ff6565';
  const intro=el('p','','Скачайте приватную SQL-копию заказов, клиентов, отзывов, скидок и других данных MEZ. Это ручное резервное копирование; на сервере сам файл не хранится.');
  const latest=el('p','', 'Последняя сформированная копия: неизвестно');latest.style.cssText='font-weight:bold;font-size:15px;margin:18px 0 0;color:#ffdfdf';
  const small=el('p','','Дата означает, что сервер подготовил файл, но не подтверждает, что он сохранён на вашем устройстве.');small.style.cssText='opacity:.75;font-size:12px;margin:6px 0 16px';
  const row=el('div','');row.style.cssText='display:flex;flex-wrap:wrap;gap:12px;margin:18px 0';
  const reload=el('button','btn btn-sm','Проверить дату');reload.type='button';reload.style.width='auto';
  const download=el('button','btn btn-sm','Скачать SQL');download.type='button';download.style.cssText='width:auto;background:#731113;color:white;border:1px solid #ff5555';
  row.append(reload,download);
  const status=el('p','','');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.style.cssText='min-height:1.5em;margin:8px 0;color:#ffd2d2;overflow-wrap:anywhere';
  const details=el('div','');details.style.cssText='border-top:1px solid rgba(255,60,60,.25);padding-top:16px;margin-top:12px;font-size:13px;color:#dbaaaa';
  const title=el('strong','','Важно:');const points=el('ul','');points.style.cssText='padding-left:20px;line-height:1.7';
  [
    'Файл может содержать персональные данные и ссылки на вложения. Храните его приватно, не загружайте на публичный GitHub.',
    'Временные сессии, OAuth, ограничители запросов, секреты Cloudflare и сами файлы Discord не включены. После восстановления пользователи войдут заново.',
    'Копия собирается несколькими чтениями и не является атомарным снимком. При большой базе (более 5 МиБ или лимита чтений) частичный файл не выдаётся.',
    'SQL предназначен для проверки в новой пустой локальной SQLite. Автоматического восстановления или удаления данных здесь нет. Для полного снимка воспользуйтесь экспортом D1 в Cloudflare; такой экспорт может содержать чувствительные служебные данные.'
  ].forEach(x=>points.appendChild(el('li','',x)));
  details.append(title,points);
  card.append(heading,intro,latest,small,row,status,details);container.appendChild(card);
  let busy=false;
  const setBusy=b=>{busy=b;reload.disabled=b;download.disabled=b;};
  const say=(message,error=false)=>{status.textContent=message;status.style.color=error?'#ff8080':'#bdf9c1';};
  const explain=code=>({
    master_key_invalid:'Неверный мастер-ключ.',
    forbidden:'Неверный ключ администратора.',
    backup_too_large:'База превысила лимит 5 МиБ. Используйте полный экспорт D1.',
    backup_too_many_rows:'Превышен лимит чтений или записей. Используйте полный экспорт D1.',
    backup_unsafe_number:'Обнаружено число, которое нельзя экспортировать без потери точности. Используйте экспорт D1.',
    backup_unsupported_schema:'Схема базы не поддерживается быстрым экспортом.',
    rate_limited:'Слишком много попыток. Попробуйте через несколько минут.'
  })[code]||('Не удалось получить резервную копию ('+String(code||'ошибка')+').');
  async function keyFor(action){
    if(typeof winnerDialog!=='function')return null;
    return winnerDialog({title:action==='export'?'Скачать приватную копию':'Посмотреть дату копии',message:action==='export'?'Файл будет содержать приватные данные MEZ. Укажите мастер-ключ; сохраните файл только в безопасном месте.':'Для просмотра истории копии нужен мастер-ключ.',secret:true,confirmText:action==='export'?'Скачать':'Проверить'});
  }
  async function fetchInfo(key){
    const res=await adminFetch(BOT_API+'/admin/backup/info',{master:true,masterKey:key});
    const info=await res.json().catch(()=>({}));
    if(!res.ok)throw Error(explain(info.error||res.status));
    const data=info.last;
    if(data?.generated_at){
      const dt=new Date(data.generated_at);
      const time=Number.isFinite(dt.getTime())?dt.toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК':'—';
      const size=Number.isFinite(data.bytes)?(data.bytes/1024).toLocaleString('ru-RU',{maximumFractionDigits:1})+' КиБ':'—';
      latest.textContent='Последняя сформированная копия: '+time+' · '+data.rows+' записей · '+size;
      small.textContent='Это время формирования, не подтверждение сохранения файла.'+(data.sequence_preserved?'':' Счётчики автонумерации могли не попасть в копию.');
    } else {
      latest.textContent='Последняя сформированная копия: ещё нет';
      small.textContent='Сервер пока не зафиксировал успешную генерацию. Это не означает, что старых копий не существует.';
    }
  }
  reload.onclick=async()=>{
    if(busy)return;setBusy(true);
    try{const key=await keyFor('info');if(!key)return;say('Проверяем…');await fetchInfo(key);say('Дата обновлена.');}
    catch(e){say(e.message||'Ошибка запроса.',true);}finally{setBusy(false);}
  };
  download.onclick=async()=>{
    if(busy)return;setBusy(true);
    try{
      const key=await keyFor('export');if(!key)return;say('Формируем SQL, это может занять немного времени…');
      const res=await adminFetch(BOT_API+'/admin/backup/export',{master:true,masterKey:key,method:'POST'});
      if(!res.ok){const d=await res.json().catch(()=>({}));throw Error(explain(d.error||res.status));}
      const contentType=res.headers?.get('content-type')||'';
      if(!contentType.includes('application/sql'))throw Error('Сервер не вернул SQL-файл.');
      const blob=await res.blob();
      const url=URL.createObjectURL(blob),a=el('a','');
      a.href=url;a.download='MEZ-backup-'+new Date().toISOString().replace(/[:.]/g,'-')+'.sql';a.hidden=true;
      document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);}
      say('Файл подготовлен и передан браузеру. Проверьте папку загрузок.');
      try{await fetchInfo(key);}catch{say('Файл подготовлен. Дату копии не удалось обновить, проверьте папку загрузок.');}
    }catch(e){say(e.message||'Ошибка формирования.',true);}finally{setBusy(false);}
  };
}
