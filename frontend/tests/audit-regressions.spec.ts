import { expect, test, type Page } from '@playwright/test';
import { blankDraft, setupFor } from '../src/data/onboarding';
import { backupKey, localWorkspaceKey } from '../src/data/workspaceJournal';
import type { LocalWorkspace } from '../src/data/useLocalWorkspace';
import { savedWorkspace } from './workspaceFixture';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const people = ['Анна','Борис'].map((name, i) => ({ id: 'p' + i, name, profileLabel: 'Локальный профиль: ' + name }));
function project(id: string) {
  const d = blankDraft(id, 'p0');
  return { ...d, active: true, details: { ...d.details, name: id }, setup: { ...setupFor(d), memberIds: ['p1'] } };
}

test('F01 · две вкладки создают профили и проекты, синхронизируют изменения и восстанавливают свои сессии', async ({ context, page }) => {
  const tabs = [page, await context.newPage()];
  await Promise.all(tabs.map(async (tab, i) => {
    await tab.goto('/#/welcome/new');
    await tab.getByRole('textbox', { name: 'Имя' }).fill(people[i].name);
  }));
  await Promise.all(tabs.map(tab => button(tab, 'Создать профиль').click()));
  await Promise.all(tabs.map(tab => button(tab, '+ Создать проект').click()));
  await Promise.all(tabs.map((tab, i) => tab.getByLabel('Название проекта', { exact: true }).fill('Проект ' + i)));
  await Promise.all(tabs.map(tab => tab.reload()));
  for (const [i, tab] of tabs.entries()) {
    await expect(tab.getByLabel('Название проекта', { exact: true })).toHaveValue('Проект ' + i);
    const saved = await savedWorkspace(tab);
    expect(saved.profiles.map(p => p.name).sort()).toEqual(people.map(p => p.name));
    expect(saved.drafts.map(d => d.details.name).sort()).toEqual(['Проект 0','Проект 1']);
  }
  await tabs[0].goto('/#/welcome/sign-in');
  await tabs[1].goto('/#/welcome/new');
  await tabs[1].getByRole('textbox', { name: 'Имя' }).fill('Третий');
  await button(tabs[1], 'Создать профиль').click();
  await expect(tabs[0].getByRole('option', { name: 'Третий' })).toHaveCount(1);
});

test('F01 · конкурентные изменения, конфликт и удаление на одном origin', async ({ context, page }) => {
  const other = await context.newPage();
  const base: LocalWorkspace = { profiles: people, drafts: [blankDraft('d','p0')], session: { mode: 'projects', profileId: 'p0' } };
  await page.goto('/');
  await page.evaluate(({key, base}) => localStorage.setItem(key, JSON.stringify(base)), {key: localWorkspaceKey, base});
  await Promise.all([page.reload(), other.goto('/')]);
  async function race(ops: string[]) {
    let count = 0;
    let release!: () => void;
    const ready = new Promise<void>(resolve => { release = resolve; });
    const name = 'barrier' + Math.random().toString(36).slice(2);
    return Promise.all([page, other].map(async (tab, i) => {
      await tab.exposeFunction(name, async () => { if (++count === 2) release(); await ready; });
      return tab.evaluate(async ({base, op, name}) => {
        const path = '/src/data/workspaceJournal.ts';
        const { readJournal, saveAction } = await import(path);
        const before: LocalWorkspace = readJournal(base).workspace;
        const next = structuredClone(before);
        if (op === 'goal') next.drafts[0].details.goal = 'Цель';
        else if (op === 'delete') next.drafts = [];
        else next.drafts[0].details.name = op;
        const gate = window as unknown as Record<string, () => Promise<void>>;
        await gate[name](); // Both independent renderer contexts now hold the same old version.
        try { return saveAction(base, before, next).key as string; } catch { return ''; }
      }, {base, op: ops[i], name});
    }));
  }
  expect((await race(['Имя','goal'])).every(Boolean)).toBe(true);
  expect((await savedWorkspace(page)).drafts[0].details).toMatchObject({name:'Имя',goal:'Цель'});
  await race(['Первый','Второй']);
  expect(['Первый','Второй']).toContain((await savedWorkspace(page)).drafts[0].details.name);
  await race(['delete','Поздняя правка']);
  await Promise.all([page.reload(), other.reload()]);
  expect((await savedWorkspace(page)).drafts).toEqual([]);
  expect((await savedWorkspace(other)).profiles).toEqual(people);
});

