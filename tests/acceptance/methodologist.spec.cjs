const {test,expect}=require('@playwright/test');
const field=(p,id)=>p.locator('[data-v9="'+id+'"]');
const nav=(p,id)=>p.locator('[data-section="'+id+'"]').click();
const rows=(p,id)=>field(p,id).locator('tbody tr');
async function open(p, mutations=false, scenario=null){
 await p.goto('http://127.0.0.1:8765/tests/acceptance/harness.html');
 await p.evaluate(async ([mutations,scenario])=>{
  const {showWorkspace}=await import('/v9-workspace.js');
  const branch={id:'branch-a',name:'Тестовый филиал'}, b={branch_id:branch.id}, y={...b,year_start:2026}, old={...b,year_start:2025};
  const students=[{id:'s1',login:'test-alpha',has_account:true,is_active:true},{id:'s2',login:'test-beta',has_account:true,is_active:false},{id:'s3',login:'test-gamma',has_account:false,is_active:false}];
  const tables={
   v9_academic_years:[{...y,id:'y1',status:'active'},{...old,id:'y0',status:'finished'}],
   v9_class_documents:[{...y,id:'c1',grade:2,class_letter:'А',status:'active'},{...old,id:'c0',grade:1,class_letter:'А',status:'finished'}],
   v9_class_enrollments:[{...y,document_id:'c1',student_id:'s1'},{...y,document_id:'c1',student_id:'s2'},{...old,document_id:'c0',student_id:'s1'}],
   v9_electives:[{...b,id:'e1',name:'Робототехника'},{...b,id:'e2',name:'Математика'},{branch_id:'branch-b',id:'foreign',name:'Чужой доп'}],
   v9_schedule_documents:[{...y,id:'d1',status:'active',selection_deadline:'2026-12-31'},{...old,id:'d0',status:'finished',selection_deadline:'2025-12-31'}],
   v9_schedule_groups:[{...b,id:'g1',document_id:'d1',elective_id:'e1',group_name:'Группа 1',kind:'regular',grade_targets:[2]},{...b,id:'g2',document_id:'d1',elective_id:'e2',group_name:'Олимпиада 1',kind:'olympiad',grade_targets:[2]}],
   v9_schedule_sessions:[{group_id:'g1',weekday:1,slot_id:1,time_from:'14:00:00',time_to:'15:00:00'},{group_id:'g2',weekday:2,slot_id:1,time_from:'14:00:00',time_to:'15:00:00'}],
   time_slots:[{id:1,time_from:'14:00:00',time_to:'15:00:00'}],
   v9_olympiad_assignments:[{...y,group_id:'g2',student_id:'s1',assigned_at:'2026-09-01',confirmed_at:'2026-09-02'}],
   v9_regular_selections:[{...y,group_id:'g1',student_id:'s1'}]
  };
  if(mutations){students.push({id:'s4',login:'test-delta',has_account:true,is_active:true},{id:'s5',login:'test-epsilon',has_account:true,is_active:true});tables.v9_class_enrollments=tables.v9_class_enrollments.filter(e=>e.year_start!==2025);tables.v9_class_enrollments.push({...old,document_id:'c0',student_id:'s5'});}
  if(scenario==='all-grades')tables.v9_schedule_groups[0].grade_targets=[];
  if(scenario==='unused-grade')tables.v9_schedule_groups[0].grade_targets=[2,3];
  if(scenario==='member-race')tables.v9_regular_selections=[];
  if(scenario==='pending')tables.v9_olympiad_assignments[0].confirmed_at=null;
  if(['empty','stale'].includes(scenario))tables.v9_regular_selections=[];
  if(scenario==='race')tables.v9_olympiad_assignments=[];
  if(scenario==='adjacent')Object.assign(tables.v9_schedule_sessions[1],{time_from:'15:00:00',time_to:'16:00:00'});
  if(scenario==='ordinary'){
   tables.v9_schedule_groups[1].kind='regular';
   tables.v9_olympiad_assignments=[];
   tables.v9_regular_selections.push({...y,group_id:'g2',student_id:'s1'});
  }
  window.writes=[];window.failRead=false;
  const client={rpc:async(name,args)=>{window.writes.push({name,args});
   if(name==='v9_delete_schedule_group'){
    if(scenario==='stale')return {error:{code:'23503'}};
    tables.v9_schedule_groups=tables.v9_schedule_groups.filter(g=>g.id!==args.p_group_id);
    return {data:null};
   }if(name==='v9_promote_classes'){const result=args.p_classes.map(({source_id,letter})=>{const src=tables.v9_class_documents.find(x=>x.id===source_id),id='promoted-'+source_id;const members=tables.v9_class_enrollments.filter(x=>x.document_id===source_id);tables.v9_class_documents.push({...y,id,grade:src.grade+1,class_letter:letter,status:'active'});tables.v9_class_enrollments.push(...members.map(x=>({...y,document_id:id,student_id:x.student_id})));return {id,students:members.length}});return {data:result}}if(name==='v9_save_schedule_group'){
    if(scenario==='member-race')return {error:{code:'P9003',details:'["s1"]'}};
    if(scenario==='race')return {error:{code:'P9002',details:JSON.stringify([{...tables.v9_schedule_sessions[1],student_id:'s1'}])}};
    tables.v9_schedule_groups=tables.v9_schedule_groups.filter(g=>g.id!==args.p_group_id);
    tables.v9_schedule_sessions=tables.v9_schedule_sessions.filter(s=>s.group_id!==args.p_group_id);
    const id=args.p_group_id||'g-new';tables.v9_schedule_groups.push({...b,id,document_id:args.p_document_id,elective_id:args.p_elective_id,group_name:args.p_name,kind:args.p_kind,grade_targets:args.p_grade_targets});tables.v9_schedule_sessions.push(...args.p_slots.map(s=>({...s,group_id:id,time_from:'14:00:00',time_to:'15:00:00'})));return {data:id}}throw Error('Unexpected RPC '+name)},functions:{invoke:async(name,{body})=>{
   if(name!=='school-accounts'||body.action!=='list')throw Error('Unexpected function');
   return {data:{students:structuredClone(students)}};
  }},from(name){
   if(!(name in tables))throw Error('Unexpected table '+name);
   let op='read',payload,filters=[];
   const q={select(){return q},order(){return q},eq(k,v){filters.push([k,v]);return q},
    insert(v){op='insert';payload=v;return q},update(v){op='update';payload=v;return q},
    async range(start,end){return window.failRead?{error:{message:'Тестовая ошибка загрузки'}}:{data:structuredClone(tables[name].slice(start,end+1))}},
    then(resolve,reject){return Promise.resolve().then(()=>{if(op!=='insert'||!Array.isArray(payload))throw Error('Unexpected batch');window.writes.push({name,op,payload,filters});tables[name].push(...structuredClone(payload));return {data:structuredClone(payload)}}).then(resolve,reject)},
    async single(){window.writes.push({name,op,payload,filters});if(op==='insert'){const row={id:'new-row',...(name==='v9_academic_years'?{status:'active'}:{}),...payload};tables[name].push(row);return {data:structuredClone(row)}}if(op==='update'){const row=tables[name].find(r=>filters.every(([k,v])=>r[k]===v));if(!row)return {error:{message:'Missing row'}};if(name==='v9_academic_years'){
      if(scenario==='year-error')return {error:{message:'Ошибка завершения года'}};
      for(const key of ['v9_class_documents','v9_schedule_documents']){
       for(const doc of tables[key])if(doc.year_start===row.year_start&&doc.branch_id===row.branch_id)doc.status='finished';
      }
     }
     Object.assign(row,payload);return {data:structuredClone(row)}}throw Error('Unexpected single');}
   };return q;
  }};
  await showWorkspace({client,branch,logout:()=>{window.loggedOut=true}});
 },[mutations,scenario]);
 await expect(p.locator('[data-section=home]')).toBeEnabled();
}
test('navigation, active year and read-only historical year',async({page:p})=>{
 await open(p);
 await expect(field(p,'year')).toHaveValue('2026');
 await expect(p.locator('[data-year-cmd=create]')).toBeDisabled();
 await p.locator('[data-year-cmd=select][data-year="2025"]').click();
 await expect(field(p,'year')).toHaveValue('2025');
 await nav(p,'classes');
 await expect(p.locator('[data-class-cmd=new]')).toBeDisabled();
 await nav(p,'schedule');
 await p.locator('[data-schedule-tab=edit]').click();
 await expect(p.locator('input[name=deadline]')).toBeDisabled();
 await expect(p.locator('[data-schedule-cmd=add]')).toHaveCount(0);
 await field(p,'year').selectOption('2026');
 await expect(p.locator('[data-schedule-cmd=add]')).toBeVisible();
});
test('student filters and class membership',async({page:p})=>{
 await open(p);await nav(p,'students');
 await expect(rows(p,'stuList')).toHaveCount(3);
 await field(p,'stuAccess').selectOption('Заблокирован');
 await expect(rows(p,'stuList')).toHaveCount(1);
 await expect(rows(p,'stuList')).toContainText('test-beta');
 await field(p,'stuReset').click();
 await field(p,'stuDist').selectOption('unassigned');
 await expect(rows(p,'stuList')).toContainText('test-gamma');
 await nav(p,'classes');
 await p.locator('[data-class-cmd=detail]').click();
 await expect(field(p,'classBody')).toContainText('Учеников: 2');
 await expect(field(p,'classBody')).not.toContainText('test-gamma');
});
test('elective duplicate validation and creation',async({page:p})=>{
 await open(p);await nav(p,'electives');
 await expect(field(p,'electiveRows')).not.toContainText('Чужой доп');
 await field(p,'electiveAdd').click();
 await p.locator('dialog input[name=name]').fill('робототехника');
 await p.locator('dialog button[type=submit]').click();
 await expect(p.locator('dialog [role=alert]')).toContainText('уже существует');
 expect(await p.evaluate(()=>window.writes.length)).toBe(0);
 await p.locator('dialog input[name=name]').fill('Рисование');
 await p.locator('dialog button[type=submit]').click();
 await expect(field(p,'electiveRows')).toContainText('Рисование');
 expect(await p.evaluate(()=>window.writes[0])).toMatchObject({name:'v9_electives',op:'insert',payload:{branch_id:'branch-a',name:'Рисование'}});
});
test('deadline update and schedule search',async({page:p})=>{
 await open(p);await nav(p,'schedule');
 await field(p,'dashSearch').fill('Робототехника');
 await expect(p.locator('[data-week-group]')).toHaveCount(1);
 await expect(p.locator('[data-week-group]')).toContainText('14:00–15:00');
 await p.locator('[data-schedule-tab=edit]').click();
 await p.locator('input[name=deadline]').fill('2027-01-15');
 await p.getByRole('button',{name:'Сохранить срок'}).click();
 await expect(p.getByRole('status').filter({hasText:'Срок сохранён.'})).toBeVisible();
 expect(await p.evaluate(()=>window.writes[0])).toMatchObject({name:'v9_schedule_documents',op:'update',payload:{selection_deadline:'2027-01-15'},filters:[['id','d1'],['branch_id','branch-a']]});
});
test('olympiad participants and existing report figures',async({page:p})=>{
 await open(p);await nav(p,'olympiads');
 await p.locator('[data-oly-open=g2]').click();
 await expect(field(p,'olyRows')).toContainText('test-alpha');
 await expect(field(p,'olyRows')).toContainText('Подтверждено');
 await nav(p,'reports');
 await p.locator('[data-report=electives]').click();
 await expect(rows(p,'reportRows').first().locator('td').last()).toHaveText('1');
 await p.locator('[data-report=classes]').click();
 await expect(rows(p,'reportRows').first().locator('td')).toHaveText(['2А','2','2','1','1','0']);
 await p.locator('[data-report=load]').click();
 await field(p,'reportSearch').fill('test-alpha');
 await expect(rows(p,'reportRows').first().locator('td')).toHaveText(['test-alpha','2А','1','1','2','120']);
});
test('load failure and recovery',async({page:p})=>{
 await open(p);
 await p.evaluate(()=>window.failRead=true);
 await field(p,'refresh').click();
 await expect(field(p,'content')).toContainText('Тестовая ошибка загрузки');
 await expect(p.locator('[data-section=students]')).toBeDisabled();
 await p.evaluate(()=>window.failRead=false);
 await field(p,'refresh').click();
 await expect(p.locator('[data-section=students]')).toBeEnabled();
});
test('registry parser rejects duplicate IDs and another branch',async({page:p})=>{
 await p.goto('http://127.0.0.1:8765/tests/acceptance/harness.html');
 const result=await p.evaluate(async()=>{
  const {parseRegistry}=await import('/v9-registry-editor.js');
  const branch={id:'11111111-1111-4111-8111-111111111111',name:'Тест'};
  const row={id:'22222222-2222-4222-8222-222222222222',surname:'Тестов',name:'Ученик',admission_year:2026};
  const doc={format:'VDOP',version:3,kind:'branch_registry',registry_id:'33333333-3333-4333-8333-333333333333',branch_id:branch.id,students:[row]};
  const parse=d=>parseRegistry('VDOP/3\n'+JSON.stringify(d),branch);
  const error=d=>{try{parse(d);return ''}catch(e){return e.message}};
  return {valid:parse(doc).students.length,duplicate:error({...doc,students:[row,row]}),foreign:error({...doc,branch_id:'other'})};
 });
 expect(result.valid).toBe(1);expect(result.duplicate).toContain('Некорректная строка 2');expect(result.foreign).toContain('другого филиала');
});

