const {test,expect}=require('@playwright/test');
const nav=(p,k)=>p.locator('#navigation [data-nav="'+k+'"]').click();
const cmd=(p,k)=>p.locator('[data-cmd="'+k+'"]');
const ret=(p,k)=>p.locator('[data-retention="'+k+'"]');
async function open(p,options={}){
 await p.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://127.0.0.1:8765')return route.abort();
  if(url.pathname==='/infrastructure.js')return route.fulfill({contentType:'application/javascript',body:'export function createInfrastructure(){return window.testClient;}'});
  return route.continue();
 });
 await p.addInitScript(options=>{
  const organizations=[{id:'o1',name:'Школа Альфа',is_active:true},{id:'o2',name:'Школа Бета',is_active:false}];
  const administrators=[{user_id:'u1',organization_id:'o1',email:'admin@example.invalid',is_active:true}];
  const licenses=[{id:'l1',organization_id:'o1',starts_on:'2020-01-01',ends_on:'2099-12-31',is_suspended:false}];
  const branches=[{id:'b1',organization_id:'o1',name:'Филиал Альфа',v9_code:'001'},{id:'b2',organization_id:'o2',name:'Филиал Бета',v9_code:'002'}];
  const counts=[{id:'o1',branches:1,students:3,methodologists:1,administrators:1},{id:'o2',branches:1,students:0,methodologists:0,administrators:0}];
  const tables={organizations,organization_licenses:licenses,profiles:[{user_id:'sys',role:options.role||'system_admin',is_active:!options.blocked}],organization_details:[],organization_contacts:[],branch_details:[{branch_id:'b1',address:'Тестовый адрес'}],login_journal:[{id:1,occurred_at:'2026-01-01T08:00:00Z',organization_id:'o1',branch_id:'b1',actor_role:'methodologist',login:'=1+1',success:false}],action_journal:[{id:2,occurred_at:'2026-01-01T08:00:00Z',organization_id:'o1',branch_id:'b1',actor_role:'system_admin',operation:'INSERT',object_type:'organization',object_id:'o1',changed_fields:['name']}]};
  const retention={login_days:90,action_days:365,enabled:true,login_count:1,action_count:1,login_bytes:1048576,action_bytes:2097152};
  const clone=x=>structuredClone(x);
  window.calls=[];window.failOverview=!!options.failOverview;
  window.testClient={
   auth:{getUser:async()=>({data:{user:options.noUser?null:{id:'sys'}}}),signOut:async()=>({data:null})},
   functions:{invoke:async(name,{body})=>{
    if(name!=='school-accounts')throw Error('Unexpected function');
    window.calls.push(clone(body));
    switch(body.action){
     case 'system_overview':return window.failOverview?{data:{error:'Тестовая ошибка загрузки'}}:{data:clone({organizations,administrators,licenses,branches,counts})};
     case 'create_organization_admin':administrators.push({user_id:'u2',organization_id:body.organization_id,email:body.email,is_active:true});return {data:{email:body.email,password:'synthetic-only'}};
     case 'set_active':administrators.find(x=>x.user_id===body.id).is_active=body.enabled;return {data:{}};
     case 'reset_password':return {data:{password:'synthetic-reset'}};
     default:throw Error('Unexpected action '+body.action);
    }
   }},
   rpc:async(name,args={})=>{
    window.calls.push({name,args:clone(args)});
    if(name==='v9_database_diagnostics')return options.failDiagnostics?{error:{message:'test'}}:{data:{database_bytes:1048576}};
    if(name!=='v9_journal_admin')throw Error('Unexpected RPC');
    if(args.p_command==='save')Object.assign(retention,{login_days:args.p_login_days,action_days:args.p_action_days,enabled:args.p_enabled});
    if(args.p_command==='preview')return {data:{count:retention.login_count}};
    if(args.p_command==='delete'){if(args.p_expected!==retention.login_count)throw Error('Wrong expected count');retention.login_count=0;tables.login_journal.length=0;}
    return {data:clone(retention)};
   },
   from(name){
    if(!(name in tables))throw Error('Unexpected table '+name);
    let filters=[],op='read',payload;
    const matches=r=>filters.every(([k,v])=>r[k]===v);
    const read=()=>clone(tables[name].filter(matches));
    const q={select(){return q},order(){return q},eq(k,v){filters.push([k,v]);return q},limit(){return q},gt(){return q},gte(){return q},lt(){return q},
     insert(v){op='insert';payload=v;return q},update(v){op='update';payload=v;return q},upsert(v){op='upsert';payload=v;return q},
     async single(){
      if(op==='read')return {data:read()[0]};
      window.calls.push({name,op,payload:clone(payload),filters:clone(filters)});
      if(op==='update'){const row=tables[name].find(matches);Object.assign(row,payload);return {data:clone(row)};}
      const row={id:'new-'+name,...(name==='organizations'?{is_active:true}:{}),...payload};
      tables[name].push(row);return {data:clone(row)};
     },
     async range(a,b){return {data:read().slice(a,b+1)}},
     then(resolve,reject){return Promise.resolve({data:read()}).then(resolve,reject)}
    };return q;
   }
  };
 },options);
 await p.goto('http://127.0.0.1:8765/system-admin.html');
}
async function ready(p){await expect(p.locator('#navigation [data-nav=organizations]')).toBeEnabled();}
async function diagnostics(p){await nav(p,'diagnostics');await expect(p.locator('[data-retention-login]')).toHaveValue('90');await expect(ret(p,'load')).toBeEnabled();}
test('dashboard metrics and organization filters',async({page:p})=>{
 await open(p);await ready(p);
 await expect(p.locator('#content .v9-metric strong')).toHaveText(['2','1','2','1','3','1']);
 await nav(p,'organizations');await p.locator('#stateFilter').selectOption('inactive');
 await expect(p.locator('#rows tbody tr')).toHaveCount(1);await expect(p.locator('#rows')).toContainText('Школа Бета');
 await p.locator('#search').fill('Альфа');await expect(p.locator('#rowCount')).toHaveText('Найдено: 0');
});
test('organization creation and disabling require correct payload',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'organizations');await cmd(p,'create-org').click();
 await p.locator('#editor [name=name]').fill('Школа Гамма');await p.locator('#editor [type=submit]').click();
 await expect(p.locator('#rows')).toContainText('Школа Гамма');
 await p.locator('[data-org=o1]').click();p.once('dialog',d=>d.dismiss());await cmd(p,'org-toggle').click();
 await expect(cmd(p,'org-toggle')).toHaveText('Отключить организацию');
 p.once('dialog',d=>d.accept());await cmd(p,'org-toggle').click();await expect(cmd(p,'org-toggle')).toHaveText('Включить организацию');
 expect(await p.evaluate(()=>window.calls)).toEqual(expect.arrayContaining([{name:'organizations',op:'insert',payload:{name:'Школа Гамма'},filters:[]},{name:'organizations',op:'update',payload:{is_active:false},filters:[['id','o1']]}]));
});
test('organization card restricts branch display and supports editing details',async({page:p})=>{
 await open(p);await ready(p);await p.locator('[data-org=o1]').click();
 await p.locator('[data-org-tab=branches]').click();await expect(p.locator('#content')).not.toContainText('Филиал Бета');
 await p.locator('[data-branch-view=b1]').click();await expect(p.locator('#editor')).toContainText('Тестовый адрес');await p.locator('#editor [data-close]').click();
 await p.locator('[data-org-tab=general]').click();await cmd(p,'edit-org-details').click();
 await p.locator('#editor [name=legal_name]').fill('Тестовое юридическое лицо');await p.locator('#editor [type=submit]').click();
 await expect(p.locator('#content')).toContainText('Тестовое юридическое лицо');
 expect(await p.evaluate(()=>window.calls)).toContainEqual(expect.objectContaining({name:'organization_details',op:'upsert',payload:expect.objectContaining({organization_id:'o1',legal_name:'Тестовое юридическое лицо'})}));
});
test('organization admin creation, block and reset',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'administrators');await cmd(p,'create-admin').click();
 await p.locator('#editor [name=email]').fill('new@example.invalid');await p.locator('#editor [name=organization_id]').selectOption('o1');await p.locator('#editor [type=submit]').click();
 await expect(p.locator('#editor')).toContainText('Учётные данные');await p.locator('#editor [data-close]').click();
 await expect(p.locator('#rows')).toContainText('new@example.invalid');
 p.once('dialog',d=>d.accept());await p.locator('[data-toggle=u1]').click();await expect(p.locator('[data-toggle=u1]')).toHaveText('Разблокировать');
 p.once('dialog',d=>d.accept());await p.locator('[data-reset=u1]').click();await expect(p.locator('#editor')).toContainText('Учётные данные');
 expect(await p.evaluate(()=>window.calls)).toEqual(expect.arrayContaining([{action:'create_organization_admin',email:'new@example.invalid',organization_id:'o1'},{action:'set_active',type:'organization_admin',id:'u1',enabled:false},{action:'reset_password',type:'organization_admin',id:'u1'}]));
});
test('license date validation, issue and suspend',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'licenses');await p.locator('[data-license-edit=o2]').click();
 await p.locator('#editor [name=starts_on]').fill('2026-01-01');await p.locator('#editor [name=ends_on]').fill('2025-01-01');await p.locator('#editor [type=submit]').click();
 await expect(p.locator('#formError')).toContainText('Дата окончания не может');
 await p.locator('#editor [name=ends_on]').fill('2099-12-31');await p.locator('#editor [type=submit]').click();
 await expect(p.locator('[data-license-toggle=o2]')).toBeVisible();
 p.once('dialog',d=>d.accept());await p.locator('[data-license-toggle=o2]').click();
 await expect(p.locator('[data-license-toggle=o2]')).toHaveText('Возобновить');
 await p.locator('#stateFilter').selectOption('suspended');await expect(p.locator('#rows tbody tr')).toHaveCount(1);await expect(p.locator('#rows')).toContainText('Школа Бета');
});
test('diagnostics and retention validation',async({page:p})=>{
 await open(p);await ready(p);await diagnostics(p);
 await p.locator('[data-diagnostics]').click();await expect(p.locator('[data-diagnostic-status]')).toHaveText('Проверка завершена.');
 await expect(ret(p,'save')).toBeDisabled();await p.locator('[data-retention-login]').fill('0');await expect(ret(p,'save')).toBeDisabled();
 await p.locator('[data-retention-login]').fill('120');await expect(ret(p,'save')).toBeEnabled();
 p.once('dialog',d=>d.accept());await ret(p,'save').click();await expect(p.locator('#status')).toHaveText('Настройки хранения сохранены.');
 expect(await p.evaluate(()=>window.calls)).toContainEqual({name:'v9_journal_admin',args:{p_command:'save',p_login_days:120,p_action_days:365,p_enabled:true}});
});
test('journal cleanup requires preview and explicit confirmation',async({page:p})=>{
 await open(p);await ready(p);await diagnostics(p);
 await p.locator('[data-retention-delete-before]').fill('2026-02-01');
 p.once('dialog',d=>d.dismiss());await ret(p,'delete').click();await expect(ret(p,'delete')).toBeEnabled();
 expect(await p.evaluate(()=>window.calls.filter(c=>c.args?.p_command==='delete'))).toEqual([]);
 p.once('dialog',d=>d.accept());await ret(p,'delete').click();await expect(p.locator('#status')).toHaveText('Очистка выполнена.');
 expect(await p.evaluate(()=>window.calls)).toContainEqual({name:'v9_journal_admin',args:{p_command:'delete',p_kind:'login',p_before:'2026-02-01T00:00:00+03:00',p_expected:1}});
});
test('journal CSV export escapes spreadsheet formulas',async({page:p})=>{
 await open(p);await ready(p);await diagnostics(p);
 const pending=p.waitForEvent('download');await ret(p,'export').click();const download=await pending;
 expect(download.suggestedFilename()).toMatch(/^login_journal_.*\.csv$/);
 const csv=require('node:fs').readFileSync(await download.path(),'utf8');
 expect(csv).toContain('login;success;reason');expect(csv).toContain('"\'=1+1"');
 expect(await p.evaluate(()=>window.calls.some(c=>c.args?.p_command==='delete'))).toBe(false);
});
test('login and audit journals display results',async({page:p})=>{
 await open(p);await ready(p);await nav(p,'logins');await expect(p.locator('[data-journal-results]')).toContainText('Отказ');
 await nav(p,'audit');await expect(p.locator('[data-journal-results]')).toContainText('Создание');
});
test('wrong role is denied',async({page:p})=>{
 await open(p,{role:'organization_admin'});await expect(p.locator('#status')).toContainText('Доступ разрешён только');
 await expect(p.locator('#navigation button')).toHaveCount(0);expect(await p.evaluate(()=>window.calls)).toEqual([]);
});
test('overview error and refresh recovery',async({page:p})=>{
 await open(p,{failOverview:true});await expect(p.locator('#status')).toHaveText('Тестовая ошибка загрузки');
 await p.evaluate(()=>window.failOverview=false);await p.locator('#refresh').click();await ready(p);
 await expect(p.locator('#content h1')).toHaveText('Главная');
});