test('F01/F08 · контрольная точка переживает перезапуск, ошибка записи оставляет сохранённый черновик', async ({page}) => {
  const d = blankDraft('typing','p0');
  const raw = JSON.stringify({profiles:people,drafts:[d],session:{mode:'projects',profileId:'p0'}});
  await page.addInitScript(({key,raw})=>{
    if (!localStorage.getItem('seed-once')) { localStorage.setItem('seed-once','1'); localStorage.setItem(key,raw); }
  },{key:localWorkspaceKey,raw});
  await page.goto('/#/create/typing');
  const goal = page.getByLabel('Цель проекта',{exact:true});
  // Simulate interruption after the atomic checkpoint and before removal of its old journal entries.
  await page.evaluate(()=>{
    const remove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function(key) {
      if (key.startsWith('ai-teamlead.workspace-change.v2:')) throw new Error('simulated cleanup interruption');
      remove.call(this,key);
    };
  });
  await goal.pressSequentially('a'.repeat(45));
  await expect.poll(()=>page.evaluate(()=>!!localStorage.getItem('ai-teamlead.workspace-checkpoint.v2'))).toBe(true);
  expect(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('ai-teamlead.workspace-change.v2:')))).toBe(true);
  await page.reload();
  await expect(goal).toHaveValue('a'.repeat(45));
  await page.evaluate(()=>{
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key.startsWith('ai-teamlead.workspace-change.v2:')) throw new DOMException('Storage full','QuotaExceededError');
      write.call(this,key,value);
    };
  });
  await goal.fill('Запись должна быть отклонена');
  await expect(page.getByRole('alert')).toContainText('Не удалось сохранить');
  await page.reload();
  await expect(goal).toHaveValue('a'.repeat(45));
  expect(await page.evaluate(k=>localStorage.getItem(k),backupKey)).toBe(raw);
});

test('F02 · автор и участник видят публикацию и память, позиции и переписка изолированы', async ({ page, context }) => {
  const other = await context.newPage();
  const base: LocalWorkspace = { profiles: people, drafts: [project('lab'),project('other')], session: { mode:'project',profileId:'p0',projectId:'lab' } };
  await page.goto('/#/team?tab=council');
  await expect(page.getByRole('region',{name:'Предложения и решения'})).toBeVisible();
  await page.evaluate(({key,base}) => {
    localStorage.setItem(key,JSON.stringify(base));
    const legacy = { id:'legacy', author:'Анна', title:'Архив',proposed:'Обновить',reason:'План',status:'pending',taskIds:[],materialIds:[] };
    localStorage.setItem('ai-teamlead.team.v1:lab:p0',JSON.stringify({proposals:[legacy]}));
    localStorage.setItem('ai-teamlead.chat.v1:lab:p0',JSON.stringify([{id:'secret-dialog',title:'Личная заметка',messages:[
      {id:'m',text:'Закрытый вопрос',context:{},reply:{state:'ready',answer:{proposal:{shared:true,title:'Открытая часть',reason:'Согласовано',proposed:'Обсудить',status:'pending'}}}}
    ]}]));
  },{key:localWorkspaceKey,base});
  await other.addInitScript(key => sessionStorage.setItem(key+'.tab', JSON.stringify({mode:'project',profileId:'p1',projectId:'lab'})),localWorkspaceKey);
  const route = '/?audit=1#/team?tab=council';
  await Promise.all([page.goto(route),other.goto(route)]);
  await expect(other.getByRole('button',{name:/^Архив/})).toHaveCount(1);
  await other.getByRole('button',{name:/^Открытая часть/}).click();
  await expect(other.getByRole('link',{name:/согласование в ИИ/})).toHaveCount(0);
  await expect(other.locator('main')).not.toContainText('Закрытый вопрос');
  await button(page,'+ Новое предложение').click();
  await page.getByLabel('Название предложения').fill('План встречи');
  await page.getByLabel('Предлагаемое изменение').fill('Сверить даты');
  await page.getByLabel('Обоснование').fill('Общий срок');
  await button(page,'Создать предложение').click();
  await button(page,'Поддержать').click();
  await other.getByRole('button',{name:/^План встречи/}).click();
  await expect(other.getByText('Позиций пока нет.')).toBeVisible();
  await button(other,'Отклонить').click();
  await expect(page.getByRole('region',{name:'Подробности совета'})).toContainText('Поддерживает');
  await other.getByRole('link',{name:'Открыть в коллективной памяти'}).click();
  await expect(other.getByRole('region',{name:'План встречи'})).toContainText('Сверить даты');
  await page.evaluate(key=>sessionStorage.setItem(key+'.tab',JSON.stringify({mode:'project',profileId:'p0',projectId:'other'})),localWorkspaceKey);
  await page.goto('/?audit=2#/team?tab=council');
  await expect(page.getByRole('region',{name:'Предложения и решения'})).not.toContainText('План встречи');
  await expect(page.getByRole('region',{name:'Предложения и решения'})).not.toContainText('Открытая часть');
});