test('mass promotion rejects conflict then transfers prior class',async({page:p})=>{
 await open(p,true);await field(p,'year').selectOption('2025');await nav(p,'classes');
 await p.locator('[data-class-cmd=promote]').click();
 await p.locator('dialog input[name=source]').check();
 await p.locator('dialog button[type=submit]').click();
 await expect(p.locator('dialog [role=alert]')).toContainText('Конфликт');
 expect(await p.evaluate(()=>window.writes.length)).toBe(0);
 await p.locator('dialog input[name=letter]').fill('Б');
 p.once('dialog',d=>d.accept());
 await p.locator('dialog button[type=submit]').click();
 await expect(field(p,'year')).toHaveValue('2026');
 await expect(field(p,'classBody')).toContainText('2Б');
 expect(await p.evaluate(()=>window.writes[0])).toEqual({name:'v9_promote_classes',args:{p_target_year:2026,p_classes:[{source_id:'c0',letter:'Б'}]}});
});
test('enrollment only offers active unassigned pupils',async({page:p})=>{
 await open(p,true);await nav(p,'classes');
 await p.locator('[data-class-cmd=bulk]').click();
 await expect(p.locator('[data-class-check=s1]')).toHaveCount(0);
 await expect(p.locator('[data-class-check=s3]')).toHaveCount(0);
 await p.locator('[data-class-check=s4]').check();
 await expect(p.locator('[data-class-cmd=assign]')).toBeDisabled();
 await field(p,'classDest').selectOption('c1');
 p.once('dialog',d=>d.accept());
 await p.locator('[data-class-cmd=assign]').click();
 await expect(field(p,'classNotice')).toContainText('Зачислено 1');
 expect(await p.evaluate(()=>window.writes[0])).toMatchObject({name:'v9_class_enrollments',payload:[{document_id:'c1',student_id:'s4',branch_id:'branch-a',year_start:2026}]});
 await expect(p.locator('[data-class-check=s4]')).toHaveCount(0);
});
test('group save requires name elective and slot',async({page:p})=>{
 await open(p,true);await nav(p,'schedule');await p.locator('[data-schedule-tab=edit]').click();
 await p.locator('[data-schedule-cmd=add]').click();
 const d=p.locator('dialog[data-schedule-editor]'),save=d.locator('[type=submit]');
 await expect(save).toBeDisabled();
 await d.locator('[name=groupName]').fill('Группа 2');
 await d.locator('[name=elective]').selectOption('e1');
 await expect(save).toBeDisabled();
 await d.locator('[name=grade][value="2"]').check();
 await d.locator('[name=slot][value="3:1"]').check();
 await expect(save).toBeEnabled();await save.click();
 await expect(field(p,'content')).toContainText('Группа 2');
 expect(await p.evaluate(()=>window.writes[0])).toEqual({name:'v9_save_schedule_group',args:{p_document_id:'d1',p_elective_id:'e1',p_name:'Группа 2',p_kind:'regular',p_grade_targets:[2],p_slots:[{weekday:3,slot_id:1}],p_group_id:null}});
});
test('olympiad assignment excludes already assigned and blocked pupils',async({page:p})=>{
 await open(p,true);await nav(p,'classes');await p.locator('[data-class-cmd=bulk]').click();
 await p.locator('[data-class-check=s4]').check();await field(p,'classDest').selectOption('c1');
 p.once('dialog',d=>d.accept());await p.locator('[data-class-cmd=assign]').click();
 await expect(field(p,'classNotice')).toContainText('Зачислено 1');
 await nav(p,'olympiads');await p.locator('[data-oly-open=g2]').click();await p.locator('[data-oly-cmd=add]').click();
 await expect(p.locator('[data-oly-check=s1],[data-oly-check=s2],[data-oly-check=s3]')).toHaveCount(0);
 await p.locator('[data-oly-check=s4]').check();
 p.once('dialog',d=>d.accept());await p.locator('[data-oly-cmd=assign]').click();
 await expect(field(p,'olyRows')).toContainText('test-delta');
 await expect(field(p,'olyRows')).toContainText('Ожидает подтверждения');
 expect(await p.evaluate(()=>window.writes[1])).toMatchObject({name:'v9_olympiad_assignments',payload:[{student_id:'s4',group_id:'g2',branch_id:'branch-a',year_start:2026}]});
});
test('Excel report download and credential workbook roundtrip',async({page:p})=>{
 await open(p);await nav(p,'reports');await p.locator('[data-report=electives]').click();
 const download=p.waitForEvent('download');await p.locator('[data-report-cmd=export]').click();
 const report=await download;expect(report.suggestedFilename()).toMatch(/\.xlsx$/);
 const fs=require('node:fs');const bytes=fs.readFileSync(await report.path());
 const result=await p.evaluate(async bytes=>{
  const {readStudentsXlsx}=await import('/xlsx-import.js');
  const {downloadCreatedStudentsXlsx}=await import('/xlsx-export.js');
  const report=await readStudentsXlsx(new File([new Uint8Array(bytes)],'report.xlsx'));
  const original=URL.createObjectURL;let blob;URL.createObjectURL=b=>{blob=b;return original.call(URL,b)};
  try{downloadCreatedStudentsXlsx([{className:'2А',surname:'Тестов',name:'Ученик',login:'0001',password:'synthetic-only'}],'test.xlsx');}
  finally{URL.createObjectURL=original;}
  const credentials=await readStudentsXlsx(new File([blob],'test.xlsx'));
  let invalid=false;try{await readStudentsXlsx(new File(['invalid'],'test.xlsx'))}catch{invalid=true}
  return {report,credentials,invalid};
 },Array.from(bytes));
 expect(result.report[1].cells).toEqual(['Робототехника','Группа 1','2','1']);
 expect(result.credentials[1].cells).toEqual(['1','2А','Тестов','Ученик','Тестов Ученик','0001','synthetic-only']);
 expect(result.invalid).toBe(true);
});

