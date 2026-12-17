const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const days=['ПН','ВТ','СР','ЧТ','ПТ'];
const time=s=>String(s).slice(0,5);
let current=null;
export function destroyStudent(){if(current){current.root.replaceChildren();current=null;}}
export async function showStudent({client,branch,root}){
 destroyStudent();const ctx={root};current=ctx;
 let data=null,chosen=new Set(),saved=new Set(),busy=false,only=false,error='';
 const rpc=async(args={})=>{const r=await client.rpc('v9_student_workspace',args);if(r.error)throw r.error;return r.data;};
 const dirty=()=>chosen.size!==saved.size||[...chosen].some(id=>!saved.has(id));
 const groups=()=>data?.groups||[];
 const conflict=(g,s)=>groups().find(h=>h.id!==g.id&&chosen.has(h.id)&&h.sessions.some(t=>t.weekday===s.weekday&&t.time_from<s.time_to&&s.time_from<t.time_to));
 const clashes=g=>g.sessions.some(s=>conflict(g,s));
 const editable=()=>data?.editable&&!busy;
 const canSave=()=>editable()&&dirty()&&!groups().some(g=>chosen.has(g.id)&&clashes(g));
 const hasAddable=()=>groups().some(g=>!chosen.has(g.id)&&g.kind==='regular'&&g.sessions.length>0&&!clashes(g));
 const saveBar=()=>'<section class="stu-card stu-heading"><span role="status">'+esc(error||(busy?'Сохранение…':dirty()?'Есть несохранённые изменения':'Выбор сохранён'))+'</span><button type="button" class="stu-save" data-stu-save '+(!canSave()?'disabled':'')+'>Сохранить выбор</button></section>';
 const slot=(g,s,blocked=false)=>'<span class="stu-slot '+(blocked?'stu-conflict':g.kind==='olympiad'?'stu-oly':chosen.has(g.id)?'stu-selected':'')+'">'+time(s.time_from)+'–'+time(s.time_to)+'</span>';
 function render(){
 if(current!==ctx)return;
 if(!data){root.innerHTML='<div class="stu-card" role="status">'+(error?esc(error)+' <button data-stu-retry>Повторить</button>':'Загрузка расписания…')+'</div>';return;}
 const rows=groups().filter(g=>!only||chosen.has(g.id)||g.kind==='olympiad').sort((a,b)=>Number(b.kind==='olympiad')-Number(a.kind==='olympiad'));
 const enabled=g=>editable()&&(chosen.has(g.id)||!clashes(g));
 const caption=g=>esc(g.name)+'<small>'+esc(g.group_name)+(g.kind==='olympiad'?' · Олимпиада':'')+'</small>';
 const status=g=>!chosen.has(g.id)&&clashes(g)?'<small class="stu-danger">Пересечение: '+esc(conflict(g,g.sessions.find(s=>conflict(g,s)))?.name)+'</small>':g.kind==='olympiad'?'<small class="stu-gold">'+(chosen.has(g.id)?'Подтверждена':'Назначена школой')+'</small>':'';
 root.innerHTML='<div class="stu-heading"><div><h1>Мои занятия</h1><p>'+esc(branch.name)+(data.grade?' · '+esc(data.grade)+' «'+esc(data.class_letter)+'» класс':'')+(data.year_start?' · '+data.year_start+'/'+(Number(data.year_start)+1):'')+'</p></div><div><strong>'+ (data.editable?'Выбор открыт':'Режим просмотра')+'</strong><p>'+(data.deadline?'До '+esc(data.deadline.split('-').reverse().join('.'))+' (МСК)':'')+'</p></div></div>'+
 '<section class="stu-card"><div class="stu-heading"><h2>Моё расписание</h2><span>Выбрано: '+chosen.size+'</span></div><div class="stu-week">'+days.map((d,i)=>'<div class="stu-day"><b>'+d+'</b>'+groups().filter(g=>chosen.has(g.id)).flatMap(g=>g.sessions.filter(s=>s.weekday===i+1).map(s=>({g,s}))).sort((a,b)=>a.s.time_from.localeCompare(b.s.time_from)).map(({g,s})=>'<div class="stu-event '+(g.kind==='olympiad'?'stu-oly':'stu-selected')+'"><strong>'+esc(g.name)+'</strong><small>'+time(s.time_from)+'–'+time(s.time_to)+'</small></div>').join('')+'</div>').join('')+'</div></section>'+
 saveBar()+
 '<section class="stu-card"><div class="stu-heading"><h2>Выбор занятий</h2><label><input type="checkbox" data-stu-filter '+(only?'checked':'')+'> Только выбранные</label></div><p class="stu-muted">'+esc(data.message||'Выберите подходящие группы. Пересечения выделяются красным.')+'</p>'+
 '<div class="stu-desktop"><table><thead><tr><th>Выбор</th><th>Занятие</th>'+days.map(d=>'<th>'+d+'</th>').join('')+'</tr></thead><tbody>'+rows.map(g=>'<tr class="'+(g.kind==='olympiad'?'stu-oly-row':'')+'"><td><input type="checkbox" aria-label="'+esc(g.name+' '+g.group_name)+'" data-stu-id="'+esc(g.id)+'" '+(chosen.has(g.id)?'checked ':'')+(!enabled(g)?'disabled':'')+'></td><td>'+caption(g)+status(g)+'</td>'+days.map((d,i)=>'<td>'+g.sessions.filter(s=>s.weekday===i+1).map(s=>slot(g,s,!chosen.has(g.id)&&!!conflict(g,s))).join('')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
 '<div class="stu-mobile">'+rows.map(g=>'<article class="'+(g.kind==='olympiad'?'stu-oly-row':'')+'"><div>'+caption(g)+status(g)+g.sessions.map(s=>'<small>'+days[s.weekday-1]+' · '+time(s.time_from)+'–'+time(s.time_to)+'</small>').join('')+'</div><button data-stu-id="'+esc(g.id)+'" '+(!enabled(g)?'disabled':'')+'>'+ (chosen.has(g.id)?'✓ Выбрано':g.kind==='olympiad'?'Подтвердить':'Выбрать')+'</button></article>').join('')+'</div>'+
 '<div class="stu-legend"><span class="stu-selected">Выбрано</span><span class="stu-oly">Олимпиада</span><span class="stu-conflict">Пересечение</span></div></section>'+
 saveBar();
 }
 async function load(){error='';data=null;render();try{data=await rpc();saved=new Set(data.selected||[]);chosen=new Set(saved);}catch(e){error=e.message||String(e);}render();}
 root.onchange=e=>{if(e.target.matches('[data-stu-filter]')){only=e.target.checked;render();}else if(e.target.matches('input[data-stu-id]'))toggle(e.target.dataset.stuId);};
 function toggle(id){const g=groups().find(g=>g.id===id);if(!g||!editable()||(!chosen.has(id)&&clashes(g)))return;if(chosen.has(id))chosen.delete(id);else chosen.add(id);error='';render();}
 root.onclick=async e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.matches('[data-stu-retry]'))return load();if(b.dataset.stuId)return toggle(b.dataset.stuId);if(!b.matches('[data-stu-save]')||!canSave())return;
 if(hasAddable()){
 const dlg=document.createElement('dialog');dlg.style.cssText='width:min(420px,calc(100% - 32px));padding:24px;border:1px solid #dfe5ef;border-radius:12px;color:#182438;background:#fff';
 dlg.innerHTML='<h2>Остались свободные слоты</h2><p>Можно добавить ещё занятия. Закончить выбор?</p><div class="stu-heading" style="justify-content:flex-end;margin-top:20px"><button type="button" data-answer="no">Нет</button><button type="button" class="stu-save" data-answer="yes">Да</button></div>';
 root.append(dlg);
 const answer=await new Promise(resolve=>{dlg.addEventListener('click',event=>{const btn=event.target.closest('[data-answer]');if(btn)dlg.close(btn.dataset.answer);});dlg.addEventListener('close',()=>resolve(dlg.returnValue==='yes'),{once:true});dlg.showModal();dlg.querySelector('[data-answer="no"]').focus();});
 dlg.remove();if(!answer||current!==ctx||!canSave())return;
 }
 busy=true;error='';render();try{data=await rpc({p_groups:[...chosen],p_document_id:data.document_id,p_expected:[...saved]});saved=new Set(data.selected||[]);chosen=new Set(saved);}catch(e){error=e.message||String(e);}finally{busy=false;render();}};
 await load();
}
