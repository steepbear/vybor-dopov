const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const roles={system_admin:'Системный администратор',organization_admin:'Администратор организации',methodologist:'Методолог',student:'Ученик',server:'Сервер'};
const ops={INSERT:'Создание',UPDATE:'Изменение',DELETE:'Удаление',reset_password:'Смена пароля',set_active:'Изменение активности',create_branch:'Создание филиала',create_methodologist:'Создание методолога',create_organization_admin:'Создание администратора',update_branch:'Изменение филиала',create_student:'Создание ученика',assign_existing_student:'Выдача аккаунта',bulk_create_students:'Массовая регистрация',v9_admit_students:'Регистрация учеников'};
export function renderJournal({client,body,section,organizations=[],branches=[]}){
 const login=section==='logins',title=login?'Журнал входов':'Журнал действий';
 const names=(list,id)=>list.find(x=>x.id===id)?.name||id||'—';
 body.innerHTML='<h1>'+title+'</h1><section class="v9-card"><form class="v9-actions" data-journal-filter><label>С даты <input type="date" name="from"></label><label>По дату <input type="date" name="to"></label><label>Организация <select name="org"><option value="">Все</option>'+organizations.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.name)+'</option>').join('')+'</select></label><label>Филиал <select name="branch"><option value="">Все</option>'+branches.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+'</option>').join('')+'</select></label>'+(login?'<label>Результат <select name="success"><option value="">Все</option><option value="true">Успешно</option><option value="false">Отказ</option></select></label><label>Логин <input name="search" maxlength="254"></label>':'<label>Операция <select name="operation"><option value="">Все</option>'+Object.entries(ops).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('')+'</select></label>')+'<button type="submit" class="v9-button">Найти</button></form><div data-journal-results></div><div class="v9-actions"><button type="button" data-prev>Назад</button><span data-page></span><button type="button" data-next>Далее</button></div></section>';
 const form=body.querySelector('[data-journal-filter]'),out=body.querySelector('[data-journal-results]'),prev=body.querySelector('[data-prev]'),next=body.querySelector('[data-next]'),pageLabel=body.querySelector('[data-page]');
 let page=0,request=0,filters=new FormData(form);const size=50;
 async function load(){
 const seq=++request;prev.disabled=next.disabled=true;out.textContent='Загрузка…';
 try{
 let q=client.from(login?'login_journal':'action_journal').select('*').order('occurred_at',{ascending:false}).order('id',{ascending:false});
 const get=k=>String(filters.get(k)||'');
 if(get('from'))q=q.gte('occurred_at',get('from')+'T00:00:00+03:00');
 if(get('to'))q=q.lte('occurred_at',get('to')+'T23:59:59.999+03:00');
 if(get('org'))q=q.eq('organization_id',get('org'));if(get('branch'))q=q.eq('branch_id',get('branch'));
 if(login&&get('success'))q=q.eq('success',get('success')==='true');
 if(login&&get('search').trim())q=q.ilike('login','%'+get('search').trim().replace(/[%_*]/g,'')+'%');
 if(!login&&get('operation'))q=q.eq('operation',get('operation'));
 const {data,error}=await q.range(page*size,page*size+size);if(error)throw error;if(seq!==request||!out.isConnected)return;
 const rows=data||[],more=rows.length>size;
 const heads=['Дата и время (МСК)','Пользователь','Роль','Организация','Филиал',...(login?['Результат']:['Операция','Объект','Реквизиты'])];
 const date=x=>new Date(x).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'});
 const cells=x=>[date(x.occurred_at),login?x.login||x.actor_id||'—':x.actor_id||'Сервер',roles[x.actor_role]||x.actor_role||'—',names(organizations,x.organization_id),names(branches,x.branch_id),...(login?[x.success?'Успешно':'Отказ']: [ops[x.operation]||x.operation,x.object_type+' '+x.object_id,(x.changed_fields||[]).join(', ')||'—'])];
 out.innerHTML='<div class="v9-scroll"><table><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.slice(0,size).map(x=>'<tr>'+cells(x).map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="'+heads.length+'">Нет записей</td></tr>')+'</tbody></table></div>';
 pageLabel.textContent='Страница '+(page+1);prev.disabled=page===0;next.disabled=!more;
 }catch(e){if(seq===request&&out.isConnected)out.textContent='Не удалось загрузить журнал: '+(e.message||String(e));}
 }
 form.onsubmit=e=>{e.preventDefault();filters=new FormData(form);page=0;load();};prev.onclick=()=>{if(page>0){page--;load();}};next.onclick=()=>{page++;load();};load();
}
