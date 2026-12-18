const {test,expect}=require('@playwright/test');
const field=(p,id)=>p.locator('[data-v9="'+id+'"]');
const nav=(p,id)=>p.locator('[data-section="'+id+'"]').click();
const rows=(p,id)=>field(p,id).locator('tbody tr');
async function open(p){
 await p.goto('http://127.0.0.1:8765/tests/acceptance/harness.html');
 await p.evaluate(async()=>{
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
  window.writes=[];window.failRead=false;
  const client={functions:{invoke:async(name,{body})=>{
   if(name!=='school-accounts'||body.action!=='list')throw Error('Unexpected function');
   return {data:{students:structuredClone(students)}};
  }},from(name){
   if(!(name in tables))throw Error('Unexpected table '+name);
   let op='read',payload,filters=[];
   const q={select(){return q},order(){return q},eq(k,v){filters.push([k,v]);return q},
    insert(v){op='insert';payload=v;return q},update(v){op='update';payload=v;return q},
    async range(start,end){return window.failRead?{error:{message:'Тестовая ошибка загрузки'}}:{data:structuredClone(tables[name].slice(start,end+1))}},
    async single(){window.writes.push({name,op,payload,filters});if(op==='insert'){const row={id:'new-row',...payload};tables[name].push(row);return {data:structuredClone(row)}}if(op==='update'){const row=tables[name].find(r=>filters.every(([k,v])=>r[k]===v));if(!row)return {error:{message:'Missing row'}};Object.assign(row,payload);return {data:structuredClone(row)}}throw Error('Unexpected single');}
   };return q;
  }};
  await showWorkspace({client,branch,logout:()=>{window.loggedOut=true}});
 });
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
