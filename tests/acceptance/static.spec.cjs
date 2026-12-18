const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
test('root JavaScript syntax',()=>{
  for(const f of fs.readdirSync(root).filter(x=>x.endsWith('.js'))){
    const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:fs.readFileSync(path.join(root,f)),encoding:'utf8'});
    expect(r.status,f+': '+r.stderr).toBe(0);
  }
});
test('local resources of entry pages exist',()=>{
  for(const f of ['index.html','system-admin.html','organization-admin.html']){
    const html=fs.readFileSync(path.join(root,f),'utf8');
    for(const [,url] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
      if(/^(?:[a-z]+:|\/\/|#)/i.test(url))continue;
      expect(fs.existsSync(path.resolve(root,url.split(/[?#]/)[0])),f+': '+url).toBe(true);
    }
  }
});
test('login form switches between school and student identifiers',async({page})=>{
  await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:8765/')?route.continue():route.abort());
  // Verify static login contract without remote auth initialization.
  await page.route('**/app.js?*',route=>route.fulfill({contentType:'application/javascript',body:''}));
  await page.goto('http://127.0.0.1:8765/index.html');
  await expect(page.locator('#loginMode option')).toHaveCount(3);
  await expect(page.locator('#loginMode option')).toHaveText(['Сервисная','Сотрудник школы','Ученик']);
  await expect(page.locator('#password')).toHaveAttribute('type','password');
  await expect(page.locator('#loginButton')).toHaveCount(1);
});
for(const [file,title] of [['system-admin.html','Администратор системы'],['organization-admin.html','Администратор организации']]){
  test(file+' static shell',async({page})=>{
    await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:8765/')?route.continue():route.abort());
    await page.route('**/v9-*-admin.js?*',route=>route.fulfill({contentType:'application/javascript',body:''}));
    await page.goto('http://127.0.0.1:8765/'+file);
    await expect(page).toHaveTitle(new RegExp(title));
    for(const id of ['navigation','identity','refresh','exit','content','editor'])await expect(page.locator('#'+id)).toHaveCount(1);
  });
}
