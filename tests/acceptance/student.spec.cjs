const {test, expect} = require('@playwright/test');

async function openStudent(page, editable = true) {
  await page.goto('http://127.0.0.1:8765/tests/acceptance/harness.html');
  await page.evaluate(async editable => {
    const {showStudent} = await import('/v9-student.js');
    const group = (id, name, weekday, time_from, time_to, kind='regular') =>
      ({id,name,group_name:'Группа 1',kind,sessions:[{weekday,time_from,time_to}]});
    const data = {editable,document_id:'test-document',selected:[],grade:2,class_letter:'А',
      groups:[group('a','Робототехника',1,'14:00','15:00'),
        group('b','Шахматы',1,'14:30','15:30'),
        group('c','Рисование',2,'14:00','15:00'),
        group('o','Олимпиада',3,'14:00','15:00','olympiad')]};
    window.testCalls = [];
    window.failSave = false;
    window.mount = () => showStudent({root:document.querySelector('#root'),branch:{name:'Тестовый филиал'},
      client:{rpc:async (name,args) => {
        if(name !== 'v9_student_workspace') throw Error('Unexpected RPC');
        window.testCalls.push(structuredClone(args));
        if(args.p_groups) {
          if(window.failSave) return {error:{message:'Тестовая ошибка сохранения'}};
          data.selected = [...args.p_groups];
        }
        return {data:structuredClone(data)};
      }}});
    await window.mount();
  }, editable);
}
const pick = (page,id) => page.locator('.stu-desktop [data-stu-id="'+id+'"]');
const saves = page => page.locator('[data-stu-save]');
test('both save buttons, conflict, cancel and confirm, persisted reload', async ({page}) => {
  await openStudent(page);
  await expect(saves(page)).toHaveCount(2);
  for(const b of await saves(page).all()) await expect(b).toBeDisabled();
  await pick(page,'a').check();
  await expect(pick(page,'b')).toBeDisabled();
  await expect(page.locator('.stu-desktop')).toContainText('Пересечение: Робототехника');
  for(const b of await saves(page).all()) await expect(b).toBeEnabled();
  await saves(page).first().click();
  await expect(page.getByRole('dialog')).toContainText('Остались свободные слоты');
  await page.getByRole('button',{name:'Нет',exact:true}).click();
  expect(await page.evaluate(()=>window.testCalls.length)).toBe(1);
  await saves(page).last().click();
  await page.getByRole('button',{name:'Да',exact:true}).click();
  await expect(saves(page).first()).toBeDisabled();
  expect(await page.evaluate(()=>window.testCalls[1])).toEqual({p_groups:['a'],p_document_id:'test-document',p_expected:[]});
  await page.evaluate(()=>window.mount());
  await expect(pick(page,'a')).toBeChecked();
});
test('closed selection is read-only', async ({page}) => {
  await openStudent(page,false);
  await expect(page.getByText('Режим просмотра')).toBeVisible();
  for(const c of await page.locator('[data-stu-id]').all()) await expect(c).toBeDisabled();
  for(const b of await saves(page).all()) await expect(b).toBeDisabled();
});
test('olympiad first, filter, no warning when no regular group remains', async ({page}) => {
  await openStudent(page);
  await expect(page.locator('.stu-desktop tbody tr').first()).toContainText('Олимпиада');
  await pick(page,'o').check();
  await pick(page,'a').check();
  await pick(page,'c').check();
  await page.locator('[data-stu-filter]').check();
  await expect(pick(page,'b')).toHaveCount(0);
  await saves(page).first().click();
  await expect(saves(page).first()).toBeDisabled();
  expect(await page.evaluate(()=>window.testCalls[1].p_groups)).toEqual(['o','a','c']);
});
test('failed save retains unsaved selection', async ({page}) => {
  await openStudent(page);
  await pick(page,'a').check();
  await pick(page,'c').check();
  await page.evaluate(()=>window.failSave=true);
  await saves(page).first().click();
  await expect(page.getByRole('status').first()).toContainText('Тестовая ошибка сохранения');
  await expect(pick(page,'a')).toBeChecked();
  await expect(saves(page).first()).toBeEnabled();
});
test('mobile selection updates schedule', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await openStudent(page);
  await page.locator('.stu-mobile [data-stu-id="a"]').click();
  await expect(page.locator('.stu-week')).toContainText('Робототехника');
  await expect(page.locator('.stu-mobile [data-stu-id="b"]')).toBeDisabled();
});