for(const [scenario,id] of [['regular','g1'],['confirmed','g2'],['pending','g2'],['empty','g1'],['stale','g1']]){
 test('schedule group deletion: '+scenario,async({page:p})=>{
  await open(p,false,scenario);
  await nav(p,'schedule');
  await p.locator('[data-schedule-tab=edit]').click();
  const button=p.locator('[data-schedule-cmd=delete][data-id="'+id+'"]');
  let dialogs=0;
  p.on('dialog',async d=>{dialogs++;await d.accept();});
  await button.click();
  const submitted=['empty','stale'].includes(scenario);
  if(scenario==='empty')await expect(button).toHaveCount(0);
  else{
   await expect(p.getByText(scenario==='stale'?/Есть связанные записи/:/зарегистрировано учеников — 1/)).toBeVisible();
   await expect(button).toBeVisible();
  }
  expect(dialogs).toBe(submitted?1:0);
  expect(await p.evaluate(()=>window.writes)).toEqual(submitted?[{name:'v9_delete_schedule_group',args:{p_group_id:id}}]:[]);
 });
}

for(const scenario of ['ordinary','confirmed','race','pending','adjacent','empty','rename']){
 test('schedule intersections: '+scenario,async({page:p})=>{
  await open(p,false,scenario);
  await nav(p,'schedule');
  await p.locator('[data-schedule-tab=edit]').click();
  await p.locator('[data-schedule-cmd=edit][data-id=g1]').click();
  const d=p.locator('dialog[data-schedule-editor]');
  const name=d.locator('[name=groupName]');
  await name.fill('Новое название');
  const slot=d.locator('[name=slot][value="2:1"]');
  if(scenario!=='rename')await slot.check();
  await d.locator('[type=submit]').click();
  if(['ordinary','confirmed','race'].includes(scenario)){
   const warning=p.locator('[data-schedule-conflicts]');
   for(const value of ['test-alpha','2А','Математика','ВТ 14:00–15:00'])await expect(warning).toContainText(value);
   await warning.getByRole('button',{name:'Закрыть'}).click();
   await expect(name).toHaveValue('Новое название');
   await expect(slot).toBeChecked();
   await expect(d.locator('[type=submit]')).toBeEnabled();
   expect(await p.evaluate(()=>window.writes.length)).toBe(scenario==='race'?1:0);
  }else{
   await expect(d).toHaveCount(0);
   expect(await p.evaluate(()=>window.writes[0].name)).toBe('v9_save_schedule_group');
  }
 });
}

