import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './supabase-config.js';
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id),body=$('content'),dlg=$('editor');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nav=[['home','Главная'],['branches','Филиалы'],['staff','Методологи'],['license','Лицензия']];
let data,section='home',busy=false,oid,limited=false;
function checked(r){if(r.error)throw r.error;return r.data;}
function msg(s='',err=false){$('status').textContent=s;$('status').className='admin-status '+(err?'v9-error':'v9-note');}
async function api(action,params={}){const r=await client.functions.invoke('school-accounts',{body:{action,...params}});if(r.error){let m=r.error.message;try{m=(await r.error.context.json()).error||m;}catch{}throw Error(m);}if(r.data?.error)throw Error(r.data.error);return r.data;}
function lock(v){busy=v;$('refresh').disabled=v;document.querySelectorAll('[data-mutation]').forEach(x=>x.disabled=v);}
async function run(fn){if(busy)return;lock(true);try{await fn();}catch(e){msg(e.message,true);}finally{lock(false);}}
const td=x=>'<td>'+esc(x)+'</td>';
const table=(heads,rows)=>'<div class="v9-scroll"><table><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.join('')||'<tr><td colspan="'+heads.length+'">Нет записей</td></tr>')+'</tbody></table></div>';
const button=(cmd,id,label)=>'<button data-mutation data-cmd="'+cmd+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
const branchName=id=>data.branches.find(b=>b.id===id)?.name||'—';
const metrics=items=>'<div class="v9-metrics">'+items.map(([k,v])=>'<div class="v9-metric"><strong>'+esc(v)+'</strong><small>'+esc(k)+'</small></div>').join('')+'</div>';
function licenseState(l){const d=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());return !l?'Не выдана':l.is_suspended?'Приостановлена':d<l.starts_on?'Ожидает начала':d>l.ends_on?'Истекла':'Действует';}
function render(){
 $('navigation').innerHTML=nav.filter(x=>!limited||x[0]==='license').map(([k,n])=>'<button data-nav="'+k+'" '+(section===k?'aria-current="page"':'')+'>'+esc(n)+'</button>').join('');
 if(section==='home')body.innerHTML='<h1>Главная</h1>'+metrics([['Филиалов',data.branches.length],['Методологов',data.methodologists.length],['Учеников',data.counts.reduce((s,c)=>s+Number(c.students),0)]])+'<section class="v9-card"><h2>'+esc(data.organization.name)+'</h2><p>Лицензия: '+esc(licenseState(data.license))+'</p></section>';
 if(section==='branches')body.innerHTML='<h1>Филиалы</h1><div class="v9-actions">'+button('new-branch','','Создать филиал')+'</div><section class="v9-card">'+table(['Название','Код','Статус','Ученики','Методологи','Действия'],data.branches.map(b=>{const c=data.counts.find(c=>c.id===b.id)||{};return '<tr>'+td(b.name)+td(b.v9_code)+td(b.is_active?'Активен':'Отключён')+td(c.students||0)+td(c.methodologists||0)+'<td><div class="v9-stu-actions">'+button('rename',b.id,'Переименовать')+button('branch-toggle',b.id,b.is_active?'Отключить':'Включить')+'</div></td></tr>';}))+'</section>';
 if(section==='staff')body.innerHTML='<h1>Методологи</h1><div class="v9-actions">'+button('new-staff','','Создать методолога')+'</div><section class="v9-card">'+table(['Email','Филиал','Учётная запись','Действия'],data.methodologists.map(u=>'<tr>'+td(u.email)+td(branchName(u.branch_id))+td(u.is_active?'Активна':'Заблокирована')+'<td><div class="v9-stu-actions">'+button('reset',u.user_id,'Сменить пароль')+button('staff-toggle',u.user_id,u.is_active?'Заблокировать':'Разблокировать')+'</div></td></tr>'))+'</section>';
 if(section==='license'){const l=data.license;body.innerHTML='<h1>Лицензия</h1><section class="v9-card">'+(limited?'<p>Доступ ограничен. Обратитесь к системному администратору.</p>':'')+table(['Параметр','Значение'],[['Номер',l?.id||'—'],['Начало',l?.starts_on||'—'],['Окончание',l?.ends_on||'—'],['Статус',licenseState(l)]].map(r=>'<tr>'+td(r[0])+td(r[1])+'</tr>'))+'</section>';}
 lock(busy);
}
async function refresh(){const org=checked(await client.from('organizations').select('id,name,is_active').eq('id',oid).maybeSingle());if(!org?.is_active)throw Error('Организация отключена');const license=checked(await client.from('organization_licenses').select('id,starts_on,ends_on,is_suspended').eq('organization_id',oid).maybeSingle());limited=licenseState(license)!=='Действует';if(limited){data={organization:org,license};section='license';}else data=await api('organization_overview');$('identity').textContent=org.name;render();}
function form(title,fields,save){dlg.innerHTML='<form class="admin-form"><h2>'+esc(title)+'</h2>'+fields+'<p id="formError" class="v9-error"></p><div class="v9-actions"><button type="button" data-close>Отмена</button><button type="submit" class="v9-button" data-mutation>Сохранить</button></div></form>';dlg.showModal();dlg.querySelector('form').onsubmit=async e=>{e.preventDefault();if(busy)return;const v=Object.fromEntries(new FormData(e.target));lock(true);try{const result=await save(v);dlg.close();await refresh();msg('Изменения сохранены');if(result?.password)credentials(result.email,result.password);}catch(err){if(dlg.open)$('formError').textContent=err.message;else msg(err.message,true);}finally{lock(false);}};}
function credentials(email,password){dlg.innerHTML='<h2>Учётные данные</h2><p>Сохраните пароль: он показывается один раз.</p><p>Логин: <strong>'+esc(email)+'</strong></p><p>Пароль: <strong>'+esc(password)+'</strong></p><button data-close>Закрыть</button>';dlg.showModal();}
document.addEventListener('click',e=>{if(e.target.closest('[data-close]')){if(!busy)dlg.close();return;}if(busy||!data)return;const n=e.target.closest('[data-nav]');if(n){section=n.dataset.nav;render();return;}const a=e.target.closest('[data-cmd]');if(!a||limited)return;const {cmd,id}=a.dataset,b=data.branches.find(x=>x.id===id),u=data.methodologists.find(x=>x.user_id===id);
 if(cmd==='new-branch'||cmd==='rename')form(cmd==='rename'?'Переименовать филиал':'Создать филиал','<label>Название<input name="name" required minlength="2" maxlength="100" value="'+esc(b?.name||'')+'"></label>',v=>api(cmd==='rename'?'update_branch':'create_branch',{id,name:v.name.trim()}));
 if(cmd==='branch-toggle'&&b&&confirm((b.is_active?'Отключить ':'Включить ')+b.name+'?'))run(async()=>{await api('update_branch',{id,enabled:!b.is_active});await refresh();});
 if(cmd==='new-staff'){const bs=data.branches.filter(b=>b.is_active);if(!bs.length){msg('Сначала создайте или включите филиал',true);return;}form('Создать методолога','<label>Email<input name="email" type="email" required maxlength="180"></label><label>Филиал<select name="branch_id" required>'+bs.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+'</option>').join('')+'</select></label>',v=>api('create_methodologist',v));}
 if(cmd==='reset'&&u&&confirm('Сменить пароль '+u.email+'?'))run(async()=>{const r=await api('reset_password',{type:'methodologist',id});credentials(u.email,r.password);});
 if(cmd==='staff-toggle'&&u&&confirm((u.is_active?'Заблокировать ':'Разблокировать ')+u.email+'?'))run(async()=>{await api('set_active',{type:'methodologist',id,enabled:!u.is_active});await refresh();});
});
$('refresh').onclick=()=>run(refresh);
$('exit').onclick=async()=>{if(busy)return;try{checked(await client.auth.signOut());location.href='index.html';}catch(e){msg(e.message,true);}};
dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
async function start(){const u=checked(await client.auth.getUser()).user;if(!u)throw Error('Требуется вход');const p=checked(await client.from('profiles').select('role,is_active,organization_id').eq('user_id',u.id).single());if(p.role!=='organization_admin'||!p.is_active)throw Error('Доступ закрыт');oid=p.organization_id;await refresh();}
start().catch(e=>{msg(e.message,true);$('identity').textContent='Доступ закрыт';});