test('F03 · повреждённые записи изолированы, исходник и резервная копия сохраняются', async ({page}) => {
  const good = project('ok');
  const broken = [ {details:null}, {setup:{...good.setup,intake:null}}, {setup:{...good.setup,roles:{p0:[null]}}},
    {materials:[{kind:'file'}]}, {setup:{...good.setup,settings:{}}} ].map((parts,i)=>({...good,id:'bad'+i,...parts}));
  const raw = JSON.stringify({profiles:people,drafts:[good,...broken],session:{mode:'welcome'}});
  await page.addInitScript(({key,raw})=>{ if (!localStorage.getItem('seeded')) {localStorage.setItem('seeded','1');localStorage.setItem(key,raw);} },{key:localWorkspaceKey,raw});
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Повреждённые записи');
  expect((await savedWorkspace(page)).drafts.map(d=>d.id)).toEqual(['ok']);
  await button(page,'Попробовать демоверсию').click();
  await expect(page.getByRole('heading',{level:1})).toContainText('Артём');
  await page.reload();
  const restored = await savedWorkspace(page);
  expect(restored.profiles).toEqual(people);
  expect(await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[localWorkspaceKey,backupKey])).toEqual([raw,raw]);
});

test('F04 · крестик и Escape защищают несохранённый результат', async ({page}) => {
  await page.goto('/#/tasks/FE-12');
  await button(page,'Начать выполнение').click();
  const field = page.getByLabel('Описание выполненной работы');
  for (const trigger of ['Escape','крестик']) {
    await button(page,'Передать результат').click();
    await field.fill('Изменение '+trigger);
    const close = () => trigger === 'Escape' ? page.keyboard.press('Escape') : button(page,'Закрыть окно').click();
    await close();
    await button(page,'Продолжить редактирование').click();
    await expect(field).toHaveValue('Изменение '+trigger);
    await close();
    await button(page,'Не сохранять').click();
    await button(page,'Передать результат').click();
    await expect(field).toHaveValue('');
    await close();
  }
  await button(page,'Передать результат').click();
  await field.fill('Принятый текст');
  await button(page,'Сохранить результат').click();
  await page.keyboard.press('Escape');
  await page.reload();
  await button(page,'Передать результат').click();
  await expect(field).toHaveValue('Принятый текст');
});

test('F06 · неполные и устаревшие карты приёмки сохраняют результат и требуют проверки', async ({page}) => {
  await page.goto('/');
  for (const reviews of [null, [], {projects:{status:'invented',comment:123}}, {projects:{status:'passed',comment:'Старая версия'}}]) {
    const record = {status:'in-review',mode:'guided',step:0,selfChecks:[],result:{description:'Версия семь'},resultVersion:7,reviewVersion:6,reviews};
    await page.evaluate(p=>localStorage.setItem('ai-teamlead.tasks.v1:trainer:artem',JSON.stringify({'FE-12':p})),record);
    await page.goto('/#/tasks/FE-12');await page.reload();
    await button(page,'Открыть ручную приёмку').click();
    await expect(button(page,'Завершить задачу')).toBeDisabled();
    const criterion = page.getByRole('region', { name: 'Ручная приёмка' }).getByRole('combobox').first();
    await expect(criterion).toHaveValue('unchecked');
    await page.getByText('Приложенный результат',{exact:true}).click();
    await expect(page.getByLabel('Описание выполненной работы')).toHaveValue('Версия семь');
    await criterion.selectOption('passed');
    const stored = await page.evaluate(()=>JSON.parse(localStorage.getItem('ai-teamlead.tasks.v1:trainer:artem')!)['FE-12']);
    expect(stored.resultVersion).toBe(7);
    await expect(button(page,'Завершить задачу')).toBeDisabled();
  }
  await page.evaluate(()=>{
    const key = 'ai-teamlead.tasks.v1:trainer:artem';
    const tasks = JSON.parse(localStorage.getItem(key)!);
    tasks['FE-12'].status = 'повреждено';
    localStorage.setItem(key,JSON.stringify(tasks));
  });
  await page.reload();
  await button(page,'Передать результат').click();
  await expect(page.getByLabel('Описание выполненной работы')).toHaveValue('Версия семь');
});

test('F07 · каждое обязательное поле совета показывает ошибку и сохраняет ввод', async ({page}) => {
  await page.goto('/#/team?tab=council&item=new');
  const labels = ['Название предложения','Предлагаемое изменение','Обоснование'];
  for (const [i,label] of labels.entries()) {
    for (const [j,l] of labels.entries()) await page.getByLabel(l).fill(i===j?'   ':'Текст '+j);
    await button(page,'Создать предложение').click();
    await expect(page.getByLabel(label)).toHaveAttribute('aria-invalid','true');
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expect(page.getByLabel(labels[(i+1)%3])).toHaveValue('Текст '+((i+1)%3));
    await expect(page.getByLabel(label)).toBeFocused();
  }
});