for(const [scenario,id,change,blocked] of [
 ['regular','g1','grade',true],['pending','g2','grade',true],
 ['regular','g1','kind',true],['pending','g2','kind',true],
 ['regular','g1','elective',true],['confirmed','g2','elective',true],
 ['all-grades','g1','grade',true],['member-race','g1','kind',true],
 ['unused-grade','g1','remove',false],['regular','g1','add',false],
 ['regular','g1','all',false],['empty','g1','combined',false]
]){
 test('group members '+scenario+' '+change,async({page:p})=>{
  await open(p,false,scenario);
  await nav(p,'schedule');
  await p.locator('[data-schedule-tab=edit]').click();
  await p.locator('[data-schedule-cmd=edit][data-id='+id+']').click();
  const d=p.locator('dialog[data-schedule-editor]');
  const grade=n=>d.locator('[name=grade][value="'+n+'"]');
  const name=d.locator('[name=groupName]');
  await name.fill('Проверка группы');
  if(['kind','combined'].includes(change))await d.locator('[name=kind]').selectOption(id==='g1'?'olympiad':'regular');
  if(['elective','combined'].includes(change))await d.locator('[name=elective]').selectOption(id==='g1'?'e2':'e1');
  if(['grade','combined','all'].includes(change))await grade(2).uncheck();
  if(['grade','combined','add'].includes(change))await grade(3).check();
  if(change==='remove')await grade(3).uncheck();
  await d.locator('[type=submit]').click();
  if(blocked){
   const warning=p.locator('[data-blocked-members]');
   await expect(warning).toContainText('test-alpha');
   await expect(warning).toContainText('2А');
   await warning.getByRole('button',{name:'Закрыть'}).click();
   await expect(name).toHaveValue('Проверка группы');
   await expect(d.locator('[type=submit]')).toBeEnabled();
   expect(await p.evaluate(()=>window.writes.length)).toBe(scenario==='member-race'?1:0);
  }else{
   await expect(d).toHaveCount(0);
   expect(await p.evaluate(()=>window.writes[0].name)).toBe('v9_save_schedule_group');
  }
 });
}

