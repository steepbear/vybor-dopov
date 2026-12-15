import {createInfrastructure} from './infrastructure.js?v=1';
import {renderJournal} from './v9-journals.js?v=1';
const client=createInfrastructure();
const $=id=>document.getElementById(id),body=$('content'),dlg=$('editor');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nav=[['home','Главная'],['branches','Филиалы'],['staff','Методологи'],['organization','Моя организация'],['license','Лицензия'],['logins','Журнал входов'],['audit','Журнал действий']];
let data,section='home',busy=false,oid,limited=false,orgTab='general',branchDetail='';
function checked(r){if(r.error)throw r.error;return r.data;}
function msg(s='',err=false){$('status').textContent=s;$('status').className='admin-status '+(err?'v9-error':'v9-note');}
async function api(action,params={}){const r=await client.functions.invoke('school-accounts',{body:{action,...params}});if(r.error){let m=r.error.message;try{m=(await r.error.context.json()).error||m;}catch{}throw Error(m);}if(r.data?.error)throw Error(r.data.error);return r.data;}
function lock(v){busy=v;$('refresh').disabled=v||!oid;document.querySelectorAll('[data-mutation]').forEach(x=>x.disabled=v);$('navigation').querySelectorAll('button').forEach(x=>x.disabled=v||!data);}
async function run(fn){if(busy||!oid)return;lock(true);msg();try{if(!data)render();await fn();}catch(e){msg(e.message||String(e),true);if(!data)body.innerHTML='<h1>Главная</h1><section class="v9-card"><p>Не удалось загрузить данные. Нажмите «Обновить», чтобы повторить попытку.</p></section>';}finally{lock(false);}}
const td=x=>'<td>'+esc(x)+'</td>';
const table=(heads,rows)=>'<div class="v9-scroll"><table><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.join('')||'<tr><td colspan="'+heads.length+'">Нет записей</td></tr>')+'</tbody></table></div>';
const button=(cmd,id,label)=>'<button data-mutation data-cmd="'+cmd+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
const branchName=id=>data.branches.find(b=>b.id===id)?.name||'—';
const metrics=items=>'<div class="v9-metrics">'+items.map(([k,v])=>'<div class="v9-metric"><strong>'+esc(v)+'</strong><small>'+esc(k)+'</small></div>').join('')+'</div>';
function licenseState(l){const d=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());return !l?'Не выдана':l.is_suspended?'Приостановлена':d<l.starts_on?'Ожидает начала':d>l.ends_on?'Истекла':'Действует';}

const orgFields={general:[['name','Рабочее наименование',150],['legal_name','Полное юридическое наименование'],['director_name','Руководитель'],['director_position','Должность руководителя'],['comment','Комментарий']],contacts:[['phone','Телефон организации'],['email','Общий email',254,'email'],['director_email','Email директора',254,'email'],['website','Сайт']],legal:[['inn','ИНН'],['kpp','КПП'],['ogrn','ОГРН / ОГРНИП'],['legal_address','Юридический адрес'],['actual_address','Фактический адрес'],['bank_name','Банк'],['bank_bik','БИК'],['bank_account','Расчётный счёт'],['correspondent_account','Корреспондентский счёт']]};
const contactFields=[['name','ФИО',200],['position','Должность',200],['responsibility','Зона ответственности',500],['phone','Телефон',100],['email','Email',254,'email'],['comment','Комментарий',2000]];
function renderOrganization(){
 const tabs=[['general','Основное'],['contacts','Контакты'],['legal','Реквизиты']],fields=orgFields[orgTab],values={...data.details,name:data.organization.name};
 body.innerHTML='<h1>Моя организация</h1><div class="v9-actions">'+tabs.map(([k,label])=>'<button data-org-tab="'+k+'" class="'+(orgTab===k?'v9-button':'')+'" aria-pressed="'+(orgTab===k)+'">'+esc(label)+'</button>').join('')+'</div><section class="v9-card"><p class="v9-note">Реквизиты доступны для просмотра. Изменения вносит системный администратор.</p>'+table(['Реквизит','Значение'],fields.map(([k,label])=>'<tr>'+td(label)+td(values[k]||'—')+'</tr>'))+'</section>'+(orgTab==='contacts'?'<section class="v9-card"><h2>Контактные лица</h2>'+table(['ФИО','Должность','Ответственность','Телефон','Email','Основной','Комментарий'],data.contacts.map(c=>'<tr>'+td(c.name)+td(c.position)+td(c.responsibility)+td(c.phone)+td(c.email)+td(c.is_primary?'Да':'—')+td(c.comment||'—')+'</tr>'))+'</section>':'');
}

