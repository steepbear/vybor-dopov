import {downloadReportXlsx} from './xlsx-export.js?v=2';
import {createRegistryEditor} from './v9-registry-editor.js?v=7';
// Unified V9 workspace. Only V9 reads; mutations remain in existing editors until migrated.
const nav=[['home','⌂','Главная'],['students','♙','Ученики'],['classes','▤','Классы'],['electives','▧','Дополнительные занятия'],['schedule','▦','Расписание'],['olympiads','☆','Олимпиады'],['reports','≡','Отчёты']];
const menuIcons={"students":"<circle cx=\"12\" cy=\"7\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2\"/>","electives":"<path d=\"M12 22H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l4 4v5M14 2v5h5M8 11h4M8 15h3\"/><path d=\"m15 18 6-6 2 2-6 6-3 1z\"/>","schedule":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M16 3v4M8 3v4M3 10h18M8 14h2M14 14h2M8 17h2\"/>","reports":"<path d=\"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 18v-4M12 18v-7M16 18v-3\"/>"};
const menuIcon=(key,fallback)=>menuIcons[key]?'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0">'+menuIcons[key]+'</svg>':fallback;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const status=s=>({active:'Активен',finished:'Завершён'}[s]||'—');
const table=(heads,rows)=>'<div class="v9-scroll"><table><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+ (rows.length?rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+heads.length+'">Нет записей</td></tr>')+'</tbody></table></div>';
const editor=(url,label)=>'<a class="v9-button" href="'+url+'">'+esc(label)+' ↗</a>';
const note=t=>'<p class="v9-note">'+esc(t)+'</p>';
const dateYear=()=>{const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',year:'numeric',month:'numeric'}).formatToParts(new Date());return Number(p.find(x=>x.type==='year').value)-(Number(p.find(x=>x.type==='month').value)<9?1:0);};
let workspace=null;
export function destroyWorkspace(){if(workspace){workspace.destroy();workspace=null;}}
export async function showWorkspace({client,branch,logout}){
 destroyWorkspace();
 const root=document.createElement('section');root.id='unifiedV9';root.className='v9-workspace';
 const host=document.querySelector('main');host.append(root);document.body.classList.add('v9-unified');
 let section='home',year=dateYear(),data=null,dead=false,request=0,loading=false,loadError='',search='',distribution='all',access='all',grade='all';
 const by=id=>root.querySelector('[data-v9="'+id+'"]');
 root.innerHTML=`<aside class="v9-sidebar"><div class="v9-brand"><img src="./favicon.svg" width="36" height="36" alt=""><div>Выбор допов<small>Кабинет методолога</small></div></div><div class="v9-branch">${esc(branch.name)}</div><nav aria-label="Разделы">${nav.map(([key,icon,label])=>`<button type="button" data-section="${key}"><span>${menuIcon(key,icon)}</span>${label}</button>`).join('')}</nav><div class="v9-sidebottom"><div class="v9-local"><b>Локальный реестр</b><small data-v9="registryState">Не подключён</small><small data-v9="registryFeedback" role="status"></small><input type="file" accept=".vdop" data-v9="registryFile" hidden><button type="button" data-v9="registryPick">Подключить</button><button type="button" data-v9="registryDisconnect" hidden>Отключить</button></div><button type="button" data-v9="exit">↪ Выйти</button></div></aside><div class="v9-main"><header class="v9-context"><div><small>Филиал</small><b>${esc(branch.name)}</b></div><label class="v9-year-control"><span>Учебный год</span><select data-v9="year"></select></label><button type="button" data-v9="refresh">↻ Обновить</button></header><main class="v9-content" data-v9="content" aria-live="polite"></main></div>`;
 const css=document.createElement('style');css.id='unifiedV9Style';css.textContent=`
 body.v9-unified>.topbar,body.v9-unified>main>.demo-notice,body.v9-unified>main>.site-footer{display:none!important}
 body.v9-unified>main.shell{width:100%;max-width:none;padding:0;margin:0}
 .v9-workspace{display:grid;grid-template-columns:clamp(195px,18vw,290px) minmax(0,1fr);min-height:100vh;background:#f5f7fb;color:#182438;font:14px/1.5 system-ui,sans-serif}
 .v9-workspace *{box-sizing:border-box}.v9-sidebar{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;background:#19263c;color:#e9effb;padding:24px 14px;overflow:auto}
 .v9-brand{display:flex;align-items:center;gap:10px;font-weight:750;font-size:17px;padding:0 6px}.v9-brand>span{display:grid;place-items:center;background:#5673e9;border-radius:10px;width:36px;height:36px;font-size:21px}.v9-brand small,.v9-sidebottom small{display:block;color:#aab8d0;font-size:11px;font-weight:400}.v9-branch{margin:22px 6px 12px;color:#b9c9e2;font-size:13px}
 .v9-sidebar nav{display:grid;gap:5px}.v9-sidebar button{border:0;background:transparent;color:inherit;text-align:left;padding:11px 9px;border-radius:7px;cursor:pointer;font:inherit;width:100%}.v9-sidebar nav button{display:flex;align-items:center;gap:10px}.v9-sidebar nav button span{width:18px;text-align:center;font-size:18px}.v9-sidebar nav button:hover,.v9-sidebar nav button[aria-current="page"]{background:#334b7a;color:white}.v9-sidebottom{margin-top:auto;padding-top:24px}.v9-local{padding:10px 9px;border-top:1px solid #40516b;border-bottom:1px solid #40516b;margin-bottom:8px}
 .v9-main{min-width:0}.v9-context{display:flex;gap:24px;align-items:center;flex-wrap:wrap;background:white;border-bottom:1px solid #dfe5ef;padding:15px 28px}.v9-context div{margin-right:auto}.v9-context small,.v9-context label{display:block;font-size:12px;color:#59677c}.v9-context b{display:block;font-size:16px;color:#182438}.v9-workspace select,.v9-workspace input{font:inherit;border:1px solid #cbd5e1;border-radius:7px;background:white;color:#182438;padding:8px 10px}.v9-context label.v9-year-control{display:flex;flex-direction:row;align-items:center;gap:12px;margin:0;white-space:nowrap;position:static}.v9-year-control>span{display:inline-block;position:static;flex-shrink:0}.v9-context .v9-year-control select{display:inline-block;width:auto;min-width:132px;margin:0;position:static;flex-shrink:0}.v9-context button,.v9-button{display:inline-block;text-decoration:none;background:#4564d7;color:white!important;border:0;border-radius:7px;padding:10px 14px;font:inherit;cursor:pointer}.v9-context button{background:#e8eefb;color:#294c9e!important}
 .v9-content{padding:25px;width:100%;max-width:none;min-width:0;margin:0;box-sizing:border-box}.v9-content h1{font-size:27px;margin:0 0 7px;font-weight:720;letter-spacing:-.4px}.v9-content h2{font-size:17px;margin:0 0 14px}.v9-note{color:#58677e;margin:4px 0 17px}.v9-card{background:white;border:1px solid #e0e6f0;border-radius:12px;padding:18px;margin:16px 0}.v9-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin:20px 0}.v9-metric{background:white;border:1px solid #e0e6f0;border-radius:10px;padding:17px}.v9-metric strong{display:block;font-size:28px;color:#244b9e}.v9-metric small{color:#59677c}.v9-scroll{overflow:auto}.v9-workspace table{width:100%;border-collapse:collapse;text-align:left}.v9-workspace td,.v9-workspace th{padding:11px 10px;border-bottom:1px solid #edf0f5;white-space:normal}.v9-workspace th{font-size:12px;color:#59677c;background:#f8fafc}.v9-filters{display:flex;gap:9px;flex-wrap:wrap;margin:15px 0}.v9-actions{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.v9-error{border-left:3px solid #b91c1c;color:#991b1b;background:#fff2f2;padding:12px}
 .v9-local button[data-v9]{border:1px solid #40516b;margin-top:6px;padding:7px 9px}.v9-local button[hidden],.v9-local input[hidden]{display:none!important}.v9-local small{overflow-wrap:anywhere}.v9-local-login{display:block;color:#59677c;font-size:12px}.v9-stu-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}.v9-stu-tabs button,.v9-stu-actions button,.v9-stu-reset{font:inherit;cursor:pointer;border:1px solid #cbd5e1;border-radius:7px;padding:8px 12px;background:white;color:#294c9e}.v9-stu-tabs button[aria-pressed=true]{background:#4564d7;border-color:#4564d7;color:white}.v9-stu-actions{display:flex;gap:6px;flex-wrap:wrap}.v9-stu-actions button:disabled{opacity:.5;cursor:wait}.v9-dash-dialog-foot{gap:8px}
 .v9-dash-clear{border:1px solid #cbd5e1;border-radius:7px;background:white;color:#59677c;font:22px/1 system-ui,sans-serif;padding:6px 12px;cursor:pointer}.v9-dash-clear:hover{background:#e8eefb;color:#294c9e}
 .v9-dash-block{margin:18px 0}.v9-dash-block h2{margin-bottom:8px}.v9-dash-block .v9-metrics{margin:8px 0;grid-template-columns:repeat(auto-fit,minmax(175px,1fr))}.v9-dash-metric{font:inherit;text-align:left;cursor:pointer;color:inherit;transition:border-color .15s,background .15s}.v9-dash-metric:hover,.v9-dash-metric:focus-visible{border-color:#4564d7;background:#f4f7ff}.v9-dash-more,.v9-dash-unavailable>span{display:block;font-size:12px;margin-top:8px;color:#59677c}.v9-dash-unavailable strong{color:#8492a7}.v9-week{min-width:670px}.v9-week tr[data-week-group]{cursor:pointer}.v9-workspace tr[data-report-class]:hover>td{background:#f0f5ff}.v9-main button.v9-report-sort{appearance:none;background:none!important;border:0!important;padding:0!important;min-height:0;color:inherit;font:inherit;text-align:left;justify-content:flex-start}.v9-week tr[data-week-group]:hover>td,.v9-week tr[data-week-group]:focus-within>td,.v9-workspace tr[data-oly-open]:hover>td,.v9-workspace tr[data-oly-open]:focus-within>td{background:#f0f5ff}.v9-workspace .v9-week button.v9-week-link{appearance:none;display:inline;font:inherit;font-weight:700;color:inherit;text-align:left;white-space:normal;border:0!important;background:none!important;box-shadow:none!important;border-radius:0;padding:0!important;margin:0;min-height:0;min-width:0;cursor:pointer}.v9-workspace .v9-week button.v9-week-link:hover{color:inherit;text-decoration:none}.v9-workspace .v9-week button.v9-week-link:focus-visible{outline:2px solid #4564d7;outline-offset:3px}.v9-week th:not(:first-child),.v9-week td:not(:first-child){text-align:center;width:13%}.v9-week td:first-child small{display:block;color:#59677c}.v9-slot{display:block;white-space:nowrap;background:#e8eefb;color:#294c9e;padding:5px 7px;margin:3px 0;border-radius:5px;font-size:12px}.v9-olympiad .v9-slot{background:#fff1d6;color:#854d0e}.v9-empty{color:#a0aaba}.v9-dash-legend{display:flex;gap:18px;font-size:12px;color:#59677c}.v9-dash-legend span:before{content:"";display:inline-block;width:10px;height:10px;border-radius:2px;background:#4564d7;margin-right:6px}.v9-dash-legend span+span:before{background:#d97706}.v9-dash-dialog{box-sizing:border-box;width:min(920px,calc(100vw - 32px));max-height:85vh;border:1px solid #dfe5ef;border-radius:12px;padding:22px;background:white;color:#182438;font:14px/1.5 system-ui,sans-serif;overflow:auto}.v9-dash-dialog::backdrop{background:rgba(15,23,42,.48)}.v9-dash-dialog-head{display:flex;justify-content:space-between;align-items:flex-start;gap:15px}.v9-dash-dialog-head h2{margin:0;font-size:20px}.v9-dash-dialog-head p{margin:4px 0;color:#59677c}.v9-dash-dialog button{font:inherit;background:#e8eefb;color:#294c9e;border:0;padding:8px 15px;border-radius:7px;cursor:pointer}.v9-dash-dialog-head button{font-size:22px;line-height:1}.v9-dash-detail-scroll{max-height:49vh;overflow:auto}.v9-dash-detail-scroll th{position:sticky;top:0}.v9-dash-dialog-foot{display:flex;justify-content:flex-end;margin-top:18px}

 /* Common button standard for all sections of the unified workspace.
    Navigation and dashboard metric cards retain their own layout. */
 .v9-workspace{--v9-btn-radius:8px;--v9-btn-height:40px;--v9-btn-border:#cbd5e1;--v9-btn-primary:#4564d7;--v9-btn-text:#294c9e}
 .v9-main button:not(.v9-dash-metric),.v9-main a.v9-button,.v9-workspace dialog button:not(.v9-dash-metric){
  appearance:none;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;
  min-height:var(--v9-btn-height);padding:9px 14px;border:1px solid var(--v9-btn-border);border-radius:var(--v9-btn-radius);
  background:#fff;color:var(--v9-btn-text);font:inherit;font-weight:500;line-height:20px;text-decoration:none;cursor:pointer;vertical-align:middle;
  transition:background .12s,border-color .12s;
 }
 .v9-main button:not(.v9-dash-metric):hover:not(:disabled),.v9-workspace dialog button:hover:not(:disabled){background:#f0f4ff;border-color:#9cb0df}
 .v9-main button.v9-button,.v9-main a.v9-button,.v9-main .v9-stu-tabs button[aria-pressed=true],.v9-workspace dialog button.v9-button{background:var(--v9-btn-primary);border-color:var(--v9-btn-primary);color:white!important}
 .v9-main button.v9-button:hover:not(:disabled),.v9-main a.v9-button:hover,.v9-main .v9-stu-tabs button[aria-pressed=true]:hover:not(:disabled),.v9-workspace dialog button.v9-button:hover:not(:disabled){background:#3654c1;border-color:#3654c1}
 .v9-main button[data-reg=delete]{color:#b91c1c}
 .v9-main button[data-reg=delete]:hover:not(:disabled){background:#fff1f2;border-color:#e8a5ad}
 /* Main workflow actions occupy a dedicated full-width row. */
 .v9-main button[data-reg=admit],.v9-main button[data-class-cmd=assign]{flex:0 0 100%;width:100%;min-height:46px;justify-content:center;text-align:center}
 .v9-main button[data-reg=more],.v9-main button[data-reg=details],.v9-main button[data-reg=clear],.v9-main button[data-reg=delete],.v9-main button.v9-dash-clear,.v9-workspace dialog .v9-dash-dialog-head button{width:var(--v9-btn-height);min-width:var(--v9-btn-height);padding:0;font-size:18px;line-height:1}
 .v9-main button:disabled,.v9-main button.v9-button:disabled,.v9-workspace dialog button:disabled{background:#edf0f5!important;border-color:#dce2eb!important;color:#929baa!important;opacity:1;cursor:not-allowed}
 .v9-main button:focus-visible,.v9-main a.v9-button:focus-visible,.v9-workspace dialog button:focus-visible,.v9-sidebar button:focus-visible{outline:2px solid #8299ed;outline-offset:2px}
 .v9-sidebar button{border-radius:var(--v9-btn-radius);min-height:var(--v9-btn-height)}
 .v9-reg-progress{padding:12px;background:#eef3ff;border-radius:8px;margin:10px 0}.v9-reg-progress progress{width:100%;height:12px;accent-color:#4564d7}.v9-reg-progress p{margin:5px 0}
 .v9-year-history{max-height:302px;overflow:auto}.v9-year-history th{position:sticky;top:0;z-index:1;height:42px;padding:8px 10px}.v9-year-history td{height:52px;padding:5px 10px}.v9-year-history table{min-width:440px}
 @media(max-width:760px){.v9-workspace{grid-template-columns:1fr}.v9-sidebar{position:static;height:auto;padding:12px}.v9-sidebar nav{display:flex;overflow:auto}.v9-sidebar nav button{width:auto;white-space:nowrap}.v9-branch,.v9-sidebottom .v9-local{display:none}.v9-sidebottom{padding:0}.v9-context,.v9-content{padding:14px}}
 `;document.head.append(css);
 const activeYear=()=>data?.academicYears.find(y=>y.status==='active');
 const selectedYear=()=>data?.academicYears.find(y=>y.year_start===year);
 const yearEditable=()=>selectedYear()?.status==='active';
 const current=()=>data.docs.filter(d=>d.year_start===year);
 const students=()=>{const docs=new Map(current().map(d=>[d.id,d]));const assignments=new Map(data.enrollments.filter(e=>e.year_start===year&&docs.has(e.document_id)).map(e=>[e.student_id,docs.get(e.document_id)]));return data.students.map(s=>({...s,doc:assignments.get(s.id)}));};
 const schedule=()=>data.schedules.find(d=>d.year_start===year);
 const groups=()=>data.groups.filter(g=>g.document_id===schedule()?.id);
 const names=()=>new Map(data.electives.map(e=>[e.id,e.name]));
 const classLabel=s=>s.doc?s.doc.grade+s.doc.class_letter:'Не распределён';
 const accessLabel=s=>!s.has_account?'Нет доступа':s.is_active?'Активен':'Заблокирован';
 let localRegistry=null,registrySequence=0,registryFeedback='';
 const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const personName=p=>localRegistry?.names.get(String(p.id).toLowerCase())||'';
 const personLabel=p=>personName(p)||p.login||p.id;
 const personSearch=p=>[personName(p),p.login,p.id].join(' ').toLowerCase();
 function registrySummary(){if(!localRegistry)return 'Реестр не подключён. Отображаются технические логины.';const matched=data?data.students.filter(p=>personName(p)).length:0;return localRegistry.fileName+' · Сопоставлено '+matched+' из '+(data?.students.length??0)+' учеников филиала';}
 function updateRegistryState(){by('registryState').textContent=registrySummary();by('registryFeedback').textContent=registryFeedback;by('registryPick').textContent=localRegistry?'Заменить файл':'Подключить';by('registryDisconnect').hidden=!localRegistry;}
 const registryEditor=createRegistryEditor({client,branch,getStudents:()=>data?.students||[],getYear:()=>year,onRefresh:load,onChange:next=>{localRegistry=next;updateRegistryState();if(section!=='students'||studentTab!=='registry')render();}});
 function filterRows(){return students().filter(s=>(distribution==='all'||(distribution==='assigned'?!!s.doc:!s.doc))&&(access==='all'||(access==='active'?s.has_account&&s.is_active:s.has_account&&!s.is_active))&&(grade==='all'||s.doc?.grade===Number(grade))&&personSearch(s).includes(search.toLowerCase()));}
 const sel=(key,values,value)=>'<select data-v9="'+key+'">'+values.map(([v,l])=>'<option value="'+esc(v)+'"'+(v===value?' selected':'')+'>'+esc(l)+'</option>').join('')+'</select>';
 function updateStudentTable(){const out=by('studentTable');if(out)out.innerHTML=table([localRegistry?'Ученик':'Логин / GUID','Класс','Документ','Доступ'],filterRows().map(s=>[personLabel(s),classLabel(s),s.doc?status(s.doc.status):'—',accessLabel(s)]));const count=by('count');if(count)count.textContent='Найдено: '+filterRows().length;}
 // DASH-01–09: dashboard only; counts and drilldowns share the same rows.
 let dashSearch='',dashGrade='all';
 const grades=[['all','Все параллели'],['1','1-я параллель'],['2','2-я параллель'],['3','3-я параллель'],['4','4-я параллель']];
 const days=['ПН','ВТ','СР','ЧТ','ПТ'];
 const times=(g,day)=>data.sessions.filter(s=>s.group_id===g.id&&(day===undefined||Number(s.weekday)===day)).sort((a,b)=>a.weekday-b.weekday||String(a.time_from).localeCompare(String(b.time_from))).map(s=>(day===undefined?days[s.weekday-1]+' ':'')+String(s.time_from).slice(0,5)+'–'+String(s.time_to).slice(0,5));
 const targets=g=>g.grade_targets?.length?g.grade_targets.join(', '):'Все 1–4';
 const fitsGrade=(g,v)=>v==='all'||!g.grade_targets?.length||g.grade_targets.map(Number).includes(Number(v));
 const groupName=g=>names().get(g.elective_id)||'—';
 const orderedGroups=gs=>[...gs].sort((a,b)=>groupName(a).localeCompare(groupName(b),'ru')||a.group_name.localeCompare(b.group_name,'ru',{numeric:true}));
 const studentDetails=ps=>ps.map(s=>({cells:[personLabel(s),classLabel(s),s.doc?status(s.doc.status):'—',accessLabel(s)],grade:s.doc?.grade,filter:accessLabel(s),search:personSearch(s)}));
 const groupDetails=gs=>orderedGroups(gs).map(g=>({cells:[groupName(g),g.group_name,targets(g),times(g).join('; ')||'—'],grade:g.grade_targets||[],filter:g.kind==='olympiad'?'Олимпиада':'Доп'}));
 let detailSpecs={},dialog=null;
 function closeDetail(){if(dialog){dialog.close();dialog.remove();dialog=null;}}
 function openDetail(key){
   const spec=detailSpecs[key];if(!spec)return;
   closeDetail();
   const trigger=root.querySelector('[data-dash-detail="'+key+'"]');
   const d=document.createElement('dialog');dialog=d;d.className='v9-dash-dialog';d.setAttribute('aria-labelledby','v9DashDialogTitle');
   const options=spec.filters||[];
   d.innerHTML='<div class="v9-dash-dialog-head"><div><h2 id="v9DashDialogTitle">'+esc(spec.title)+'</h2><p>'+esc(branch.name)+' · '+year+'/'+(year+1)+'</p></div><button type="button" data-close aria-label="Закрыть">×</button></div><div class="v9-filters"><input data-detail-search aria-label="Поиск" placeholder="Поиск"><select data-detail-grade aria-label="Параллель">'+grades.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select>'+(options.length?'<select data-detail-filter aria-label="Состояние"><option value="">Все состояния</option>'+options.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('')+'</select>':'')+'</div><p data-detail-count></p><div class="v9-dash-detail-scroll" data-detail-table></div><div class="v9-dash-dialog-foot"><button type="button" data-close>Закрыть</button></div>';
   root.append(d);
   const update=()=>{const q=d.querySelector('[data-detail-search]').value.trim().toLowerCase(),g=d.querySelector('[data-detail-grade]').value,v=d.querySelector('[data-detail-filter]')?.value||'';const rows=spec.rows.filter(r=>(g==='all'||(Array.isArray(r.grade)?!r.grade.length||r.grade.map(Number).includes(Number(g)):Number(r.grade)===Number(g)))&&(!v||r.filter===v)&&(r.cells.join(' ')+' '+(r.search||'')).toLowerCase().includes(q));d.querySelector('[data-detail-count]').textContent='Найдено: '+rows.length+' из '+spec.rows.length;d.querySelector('[data-detail-table]').innerHTML=table(spec.heads,rows.map(r=>r.cells));};
   d.addEventListener('input',update);d.addEventListener('change',update);d.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>d.close()));
   d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null;if(trigger?.isConnected)trigger.focus();},{once:true});
   update();d.showModal();
 }

 let yearBusy=false,yearNotice='',yearError=false;
 function academicYearsPanel(){
 const rows=[...data.academicYears].sort((a,b)=>b.year_start-a.year_start);
 return '<section class="v9-card"><div class="v9-actions" style="justify-content:space-between;align-items:center;margin:0 0 12px"><h2 style="margin:0">Учебные годы</h2><button type="button" class="v9-button" data-year-cmd="create" '+(activeYear()||yearBusy?'disabled':'')+'>+ Создать учебный год</button></div><div class="v9-scroll v9-year-history"><table><thead><tr><th>Учебный год</th><th>Статус</th><th>Действия</th></tr></thead><tbody>'+(rows.length?rows.map(y=>'<tr><td><b>'+y.year_start+'/'+(y.year_start+1)+'</b>'+(y.year_start===year?' · выбран':'')+'</td><td>'+esc(status(y.status))+'</td><td><button type="button" data-year-cmd="select" data-year="'+y.year_start+'" '+(yearBusy||y.year_start===year?'disabled':'')+'>Выбрать</button> '+(y.status==='active'?'<button type="button" data-year-cmd="finish" data-year="'+y.year_start+'" '+(yearBusy?'disabled':'')+'>Завершить</button>':'')+'</td></tr>').join(''):'<tr><td colspan="3">Создайте первый учебный год.</td></tr>')+'</tbody></table></div>'+note('Всего учебных годов: '+rows.length)+(activeYear()?note('Для создания нового года завершите активный.'):'')+'<p role="status" class="'+(yearError?'v9-error':'v9-note')+'">'+esc(yearNotice)+'</p></section>';
 }
 function selectAcademicYear(next){
 if(classBusy||scheduleBusy||yearBusy||olyBusy||!data?.academicYears.some(a=>a.year_start===next)){by('year').value=String(year);return;}
 year=next;resetReportFilters();olySelected='';olyMarked.clear();olySearch='';olyClass='all';olyNotice='';by('year').value=String(year);classView='list';classMarked.clear();classDest='';classSelected='';classNotice='';render();
 }
 async function academicYearAction(btn){
 if(yearBusy||classBusy||scheduleBusy)return;
 const cmd=btn.dataset.yearCmd,y=Number(btn.dataset.year);
 if(cmd==='select'){selectAcademicYear(y);return;}
 if(cmd==='create'){
 if(activeYear())return;
 const d=document.createElement('dialog');d.className='v9-dash-dialog';d.style.maxWidth='440px';const suggested=Math.max(dateYear(),...data.academicYears.map(a=>a.year_start+1));
 d.innerHTML='<form><h2>Создать учебный год</h2><label>Год начала <input name="start" type="number" min="2025" max="2100" step="1" required value="'+suggested+'"></label><p role="alert" class="v9-note"></p><div class="v9-dash-dialog-foot"><button type="button" data-cancel>Отмена</button><button type="submit" class="v9-button">Создать</button></div></form>';root.append(d);d.addEventListener('close',()=>d.remove());d.querySelector('[data-cancel]').onclick=()=>d.close();
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();if(yearBusy)return;const start=Number(e.target.elements.start.value);if(!Number.isInteger(start)||start<2025||start>2100||data.academicYears.some(a=>a.year_start===start)){d.querySelector('[role=alert]').textContent='Укажите новый учебный год.';return;}yearBusy=true;e.target.querySelectorAll('button,input').forEach(x=>x.disabled=true);try{const q=await client.from('v9_academic_years').insert({branch_id:branch.id,year_start:start}).select('id').single();if(q.error)throw q.error;year=start;yearNotice='Учебный год создан.';yearError=false;d.close();await load();}catch(err){d.querySelector('[role=alert]').textContent=String(err.message||err);}finally{yearBusy=false;e.target.querySelectorAll('button,input').forEach(x=>x.disabled=false);if(!dead&&data&&!d.open)render();}};d.addEventListener('cancel',e=>{if(yearBusy)e.preventDefault();});d.showModal();return;
 }
 if(cmd==='finish'){const item=data.academicYears.find(a=>a.year_start===y&&a.status==='active');if(!item||!confirm('Завершить учебный год '+y+'/'+(y+1)+'? Повторно открыть этот учебный год нельзя. Составы классов, расписание, назначения на олимпиады и выбор учеников будут доступны только для просмотра.'))return;yearBusy=true;yearError=false;render();try{const q=await client.from('v9_academic_years').update({status:'finished'}).eq('id',item.id).eq('branch_id',branch.id).eq('status','active').select('id').single();if(q.error)throw q.error;yearNotice='Учебный год завершён.';await load();}catch(err){yearError=true;yearNotice=String(err.message||err);}finally{yearBusy=false;if(!dead&&data)render();}}
 }
 function renderDashboard(content,doc,gs,ns,pupils){
   closeDetail();
   const regular=gs.filter(g=>g.kind==='regular'),olympiads=gs.filter(g=>g.kind==='olympiad'),assigned=pupils.filter(s=>s.doc);
   const electiveRows=[...new Set(gs.map(g=>g.elective_id))].map(id=>{const subset=gs.filter(g=>g.elective_id===id);const unrestricted=subset.some(g=>!g.grade_targets?.length);return {cells:[ns.get(id)||'—',subset.filter(g=>g.kind==='regular').length,subset.filter(g=>g.kind==='olympiad').length],grade:unrestricted?[]:[...new Set(subset.flatMap(g=>g.grade_targets||[]))]};}).sort((a,b)=>String(a.cells[0]).localeCompare(String(b.cells[0]),'ru'));
   const psHeads=[localRegistry?'Ученик':'Логин / GUID','Класс','Документ','Доступ'],groupHeads=['Доп','Группа','Параллели','Расписание'];
   detailSpecs={
    pupils:{title:'Ученики филиала',heads:psHeads,rows:studentDetails(pupils),filters:['Активен','Заблокирован','Нет доступа']},
    assigned:{title:'Ученики в классах',heads:psHeads,rows:studentDetails(assigned),filters:['Активен','Заблокирован','Нет доступа']},
    classes:{title:'Классы',heads:['Класс','Количество учеников','Статус'],rows:current().map(d=>({cells:[d.grade+d.class_letter,data.enrollments.filter(e=>e.document_id===d.id).length,status(d.status)],grade:d.grade,filter:status(d.status)})).sort((a,b)=>String(a.cells[0]).localeCompare(String(b.cells[0]),'ru')),filters:['Активен','Завершён']},
    electives:{title:'Дополнительные занятия',heads:['Наименование','Группы допов','Группы олимпиад'],rows:electiveRows},
    regular:{title:'Группы допов',heads:groupHeads,rows:groupDetails(regular)},
    olympiads:{title:'Группы олимпиад',heads:groupHeads,rows:groupDetails(olympiads)}
   };
   const metric=key=>'<button type="button" class="v9-metric v9-dash-metric" data-dash-detail="'+key+'"><strong>'+detailSpecs[key].rows.length+'</strong><small>'+esc(detailSpecs[key].title)+'</small><span class="v9-dash-more">Подробнее ›</span></button>';
   content.innerHTML+=academicYearsPanel()+note('Сводка филиала за выбранный учебный год.')+'<section class="v9-dash-block"><h2>Ученики и классы</h2><div class="v9-metrics">'+['pupils','assigned','classes'].map(metric).join('')+'</div></section><section class="v9-dash-block"><h2>Дополнительные занятия</h2><div class="v9-metrics">'+['electives','regular','olympiads'].map(metric).join('')+'</div></section><section class="v9-dash-block"><h2>Контроль выбора</h2><div class="v9-metrics">'+['Подтвердили выбор','Не подтвердили выбор'].map(l=>'<div class="v9-metric v9-dash-unavailable"><strong>—</strong><small>'+l+'</small><span>Данные V9 пока недоступны</span></div>').join('')+'</div>'+note('Годовое подтверждение выбора ещё не подключено. Показатели появятся после реализации кабинета ученика V9.')+'</section>'+weeklySchedule(doc);
   updateDashSchedule();
 }
 function weeklySchedule(doc){return '<section class="v9-card v9-dash-schedule"><h2>Расписание учебного года</h2>'+note(doc?status(doc.status)+' · Срок выбора: '+doc.selection_deadline:'Документ не создан')+(doc?note(scheduleIsLocked(doc)?'Нажмите на строку, чтобы посмотреть расписание группы.':'Нажмите на любую строку, чтобы изменить расписание выбранной группы.'):'')+(scheduleNotice?'<p role="status" class="'+(scheduleError?'v9-error':'v9-note')+'">'+esc(scheduleNotice)+'</p>':'')+'<div class="v9-filters"><input data-v9="dashSearch" aria-label="Поиск допа" placeholder="Поиск по допу или группе" value="'+esc(dashSearch)+'"><button type="button" class="v9-dash-clear" data-v9="dashClear" title="Очистить поиск" aria-label="Очистить поиск">×</button>'+sel('dashGrade',grades,dashGrade)+'</div><p data-v9="dashScheduleCount"></p><div data-v9="dashScheduleTable"></div><p class="v9-dash-legend"><span>Обычные занятия</span><span>Олимпиады</span></p></section>';}
 function updateDashSchedule(){
   const target=by('dashScheduleTable');if(!target||!data)return;
   const rows=orderedGroups(groups()).filter(g=>fitsGrade(g,dashGrade)&&(groupName(g)+' '+g.group_name).toLowerCase().includes(dashSearch.trim().toLowerCase()));
   by('dashScheduleCount').textContent='Групп: '+rows.length+' из '+groups().length;
   target.innerHTML='<div class="v9-scroll"><table class="v9-week"><thead><tr><th>Доп / группа</th>'+days.map(d=>'<th>'+d+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(g=>'<tr data-week-group="'+esc(g.id)+'" class="'+(g.kind==='olympiad'?'v9-olympiad':'')+'"><td><button class="v9-week-link" type="button" aria-label="'+esc((scheduleIsLocked(schedule())?'Посмотреть':'Изменить')+' расписание: '+groupName(g)+' / '+g.group_name)+'" '+(scheduleBusy?'disabled':'')+'>'+esc(groupName(g))+'</button><small>'+esc(g.group_name)+'</small><small>'+esc(targets(g))+(g.kind==='olympiad'?' · Олимпиада':'')+'</small></td>'+days.map((_,i)=>'<td>'+ (times(g,i+1).map(t=>'<span class="v9-slot">'+esc(t)+'</span>').join('')||'<span class="v9-empty">—</span>')+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="6">Нет групп по выбранным условиям</td></tr>')+'</tbody></table></div>';
 }
 let studentTab='list',stuSearch='',stuGrade='all',stuClass='all',stuAccess='all',stuDist='all',stuBusy=false,stuNotice='';
 function studentList(){return students().filter(p=>(stuGrade==='all'||Number(p.doc?.grade)===Number(stuGrade))&&(stuClass==='all'||classLabel(p)===stuClass)&&(stuAccess==='all'||accessLabel(p)===stuAccess)&&(stuDist==='all'||(stuDist==='assigned'?!!p.doc:!p.doc))&&personSearch(p).includes(stuSearch.trim().toLowerCase())).sort((a,b)=>String(personLabel(a)).localeCompare(String(personLabel(b)),'ru',{numeric:true}));}
 function updateStuClass(){const select=by('stuClass');if(!select)return;const classes=[...new Set(current().filter(d=>stuGrade==='all'||Number(d.grade)===Number(stuGrade)).map(d=>d.grade+d.class_letter))].sort((a,b)=>a.localeCompare(b,'ru'));if(!classes.includes(stuClass))stuClass='all';select.innerHTML=[['all','Все классы'],...classes.map(v=>[v,v])].map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('');select.value=stuClass;}
 function updateStuList(){
 const out=by('stuList');if(!out||!data)return;const rows=studentList();by('stuCount').textContent='Найдено: '+rows.length+' из '+students().length;
 out.innerHTML='<div class="v9-scroll"><table><thead><tr><th>Ученик</th><th>Класс</th><th>Доступ</th><th>Выбор допов</th><th>Действия</th></tr></thead><tbody>'+(rows.length?rows.map(p=>'<tr><td>'+esc(personLabel(p))+(personName(p)?'<small class="v9-local-login">'+esc(p.login||p.id)+'</small>':'')+'</td><td>'+esc(classLabel(p))+'</td><td>'+esc(accessLabel(p))+'</td><td>—</td><td><div class="v9-stu-actions">'+(p.has_account?'<button type="button" data-stu-action="reset" data-stu-id="'+esc(p.id)+'" '+(stuBusy?'disabled':'')+'>Сменить пароль</button><button type="button" data-stu-action="toggle" data-stu-id="'+esc(p.id)+'" '+(stuBusy?'disabled':'')+'>'+(p.is_active?'Блокировать':'Разблокировать')+'</button>':'—')+'</div></td></tr>').join(''):'<tr><td colspan="5">Нет учеников по выбранным условиям</td></tr>')+'</tbody></table></div>';
 }
 function renderStudents(content){
 content.innerHTML+=note('Управление учениками филиала: смена пароля, блокировка и разблокировка доступа. Состав класса изменяется только в разделе «Классы».')+'<div class="v9-stu-tabs"><button type="button" data-stu-tab="list" aria-pressed="'+(studentTab==='list')+'">Ученики филиала</button><button type="button" data-stu-tab="registry" aria-pressed="'+(studentTab==='registry')+'">Редактировать список учеников</button></div>';
 if(studentTab==='registry'){content.innerHTML+='<p data-v9="stuNotice" role="status">'+esc(stuNotice)+'</p><div data-v9="registryHost"></div>';registryEditor.mount(by('registryHost'));return;}
 content.innerHTML+='<section class="v9-card"><div class="v9-filters"><input data-v9="stuSearch" aria-label="Поиск ученика" placeholder="'+(localRegistry?'Поиск по ФИО / логину / GUID':'Поиск по логину / GUID')+'" value="'+esc(stuSearch)+'"><button type="button" class="v9-dash-clear" data-v9="stuClear" aria-label="Очистить поиск" title="Очистить поиск">×</button>'+sel('stuGrade',grades,stuGrade)+sel('stuClass',[['all','Все классы']],stuClass)+sel('stuAccess',[['all','Все состояния'],['Активен','Активные'],['Заблокирован','Заблокированные'],['Нет доступа','Нет доступа']],stuAccess)+sel('stuDist',[['all','Все ученики'],['assigned','Распределённые'],['unassigned','Нераспределённые']],stuDist)+'<button type="button" class="v9-stu-reset" data-v9="stuReset">Сбросить фильтры</button></div><p data-v9="stuNotice" role="status">'+esc(stuNotice)+'</p><p data-v9="stuCount"></p><div data-v9="stuList"></div>'+note('Подтверждения выбора V9 пока недоступны. '+registrySummary())+'</section>';updateStuClass();updateStuList();
 }
 async function accountAction(btn){
 if(stuBusy||registryEditor.isBusy()||dead||!data)return;const pupil=data.students.find(p=>p.id===btn.dataset.stuId);if(!pupil?.has_account)return;const reset=btn.dataset.stuAction==='reset',enabled=!pupil.is_active,login=pupil.login||pupil.id;
 if(!confirm(reset?'Создать новый пароль для '+login+'? Старый пароль перестанет действовать.':(enabled?'Разблокировать ':'Заблокировать ')+login+'? Состав класса не изменится.'))return;
 stuBusy=true;stuNotice='Выполняется операция…';updateStuList();if(by('stuNotice'))by('stuNotice').textContent=stuNotice;
 try{const result=await client.functions.invoke('school-accounts',{body:{action:reset?'reset_password':'set_active',type:'student',id:pupil.id,...(reset?{}:{enabled})}});if(result.error){let msg=result.error.message;try{msg=(await result.error.context.json()).error||msg;}catch{}throw Error(msg);}if(result.data?.error)throw Error(result.data.error);if(dead)return;
 if(reset){if(!result.data?.password)throw Error('Сервер не вернул новый пароль');stuNotice='Пароль обновлён.';showStudentCredentials(login,result.data.password);}
 else{pupil.is_active=enabled;stuNotice=enabled?'Доступ открыт.':'Доступ заблокирован.';await load();}
 }catch(e){stuNotice='Ошибка: '+(e.message||e);}
 finally{stuBusy=false;if(!dead){updateStuList();if(by('stuNotice'))by('stuNotice').textContent=stuNotice;}}
 }
 function showStudentCredentials(login,password){
 const d=document.createElement('dialog');d.className='v9-dash-dialog';d.innerHTML='<div class="v9-dash-dialog-head"><h2>Новый пароль ученика</h2></div><p>Логин: <b>'+esc(login)+'</b></p><p>Пароль: <b>'+esc(password)+'</b></p><p>Сохраните пароль: после закрытия окна он больше не отображается.</p><div class="v9-dash-dialog-foot"><button type="button" data-copy>Копировать</button><button type="button" data-done>Закрыть</button></div>';root.append(d);d.querySelector('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText('Логин: '+login+'\\nПароль: '+password);d.querySelector('[data-copy]').textContent='Скопировано';}catch{d.querySelector('[data-copy]').textContent='Не удалось скопировать';}};d.querySelector('[data-done]').onclick=()=>d.close();d.addEventListener('close',()=>{d.textContent='';d.remove();},{once:true});d.showModal();
 }
 let classView='list',classGrade='all',classSelected='',classSearch='',classDest='',classMarked=new Set(),classBusy=false,classNotice='',classBad=false,classProgress=null,classReturn='list';
 const classButton=(cmd,label,disabled=false,primary=false,id='')=>'<button type="button" data-class-cmd="'+cmd+'"'+(id?' data-class-id="'+esc(id)+'"':'')+(primary?' class="v9-button"':'')+(disabled?' disabled':'')+'>'+esc(label)+'</button>';
 const sortedClasses=()=>current().slice().sort((a,b)=>a.grade-b.grade||a.class_letter.localeCompare(b.class_letter,'ru'));
 const classEligible=()=>students().filter(p=>!p.doc&&p.has_account&&p.is_active);
 function classVisible(){return classEligible().filter(p=>personSearch(p).includes(classSearch.trim().toLowerCase())).sort((a,b)=>personLabel(a).localeCompare(personLabel(b),'ru',{numeric:true}));}
 function classStatus(){const el=by('classNotice');if(!el)return;el.className=classBad?'v9-error':'v9-note';el.innerHTML=esc(classNotice)+(classProgress?'<progress style="display:block;width:100%;accent-color:#4564d7" max="'+classProgress.total+'" value="'+classProgress.done+'"></progress>':'');}

 function promotionSources(target){if(!data.academicYears.some(a=>a.year_start===target-1&&a.status==='finished'))return [];return data.docs.filter(d=>d.year_start===target-1&&d.status==='finished'&&d.grade<4).sort((a,b)=>a.grade-b.grade||a.class_letter.localeCompare(b.class_letter,'ru'));}
 function promotionConflict(d,target,letter){return data.docs.some(x=>x.year_start===target&&x.grade===d.grade+1&&x.class_letter===letter)||data.enrollments.some(e=>e.document_id===d.id&&data.enrollments.some(t=>t.year_start===target&&t.student_id===e.student_id));}
 function canMassPromote(){return selectedYear()?.status==='finished'&&activeYear()?.year_start===year+1&&promotionSources(year+1).length>0;}
 async function promoteClasses(target,items){const r=await client.rpc('v9_promote_classes',{p_target_year:target,p_classes:items});if(r.error)throw r.error;if(!Array.isArray(r.data)||r.data.length!==items.length)throw Error('Не получено подтверждение перевода. Обновите данные.');return r.data;}
 function promotionDialog(mass){
 if(classBusy||registryEditor.isBusy()||dead)return;
 const target=mass?activeYear()?.year_start:year;if(mass?!canMassPromote():!yearEditable())return;
 const sources=promotionSources(target);
 const d=document.createElement('dialog');d.className='v9-dash-dialog';if(!mass)d.style.maxWidth='540px';
 const count=id=>data.enrollments.filter(e=>e.document_id===id).length;
 const summary='<p class="v9-note">'+(mass?'Из '+(target-1)+'/'+target+' в ':'Учебный год ')+target+'/'+(target+1)+'</p>';
 const massBody='<div class="v9-scroll"><table><thead><tr><th>Выбор</th><th>Исходный класс</th><th>Новый класс</th><th>Учеников</th></tr></thead><tbody>'+sources.map(x=>'<tr data-source="'+esc(x.id)+'"><td><input type="checkbox" name="source" value="'+esc(x.id)+'" aria-label="Перевести '+esc(x.grade+x.class_letter)+'"></td><td>'+esc(x.grade+x.class_letter)+'</td><td>'+ (x.grade+1)+' <input name="letter" maxlength="3" size="3" aria-label="Буква нового класса" value="'+esc(x.class_letter)+'"><small data-conflict></small></td><td>'+count(x.id)+'</td></tr>').join('')+'</tbody></table></div><p data-promotion-count></p>';
 const singleBody='<div class="v9-filters"><label>Параллель <select name="grade"><option>1</option><option>2</option><option>3</option><option>4</option></select></label><label>Буква <input name="letter" maxlength="3" required size="3" placeholder="А"></label></div><fieldset><legend>Заполнение состава класса</legend><label><input type="radio" name="mode" value="empty" checked> Создать пустой класс</label><br><label><input type="radio" name="mode" value="transfer" '+(!sources.length?'disabled':'')+'> Перевести класс предыдущего года</label></fieldset><div data-source-panel hidden><label>Класс за '+(target-1)+'/'+target+'<select name="source" style="display:block;width:100%;margin-top:8px"></select></label><p data-promotion-count></p></div>'+(!sources.length?note('Нет доступных классов непосредственно предыдущего завершённого года.'):'');
 d.innerHTML='<form><h2>'+(mass?'Массовый перевод классов':'Создать класс')+'</h2>'+summary+(mass?massBody:singleBody)+'<p class="v9-error" role="alert" hidden></p><div class="v9-dash-dialog-foot"><button type="button" data-cancel>Отмена</button><button type="submit" class="v9-button">'+(mass?'Перевести выбранные классы':'Создать класс')+'</button></div></form>';
 root.append(d);const form=d.querySelector('form'),err=form.querySelector('[role=alert]'),submit=form.querySelector('[type=submit]');
 const fail=m=>{err.textContent=m;err.hidden=false;};
 const refresh=()=>{
 if(mass){let selected=0,total=0;form.querySelectorAll('[data-source]').forEach(row=>{const x=sources.find(a=>a.id===row.dataset.source),check=row.querySelector('[name=source]'),letter=row.querySelector('[name=letter]').value.trim().toUpperCase(),conflict=promotionConflict(x,target,letter);row.querySelector('[data-conflict]').textContent=conflict?' · конфликт':'';if(check.checked){selected++;total+=count(x.id);}});form.querySelector('[data-promotion-count]').textContent='Выбрано классов: '+selected+' · Учеников: '+total;submit.disabled=!selected;return;}
 const transfer=form.elements.mode.value==='transfer',g=Number(form.elements.grade.value),select=form.elements.source,prev=select.value;
 form.querySelector('[data-source-panel]').hidden=!transfer;select.required=transfer;select.disabled=!transfer;
 const choices=sources.filter(x=>x.grade===g-1);
 select.innerHTML='<option value="">Выберите класс</option>'+choices.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.grade+x.class_letter)+' · '+count(x.id)+' уч.</option>').join('');
 if(choices.some(x=>x.id===prev))select.value=prev;
 const x=choices.find(x=>x.id===select.value);form.querySelector('[data-promotion-count]').textContent=x?'Будет переведено учеников: '+count(x.id):'Нет выбранного класса';
 submit.textContent=transfer?'Создать класс и перевести учеников':'Создать класс';submit.disabled=transfer&&!x;
 };
 form.addEventListener('change',e=>{if(!mass&&e.target.name==='source'){const x=sources.find(a=>a.id===e.target.value);if(x)form.elements.letter.value=x.class_letter;}refresh();});
 if(mass)form.addEventListener('input',refresh);
 form.querySelector('[data-cancel]').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());d.addEventListener('cancel',e=>{if(classBusy)e.preventDefault();});
 form.onsubmit=async e=>{e.preventDefault();if(classBusy)return;let items=[],grade,letter;
 if(mass){items=[...form.querySelectorAll('[data-source]')].filter(row=>row.querySelector('[name=source]').checked).map(row=>({source_id:row.dataset.source,letter:row.querySelector('[name=letter]').value.trim().toUpperCase()}));if(!items.length)return;}
 else{grade=Number(form.elements.grade.value);letter=form.elements.letter.value.trim().toUpperCase();if(!/^[А-ЯЁ]{1,3}$/.test(letter)){fail('Укажите русскую букву класса.');return;}if(data.docs.some(x=>x.year_start===target&&x.grade===grade&&x.class_letter===letter)){fail('Целевой класс уже существует.');return;}if(form.elements.mode.value==='transfer'){const x=sources.find(x=>x.id===form.elements.source.value&&x.grade===grade-1);if(!x){fail('Выберите класс предыдущей параллели.');return;}items=[{source_id:x.id,letter}];}}
 const keys=new Set();for(const item of items){const x=sources.find(a=>a.id===item.source_id);if(!x||!/^[А-ЯЁ]{1,3}$/.test(item.letter)){fail('Укажите корректные буквы классов.');return;}const key=(x.grade+1)+item.letter;if(keys.has(key)||promotionConflict(x,target,item.letter)){fail('Конфликт целевого класса или распределения учеников: '+key+'. Перевод не выполнен.');return;}keys.add(key);}
 if(items.length&&!confirm('Перевести '+items.length+' класс(а/ов) в '+target+'/'+(target+1)+'? История сохранится.'))return;
 classBusy=true;err.hidden=true;form.querySelectorAll('button,input,select').forEach(x=>x.disabled=true);
 try{if(items.length){const rows=await promoteClasses(target,items);classNotice='Переведено классов: '+rows.length+' · учеников: '+rows.reduce((n,x)=>n+Number(x.students),0);year=target;classView=mass?'list':'detail';classSelected=rows[0].id;}else{const r=await client.from('v9_class_documents').insert({branch_id:branch.id,year_start:target,grade,class_letter:letter,status:'active'}).select('id').single();if(r.error)throw r.error;classSelected=r.data.id;classView='detail';classNotice='Класс создан.';}classBad=false;d.close();await load();}catch(error){fail(String(error.message||error));}finally{classBusy=false;if(d.open){form.querySelectorAll('button,input,select').forEach(x=>x.disabled=false);if(!mass&&!sources.length)form.querySelector('[value=transfer]').disabled=true;refresh();}else if(!dead&&data)render();}
 };refresh();d.showModal();
 }
 function renderClasses(content){
 const docs=sortedClasses(),pupils=students(),assigned=pupils.filter(p=>p.doc).length,eligible=classEligible().length;
 content.innerHTML+='<div class="v9-metrics">'+[['Учеников филиала',pupils.length],['Распределено',assigned],['Не распределено',pupils.length-assigned]].map(([l,n])=>'<div class="v9-metric"><strong>'+n+'</strong><small>'+l+'</small></div>').join('')+'</div><div class="v9-card"><div class="v9-actions">'+(classView==='list'?classButton('new','Создать класс',classBusy||!yearEditable(),true)+classButton('bulk','Массовое распределение',classBusy||!yearEditable())+(canMassPromote()?classButton('promote','Массовый перевод классов',classBusy,true):''):classButton('back',classView==='bulk'&&classReturn==='detail'?'К составу класса':'К списку классов',classBusy))+'</div><div data-v9="classNotice" role="status"></div><div data-v9="classBody"></div></div>';
 const body=by('classBody');classStatus();
 if(classView==='bulk'){
 const targets=docs.filter(d=>d.status!=='finished');if(!targets.some(d=>d.id===classDest))classDest='';
 const fixed=classReturn==='detail'?targets.find(d=>d.id===classDest):null;
 body.innerHTML='<h2>'+(fixed?'Добавление учеников в '+esc(fixed.grade+fixed.class_letter):'Массовое распределение')+'</h2>'+note('Отметьте учеников без класса и нажмите «Зачислить». Доступно: '+eligible)+ '<div class="v9-actions" style="align-items:center"><span data-v9="classCount"></span>'+(fixed?'<strong>Класс: '+esc(fixed.grade+fixed.class_letter)+'</strong>':sel('classDest',[['','Выберите класс'],...targets.map(d=>[d.id,d.grade+d.class_letter])],classDest))+classButton('assign','Зачислить',true,true)+'</div>'+'<div class="v9-filters"><input data-v9="classSearch" placeholder="Поиск ученика" value="'+esc(classSearch)+'">'+classButton('clearSearch','×',classBusy)+'</div><div class="v9-actions">'+classButton('all','Отметить найденных',classBusy)+classButton('none','Снять отметки',classBusy)+'</div><div class="v9-scroll" data-v9="classRows" style="max-height:55vh;overflow:auto"></div>';updateClassRows();return;
 }
 if(classView==='detail'){
 const d=docs.find(d=>d.id===classSelected);if(!d){classView='list';render();return;}
 const members=pupils.filter(p=>p.doc?.id===d.id).sort((a,b)=>personLabel(a).localeCompare(personLabel(b),'ru'));
 body.innerHTML='<h2>Класс '+esc(d.grade+d.class_letter)+'</h2><p>'+esc(status(d.status))+' · Учеников: '+members.length+'</p><div class="v9-actions">'+(d.status!=='finished'?classButton('addTo','Добавить учеников',classBusy,true,d.id):'')+'</div><div class="v9-scroll"><table><thead><tr><th>Ученик</th><th>Доступ</th><th>Действия</th></tr></thead><tbody>'+(members.length?members.map(p=>'<tr><td>'+esc(personLabel(p))+'</td><td>'+esc(accessLabel(p))+'</td><td>'+(d.status!=='finished'?classButton('remove','Убрать из класса',classBusy,false,p.id):'—')+'</td></tr>').join(''):'<tr><td colspan="3">В классе пока нет учеников. Нажмите «Добавить учеников».</td></tr>')+'</tbody></table></div>';return;
 }
 body.innerHTML='<div class="v9-filters">'+sel('classGrade',[['all','Все параллели'],['1','1-я'],['2','2-я'],['3','3-я'],['4','4-я']],classGrade)+'</div><div class="v9-scroll"><table><thead><tr><th>Класс</th><th>Учеников</th><th>Статус</th><th>Действия</th></tr></thead><tbody>'+docs.filter(d=>classGrade==='all'||d.grade===Number(classGrade)).map(d=>'<tr><td><b>'+esc(d.grade+d.class_letter)+'</b></td><td>'+pupils.filter(p=>p.doc?.id===d.id).length+'</td><td>'+esc(status(d.status))+'</td><td>'+classButton('detail','Открыть',classBusy,false,d.id)+'</td></tr>').join('')+'</tbody></table></div>';
 }
 function updateClassRows(){
 const el=by('classRows');if(!el)return;const eligible=new Set(classEligible().map(p=>p.id));classMarked=new Set([...classMarked].filter(id=>eligible.has(id)));const rows=classVisible();
 el.innerHTML='<table><thead><tr><th>Выбор</th><th>Ученик</th><th>Логин</th></tr></thead><tbody>'+(rows.length?rows.map(p=>'<tr><td><input type="checkbox" aria-label="Выбрать ученика" data-class-check="'+esc(p.id)+'" '+(classMarked.has(p.id)?'checked ':'')+(classBusy?'disabled':'')+'></td><td>'+esc(personLabel(p))+'</td><td>'+esc(p.login||'—')+'</td></tr>').join(''):'<tr><td colspan="3">Нет доступных учеников</td></tr>')+'</tbody></table>';by('classCount').textContent='Выбрано: '+classMarked.size;const assign=root.querySelector('[data-class-cmd=assign]');if(assign)assign.disabled=classBusy||!classDest||!classMarked.size;if(by('classDest'))by('classDest').disabled=classBusy;
 }
 async function classTask(label,fn){
 if(classBusy||registryEditor.isBusy()||dead)return;classBusy=true;classBad=false;classNotice=label;render();
 try{await fn();}catch(e){classBad=true;classNotice='Ошибка: '+(e.message||e)+(classProgress?' · Записано: '+classProgress.done+' из '+classProgress.total:'');}
 finally{classBusy=false;classProgress=null;if(!dead)await load();}
 }
 async function classAction(button){
 if(classBusy||registryEditor.isBusy()||!data)return;const cmd=button.dataset.classCmd,id=button.dataset.classId;
 if(cmd==='back'){classView=classView==='bulk'?classReturn:'list';classMarked.clear();classSearch='';classDest='';classNotice='';render();return;}
 if(cmd==='bulk'||cmd==='addTo'){classReturn=cmd==='addTo'?'detail':'list';if(cmd==='addTo')classSelected=id;classView='bulk';classMarked.clear();classSearch='';classDest=cmd==='addTo'?id:'';classNotice='';render();return;}
 if(cmd==='detail'){classSelected=id;classView='detail';classMarked.clear();classDest='';classNotice='';render();return;}
 if(cmd==='clearSearch'){classSearch='';by('classSearch').value='';updateClassRows();by('classSearch').focus();return;}
 if(cmd==='all'){classVisible().forEach(p=>classMarked.add(p.id));updateClassRows();return;}
 if(cmd==='none'){classMarked.clear();updateClassRows();return;}
 if(cmd==='new'||cmd==='promote'){promotionDialog(cmd==='promote');return;}
 if(cmd==='assign'){
 const dest=current().find(d=>d.id===classDest&&d.status!=='finished'),ids=classEligible().filter(p=>classMarked.has(p.id)).map(p=>p.id);if(!dest||!ids.length)return;
 if(!confirm('Зачислить '+ids.length+' учеников в '+dest.grade+dest.class_letter+'?'))return;
 await classTask('Распределение учеников…',async()=>{classProgress={total:ids.length,done:0};classStatus();for(let i=0;i<ids.length;i+=80){const batch=ids.slice(i,i+80),r=await client.from('v9_class_enrollments').insert(batch.map(student_id=>({document_id:dest.id,student_id,branch_id:branch.id,year_start:dest.year_start})));if(r.error)throw r.error;batch.forEach(id=>classMarked.delete(id));classProgress.done+=batch.length;classNotice='Зачислено '+classProgress.done+' из '+ids.length;classStatus();}classNotice='Зачислено '+ids.length+' учеников в '+dest.grade+dest.class_letter+'.';if(classReturn==='detail'){classSelected=dest.id;classView='detail';}});return;
 }
 const d=current().find(d=>d.id===(cmd==='remove'?classSelected:id));if(!d||d.status==='finished')return;
 if(cmd==='remove'){if(!confirm('Убрать ученика из класса? Учётная запись сохранится.'))return;await classTask('Изменение состава…',async()=>{const r=await client.from('v9_class_enrollments').delete().eq('document_id',d.id).eq('student_id',id).select('student_id');if(r.error)throw r.error;if(!r.data?.length)throw Error('Строка не изменена.');classNotice='Ученик убран из класса.';});}
 if(cmd==='finish'){const next='finished';if(cmd==='finish'&&!confirm('Завершить класс? После этого состав нельзя изменять.'))return;await classTask('Изменение статуса…',async()=>{const r=await client.from('v9_class_documents').update({status:next}).eq('id',d.id).eq('status',d.status).select('id');if(r.error)throw r.error;if(!r.data?.length)throw Error('Статус не изменён.');classNotice='Статус класса обновлён.';});}
 }

 let electiveSearch='',electiveBusy=false,electiveNotice='',electiveError=false;
 function updateElectiveRows(){
 const out=by('electiveRows');if(!out)return;
 const rows=data.electives.filter(e=>e.name.toLocaleLowerCase('ru').includes(electiveSearch.trim().toLocaleLowerCase('ru'))).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 out.innerHTML='<div class="v9-scroll"><table><thead><tr><th>Наименование</th><th>Действия</th></tr></thead><tbody>'+ (rows.length?rows.map(e=>'<tr><td>'+esc(e.name)+'</td><td><button type="button" data-elective-edit="'+esc(e.id)+'" '+(electiveBusy?'disabled':'')+'>Переименовать</button></td></tr>').join(''):'<tr><td colspan="2">'+(data.electives.length?'Ничего не найдено':'В филиале пока нет дополнительных занятий')+'</td></tr>')+'</tbody></table></div>';
 by('electiveCount').textContent='Найдено: '+rows.length+' из '+data.electives.length;
 }
 function renderElectives(content){
 content.innerHTML+=note('Постоянный справочник филиала, не зависит от учебного года.')+'<div class="v9-card" style="width:100%;max-width:none;margin:16px 0"><div class="v9-actions" style="justify-content:space-between;align-items:center;margin:0"><h2 style="margin:0">Список занятий</h2><button type="button" class="v9-button" data-v9="electiveAdd" '+(electiveBusy?'disabled':'')+'>+ Добавить занятие</button></div><div class="v9-filters"><input data-v9="electiveSearch" aria-label="Поиск по наименованию" placeholder="Поиск по наименованию" value="'+esc(electiveSearch)+'"><button type="button" data-v9="electiveClear" aria-label="Очистить поиск">×</button></div><p role="status" class="'+(electiveError?'v9-error':'v9-note')+'" '+(electiveNotice?'':'hidden')+'>'+esc(electiveNotice)+'</p><div data-v9="electiveRows"></div><p class="v9-note" data-v9="electiveCount" style="margin-bottom:0"></p></div>';
 updateElectiveRows();
 }
 function editElective(id){
 if(electiveBusy||section!=='electives')return;
 const item=id?data.electives.find(e=>e.id===id):null;if(id&&!item)return;
 const dialog=document.createElement('dialog');dialog.className='v9-dash-dialog';dialog.style.width='min(480px,calc(100vw - 32px))';
 dialog.innerHTML='<form><h2>'+(item?'Переименовать занятие':'Новое дополнительное занятие')+'</h2><label>Наименование<input name="name" required minlength="2" style="display:block;width:100%;margin-top:8px" value="'+esc(item?.name||'')+'" placeholder="Например, Робототехника"></label><p role="alert" class="v9-error" hidden></p><div class="v9-dash-dialog-foot"><button type="button" data-cancel>Отмена</button><button type="submit" style="background:#4564d7;color:white">Сохранить</button></div></form>';
 root.append(dialog);const form=dialog.querySelector('form'),input=form.elements.name,err=form.querySelector('[role=alert]');
 dialog.addEventListener('close',()=>dialog.remove());dialog.addEventListener('cancel',e=>{if(electiveBusy)e.preventDefault();});form.querySelector('[data-cancel]').onclick=()=>dialog.close();
 form.addEventListener('submit',async e=>{e.preventDefault();if(electiveBusy)return;const name=input.value.trim();const fail=m=>{err.textContent=m;err.hidden=false;};
 if(name.length<2){fail('Введите не менее двух символов.');return;}
 if(data.electives.some(x=>x.id!==id&&x.name.trim().toLocaleLowerCase('ru')===name.toLocaleLowerCase('ru'))){fail('Занятие с таким названием уже существует.');return;}
 if(item&&name===item.name){dialog.close();return;}
 electiveBusy=true;form.querySelectorAll('button,input').forEach(x=>x.disabled=true);err.hidden=true;
 try{const q=item?client.from('v9_electives').update({name}).eq('id',item.id).eq('branch_id',branch.id):client.from('v9_electives').insert({branch_id:branch.id,name});const result=await q.select('id,branch_id,name').single();if(result.error)throw result.error;if(!result.data)throw Error('Запись не сохранена.');
 if(item)data.electives=data.electives.map(x=>x.id===id?result.data:x);else data.electives.push(result.data);
 electiveNotice=item?'Название занятия изменено.':'Занятие добавлено.';electiveError=false;electiveSearch='';dialog.close();if(!dead)render();
 }catch(error){fail(error.code==='23505'?'Занятие с таким названием уже существует.':String(error.message||error));}
 finally{electiveBusy=false;form.querySelectorAll('button,input').forEach(x=>x.disabled=false);if(!dead&&section==='electives'&&!dialog.open)render();}
 });dialog.showModal();input.focus();
 }

 let scheduleTab='view',scheduleBusy=false,scheduleNotice='',scheduleError=false;
 function scheduleDate(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}
 function scheduleIsLocked(doc){return !yearEditable()||!doc||doc.status==='finished';}
 function renderSchedule(content,doc){
 content.innerHTML+=note('Расписание дополнительных занятий филиала за выбранный учебный год.')+'<div class="v9-stu-tabs"><button type="button" data-schedule-tab="view" aria-pressed="'+(scheduleTab==='view')+'">Расписание филиала</button><button type="button" data-schedule-tab="edit" aria-pressed="'+(scheduleTab==='edit')+'">Редактировать расписание</button></div>';
 if(scheduleTab==='view'){content.innerHTML+=weeklySchedule(doc);updateDashSchedule();return;}
 const locked=scheduleIsLocked(doc),disabled=scheduleBusy?' disabled':'';
 content.innerHTML+='<section class="v9-card"><h2>Документ «Расписание допов»</h2>'+note(year+'/'+(year+1)+' · '+(doc?status(doc.status):'Не создан'))+'<form data-schedule-form="document" class="v9-actions" style="align-items:end"><label>Срок выбора<br><input type="date" name="deadline" required value="'+esc(doc?.selection_deadline||year+'-08-31')+'" '+(!yearEditable()?'disabled':disabled)+'></label>'+(yearEditable()?'<button class="v9-button" type="submit"'+disabled+'>'+(doc?'Сохранить срок':'Создать документ')+'</button>':'')+'</form><p role="status" class="'+(scheduleError?'v9-error':'v9-note')+'">'+esc(scheduleNotice)+'</p></section>';
 if(!doc){content.innerHTML+='<section class="v9-card">'+note('Создайте документ расписания для выбранного года.')+'</section>';return;}
 content.innerHTML+='<section class="v9-card"><div class="v9-actions" style="justify-content:space-between;align-items:center;margin:0"><h2 style="margin:0">Группы документа</h2>'+(!locked?'<button class="v9-button" data-schedule-cmd="add"'+disabled+'>+ Добавить группу</button>':'')+'</div>'+note(locked?'Учебный год завершён. Расписание доступно только для просмотра.':'Групп: '+groups().length)+'<div class="v9-scroll"><table><thead><tr><th>Доп / группа</th><th>Тип</th><th>Параллели</th><th>Расписание</th><th>Действия</th></tr></thead><tbody>'+(groups().length?orderedGroups(groups()).map(g=>'<tr><td><b>'+esc(groupName(g))+'</b><br>'+esc(g.group_name)+'</td><td>'+esc(g.kind==='olympiad'?'Олимпиада':'Доп')+'</td><td>'+esc(targets(g))+'</td><td>'+esc(times(g).join('; '))+'</td><td><div class="v9-actions">'+(locked?'—':'<button data-schedule-cmd="'+('edit')+'" data-id="'+esc(g.id)+'"'+disabled+'>'+'Изменить</button>')+(!locked?'<button data-schedule-cmd="delete" data-id="'+esc(g.id)+'"'+disabled+'>Удалить</button>':'')+'</div></td></tr>').join(''):'<tr><td colspan="5">Нет групп</td></tr>')+'</tbody></table></div></section>';
 }
 async function scheduleTask(action,message){if(scheduleBusy)return;scheduleBusy=true;scheduleNotice='Сохранение…';scheduleError=false;render();try{await action();scheduleNotice=message;await load();}catch(e){scheduleNotice=String(e.message||e);scheduleError=true;}finally{scheduleBusy=false;if(!dead&&data)render();}}
 async function scheduleWrite(q){const r=await q;if(r.error)throw r.error;return r.data;}
 async function scheduleRow(q){const r=await q.select('id').single();if(r.error)throw r.error;return r.data;}
 function scheduleConflicts(g,slots){
  if(!g)return [];
  const before=data.sessions.filter(s=>s.group_id===g.id);
  if(before.length===slots.length&&slots.every(x=>before.some(s=>s.weekday===x.weekday&&s.slot_id===x.slot_id)))return [];
  const ids=new Set(groups().map(h=>h.id));
  const members=[...data.regularSelections,...data.olympiadAssignments.filter(a=>a.confirmed_at)];
  const pupils=new Set(members.filter(a=>a.group_id===g.id).map(a=>a.student_id));
  const proposed=slots.map(x=>({...data.slots.find(t=>Number(t.id)===x.slot_id),weekday:x.weekday}));
  const overlaps=data.sessions.filter(s=>ids.has(s.group_id)&&s.group_id!==g.id&&
   proposed.some(t=>t.weekday===s.weekday&&t.time_from<s.time_to&&s.time_from<t.time_to));
  return members.filter(a=>pupils.has(a.student_id)).flatMap(a=>
   overlaps.filter(s=>s.group_id===a.group_id).map(s=>({...s,student_id:a.student_id})));
 }
 function showConflicts(hits){
  const people=new Map(students().map(p=>[p.id,p]));
  const other=new Map(groups().map(h=>[h.id,h]));
  const rows=hits.map(s=>{
   const p=people.get(s.student_id),h=other.get(s.group_id);
   return [p?personLabel(p):'Обновите данные',p?classLabel(p):'—',h?groupName(h)+' · '+h.group_name:'—',
    days[s.weekday-1]+' '+s.time_from.slice(0,5)+'–'+s.time_to.slice(0,5)];
  });
  const dialog=document.createElement('dialog');
  dialog.className='v9-dash-dialog';
  dialog.dataset.scheduleConflicts='true';
  dialog.setAttribute('aria-label','Невозможно сохранить расписание');
  dialog.innerHTML='<h2>Невозможно сохранить расписание</h2><p>Учеников с пересечениями — '+new Set(hits.map(s=>s.student_id)).size+
   '.</p>'+table(['Ученик','Класс','Пересечение','Время'],rows)+'<p>Измените время проведения занятия.</p><button type="button" class="v9-button">Закрыть</button>';
  root.append(dialog);
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
 }
 function blockedMembers(g,args){
  if(!g)return [];
  const changed=g.kind!==args.p_kind||g.elective_id!==args.p_elective_id;
  const before=g.grade_targets?.length?g.grade_targets.map(Number):[1,2,3,4];
  const removed=before.filter(n=>args.p_grade_targets.length&&!args.p_grade_targets.includes(n));
  if(!changed&&!removed.length)return [];
  const grades=new Map(students().map(p=>[p.id,Number(p.doc?.grade)]));
  return [...new Set([...data.regularSelections,...data.olympiadAssignments]
   .filter(a=>a.group_id===g.id&&(changed||!grades.get(a.student_id)||removed.includes(grades.get(a.student_id))))
   .map(a=>a.student_id))];
 }
 function showBlockedMembers(ids,g,form){
  const people=new Map(students().map(p=>[p.id,p]));
  const rows=ids.map(id=>{
   const p=people.get(id);
   return p?[personLabel(p),classLabel(p)]:['Обновите данные','—'];
  });
  const reason=g.kind!==form.elements.kind.value||g.elective_id!==form.elements.elective.value
   ?'В группе есть участники. Сохраните прежний тип группы и выбранное дополнительное занятие.'
   :'Нельзя исключить параллель с участниками. Проверьте доступные параллели и распределение учеников по классам.';
  const dialog=document.createElement('dialog');
  dialog.className='v9-dash-dialog';
  dialog.dataset.blockedMembers='true';
  dialog.setAttribute('aria-label','Невозможно изменить группу');
  dialog.innerHTML='<h2>Невозможно изменить группу</h2><p>'+reason+'</p><p>Учеников — '+ids.length+
   '.</p>'+table(['Ученик','Класс'],rows)+'<button type="button" class="v9-button">Закрыть</button>';
  root.append(dialog);
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
 }
 function editScheduleGroup(g,renameOnly=false){
 const doc=schedule(),readOnly=scheduleIsLocked(doc);if(!doc||scheduleBusy||yearBusy||classBusy||(!g&&readOnly)||root.querySelector('dialog[data-schedule-editor][open]'))return;
 const d=document.createElement('dialog');d.className='v9-dash-dialog';d.dataset.scheduleEditor='true';d.innerHTML='<form><h2>'+(readOnly?'Расписание группы':renameOnly?'Переименовать группу':g?'Редактировать расписание группы':'Новая группа')+'</h2>'+note(year+'/'+(year+1)+(g?' · '+groupName(g)+' / '+g.group_name:'')+(readOnly?' · Только просмотр':''))+'<label>Название группы<input name="groupName" required maxlength="60" style="display:block;width:100%;margin:6px 0 12px" value="'+esc(g?.group_name||'')+'"></label>'+(!renameOnly?'<div class="v9-filters"><label>Дополнительное занятие<br><select name="elective" required><option value="">Выберите доп</option>'+data.electives.map(e=>'<option value="'+esc(e.id)+'" '+(g?.elective_id===e.id?'selected':'')+'>'+esc(e.name)+'</option>').join('')+'</select></label><label>Тип<br><select name="kind"><option value="regular">Обычный доп</option><option value="olympiad" '+(g?.kind==='olympiad'?'selected':'')+'>Олимпиада</option></select></label></div><fieldset style="border:1px solid #dfe5ef;border-radius:8px"><legend>Доступные параллели</legend>'+[1,2,3,4].map(n=>'<label style="display:inline-block;margin:8px"><input type="checkbox" name="grade" value="'+n+'" '+(g?.grade_targets?.map(Number).includes(n)?'checked':'')+'> '+n+'</label>').join('')+note('Если ничего не отмечено — доступны все параллели 1–4.')+'</fieldset><h3>Время проведения</h3><div class="v9-scroll"><table class="v9-week"><thead><tr><th>Время</th>'+days.map(day=>'<th>'+day+'</th>').join('')+'</tr></thead><tbody>'+data.slots.map(slot=>'<tr><td>'+esc(String(slot.time_from).slice(0,5)+'–'+String(slot.time_to).slice(0,5))+'</td>'+days.map((day,i)=>'<td><input type="checkbox" name="slot" aria-label="'+day+' '+esc(String(slot.time_from).slice(0,5))+'" value="'+(i+1)+':'+esc(slot.id)+'" '+(g&&data.sessions.some(s=>s.group_id===g.id&&Number(s.weekday)===i+1&&String(s.slot_id)===String(slot.id))?'checked':'')+'></td>').join('')+'</tr>').join('')+'</tbody></table></div>':'')+'<p class="v9-error" role="alert" hidden></p><div class="v9-dash-dialog-foot"><button type="button" data-cancel>'+(readOnly?'Закрыть':'Отмена')+'</button>'+(!readOnly?'<button type="submit" class="v9-button">Сохранить группу</button>':'')+'</div></form>';
 root.append(d);const form=d.querySelector('form');d.addEventListener('close',()=>d.remove());form.querySelector('[data-cancel]').onclick=()=>d.close();if(readOnly)form.querySelectorAll('input,select').forEach(x=>x.disabled=true);
 const submit=form.querySelector('button[type=submit]');
 const updateSaveState=()=>{if(!submit)return;const valid=!!form.elements.groupName.value.trim()&&(renameOnly||!!form.elements.elective.value&&!!form.querySelector('[name=slot]:checked'));submit.disabled=scheduleBusy||!valid;};
 form.addEventListener('input',updateSaveState);form.addEventListener('change',updateSaveState);updateSaveState();
 form.onsubmit=async e=>{e.preventDefault();if(readOnly||scheduleBusy||scheduleIsLocked(schedule())||schedule()?.id!==doc.id)return;const name=form.elements.groupName.value.trim(),err=form.querySelector('[role=alert]');if(!name){err.textContent='Укажите название группы.';err.hidden=false;return;}
 let action,message;
 if(renameOnly){action=()=>scheduleRow(client.from('v9_schedule_groups').update({group_name:name}).eq('id',g.id).eq('branch_id',branch.id));message='Группа переименована.';}
 else{const slots=[...form.querySelectorAll('[name=slot]:checked')].map(x=>{const [weekday,slot_id]=x.value.split(':').map(Number);return {weekday,slot_id};});
 if(!slots.length){err.textContent='Выберите хотя бы одно занятие.';err.hidden=false;return;}
 err.hidden=true;
 const args={p_document_id:doc.id,p_elective_id:form.elements.elective.value,p_name:name,p_kind:form.elements.kind.value,p_grade_targets:[...form.querySelectorAll('[name=grade]:checked')].map(x=>Number(x.value)),p_slots:slots,p_group_id:g?.id||null};
 const blocked=blockedMembers(g,args);
 if(blocked.length){showBlockedMembers(blocked,g,form);return;}
 const hits=scheduleConflicts(g,slots);
 if(hits.length){showConflicts(hits);return;}
 action=()=>scheduleWrite(client.rpc('v9_save_schedule_group',args));message=g?'Группа обновлена.':'Группа добавлена.';}
 scheduleBusy=true;form.querySelectorAll('button,input,select').forEach(x=>x.disabled=true);try{await action();scheduleNotice=message;scheduleError=false;d.close();await load();}catch(error){
  let hits;
  if(['P9002','P9003'].includes(error.code)){try{hits=JSON.parse(error.details);}catch{}}
  if(error.code==='P9003'&&g&&Array.isArray(hits)&&hits.length)showBlockedMembers(hits,g,form);
  else if(Array.isArray(hits)&&hits.length)showConflicts(hits);
  else{err.textContent=String(error.message||error);err.hidden=false;}
 }finally{scheduleBusy=false;form.querySelectorAll('button,input,select').forEach(x=>x.disabled=false);updateSaveState();if(!dead&&data&&!d.open)render();}
 };d.addEventListener('cancel',e=>{if(scheduleBusy)e.preventDefault();});d.showModal();
 }
 function scheduleCommand(btn){if(scheduleBusy)return;const doc=schedule(),cmd=btn.dataset.scheduleCmd,g=groups().find(x=>x.id===btn.dataset.id);if(!doc)return;
 if(cmd==='add'||cmd==='edit'||cmd==='rename'){if(cmd==='add'||g)editScheduleGroup(g,cmd==='rename');return;}
 if(cmd==='delete'&&g&&!scheduleIsLocked(doc)){
  const participants=new Set([...data.regularSelections,...data.olympiadAssignments]
   .filter(row=>row.group_id===g.id).map(row=>row.student_id));
  if(participants.size){
   scheduleError=true;
   scheduleNotice='Удаление группы невозможно. В группе «'+g.group_name+'» зарегистрировано учеников — '+participants.size+'. Для удаления группы необходимо предварительно освободить её от участников.';
   render();
   return;
  }
  if(!confirm('Удалить группу и её занятия?'))return;
  return scheduleTask(async()=>{
   const {error}=await client.rpc('v9_delete_schedule_group',{p_group_id:g.id});
   if(error?.code==='23503')throw Error('Удаление группы невозможно. Есть связанные записи. Обновите страницу и проверьте состав группы.');
   if(error)throw error;
  },'Группа удалена.');
 }
 if((cmd==='activate'&&doc.status==='draft'||cmd==='finish'&&doc.status==='active')&&confirm(cmd==='activate'?'Активировать расписание?':'Завершить расписание?'))scheduleTask(()=>scheduleRow(client.from('v9_schedule_documents').update({status:cmd==='activate'?'active':'finished'}).eq('id',doc.id).eq('branch_id',branch.id).eq('status',doc.status)),'Статус расписания обновлён.');
 }

 let olySelected='',olyTab='members',olySearch='',olyGrade='all',olyClass='all',olyMarked=new Set(),olyBusy=false,olyNotice='',olyError=false;
 const olyGroups=()=>orderedGroups(groups().filter(g=>g.kind==='olympiad'));
 const olyAssignments=()=>data.olympiadAssignments.filter(a=>a.year_start===year);
 const olyMembers=id=>olyAssignments().filter(a=>a.group_id===id);
 const olyConflict=(p,g)=>olyAssignments().some(a=>a.student_id===p.id&&a.group_id!==g.id&&data.sessions.some(s=>s.group_id===a.group_id&&data.sessions.some(t=>t.group_id===g.id&&Number(t.weekday)===Number(s.weekday)&&t.time_from<s.time_to&&s.time_from<t.time_to)));
 function olyEligible(p,g){return !!p.doc&&p.has_account&&p.is_active&&fitsGrade(g,String(p.doc.grade))&&!olyMembers(g.id).some(a=>a.student_id===p.id);}
 function renderOlympiads(content){
 const gs=olyGroups(),as=olyAssignments(),g=gs.find(x=>x.id===olySelected),locked=!yearEditable();
 content.innerHTML+='<div class="v9-metrics">'+[['Групп олимпиад',gs.length],['Назначено участий',as.length],['Подтверждено',as.filter(a=>a.confirmed_at).length]].map(([l,n])=>'<div class="v9-metric"><strong>'+n+'</strong><small>'+l+'</small></div>').join('')+'</div>';
 if(!g){content.innerHTML+='<section class="v9-card">'+note('Нажмите на олимпиаду, чтобы открыть состав участников.')+'<div class="v9-filters"><input data-v9="olySearch" placeholder="Поиск олимпиады" value="'+esc(olySearch)+'">'+sel('olyGrade',grades,olyGrade)+'</div><div data-v9="olyRows"></div></section>';updateOlympiadRows();return;}
 content.innerHTML+='<section class="v9-card"><div class="v9-actions"><button data-oly-cmd="back">К списку олимпиад</button></div><h2>'+esc(groupName(g)+' / '+g.group_name)+'</h2>'+note(year+'/'+(year+1)+' · '+targets(g)+' · '+times(g).join('; '))+(locked?note('Учебный год завершён. Только просмотр.'):'')+'<div class="v9-stu-tabs"><button data-oly-cmd="members" aria-pressed="'+(olyTab==='members')+'">Участники</button>'+(!locked?'<button data-oly-cmd="add" aria-pressed="'+(olyTab==='add')+'">Добавить учеников</button>':'')+'</div><div class="v9-filters"><input data-v9="olySearch" placeholder="Поиск ученика" value="'+esc(olySearch)+'">'+sel('olyClass',[['all','Все классы'],...sortedClasses().map(x=>[x.id,x.grade+x.class_letter])],olyClass)+'</div><p role="status" class="'+(olyError?'v9-error':'v9-note')+'">'+esc(olyNotice)+'</p><div data-v9="olyRows"></div></section>';updateOlympiadRows();
 }
 function updateOlympiadRows(){
 const el=by('olyRows');if(!el)return;const gs=olyGroups(),g=gs.find(x=>x.id===olySelected),q=olySearch.trim().toLowerCase();
 if(!g){const rows=gs.filter(x=>fitsGrade(x,olyGrade)&&(groupName(x)+' '+x.group_name).toLowerCase().includes(q));el.innerHTML='<div class="v9-scroll"><table><thead><tr><th>Олимпиада / группа</th><th>Параллели</th><th>Назначено</th><th>Подтверждено</th></tr></thead><tbody>'+(rows.length?rows.map(x=>'<tr data-oly-open="'+esc(x.id)+'" style="cursor:pointer"><td><b>'+esc(groupName(x))+'</b><br>'+esc(x.group_name)+'</td><td>'+esc(targets(x))+'</td><td>'+olyMembers(x.id).length+'</td><td>'+olyMembers(x.id).filter(a=>a.confirmed_at).length+'</td></tr>').join(''):'<tr><td colspan="4">Нет групп олимпиад</td></tr>')+'</tbody></table></div>';return;}
 const members=olyMembers(g.id),map=new Map(members.map(a=>[a.student_id,a])),adding=olyTab==='add'&&yearEditable();
 const rows=students().filter(p=>(adding?olyEligible(p,g):map.has(p.id))&&(olyClass==='all'||p.doc?.id===olyClass)&&personSearch(p).includes(q)).sort((a,b)=>personLabel(a).localeCompare(personLabel(b),'ru'));
 const available=rows.filter(p=>!olyConflict(p,g));
 const head=adding?'<th><input type="checkbox" data-oly-all aria-label="Выбрать всех доступных" '+(available.length&&available.every(p=>olyMarked.has(p.id))?'checked':'')+'></th>':'';
 el.innerHTML='<div class="v9-scroll"><table><thead><tr>'+head+'<th>Ученик</th><th>Класс</th><th>'+ (adding?'Доступность':'Участие')+'</th>'+(!adding&&yearEditable()?'<th>Действия</th>':'')+'</tr></thead><tbody>'+(rows.length?rows.map(p=>{const conflict=adding&&olyConflict(p,g);return '<tr>'+(adding?'<td><input type="checkbox" data-oly-check="'+esc(p.id)+'" '+(olyMarked.has(p.id)?'checked ':'')+(conflict||olyBusy?'disabled':'')+'></td>':'')+'<td>'+esc(personLabel(p))+'</td><td>'+esc(classLabel(p))+'</td><td>'+ (adding?(conflict?'Пересечение расписания':'Доступен'):(map.get(p.id)?.confirmed_at?'Подтверждено':'Ожидает подтверждения'))+'</td>'+(!adding&&yearEditable()?'<td><button data-oly-cmd="remove" data-id="'+esc(p.id)+'" '+(olyBusy?'disabled':'')+'>Отменить назначение</button></td>':'')+'</tr>';}).join(''):'<tr><td colspan="4">Нет учеников</td></tr>')+'</tbody></table></div>'+(adding?'<p>Выбрано учеников: '+olyMarked.size+'</p><button class="v9-button" data-oly-cmd="assign" '+(!olyMarked.size||olyBusy?'disabled':'')+'>Назначить олимпиаду</button>':'');
 }
 async function olyAction(btn){
 if(olyBusy)return;const cmd=btn.dataset.olyCmd,g=olyGroups().find(x=>x.id===olySelected);
 if(cmd==='back'){olySelected='';olySearch='';olyClass='all';olyMarked.clear();render();return;}
 if(cmd==='members'||cmd==='add'){if(cmd==='add'&&!yearEditable())return;olyTab=cmd;olySearch='';olyClass='all';olyMarked.clear();render();return;}
 if(!g||!yearEditable())return;
 let query,message;
 if(cmd==='assign'){const ids=students().filter(p=>olyMarked.has(p.id)&&olyEligible(p,g)&&!olyConflict(p,g)).map(p=>p.id);if(!ids.length||ids.length!==olyMarked.size)return;if(!confirm('Назначить олимпиаду '+ids.length+' ученикам?'))return;query=client.from('v9_olympiad_assignments').insert(ids.map(student_id=>({student_id,group_id:g.id,branch_id:branch.id,year_start:year}))).select('student_id');message='Назначено участий: '+ids.length;}
 else if(cmd==='remove'){if(!confirm('Отменить назначение ученика?'))return;query=client.from('v9_olympiad_assignments').delete().eq('group_id',g.id).eq('student_id',btn.dataset.id).eq('year_start',year).select('student_id');message='Назначение отменено.';}else return;
 olyBusy=true;olyNotice='Сохранение…';olyError=false;render();try{const r=await query;if(r.error)throw r.error;if(!r.data?.length)throw Error('Не получено подтверждение изменения');olyNotice=message;olyMarked.clear();olyTab='members';await load();}catch(e){olyError=true;olyNotice=String(e.message||e);}finally{olyBusy=false;if(!dead)render();}
 }

 const reportList=[['olympiads','Участие в олимпиадах',true],['electives','Наполняемость допов',true],['classes','Наполняемость классов',true],['students','Список учеников',true],['choice','Контроль выбора допов',true],['load','Индивидуальная нагрузка',true]];
 let reportKey='olympiads',reportGrade='all',reportClass='all',reportSearch='',reportStatus='all',reportGroup='all',reportSort=0,reportDir=1;
 function reportPupils(){return students().filter(p=>(reportGrade==='all'||Number(p.doc?.grade)===Number(reportGrade))&&(reportClass==='all'||(reportClass==='unassigned'?!p.doc:p.doc?.id===reportClass)));}
 function reportData(){
 const ps=reportPupils(),q=reportSearch.trim().toLowerCase(),people=ps.filter(p=>personSearch(p).includes(q)),gm=new Map(olyGroups().map(g=>[g.id,g])),pm=new Map(ps.map(p=>[p.id,p]));
 let heads=[],rows=[],summary=[];
 const allGroups=groups(),rg=orderedGroups(allGroups.filter(g=>g.kind==='regular')),allMap=new Map(allGroups.map(g=>[g.id,g]));
 const enrolled=ps.filter(p=>p.doc),enrolledIds=new Set(enrolled.map(p=>p.id));
 const regular=data.regularSelections.filter(a=>a.year_start===year&&enrolledIds.has(a.student_id)&&allMap.get(a.group_id)?.kind==='regular');
 const assigned=olyAssignments().filter(a=>enrolledIds.has(a.student_id)&&allMap.get(a.group_id)?.kind==='olympiad');
 const accepted=assigned.filter(a=>a.confirmed_at);
 const byPupil=new Map(),byGroup=new Map(),bySession=new Map();
 for(const a of [...regular,...accepted]){if(!byPupil.has(a.student_id))byPupil.set(a.student_id,new Set());byPupil.get(a.student_id).add(a.group_id);if(!byGroup.has(a.group_id))byGroup.set(a.group_id,new Set());byGroup.get(a.group_id).add(a.student_id);}
 for(const t of data.sessions){if(!allMap.has(t.group_id))continue;if(!bySession.has(t.group_id))bySession.set(t.group_id,[]);bySession.get(t.group_id).push(t);}
 const pupilGroups=p=>[...(byPupil.get(p.id)||[])].map(id=>allMap.get(id));
 const eligible=(g,p)=>!!p.doc&&(!g.grade_targets?.length||g.grade_targets.map(Number).includes(Number(p.doc.grade)));
 const groupText=g=>groupName(g)+' / '+g.group_name;
 const matchPupil=p=>personSearch(p).includes(q);
 const overlap=(a,b)=>a.weekday===b.weekday&&a.time_from<b.time_to&&b.time_from<a.time_to;
 const range=t=>t.time_from.slice(0,5)+'–'+t.time_to.slice(0,5);
 if(reportKey==='olympiads'){
 heads=['Ученик','Класс','Олимпиада','Группа','Участие'];
 const aa=olyAssignments().filter(a=>pm.has(a.student_id)&&gm.has(a.group_id)&&(reportGroup==='all'||a.group_id===reportGroup)&&(reportStatus==='all'||(reportStatus==='confirmed'?!!a.confirmed_at:!a.confirmed_at))).filter(a=>{const p=pm.get(a.student_id),g=gm.get(a.group_id);return (personSearch(p)+' '+groupName(g)+' '+g.group_name).toLowerCase().includes(q);});
 rows=aa.map(a=>{const p=pm.get(a.student_id),g=gm.get(a.group_id);return {cells:[personLabel(p),classLabel(p),groupName(g),g.group_name,a.confirmed_at?'Подтверждено':'Ожидает подтверждения']};});
 summary=[['Назначено участий',aa.length],['Подтверждено',aa.filter(a=>a.confirmed_at).length],['Ожидают',aa.filter(a=>!a.confirmed_at).length],['Уникальных учеников',new Set(aa.map(a=>a.student_id)).size]];
 }else if(reportKey==='electives'){
 heads=['Доп','Группа','Параллели','Записано учеников'];
 const gg=rg.filter(g=>(reportGroup==='all'||g.id===reportGroup)&&(reportGrade==='all'||!g.grade_targets?.length||g.grade_targets.map(Number).includes(Number(reportGrade)))&&(reportClass==='all'||enrolled.some(p=>eligible(g,p)))&&groupText(g).toLowerCase().includes(q));
 rows=gg.map(g=>({cells:[groupName(g),g.group_name,g.grade_targets?.length?g.grade_targets.join(', '):'Все 1–4',byGroup.get(g.id)?.size||0]}));
 summary=[['Групп',gg.length],['Записей',rows.reduce((n,r)=>n+r.cells[3],0)],['Уникальных учеников',new Set(gg.flatMap(g=>[...(byGroup.get(g.id)||[])])).size]];
 }else if(reportKey==='choice'){
 heads=['Ученик','Класс','Выбрано допов','Олимпиад подтверждено','Олимпиад ожидают','Можно добавить допов'];
 const pp=enrolled.filter(matchPupil).filter(p=>reportStatus==='all'||(reportStatus==='chosen'?pupilGroups(p).some(g=>g.kind==='regular'):!pupilGroups(p).some(g=>g.kind==='regular')));
 rows=pp.map(p=>{const gg=pupilGroups(p),busy=gg.flatMap(g=>bySession.get(g.id)||[]),available=rg.filter(g=>eligible(g,p)&&!gg.includes(g)&&(bySession.get(g.id)||[]).length&&(bySession.get(g.id)||[]).every(t=>!busy.some(b=>overlap(b,t)))).length;return {cells:[personLabel(p),classLabel(p),gg.filter(g=>g.kind==='regular').length,gg.filter(g=>g.kind==='olympiad').length,assigned.filter(a=>a.student_id===p.id&&!a.confirmed_at).length,available]};});
 summary=[['Учеников',rows.length],['Есть допы',rows.filter(r=>r.cells[2]>0).length],['Без допов',rows.filter(r=>r.cells[2]===0).length],['Можно добавить',rows.filter(r=>r.cells[5]>0).length]];
 }else if(reportKey==='load'){
 heads=['Ученик','Класс','Допов','Олимпиад','Занятий в неделю','Минут в неделю'];
 const mins=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
 rows=enrolled.filter(matchPupil).map(p=>{const gg=pupilGroups(p),ss=gg.flatMap(g=>bySession.get(g.id)||[]);return {cells:[personLabel(p),classLabel(p),gg.filter(g=>g.kind==='regular').length,gg.filter(g=>g.kind==='olympiad').length,ss.length,ss.reduce((n,t)=>n+mins(t.time_to)-mins(t.time_from),0)]};});
 summary=[['Учеников',rows.length],['Занятий в неделю',rows.reduce((n,r)=>n+r.cells[4],0)],['Минут в неделю',rows.reduce((n,r)=>n+r.cells[5],0)]];
 }else if(reportKey==='conflicts'){
 heads=['Ученик','Класс','День','Первое занятие','Время','Второе занятие','Время'];
 const dd=['','ПН','ВТ','СР','ЧТ','ПТ'],affected=new Set();
 for(const p of enrolled.filter(matchPupil)){const ss=pupilGroups(p).flatMap(g=>(bySession.get(g.id)||[]).map(t=>({...t,g})));for(let i=0;i<ss.length;i++)for(let j=i+1;j<ss.length;j++){const a=ss[i],b=ss[j];if(a.g.id!==b.g.id&&overlap(a,b)){affected.add(p.id);rows.push({cells:[personLabel(p),classLabel(p),dd[a.weekday],groupText(a.g),range(a),groupText(b.g),range(b)]});}}}
 summary=[['Проверено учеников',enrolled.filter(matchPupil).length],['Пересечений',rows.length],['Учеников с пересечениями',affected.size]];
 }else if(reportKey==='classes'){
 heads=['Класс','Параллель','Учеников','Активный доступ','Заблокированы','Нет доступа'];
 const docs=sortedClasses().filter(d=>(reportGrade==='all'||Number(d.grade)===Number(reportGrade))&&(reportClass==='all'||d.id===reportClass)&&(d.grade+d.class_letter).toLowerCase().includes(q));
 rows=docs.map(d=>{const pp=ps.filter(p=>p.doc?.id===d.id);return {id:d.id,cells:[d.grade+d.class_letter,Number(d.grade),pp.length,pp.filter(p=>p.has_account&&p.is_active).length,pp.filter(p=>p.has_account&&!p.is_active).length,pp.filter(p=>!p.has_account).length]};});
 summary=[['Классов',rows.length],['Учеников в классах',rows.reduce((a,r)=>a+r.cells[2],0)],['Активный доступ',rows.reduce((a,r)=>a+r.cells[3],0)],['Заблокированы',rows.reduce((a,r)=>a+r.cells[4],0)]];
 }else if(reportKey==='students'){
 heads=['Ученик','Логин','Класс','Параллель','Доступ'];
 const pp=people.filter(p=>reportStatus==='all'||accessLabel(p)===reportStatus);
 rows=pp.map(p=>({cells:[personLabel(p),p.login||'—',classLabel(p),p.doc?Number(p.doc.grade):'—',accessLabel(p)]}));
 summary=[['Учеников',pp.length],['Распределены',pp.filter(p=>p.doc).length],['Не распределены',pp.filter(p=>!p.doc).length],['Активный доступ',pp.filter(p=>p.has_account&&p.is_active).length]];
 }
 rows.sort((a,b)=>{const x=a.cells[reportSort],y=b.cells[reportSort];return reportDir*(typeof x==='number'&&typeof y==='number'?x-y:String(x??'').localeCompare(String(y??''),'ru',{numeric:true}));});
 return {heads,rows,summary};
 }
 function resetReportFilters(){reportGrade=reportClass=reportStatus=reportGroup='all';reportSearch='';reportSort=0;reportDir=1;}
 function renderReports(content){
 const item=reportList.find(x=>x[0]===reportKey);
 content.innerHTML+=note('Отчёты филиала за '+year+'/'+(year+1)+' учебный год. Данные формируются по текущему состоянию системы.')+'<div class="v9-stu-tabs">'+reportList.map(([id,label,ready])=>'<button type="button" data-report="'+id+'" aria-pressed="'+(id===reportKey)+'">'+esc(label)+(ready?'':' · позже')+'</button>').join('')+'</div>';
 if(!item?.[2]){content.innerHTML+='<section class="v9-card"><h2>'+esc(item[1])+'</h2>'+note('Отчёт будет подключён после реализации выбора дополнительных занятий в кабинете ученика. Сейчас необходимые данные отсутствуют.')+'</section>';return;}
 const docs=sortedClasses().filter(d=>reportGrade==='all'||Number(d.grade)===Number(reportGrade));
 if(reportClass!=='all'&&reportClass!=='unassigned'&&!docs.some(d=>d.id===reportClass))reportClass='all';
 const classes=[['all','Все классы'],...docs.map(d=>[d.id,d.grade+d.class_letter]),...(reportKey==='students'&&reportGrade==='all'?[['unassigned','Не распределены']]:[])];
 if(!classes.some(x=>x[0]===reportClass))reportClass='all';
 const statuses=reportKey==='choice'?[['all','Все ученики'],['chosen','Есть выбранные допы'],['empty','Нет выбранных допов']]:reportKey==='olympiads'?[['all','Все статусы участия'],['confirmed','Подтверждено'],['pending','Ожидает подтверждения']]:[['all','Все состояния доступа'],['Активен','Активен'],['Заблокирован','Заблокирован'],['Нет доступа','Нет доступа']];
 content.innerHTML+='<section class="v9-card"><div class="v9-actions" style="justify-content:space-between;align-items:center;margin-top:0"><h2 style="margin:0">'+esc(item[1])+'</h2><button class="v9-button" data-report-cmd="export">Выгрузить Excel</button></div><div class="v9-filters"><input data-v9="reportSearch" placeholder="'+(reportKey==='classes'?'Поиск класса':reportKey==='olympiads'?'Поиск ученика / олимпиады':reportKey==='electives'?'Поиск допа / группы':'Поиск ученика / логина')+'" value="'+esc(reportSearch)+'">'+sel('reportGrade',grades,reportGrade)+sel('reportClass',classes,reportClass)+(['olympiads','students','choice'].includes(reportKey)?sel('reportStatus',statuses,reportStatus):'')+(['olympiads','electives'].includes(reportKey)?sel('reportGroup',[['all',reportKey==='olympiads'?'Все олимпиады':'Все допы'],...(reportKey==='olympiads'?olyGroups():orderedGroups(groups().filter(g=>g.kind==='regular'))).map(g=>[g.id,groupName(g)+' / '+g.group_name])],reportGroup):'')+'<button data-report-cmd="reset">Сбросить фильтры</button></div><div data-v9="reportSummary" class="v9-metrics"></div><p data-v9="reportCount"></p><div data-v9="reportRows"></div>'+note(reportKey==='classes'?'Нажмите на класс, чтобы открыть список его учеников.':reportKey==='olympiads'?'Учитываются назначения и подтверждения учениками в выбранном учебном году.':reportKey==='students'?'Нераспределённые — ученики филиала без класса в выбранном году.':reportKey==='choice'?'Отсутствие допов не означает, что ученик не сохранял выбор: пустой выбор допустим.':reportKey==='electives'?'Учитываются сохранённые обычные допы; олимпиады отражены в отдельном отчёте.':'Учитываются сохранённые допы и подтверждённые олимпиады.')+'</section>';updateReportRows();
 }
 function updateReportRows(){const out=by('reportRows');if(!out)return;const {heads,rows,summary}=reportData();
 by('reportSummary').innerHTML=summary.map(([l,n])=>'<div class="v9-metric"><strong>'+n+'</strong><small>'+esc(l)+'</small></div>').join('');
 by('reportCount').textContent='Строк: '+rows.length;
 out.innerHTML='<div class="v9-scroll"><table><thead><tr>'+heads.map((h,i)=>'<th><button type="button" class="v9-report-sort" data-report-sort="'+i+'">'+esc(h)+(reportSort===i?(reportDir===1?' ↑':' ↓'):'')+'</button></th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr'+(r.id?' data-report-class="'+esc(r.id)+'" style="cursor:pointer"':'')+'>'+r.cells.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+heads.length+'">Нет данных по выбранным условиям</td></tr>')+'</tbody></table></div>';
 }
 function render(){
 closeDetail();if(!dead)updateRegistryState();
 if(dead)return;root.querySelectorAll('[data-section]').forEach(b=>b.setAttribute('aria-current',b.dataset.section===section?'page':'false'));
 const content=by('content');const title=nav.find(x=>x[0]===section)[2];content.innerHTML='<h1>'+esc(title)+'</h1>';
 if(!data){root.querySelectorAll('[data-section]').forEach(b=>b.disabled=true);by('year').disabled=true;content.innerHTML+=loading?'<section class="v9-card" role="status" aria-busy="true"><progress aria-label="Загрузка данных" style="width:100%;max-width:240px;accent-color:#4564d7"></progress><p class="v9-note">Загрузка данных…</p></section>':'<section class="v9-card"><p class="v9-error">'+esc(loadError||'Не удалось загрузить данные.')+'</p>'+note('Нажмите «Обновить», чтобы повторить попытку.')+'</section>';return;}root.querySelectorAll('[data-section]').forEach(b=>b.disabled=false);
 const doc=schedule(),gs=groups(),ns=names(),pupils=students();
 if(section==='home'){
 renderDashboard(content,doc,gs,ns,pupils);

 }else if(section==='students'){
 renderStudents(content);
 }else if(section==='reports'){
 renderReports(content);
 }else if(section==='classes'){
 renderClasses(content);
 }else if(section==='electives'){
 renderElectives(content);
 }else if(section==='schedule'){
 renderSchedule(content,doc);
 }else if(section==='olympiads'){
 renderOlympiads(content);
 }else{
 const shown=section==='olympiads'?gs.filter(g=>g.kind==='olympiad'):gs;
 content.innerHTML+=note(doc?status(doc.status)+' · Выбор до '+doc.selection_deadline:'Нет расписания выбранного года')+(section==='schedule'?'<div class="v9-actions">'+editor('v9-schedule.html','Редактор расписания')+'</div>':note('Назначение олимпиад и подтверждения V9 пока не подключены.'))+'<div class="v9-card">'+table(['Доп','Группа','Тип','Параллели','Время'],shown.map(g=>[ns.get(g.elective_id)||'—',g.group_name,g.kind==='olympiad'?'Олимпиада':'Доп',g.grade_targets?.length?g.grade_targets.join(', '):'Все 1–4',data.sessions.filter(s=>s.group_id===g.id).map(s=>['','ПН','ВТ','СР','ЧТ','ПТ'][s.weekday]+' '+s.time_from.slice(0,5)+'–'+s.time_to.slice(0,5)).join('; ')]))+'</div>';
 }
 }
 async function load(){
 const seq=++request;loading=true;loadError='';by('refresh').disabled=true;if(!data)render();
 try{
 const read=async(t,c)=>{const rows=[];const keys=c.split(',').filter(k=>['id','group_id','student_id','document_id','weekday','slot_id'].includes(k));for(let start=0;;start+=500){let q=client.from(t).select(c);for(const k of keys)q=q.order(k,{ascending:true});const r=await q.range(start,start+499);if(r.error)throw r.error;rows.push(...(r.data||[]));if(!r.data||r.data.length<500)return rows;}};
 const [accounts,docs,enrollments,electives,schedules,groups,sessions,slots,academicYears,olympiadAssignments,regularSelections]=await Promise.all([
 client.functions.invoke('school-accounts',{body:{action:'list'}}),
 read('v9_class_documents','id,branch_id,year_start,grade,class_letter,status'),
 read('v9_class_enrollments','document_id,student_id,branch_id,year_start'),
 read('v9_electives','id,branch_id,name'),
 read('v9_schedule_documents','id,branch_id,year_start,status,selection_deadline'),
 read('v9_schedule_groups','id,document_id,branch_id,elective_id,group_name,kind,grade_targets'),
 read('v9_schedule_sessions','group_id,weekday,slot_id,time_from,time_to'),
 read('time_slots','id,time_from,time_to'),
 read('v9_academic_years','id,branch_id,year_start,status'),
 read('v9_olympiad_assignments','group_id,student_id,branch_id,year_start,assigned_at,confirmed_at'),
 read('v9_regular_selections','group_id,student_id,branch_id,year_start')
 ]);
 if(dead||seq!==request)return;if(accounts.error||accounts.data?.error)throw Error(accounts.data?.error||accounts.error.message);
 const own=rows=>rows.filter(r=>r.branch_id===branch.id);
 const ownGroups=own(groups),ids=new Set(ownGroups.map(g=>g.id));
 const firstLoad=!data;
 data={regularSelections:own(regularSelections),olympiadAssignments:own(olympiadAssignments),academicYears:own(academicYears),students:accounts.data.students||[],docs:own(docs),enrollments:own(enrollments),electives:own(electives),schedules:own(schedules),groups:ownGroups,slots:slots.sort((a,b)=>a.id-b.id),sessions:sessions.filter(s=>ids.has(s.group_id))};
 const years=data.academicYears.map(a=>a.year_start).sort((a,b)=>b-a);if(firstLoad||!years.includes(year))year=activeYear()?.year_start??years[0]??dateYear();
 by('year').disabled=!years.length;by('year').innerHTML=years.map(y=>'<option value="'+y+'">'+y+'/'+(y+1)+'</option>').join('');by('year').value=String(year);render();
 }catch(e){if(!dead&&seq===request){data=null;loading=false;loadError=String(e.message||e);render();}}
 finally{if(!dead&&seq===request){loading=false;by('refresh').disabled=false;}}
 }
 root.addEventListener('submit',e=>{if(e.target.dataset.scheduleForm!=='document')return;e.preventDefault();if(scheduleBusy)return;const doc=schedule(),deadline=e.target.elements.deadline.value;if(!deadline||!yearEditable()||(doc&&scheduleIsLocked(doc)))return;const q=doc?client.from('v9_schedule_documents').update({selection_deadline:deadline}).eq('id',doc.id).eq('branch_id',branch.id):client.from('v9_schedule_documents').insert({branch_id:branch.id,year_start:year,selection_deadline:deadline,status:'active'});scheduleTask(()=>scheduleRow(q),doc?'Срок сохранён.':'Документ создан.');});
 root.addEventListener('click',e=>{const yc=e.target.closest('[data-year-cmd]');if(yc){academicYearAction(yc);return;}if(yearBusy||olyBusy)return;const rp=e.target.closest('[data-report]');if(rp){reportKey=rp.dataset.report;resetReportFilters();render();return;}const rs=e.target.closest('[data-report-sort]');if(rs){const i=Number(rs.dataset.reportSort);reportDir=reportSort===i?-reportDir:1;reportSort=i;updateReportRows();return;}const rc=e.target.closest('[data-report-class]');if(rc){const id=rc.dataset.reportClass;reportKey='students';resetReportFilters();reportClass=id;render();return;}const re=e.target.closest('[data-report-cmd]');if(re){if(re.dataset.reportCmd==='reset'){resetReportFilters();render();}else if(re.dataset.reportCmd==='export'){const d=reportData();downloadReportXlsx(d.heads,d.rows.map(x=>x.cells),reportList.find(x=>x[0]===reportKey)[1]+'_'+year+'-'+(year+1)+'.xlsx');}return;}const oo=e.target.closest('[data-oly-open]');if(oo){olySelected=oo.dataset.olyOpen;olyTab='members';olySearch='';olyClass='all';olyMarked.clear();olyNotice='';render();return;}const oc=e.target.closest('[data-oly-cmd]');if(oc){olyAction(oc);return;}const wr=e.target.closest('[data-week-group]');if(wr){const g=groups().find(x=>x.id===wr.dataset.weekGroup);if(g&&!scheduleBusy)editScheduleGroup(g);return;}const st=e.target.closest('[data-schedule-tab]');if(st){if(!scheduleBusy){scheduleTab=st.dataset.scheduleTab;render();}return;}const sc=e.target.closest('[data-schedule-cmd]');if(sc){scheduleCommand(sc);return;}if(scheduleBusy&&e.target.closest('[data-section]'))return;const edit=e.target.closest('[data-elective-edit]');if(edit){editElective(edit.dataset.electiveEdit);return;}if(e.target.closest('[data-v9=electiveAdd]')){editElective();return;}if(e.target.closest('[data-v9=electiveClear]')){electiveSearch='';by('electiveSearch').value='';updateElectiveRows();by('electiveSearch').focus();return;}const cb=e.target.closest('[data-class-cmd]');if(cb){classAction(cb);return;}if(classBusy&&e.target.closest('[data-section],[data-v9=registryPick],[data-v9=registryDisconnect]'))return;if(e.target.closest('[data-v9="registryPick"]')){registryEditor.open();return;}if(e.target.closest('[data-v9="registryDisconnect"]')){registryEditor.close();return;}const tab=e.target.closest('[data-stu-tab]');if(tab){studentTab=tab.dataset.stuTab;render();return;}const act=e.target.closest('[data-stu-action]');if(act){accountAction(act);return;}if(e.target.closest('[data-v9="stuClear"]')){stuSearch='';by('stuSearch').value='';updateStuList();by('stuSearch').focus();return;}if(e.target.closest('[data-v9="stuReset"]')){stuSearch='';stuGrade=stuClass=stuAccess=stuDist='all';render();return;}if(e.target.closest('[data-v9="dashClear"]')){dashSearch='';const field=by('dashSearch');if(field){field.value='';updateDashSchedule();field.focus();}return;}const metric=e.target.closest('[data-dash-detail]');if(metric){openDetail(metric.dataset.dashDetail);return;}const b=e.target.closest('[data-section]');if(b&&data){section=b.dataset.section;if(section==='classes'){classView='list';classMarked.clear();classDest='';classNotice='';}render();}});
 root.addEventListener('input',e=>{if(e.target.dataset.v9==='reportSearch'){reportSearch=e.target.value;updateReportRows();return;}if(e.target.dataset.v9==='olySearch'){olySearch=e.target.value;updateOlympiadRows();return;}if(e.target.dataset.v9==='electiveSearch'){electiveSearch=e.target.value;updateElectiveRows();return;}if(e.target.dataset.v9==='classSearch'){classSearch=e.target.value;updateClassRows();return;}if(e.target.dataset.v9==='stuSearch'){stuSearch=e.target.value;updateStuList();}if(e.target.dataset.v9==='dashSearch'){dashSearch=e.target.value;updateDashSchedule();}if(e.target.dataset.v9==='search'){search=e.target.value;updateStudentTable();}});
 root.addEventListener('change',e=>{const k=e.target.dataset.v9,v=e.target.value;if(k==='reportGrade'){reportGrade=v;reportClass='all';render();return;}if(k==='reportClass'){reportClass=v;updateReportRows();return;}if(k==='reportStatus'){reportStatus=v;updateReportRows();return;}if(k==='reportGroup'){reportGroup=v;updateReportRows();return;}if(e.target.hasAttribute('data-oly-all')){const g=olyGroups().find(x=>x.id===olySelected);if(g)students().filter(p=>olyEligible(p,g)&&!olyConflict(p,g)&&(olyClass==='all'||p.doc?.id===olyClass)&&personSearch(p).includes(olySearch.trim().toLowerCase())).forEach(p=>e.target.checked?olyMarked.add(p.id):olyMarked.delete(p.id));updateOlympiadRows();return;}if(e.target.dataset.olyCheck){if(e.target.checked)olyMarked.add(e.target.dataset.olyCheck);else olyMarked.delete(e.target.dataset.olyCheck);updateOlympiadRows();return;}if(k==='olyGrade'){olyGrade=v;updateOlympiadRows();return;}if(k==='olyClass'){olyClass=v;updateOlympiadRows();return;}if(e.target.dataset.classCheck){if(e.target.checked)classMarked.add(e.target.dataset.classCheck);else classMarked.delete(e.target.dataset.classCheck);updateClassRows();return;}if(k==='classGrade'){classGrade=v;render();return;}if(k==='classDest'){classDest=v;updateClassRows();return;}if(k==='registryFile'){const file=e.target.files?.[0];e.target.value='';return;}if(k==='stuGrade'){stuGrade=v;updateStuClass();updateStuList();}if(k==='stuClass'){stuClass=v;updateStuList();}if(k==='stuAccess'){stuAccess=v;updateStuList();}if(k==='stuDist'){stuDist=v;updateStuList();}if(k==='dashGrade'){dashGrade=v;updateDashSchedule();}if(k==='year'){selectAcademicYear(Number(v));}if(k==='distribution'){distribution=v;updateStudentTable();}if(k==='access'){access=v;updateStudentTable();}if(k==='grade'){grade=v;updateStudentTable();}});
 by('refresh').addEventListener('click',()=>{if(!classBusy&&!scheduleBusy&&!yearBusy)load();});by('exit').addEventListener('click',()=>{if(!classBusy&&!scheduleBusy&&!yearBusy&&registryEditor.canLeave())logout();});
 workspace={destroy(){dead=true;registryEditor.destroy();registrySequence++;localRegistry=null;closeDetail();root.remove();css.remove();document.body.classList.remove('v9-unified');}};
 await load();
}
