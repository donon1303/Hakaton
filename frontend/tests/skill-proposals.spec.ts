import { expect, test, type Page } from '@playwright/test';
import { blankDraft, setupFor } from '../src/data/onboarding';
import { localWorkspaceKey } from '../src/data/useLocalWorkspace';
import { personalMemoryKey } from '../src/data/personalMemory';
import type { SkillProposal } from '../src/data/skillProposals';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const bell = (page: Page) => page.locator('button.bell');
const notifications = (page: Page) => page.getByRole('region', { name: 'Панель уведомлений' });
const row = (page: Page, skill = 'React') => notifications(page).getByRole('button', { name: new RegExp('^Развитие навыка: ' + skill) });

async function profile(page: Page, label = 'Профиль Артёма') {
  await button(page, label).click();
  await button(page, 'Мой профиль').click();
  return page.getByRole('dialog', { name: 'Мой профиль' });
}
async function demoOffer(page: Page) {
  await bell(page).click();
  await row(page).click();
  return notifications(page);
}
const records = (page: Page): Promise<SkillProposal[]> => page.evaluate(key =>
  JSON.parse(localStorage.getItem(key)!).skillProposals, localWorkspaceKey);

test('предложение из уведомления остаётся в профиле после прочтения, принятие меняет только уровень', async ({ page }) => {
  await page.goto('/');
  const panel = await demoOffer(page);
  await expect(page).not.toHaveURL(/tasks|assistant/);
  await expect(panel.getByRole('heading', { name: 'Предложение ИИ-тимлида' })).toBeVisible();
  await expect(panel.getByText('Демонстрационный пример')).toBeVisible();
  await expect(panel.getByText('Базовый', { exact: true })).toBeVisible();
  await expect(panel.getByText('Средний', { exact: true })).toBeVisible();
  await expect(panel.getByRole('link')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.reload();
  await bell(page).click();
  await expect(row(page)).toHaveCount(0);
  await page.keyboard.press('Escape');

  const personal = await profile(page);
  await expect(button(page, 'React · Базовый')).toBeVisible();
  await button(page, 'Предложения ИИ · 1').click();
  await expect(page.getByRole('dialog', { name: 'Предложение ИИ-тимлида' })).toContainText('Объяснить выбор свойств');
  await button(page, 'Обновить уровень').click();
  await expect(page.getByRole('dialog', { name: 'Предложение ИИ-тимлида' }).getByRole('status')).toContainText('Уровень обновлён');
  await expect(button(page, 'Обновить уровень')).toHaveCount(0);
  expect((await records(page))[0]).toMatchObject({ status: 'accepted', from: 2, to: 3 });
  await page.keyboard.press('Escape');
  await expect(personal.getByRole('button', { name: 'React · Средний' })).toBeVisible();
  await expect(button(page, 'Предложения ИИ · 1')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(personal).toBeHidden();
  await page.reload();
  await profile(page);
  await expect(button(page, 'React · Средний')).toBeVisible();
  await page.keyboard.press('Escape');
  await bell(page).click();
  await expect(row(page)).toHaveCount(0);
});

test('отклонение сохраняет уровень и не повторяется после перезапуска или сброса демопроекта', async ({ page }) => {
  await page.goto('/');
  await demoOffer(page);
  await button(page, 'Оставить прежний').click();
  await expect(notifications(page).getByRole('status')).toContainText('Сохранён прежний уровень');
  await page.keyboard.press('Escape');
  await page.reload();
  await profile(page);
  await expect(button(page, 'React · Базовый')).toBeVisible();
  await expect(button(page, 'Предложения ИИ · 1')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await button(page, 'Профиль Артёма').click();
  await button(page, 'Сбросить демоданные').click();
  await button(page, 'Подтвердить сброс').click();
  await bell(page).click();
  await expect(row(page)).toHaveCount(0);
  expect(await records(page)).toHaveLength(1);
  expect((await records(page))[0]).toMatchObject({ status: 'declined' });
});

test('переименование сохраняет связь, изменение уровня делает предложение устаревшим', async ({ page }) => {
  await page.goto('/');
  await profile(page);
  await button(page, 'React · Базовый').click();
  await button(page, 'Переименовать навык').click();
  await page.getByLabel('Название навыка', { exact: true }).fill('React UI');
  await button(page, 'Подтвердить').click();
  await page.keyboard.press('Escape');
  await button(page, 'Сохранить').click();
  await profile(page);
  await button(page, 'Предложения ИИ · 1').click();
  await expect(page.getByRole('dialog', { name: 'Предложение ИИ-тимлида' })).toContainText('React UI');
  await page.keyboard.press('Escape');
  await button(page, 'React UI · Базовый').click();
  await page.getByRole('radio', { name: 'Продвинутый' }).check();
  await page.keyboard.press('Escape');
  await button(page, 'Сохранить').click();
  expect((await records(page))[0]).toMatchObject({ status: 'stale', skillId: 'demo-react' });
  await bell(page).click();
  await expect(row(page, 'React UI')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await profile(page);
  await expect(button(page, 'React UI · Продвинутый')).toBeVisible();
  await expect(button(page, 'Предложения ИИ · 1')).toHaveCount(0);
});

test('удалённый навык не создаётся заново из предложения', async ({ page }) => {
  await page.goto('/');
  await profile(page);
  await button(page, 'React · Базовый').click();
  await button(page, 'Удалить навык').click();
  await button(page, 'Сохранить').click();
  await page.reload();
  await profile(page);
  await expect(button(page, 'React · Базовый')).toHaveCount(0);
  await expect(button(page, 'Предложения ИИ · 1')).toHaveCount(0);
  expect((await records(page))[0]).toMatchObject({ status: 'stale' });
});

test('хранимое предложение изолировано по владельцу, принятие сохраняет память, роли и другие навыки', async ({ page }) => {
  const draft = blankDraft('lab', 'owner');
  const setup = setupFor(draft);
  const project = { ...draft, active: true, details: { ...draft.details, name: 'Лаборатория' },
    setup: { ...setup, roles: { owner: [{ id: 'role', title: 'Дизайнер', responsibility: 'Компоненты' }] } } };
  const offer: SkillProposal = { id: 'test-offer', status: 'pending', ownerId: 'owner', skillId: 'react', skillName: 'React',
    from: 2, to: 3, createdAt: '2026-12-04T12:15:00Z', explanation: 'Подтверждение из внешнего источника для теста.',
    evidence: [{ text: 'Пример основания.', source: { kind: 'task', projectId: 'lab', taskId: 'missing', label: 'Недоступная задача' } }] };
  const memoryKey = personalMemoryKey('owner', false);
  await page.addInitScript(({ workspace, memoryKey, project, offer }) => {
    if (sessionStorage.getItem('skill-test')) return;
    sessionStorage.setItem('skill-test', 'seeded');
    localStorage.setItem(workspace, JSON.stringify({
      profiles: [
        { id: 'owner', name: 'Мария', profileLabel: 'Локальный профиль: Мария', demoMembership: true,
          personal: { skills: [{ id: 'react', name: 'React', level: 2 }, { id: 'css', name: 'CSS', level: 4 }] } },
        { id: 'other', name: 'София', profileLabel: 'Локальный профиль: София', demoMembership: true }
      ],
      skillProposals: [offer], drafts: [project], session: { mode: 'project', profileId: 'owner', projectId: 'lab' }
    }));
    localStorage.setItem(memoryKey, JSON.stringify({ enabled: false, entries: [] }));
  }, { workspace: localWorkspaceKey, memoryKey, project, offer });
  await page.goto('/');
  const before = await page.evaluate(key => localStorage.getItem(key), memoryKey);
  await bell(page).click();
  await row(page).click();
  await expect(notifications(page)).toContainText('Источник недоступен');
  await expect(notifications(page).getByRole('link')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator('.topbar .project').click();
  await page.locator('#project-picker').getByRole('button', { name: 'AI-native PDLC тренер' }).click();
  await bell(page).click();
  await expect(row(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  const maria = 'Локальный профиль: Мария';
  await profile(page, maria);
  await button(page, 'Предложения ИИ · 1').click();
  await button(page, 'Обновить уровень').click();
  await page.keyboard.press('Escape');
  await expect(button(page, 'React · Средний')).toBeVisible();
  await expect(button(page, 'CSS · Продвинутый')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(key => localStorage.getItem(key), memoryKey)).toBe(before);
  const roles = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).drafts[0].setup.roles, localWorkspaceKey);
  expect(roles).toEqual(project.setup.roles);
  await button(page, maria).click();
  await button(page, 'Сменить профиль').click();
  await page.getByRole('combobox', { name: 'Локальный профиль' }).selectOption({ label: 'София' });
  await button(page, 'Войти локально').click();
  await page.getByRole('button', { name: /^AI-native PDLC тренер/ }).click();
  await bell(page).click();
  await expect(row(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await profile(page, 'Локальный профиль: София');
  await expect(button(page, 'Предложения ИИ · 1')).toHaveCount(0);
  await expect(button(page, 'React · Средний')).toHaveCount(0);
});
