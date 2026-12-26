function deliveryNote(m){
  const notes={not_linked:'Только на сайте. Канал Discord не подключён.',uncertain:'Доставка в Discord не подтверждена.',pending:'Ожидается подтверждение Discord.'};
  return Object.hasOwn(notes,m.delivery)?'<div role="status">'+notes[m.delivery]+'</div>':'';
}
function chatHistory(boxId,render,request,onOrder){
  let messages=[],files=[],older=false,generation=0,busy=false;
  function paint(prepend=false){
    const box=document.getElementById(boxId);
    const top=box.scrollTop,height=box.scrollHeight;
    render(messages,files);
    if(older){
      const button=document.createElement('button');
      button.type='button';
      button.className='btn btn-sm';
      button.textContent='Показать предыдущие';
      button.onclick=()=>load(true);
      box.prepend(button);
    }
    if(prepend)box.scrollTop=top+box.scrollHeight-height;
    else if(top>0&&height-top-box.clientHeight>80)box.scrollTop=top;
    else box.scrollTop=box.scrollHeight;
  }
  function clear(){
    generation++;
    busy=false;
    messages=[];files=[];older=false;
    document.getElementById(boxId)?.replaceChildren();
  }
  function reset(data){
    clear();
    messages=data.messages||[];
    files=data.attachments||[];
    older=!!data.more;
    paint();
  }
  async function load(previous){
    if(busy)return;
    const token=generation;
    busy=true;
    try{
      const response=await request(previous?'before='+messages[0].id:'after='+(messages.at(-1)?.id||0));
      if(!response.ok)throw Error();
      const data=await response.json();
      if(token!==generation)return;
      if(!previous)onOrder(data.order);
      if(!messages.length||data.more===undefined){
        if(data.messages?.length)reset(data);
        return;
      }
      if(previous){
        older=data.more;
        messages.unshift(...data.messages);
        files.unshift(...data.attachments);
        paint(true);
      }else if(data.messages.length){
        messages.push(...data.messages);
        files.push(...data.attachments);
        paint();
      }
    }catch(e){
      if(previous)alert('Не удалось загрузить историю. Попробуй ещё раз.');
    }finally{if(token===generation)busy=false}
  }
  return {reset,clear,refresh:()=>load(false)};
}