const branchFields=[['address','Адрес',1000],['director_name','Директор филиала',200],['director_email','Email директора',254,'email'],['director_phone','Телефон директора',100],['email','Общий email филиала',254,'email'],['phone','Телефон филиала',100],['comment','Комментарий',2000]];
const branchInfo=id=>data.branchDetails.find(x=>x.branch_id===id)||{};
const smtpHosts=['smtp.yandex.ru','smtp.mail.ru','smtp.gmail.com','smtp.yandex.com','smtp.timeweb.ru','smtp.beget.com'];
function mailSettings(id){return data.mailSettings?.find(x=>x.branch_id===id)||{};}
function renderMail(b){
 const m=mailSettings(b.id);
 const rows=[['Состояние',m.enabled?'Включена':'Отключена'],['Имя отправителя',m.sender_name||'—'],['Email отправителя',m.sender_email||'—'],['SMTP-сервер',m.smtp_host||'smtp.yandex.ru'],['Порт / шифрование','465 / TLS'],['Логин',m.smtp_login||'—'],['Пароль приложения',m.has_password?'Сохранён':'Не задан'],['Последняя проверка',m.last_test_at?new Date(m.last_test_at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' (МСК) · '+(m.last_test_ok?'Успешно':'Ошибка'):'Не выполнялась']];
 return '<section class="v9-card"><h2>Почта филиала (SMTP)</h2><div class="v9-actions">'+button('edit-mail',b.id,'Настроить SMTP')+(b.is_active&&m.enabled&&m.has_password?button('test-mail',b.id,'Отправить тестовое письмо'):'')+'</div>'+table(['Параметр','Значение'],rows.map(x=>'<tr>'+td(x[0])+td(x[1])+'</tr>'))+'<p class="v9-note">Пароль приложения хранится в защищённом хранилище. Тестовое письмо отправляется на сохранённый email отправителя.</p></section>';
}
function editMail(b){
 const m=mailSettings(b.id);
 const field=(key,label,type,max,value)=>'<label>'+esc(label)+'<input name="'+key+'" type="'+type+'" maxlength="'+max+'" value="'+esc(value||'')+'"></label>';
 form('Настройки SMTP · '+b.name,
 field('name','Имя отправителя','text',150,m.sender_name||b.name)+field('email','Email отправителя','email',254,m.sender_email)+
 '<label>SMTP-сервер<select name="host">'+smtpHosts.map(h=>'<option value="'+h+'" '+(h===(m.smtp_host||smtpHosts[0])?'selected':'')+'>'+h+'</option>').join('')+'</select></label>'+
 '<label>Порт<input value="465" readonly></label><label>Шифрование<input value="TLS" readonly></label>'+
 field('login','Логин SMTP','text',254,m.smtp_login)+
 '<label>Пароль приложения<input name="password" type="password" autocomplete="new-password" maxlength="1024" placeholder="'+(m.has_password?'Оставьте пустым, чтобы сохранить прежний':'Введите пароль приложения')+'"></label>'+
 '<label><input type="checkbox" name="enabled" '+(m.enabled?'checked':'')+'> Включить отправку почты</label>'+
 '<p class="v9-note">При изменении сервера, email или логина введите пароль приложения заново. Для Яндекса используется пароль приложения, а не основной пароль.</p>',
 async v=>{checked(await client.rpc('v9_save_branch_mail',{p_branch:b.id,p_name:String(v.name||'').trim(),p_email:String(v.email||'').trim(),p_host:String(v.host||''),p_login:String(v.login||'').trim(),p_password:String(v.password||''),p_enabled:v.enabled==='on'}));});
}
function renderBranches(){
 const b=data.branches.find(x=>x.id===branchDetail);
 if(b){const d=branchInfo(b.id),c=data.counts.find(x=>x.id===b.id)||{},staff=data.methodologists.filter(x=>x.branch_id===b.id);
 body.innerHTML='<div class="v9-actions">'+button('branch-back','','← К списку филиалов')+'</div><h1>'+esc(b.name)+'</h1><p>Код: '+esc(b.v9_code)+' · '+(b.is_active?'Активен':'Отключён')+'</p>'+metrics([['Ученики',c.students||0],['Методологи',staff.length]])+'<div class="v9-actions">'+button('edit-branch',b.id,'Редактировать')+button('branch-toggle',b.id,b.is_active?'Отключить':'Включить')+'</div><section class="v9-card"><h2>Реквизиты филиала</h2>'+table(['Реквизит','Значение'],branchFields.map(([k,label])=>'<tr>'+td(label)+td(d[k]||'—')+'</tr>'))+'</section>'+renderMail(b)+'<section class="v9-card"><h2>Методологи филиала</h2><div class="v9-actions">'+(b.is_active?button('new-staff',b.id,'Создать методолога'):'')+'</div>'+table(['Email','Учётная запись','Действия'],staff.map(u=>'<tr>'+td(u.email)+td(u.is_active?'Активна':'Заблокирована')+'<td><div class="v9-stu-actions">'+button('reset',u.user_id,'Сменить пароль')+button('staff-toggle',u.user_id,u.is_active?'Заблокировать':'Разблокировать')+'</div></td></tr>'))+'</section>';return;}
 body.innerHTML='<h1>Филиалы</h1><div class="v9-actions">'+button('new-branch','','Создать филиал')+'</div><section class="v9-card">'+table(['Название','Код','Директор','Email директора','Статус','Ученики','Методологи'],data.branches.map(b=>{const d=branchInfo(b.id),c=data.counts.find(x=>x.id===b.id)||{};return '<tr tabindex="0" data-cmd="open-branch" data-id="'+esc(b.id)+'">'+td(b.name)+td(b.v9_code)+td(d.director_name||'—')+td(d.director_email||'—')+td(b.is_active?'Активен':'Отключён')+td(c.students||0)+td(c.methodologists||0)+'</tr>';}))+'</section>';
}
function editBranch(b){const d=b?branchInfo(b.id):{};form(b?'Редактировать филиал':'Создать филиал','<label>Название<input name="name" required minlength="2" maxlength="100" value="'+esc(b?.name||'')+'"></label>'+branchFields.map(([k,label,max,type])=>'<label>'+esc(label)+'<input name="'+k+'" type="'+(type||'text')+'" maxlength="'+max+'" value="'+esc(d[k]||'')+'"></label>').join(''),async v=>{
 const name=String(v.name||'').trim();if(name.length<2)throw Error('Введите название филиала');
 let id=b?.id;if(!id){const created=await api('create_branch',{name});id=created.id;branchDetail=id;}else if(name!==b.name)await api('update_branch',{id,name});
 const fields=Object.fromEntries(branchFields.map(([k])=>[k,String(v[k]||'').trim()]));
 checked(await client.from('branch_details').upsert({branch_id:id,...fields},{onConflict:'branch_id'}).select('branch_id').single());
 });}
function render(){
 if(!oid)return;
 $('navigation').innerHTML=nav.filter(x=>!limited||x[0]==='license').map(([k,n])=>'<button data-nav="'+k+'" '+(section===k?'aria-current="page"':'')+'>'+esc(n)+'</button>').join('');
 if(!data){body.innerHTML='<h1>'+esc(nav.find(x=>x[0]===section)?.[1]||'Главная')+'</h1><section class="v9-card" role="status" aria-live="polite" aria-busy="true"><progress aria-label="Загрузка данных" style="width:100%;max-width:240px;accent-color:#4564d7"></progress><p class="v9-note">Загрузка данных…</p></section>';lock(busy);return;}
 if(section==='home')body.innerHTML='<h1>Главная</h1>'+metrics([['Филиалов',data.branches.length],['Методологов',data.methodologists.length],['Учеников',data.counts.reduce((s,c)=>s+Number(c.students),0)]])+'<section class="v9-card"><h2>'+esc(data.organization.name)+'</h2><p>Лицензия: '+esc(licenseState(data.license))+'</p></section>';
 if(section==='branches')renderBranches();
 if(section==='staff')body.innerHTML='<h1>Методологи</h1><div class="v9-actions">'+button('new-staff','','Создать методолога')+'</div><section class="v9-card">'+table(['Email','Филиал','Учётная запись','Действия'],data.methodologists.map(u=>'<tr>'+td(u.email)+td(branchName(u.branch_id))+td(u.is_active?'Активна':'Заблокирована')+'<td><div class="v9-stu-actions">'+button('reset',u.user_id,'Сменить пароль')+button('staff-toggle',u.user_id,u.is_active?'Заблокировать':'Разблокировать')+'</div></td></tr>'))+'</section>';
 if(section==='organization')renderOrganization();
 if(!limited&&(section==='logins'||section==='audit'))renderJournal({client,body,section,organizations:[data.organization],branches:data.branches});
 if(section==='license'){const l=data.license;body.innerHTML='<h1>Лицензия</h1><section class="v9-card">'+(limited?'<p>Доступ ограничен. Обратитесь к системному администратору.</p>':'')+table(['Параметр','Значение'],[['Номер',l?.id||'—'],['Начало',l?.starts_on||'—'],['Окончание',l?.ends_on||'—'],['Статус',licenseState(l)]].map(r=>'<tr>'+td(r[0])+td(r[1])+'</tr>'))+'</section>';}
 lock(busy);
}
async function refresh(){const org=checked(await client.from('organizations').select('id,name,is_active').eq('id',oid).maybeSingle());if(!org?.is_active){data=null;$('navigation').innerHTML='';throw Error('Организация отключена');}$('identity').textContent=org.name;const license=checked(await client.from('organization_licenses').select('id,starts_on,ends_on,is_suspended').eq('organization_id',oid).maybeSingle());limited=licenseState(license)!=='Действует';if(limited){data={organization:org,license};section='license';}else {const [overview,d,c,bd,mail]=await Promise.all([api('organization_overview'),client.from('organization_details').select('*').eq('organization_id',oid).maybeSingle(),client.from('organization_contacts').select('*').eq('organization_id',oid).order('name'),client.from('branch_details').select('*'),client.from('branch_mail_settings').select('branch_id,sender_name,sender_email,smtp_host,smtp_port,encryption,smtp_login,enabled,has_password,last_test_at,last_test_ok')]);data={...overview,details:checked(d)||{},contacts:checked(c),branchDetails:checked(bd),mailSettings:checked(mail)};}$('identity').textContent=org.name;render();}
function form(title,fields,save){dlg.innerHTML='<form class="admin-form"><h2>'+esc(title)+'</h2>'+fields+'<p id="formError" class="v9-error"></p><div class="v9-actions"><button type="button" data-close>Отмена</button><button type="submit" class="v9-button" data-mutation>Сохранить</button></div></form>';dlg.showModal();dlg.querySelector('form').onsubmit=async e=>{e.preventDefault();if(busy)return;const v=Object.fromEntries(new FormData(e.target));lock(true);try{const result=await save(v);dlg.close();await refresh();msg('Изменения сохранены');if(result?.password)credentials(result.email,result.password);}catch(err){if(dlg.open)$('formError').textContent=err.message;else msg(err.message,true);}finally{lock(false);}};}
function credentials(email,password){dlg.innerHTML='<h2>Учётные данные</h2><p>Сохраните пароль: он показывается один раз.</p><p>Логин: <strong>'+esc(email)+'</strong></p><p>Пароль: <strong>'+esc(password)+'</strong></p><button data-close>Закрыть</button>';dlg.showModal();}
document.addEventListener('click',e=>{if(e.target.closest('[data-close]')){if(!busy)dlg.close();return;}if(busy||!data)return;const n=e.target.closest('[data-nav]');if(n){section=n.dataset.nav;branchDetail='';render();return;}const t=e.target.closest('[data-org-tab]');if(t&&!limited){orgTab=t.dataset.orgTab;render();return;}const a=e.target.closest('[data-cmd]');if(!a||limited)return;const {cmd,id}=a.dataset,b=data.branches.find(x=>x.id===id),u=data.methodologists.find(x=>x.user_id===id);
 if(cmd==='edit-mail'&&b){editMail(b);return;}
 if(cmd==='test-mail'&&b){const m=mailSettings(b.id);if(!b.is_active||!m.enabled||!m.has_password)return;if(confirm('Отправить тестовое письмо на '+m.sender_email+'?'))run(async()=>{msg('Отправляем тестовое письмо…');const result=await api('test_branch_mail',{id:b.id});await refresh();msg(result.message,!result.ok);});return;}
 if(cmd==='open-branch'&&b){branchDetail=b.id;render();return;}
 if(cmd==='branch-back'){branchDetail='';render();return;}
 if(cmd==='new-branch'||cmd==='edit-branch'){editBranch(b);return;}
 if(cmd==='branch-toggle'&&b&&confirm((b.is_active?'Отключить ':'Включить ')+b.name+'?'))run(async()=>{await api('update_branch',{id,enabled:!b.is_active});await refresh();});
 if(cmd==='new-staff'){const bs=data.branches.filter(b=>b.is_active);if(!bs.length){msg('Сначала создайте или включите филиал',true);return;}form('Создать методолога','<label>Email<input name="email" type="email" required maxlength="180"></label><label>Филиал<select name="branch_id" required>'+bs.map(b=>'<option value="'+esc(b.id)+'" '+(b.id===id?'selected':'')+'>'+esc(b.name)+'</option>').join('')+'</select></label>',v=>api('create_methodologist',v));}
 if(cmd==='reset'&&u&&confirm('Сменить пароль '+u.email+'?'))run(async()=>{const r=await api('reset_password',{type:'methodologist',id});credentials(u.email,r.password);});
 if(cmd==='staff-toggle'&&u&&confirm((u.is_active?'Заблокировать ':'Разблокировать ')+u.email+'?'))run(async()=>{await api('set_active',{type:'methodologist',id,enabled:!u.is_active});await refresh();});
});
$('refresh').onclick=()=>run(refresh);
$('exit').onclick=async()=>{if(busy)return;try{checked(await client.auth.signOut());location.href='index.html';}catch(e){msg(e.message,true);}};
dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
async function start(){const u=checked(await client.auth.getUser()).user;if(!u)throw Error('Требуется вход');const p=checked(await client.from('profiles').select('role,is_active,organization_id').eq('user_id',u.id).single());if(p.role!=='organization_admin'||!p.is_active)throw Error('Доступ закрыт');if(!p.organization_id)throw Error('Организация не назначена');oid=p.organization_id;$('identity').textContent='Администратор организации';await run(refresh);}
start().catch(e=>{msg(e.message,true);$('identity').textContent='Доступ закрыт';body.innerHTML='<section class="v9-card"><p>Не удалось подтвердить доступ к кабинету.</p></section>';});

document.addEventListener('keydown',e=>{const row=e.target.closest('tr[data-cmd="open-branch"]');if(row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();row.click();}});
