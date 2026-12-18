const {test,expect}=require('@playwright/test');
const cmd=(p,k)=>p.locator('[data-cmd="'+k+'"]');
const nav=(p,k)=>p.locator('[data-nav="'+k+'"]').click();
async function open(p,options={}){
 await p.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://127.0.0.1:8765')return route.abort();
  if(url.pathname!=='/infrastructure.js')return route.continue();
  return route.fulfill({contentType:'application/javascript',body:'export function createInfrastructure(){return window.testClient;}'});
 });
 await p.addInitScript(options=>{
  const organization={id:'org-a',name:'Тестовая школа',is_active:!options.disabled};
  const license=options.missing?null:{id:'lic-a',starts_on:'2020-01-01',ends_on:options.expired?'2020-12-31':'2099-12-31',is_suspended:!!options.suspended};
  const branches=[{id:'b1',name:'Первый филиал',v9_code:'001',is_active:true},{id:'b2',name:'Второй филиал',v9_code:'002',is_active:false}];
  const methodologists=[{user_id:'u1',email:'test@example.invalid',branch_id:'b1',is_active:true}];
  const details=[], mail=[{branch_id:'b1',enabled:true,has_password:true,sender_email:'mail@example.invalid',sender_name:'Тест',smtp_host:'smtp.yandex.ru',smtp_login:'mail@example.invalid'}];
  const logs=[{id:'l1',occurred_at:'2026-12-18T08:00:00Z',login:'test@example.invalid',actor_role:'methodologist',organization_id:'org-a',branch_id:'b1',success:true},{id:'l2',occurred_at:'2026-12-18T07:00:00Z',login:'denied@example.invalid',actor_role:'methodologist',organization_id:'org-a',branch_id:'b1',success:false}];
  window.calls=[];window.failOverview=!!options.failOverview;
  const clone=x=>structuredClone(x);
  window.testClient={
   auth:{getUser:async()=>({data:{user:options.noUser?null:{id:'admin-a'}}}),signOut:async()=>({data:null})},
   functions:{invoke:async(name,{body})=>{
    if(name!=='school-accounts')throw Error('Unexpected function');
    window.calls.push(clone(body));
    switch(body.action){
     case 'organization_overview':return window.failOverview?{data:{error:'Тестовая ошибка загрузки'}}:{data:clone({organization,license,branches,methodologists,counts:branches.map(b=>({id:b.id,students:b.id==='b1'?3:0,methodologists:methodologists.filter(u=>u.branch_id===b.id).length}))})};
     case 'create_branch':branches.push({id:'b3',name:body.name,v9_code:'003',is_active:true});return {data:{id:'b3'}};
     case 'update_branch':{const b=branches.find(x=>x.id===body.id);if(body.name)b.name=body.name;if('enabled'in body)b.is_active=body.enabled;return {data:{}}}
     case 'create_methodologist':methodologists.push({user_id:'u2',email:body.email,branch_id:body.branch_id,is_active:true});return {data:{email:body.email,password:'synthetic-only'}};
     case 'set_active':methodologists.find(x=>x.user_id===body.id).is_active=body.enabled;return {data:{}};
     case 'reset_password':return {data:{password:'synthetic-reset'}};
     case 'test_branch_mail':return {data:{ok:true,message:'Тестовое письмо отправлено'}};
     default:throw Error('Unexpected action '+body.action);
    }
   }},
   rpc:async(name,args)=>{window.calls.push({name,args:clone(args)});if(name!=='v9_save_branch_mail')throw Error('Unexpected RPC');Object.assign(mail[0],{sender_name:args.p_name,sender_email:args.p_email,smtp_host:args.p_host,smtp_login:args.p_login,enabled:args.p_enabled});return {data:null}},
   from(name){
    const tables={profiles:[{role:options.role||'organization_admin',is_active:!options.blocked,organization_id:'org-a',user_id:'admin-a'}],organizations:[organization],organization_licenses:license?[{...license,organization_id:'org-a'}]:[],organization_details:[{organization_id:'org-a',legal_name:'Тестовое юридическое лицо'}],organization_contacts:[],branch_details:details,branch_mail_settings:mail,login_journal:logs,action_journal:[{id:'a1',occurred_at:'2026-12-18T08:00:00Z',actor_role:'organization_admin',organization_id:'org-a',branch_id:'b1',operation:'create_branch',object_type:'branch',object_id:'b1',changed_fields:['name']}]};
    if(!(name in tables))throw Error('Unexpected table '+name);
    let filters=[],upsert=null;
    const result=()=>clone(tables[name].filter(r=>filters.every(([k,v])=>r[k]===v)));
    const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},upsert(v){upsert=v;return q},
      async maybeSingle(){return {data:result()[0]||null}},
      async single(){if(upsert){window.calls.push({name,upsert:clone(upsert)});details.push(upsert);return {data:clone(upsert)}}return {data:result()[0]}},
      async range(a,b){window.calls.push({name,filters:clone(filters)});return {data:result().slice(a,b+1)}},
      then(resolve,reject){return Promise.resolve({data:result()}).then(resolve,reject)}
    };return q;
   }
  };
 },options);
 await p.goto('http://127.0.0.1:8765/organization-admin.html');
}
async function ready(p){await expect(p.locator('[data-nav=branches]')).toBeEnabled();}
test('organization dashboard and read-only legal details',async({page:p})=>{
 await open(p);await ready(p);
 await expect(p.locator('#content .v9-metric strong')).toHaveText(['2','1','3']);
 await nav(p,'organization');await expect(p.locator('#content')).toContainText('Тестовое юридическое лицо');
 await expect(p.locator('#content [data-cmd]')).toHaveCount(0);
});
test('create branch and persist its details',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'branches');await cmd(p,'new-branch').click();
 await p.locator('#editor [name=name]').fill('Новый филиал');
 await p.locator('#editor [name=address]').fill('Тестовый адрес');
 await p.locator('#editor [type=submit]').click();
 await expect(p.locator('#content h1')).toHaveText('Новый филиал');
 await expect(p.locator('#content')).toContainText('Тестовый адрес');
 expect(await p.evaluate(()=>window.calls)).toEqual(expect.arrayContaining([{action:'create_branch',name:'Новый филиал'},expect.objectContaining({name:'branch_details',upsert:expect.objectContaining({branch_id:'b3',address:'Тестовый адрес'})})]));
});
test('branch disable confirms and hides staff creation',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'branches');await cmd(p,'open-branch').first().click();
 p.once('dialog',d=>d.dismiss());await cmd(p,'branch-toggle').click();
 await expect(cmd(p,'new-staff')).toBeVisible();
 p.once('dialog',d=>d.accept());await cmd(p,'branch-toggle').click();
 await expect(cmd(p,'branch-toggle')).toHaveText('Включить');
 await expect(cmd(p,'new-staff')).toHaveCount(0);
 expect(await p.evaluate(()=>window.calls.filter(c=>c.action==='update_branch'))).toEqual([{action:'update_branch',id:'b1',enabled:false}]);
});
test('methodologist creation excludes disabled branches and shows issued credentials',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'staff');await cmd(p,'new-staff').click();
 await expect(p.locator('#editor [name=branch_id] option')).toHaveCount(1);
 await p.locator('#editor [name=email]').fill('new@example.invalid');
 await p.locator('#editor [type=submit]').click();
 await expect(p.locator('#editor')).toContainText('Учётные данные');
 await expect(p.locator('#editor')).toContainText('new@example.invalid');
 await p.locator('#editor [data-close]').click();
 await expect(p.locator('#content')).toContainText('new@example.invalid');
 expect(await p.evaluate(()=>window.calls)).toContainEqual({action:'create_methodologist',email:'new@example.invalid',branch_id:'b1'});
});
test('methodologist block and reset use correct account',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'staff');
 p.once('dialog',d=>d.accept());await cmd(p,'staff-toggle').click();
 await expect(cmd(p,'staff-toggle')).toHaveText('Разблокировать');
 p.once('dialog',d=>d.accept());await cmd(p,'reset').click();
 await expect(p.locator('#editor')).toContainText('Учётные данные');
 expect(await p.evaluate(()=>window.calls)).toEqual(expect.arrayContaining([{action:'set_active',type:'methodologist',id:'u1',enabled:false},{action:'reset_password',type:'methodologist',id:'u1'}]));
});
test('SMTP settings preserve blank password and test message uses branch',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'branches');await cmd(p,'open-branch').first().click();await cmd(p,'edit-mail').click();
 await expect(p.locator('#editor [name=password]')).toHaveValue('');
 await p.locator('#editor [name=name]').fill('Новый отправитель');
 await p.locator('#editor [type=submit]').click();
 await expect(p.locator('#content')).toContainText('Новый отправитель');
 p.once('dialog',d=>d.accept());await cmd(p,'test-mail').click();
 await expect(p.locator('#status')).toHaveText('Тестовое письмо отправлено');
 expect(await p.evaluate(()=>window.calls)).toEqual(expect.arrayContaining([{name:'v9_save_branch_mail',args:{p_branch:'b1',p_name:'Новый отправитель',p_email:'mail@example.invalid',p_host:'smtp.yandex.ru',p_login:'mail@example.invalid',p_password:'',p_enabled:true}},{action:'test_branch_mail',id:'b1'}]));
});
for(const [key,status] of [['expired','Истекла'],['suspended','Приостановлена'],['missing','Не выдана']]){
 test('limited license: '+key,async({page:p})=>{
  await open(p,{[key]:true});await expect(p.locator('#content h1')).toHaveText('Лицензия');
  await expect(p.locator('#content')).toContainText(status);
  await expect(p.locator('#navigation button')).toHaveCount(1);
  expect(await p.evaluate(()=>window.calls)).toEqual([]);
 });
}
test('wrong role cannot open organization cabinet',async({page:p})=>{
 await open(p,{role:'methodologist'});await expect(p.locator('#status')).toHaveText('Доступ закрыт');
 await expect(p.locator('#navigation button')).toHaveCount(0);
 expect(await p.evaluate(()=>window.calls)).toEqual([]);
});
test('login and audit journals filter by result and operation',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'logins');
 await expect(p.locator('[data-journal-results] tbody tr')).toHaveCount(2);
 await p.locator('[name=success]').selectOption('false');await p.locator('[data-journal-filter] [type=submit]').click();
 await expect(p.locator('[data-journal-results] tbody tr')).toHaveCount(1);
 await expect(p.locator('[data-journal-results]')).toContainText('denied@example.invalid');
 await nav(p,'audit');await expect(p.locator('[data-journal-results]')).toContainText('Создание филиала');
 await p.locator('[name=operation]').selectOption('DELETE');await p.locator('[data-journal-filter] [type=submit]').click();
 await expect(p.locator('[data-journal-results]')).toContainText('Нет записей');
});
test('overview failure allows refresh recovery',async({page:p})=>{
 await open(p,{failOverview:true});await expect(p.locator('#status')).toHaveText('Тестовая ошибка загрузки');
 await p.evaluate(()=>window.failOverview=false);await p.locator('#refresh').click();await ready(p);
 await expect(p.locator('#content h1')).toHaveText('Главная');
});
