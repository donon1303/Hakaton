import { test, expect, type Page } from '@playwright/test';
import { localWorkspaceKey } from '../src/data/useLocalWorkspace';
import { blankDraft, setupFor } from '../src/data/onboarding';
import { notificationsStorageKey } from '../src/data/workspaceStorage';

const bell = (page: Page) => page.locator('button.bell');
const panel = (page: Page) => page.getByRole('region', { name: 'Панель уведомлений' });
const first = (page: Page) => panel(page).getByRole('button', { name: /^Задача FE-12 разблокирована/ });
const readAll = (page: Page) => panel(page).getByRole('button', { name: 'Отметить все прочитанными' });

test('список, прочтение по одному, переход к задаче, пустое состояние и сохранение', async ({ page }) => {
  await page.goto('/');
  await expect(bell(page)).toHaveAttribute('data-unread', 'true');
  await bell(page).click();
  await expect(panel(page).getByRole('listitem')).toHaveCount(4);
  await first(page).click();
  await expect(page).not.toHaveURL(/tasks/);
  await expect(panel(page)).toContainText('Можно приступить');
  await expect(panel(page)).toContainText('Согласование формата API');
  await panel(page).getByRole('link', { name: 'Открыть задачу FE-12' }).click();
  await expect(page).toHaveURL(/tasks\/FE-12/);
  await expect(panel(page)).toBeHidden();
  await page.reload();
  await bell(page).click();
  await expect(first(page)).toHaveCount(0);
  await expect(panel(page).getByRole('listitem')).toHaveCount(3);
  await panel(page).getByRole('button', { name: 'Отметить прочитанным: Новое предложение' }).click();
  await expect(bell(page)).toHaveAccessibleName('Уведомления, непрочитанных: 2');
  await readAll(page).click();
  await expect(panel(page)).toContainText('Новых уведомлений нет');
  await expect(readAll(page)).toHaveCount(0);
  await expect(bell(page)).toHaveAttribute('data-unread', 'false');
  await page.reload();
  await bell(page).click();
  await expect(panel(page)).toContainText('Новых уведомлений нет');
});

test('назад, крестик, Escape, клик снаружи и колокольчик сохраняют прочтение только открытой записи', async ({ page }) => {
  const close = [
    () => panel(page).getByRole('button', { name: 'Уведомления', exact: true }).click(),
    () => panel(page).getByRole('button', { name: 'Закрыть подробности' }).click(),
    () => page.keyboard.press('Escape'),
    () => page.getByRole('heading', { level: 1 }).click(),
    () => bell(page).click()
  ];
  for (const action of close) {
    await page.goto('/');
    await page.evaluate(key => localStorage.removeItem(key), notificationsStorageKey('artem', 'trainer'));
    await page.reload();
    await bell(page).click();
    await bell(page).click();
    await expect(bell(page)).toHaveAccessibleName('Уведомления, непрочитанных: 4');
    await bell(page).click();
    await first(page).click();
    await action();
    await expect(bell(page)).toHaveAccessibleName('Уведомления, непрочитанных: 3');
    if (await bell(page).getAttribute('aria-expanded') === 'false') await bell(page).click();
    await expect(first(page)).toHaveCount(0);
  }
});

test('новый проект получает только фактические события, прочтение изолировано по проекту и профилю', async ({ page }) => {
  const draft = blankDraft('lab', 'local');
  await page.addInitScript(({ key, project }) => {
    if (sessionStorage.getItem('notifications-seeded')) return;
    sessionStorage.setItem('notifications-seeded', 'yes');
    const profiles = [
      { id: 'local', name: 'Мария', demoMembership: true, profileLabel: 'Локальный профиль: Мария' },
      { id: 'member', name: 'София', demoMembership: true, profileLabel: 'Локальный профиль: София' }
    ];
    localStorage.setItem(key, JSON.stringify({ profiles, drafts: [project],
      session: { mode: 'project', profileId: 'local', projectId: project.id } }));
  }, { key: localWorkspaceKey, project: { ...draft, active: true, details: { ...draft.details, name: 'Лаборатория' },
    setup: { ...setupFor(draft), memberIds: ['member'] } } });
  await page.goto('/');
  await bell(page).click();
  await expect(panel(page)).toContainText('Новых уведомлений нет');
  await page.keyboard.press('Escape');
  await page.goto('/#/team?tab=council');
  await page.getByRole('button', { name: '+ Новое предложение' }).click();
  await page.getByLabel('Название предложения').fill('Сверить структуру отчёта');
  await page.getByLabel('Предлагаемое изменение').fill('Добавить критерии приёмки');
  await page.getByLabel('Обоснование').fill('Уточнить ожидаемый результат');
  await page.getByRole('button', { name: 'Создать предложение' }).click();
  await bell(page).click();
  await expect(panel(page).getByRole('listitem')).toHaveCount(1);
  await panel(page).getByRole('button', { name: /^Новое предложение/ }).click();
  await panel(page).getByRole('link', { name: 'Открыть предложение' }).click();
  await expect(page.getByRole('heading', { name: 'Сверить структуру отчёта' })).toBeVisible();
  await page.locator('.topbar .project').click();
  await page.locator('#project-picker').getByRole('button', { name: 'AI-native PDLC тренер' }).click();
  await bell(page).click();
  await expect(panel(page).getByRole('listitem')).toHaveCount(3);
  await readAll(page).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Локальный профиль: Мария' }).click();
  await page.getByRole('button', { name: 'Сбросить демоданные' }).click();
  await page.getByRole('button', { name: 'Подтвердить сброс' }).click();
  await expect(bell(page)).toHaveAccessibleName('Уведомления, непрочитанных: 3');
  await page.locator('.topbar .project').click();
  await page.locator('#project-picker').getByRole('button', { name: 'Лаборатория' }).click();
  await bell(page).click();
  await expect(panel(page)).toContainText('Новых уведомлений нет');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Локальный профиль: Мария' }).click();
  await page.getByRole('button', { name: 'Сменить профиль' }).click();
  await page.getByRole('combobox', { name: 'Локальный профиль' }).selectOption({ label: 'София' });
  await page.getByRole('button', { name: 'Войти локально' }).click();
  await page.getByRole('button', { name: /^AI-native PDLC тренер/ }).click();
  await bell(page).click();
  await expect(panel(page).getByRole('listitem')).toHaveCount(3);
});

test('длинный список прокручивается внутри панели', async ({ page }) => {
  await page.addInitScript(() => {
    const proposals = Array.from({ length: 20 }, (_, index) => ({
      id: 'fixture-' + index, title: 'Проверка прокрутки ' + index, status: 'pending', author: 'Артём',
      proposed: 'Уточнить требования', reason: 'Согласовать критерии', taskIds: [], materialIds: []
    }));
    localStorage.setItem('ai-teamlead.team.v1:trainer:artem', JSON.stringify({ proposals }));
  });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await bell(page).click();
  const list = panel(page).getByRole('list');
  await expect(list.getByRole('listitem')).toHaveCount(24);
  const pagePosition = await page.evaluate(() => scrollY);
  const listPosition = await list.evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
  expect(listPosition).toBeGreaterThan(0);
  expect(await page.evaluate(() => scrollY)).toBe(pagePosition);
  await expect(readAll(page)).toBeInViewport();
});