for(const scenario of ['cancel','year-error','finish']){
 test('irreversible year closure '+scenario,async({page:p})=>{
  await open(p,false,scenario);
  const finish=p.locator('[data-year-cmd=finish]');
  const create=p.locator('[data-year-cmd=create]');
  let prompt='';
  p.once('dialog',async d=>{
   prompt=d.message();
   if(scenario==='cancel')await d.dismiss();else await d.accept();
  });
  await finish.click();
  expect(prompt).toContain('2026/2027');
  expect(prompt).toContain('Повторно открыть этот учебный год нельзя');
  if(scenario!=='finish'){
   if(scenario==='year-error')await expect(p.getByText('Ошибка завершения года',{exact:true})).toBeVisible();
   await expect(finish).toBeEnabled();
   await expect(create).toBeDisabled();
   expect(await p.evaluate(()=>window.writes.length)).toBe(scenario==='cancel'?0:1);
   return;
  }
  await expect(create).toBeEnabled();
  await expect(finish).toHaveCount(0);
  expect(await p.evaluate(()=>window.writes)).toEqual([{name:'v9_academic_years',op:'update',payload:{status:'finished'},filters:[['id','y1'],['branch_id','branch-a'],['status','active']]}]);
  await create.click();
  const start=p.locator('dialog input[name=start]');
  await start.fill('2026');
  await p.locator('dialog [type=submit]').click();
  await expect(p.locator('dialog [role=alert]')).toContainText('Укажите новый учебный год');
  await start.fill('2027');
  await p.locator('dialog [type=submit]').click();
  await expect(field(p,'year')).toHaveValue('2027');
  await expect(create).toBeDisabled();
  await field(p,'year').selectOption('2026');
  await nav(p,'classes');
  await expect(p.locator('[data-class-cmd=new]')).toBeDisabled();
  await nav(p,'schedule');
  await p.locator('[data-schedule-tab=edit]').click();
  await expect(p.locator('input[name=deadline]')).toBeDisabled();
  await nav(p,'olympiads');
  await p.locator('[data-oly-open=g2]').click();
  await expect(p.locator('[data-oly-cmd=add]:enabled')).toHaveCount(0);
  await nav(p,'reports');
  await p.locator('[data-report=electives]').click();
  await expect(rows(p,'reportRows').first().locator('td')).toHaveText(['Робототехника','Группа 1','2','1']);
 });
}
