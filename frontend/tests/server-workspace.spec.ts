import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const cors = {
  'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type,X-Demo-User-Id',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS'
};

// Deliberately different from the local demo: a mistaken fallback must fail a test.
const project = { id: 'project-1', name: 'Серверный проект', description: 'Внешняя сводка', stage: 'sprint' };
const user = { id: 'frontend', name: 'Ирина', role: 'frontend' };
const task = {
  id: 'FE-12', projectId: project.id, title: 'Задача с сервера', description: 'Описание', assignee: user,
  status: 'ready', statusLabel: 'Доступна', priority: 'high', dependsOn: ['decision-17'],
  unblockedBy: 'decision-17', availableBecause: 'Обновили контракт', nextStep: 'Проверить API',
  acceptanceCriteria: ['Приёмка без подмены', 'Видна ошибка'], result: null
};
function fixture() {
  const active = { ...task };
  const decision = { id: 'decision-17', title: 'Решение с сервера', description: 'Документ согласован',
    author: user, relatedTaskIds: [active.id], status: 'confirmed' };
  return {
    mode: 'ok', active, decision, writes: [] as string[], revision: 'r1', errors: [] as string[],
    recap: { user, project, decision, nextTask: active, sprint: null, throughEventId: 17,
      changes: [{ id: 'evt', createdAt: '2026-12-16T04:00:00Z', title: 'Новый контракт', decisionId: decision.id }],
      briefing: { status: 'ready', summary: 'Данные получены с сервера', unreadEventCount: 1 } }
  };
}
async function mock(page: Page) {
  const state = fixture();
  await page.route('**/api/**', async route => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = new URL(req.url()).pathname.replace('/api/', '');
    const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
    if (req.headers()['x-demo-user-id'] !== 'frontend') state.errors.push('identity');
    if (state.mode === 'offline') return reply({ error: { message: 'Остановлен на время проверки' } }, 503);
    if (state.mode === 'denied') return reply({ error: { message: 'Нет доступа' } }, 403);
    if (req.method() !== 'GET') state.writes.push(req.method() + ' ' + path);
    switch (path) {
      case 'health': return reply({ status: 'ok', identityMode: 'demo' });
      case 'projects': return reply([project]);
      case 'projects/project-1/recap': return reply(state.mode === 'invalid' ? {} : state.recap);
      case 'projects/project-1/tasks': return reply([state.active]);
      case 'decisions/decision-17': return reply(state.decision);
      case 'tasks/FE-12': {
        if (req.method() === 'PATCH') state.active.status = req.postDataJSON().status;
        return reply(state.active);
      }
      case 'tasks/FE-12/submissions': return reply([{ id: state.revision, taskId: state.active.id, submittedBy: user.id,
        description: 'Версия ' + state.revision, createdAt: '2026-12-16T04:00:00Z' }]);
      case 'chat/messages': return reply({ conversationId: 'one', message: { text: 'Совет, а не приказ',
        sources: [], evidence: { confirmedDecisions: [state.decision], unconfirmedDecisions: [{ title: 'Другой подход' }] } } });
      default: state.errors.push(path); return reply({}, 404);
    }
  });
  return state;
}

test('без API нет тихой подмены; при потере связи показан последний снимок, при 403 он скрыт', async ({ page }) => {
  const state = await mock(page);
  state.mode = 'offline';
  await page.goto('/#/server');
  await expect(page.getByRole('alert')).toContainText('503');
  await expect(page.locator('.memory')).toHaveCount(0);
  state.mode = 'ok';
  await button(page, 'Повторить подключение').click();
  await expect(page.locator('.server h1')).toHaveText('Пока тебя не было, Ирина');
  await expect(page.locator('.memory')).toBeVisible();
  state.mode = 'offline';
  await button(page, 'Обновить данные').click();
  await expect(page.getByRole('alert')).toContainText('Изменения отключены');
  await expect(button(page, 'Отметить прочитанным')).toBeDisabled();
  await expect(button(page, 'Подготовить задание агенту')).toBeDisabled();
  state.mode = 'denied';
  await button(page, 'Обновить данные').click();
  await expect(page.getByRole('alert')).toContainText('403');
  await expect(page.locator('.memory')).toHaveCount(0);
  await button(page, 'Открыть локальное демо').click();
  await expect(page.locator('h1')).toHaveText('Пока тебя не было, Артём');
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('ошибочный контракт не вызывает белый экран; подсказка не считается решением', async ({ page }) => {
  const state = await mock(page);
  state.mode = 'invalid';
  await page.goto('/#/server');
  await expect(page.getByRole('alert')).toContainText('неизвестном формате');
  state.mode = 'ok';
  await button(page, 'Повторить подключение').click();
  await link(page, 'Спросить ИИ').click();
  await button(page, 'С чего мне начать?').click();
  await button(page, 'Отправить').click();
  const log = page.getByRole('log');
  await expect(log).toContainText('Предложение ИИ');
  await expect(log).toContainText('Подтверждено: Решение с сервера');
  await expect(log).toContainText('Ждёт решения: Другой подход');
  await link(page, 'Мои задачи').click();
  await link(page, 'ИИ-тимлид').click();
  await expect(log).toContainText('Совет, а не приказ');
  expect(state.writes).toEqual(['POST chat/messages']);
  expect(state.errors).toEqual([]);
});

test('приёмка требует отметок и не подтверждает новую версию результата автоматически', async ({ page }) => {
  const state = await mock(page);
  state.active.status = 'review';
  await page.goto('/#/server/tasks/FE-12');
  await button(page, 'Завершить задачу').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Версия r1');
  const accept = button(page, 'Подтвердить вручную');
  await expect(accept).toBeDisabled();
  for (const check of await dialog.getByRole('checkbox').all()) await check.check();
  state.revision = 'r2';
  await accept.click();
  await expect(page.getByRole('alert')).toContainText('задача изменилась');
  await expect(page.locator('.server-result')).toContainText('Версия r2');
  expect(state.writes).toEqual([]);
  await button(page, 'Завершить задачу').click();
  await expect(accept).toBeDisabled();
  for (const check of await dialog.getByRole('checkbox').all()) await check.check();
  await accept.click();
  await expect(page.locator('.server-status')).toHaveText('Готово');
  expect(state.writes).toEqual(['PATCH tasks/FE-12']);
  expect(state.errors).toEqual([]);
});

test('граф и быстрый переход с клавиатуры ведут к нужным задачам без обращения к API', async ({ page }) => {
  const hits: string[] = [];
  await page.route('**/api/**', route => { hits.push(route.request().url()); return route.abort(); });
  await page.goto('/');
  await page.locator('[data-node="change"]').click();
  await expect(page.getByRole('dialog', { name: 'Что изменилось' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  const input = page.getByRole('combobox');
  await input.fill('несуществующая задача');
  await expect(page.getByRole('dialog')).toContainText('Ничего не найдено');
  await input.fill('fe-13');
  await input.press('Enter');
  await expect(page).toHaveURL(/#\/tasks\/FE-13/);
  await link(page, 'Главная').click();
  await page.locator('[data-node="result"]').click();
  await expect(page).toHaveURL(/#\/tasks\/FE-12/);
  expect(hits).toEqual([]);
});

test('серверная сводка: 13-дюймовое окно и мобильные ширины без горизонтальной прокрутки', async ({ page }) => {
  const state = await mock(page);
  state.active.statusLabel = 'Разблокирована';
  await page.goto('/#/server');
  await expect(page.locator('.server .memory')).toBeVisible();
  for (const [width, height] of [[1470,805],[1280,800],[1024,768],[960,660],[390,844],[360,760]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.evaluate(() => {
      const box = (name: string) => document.querySelector<HTMLElement>(name)!.getBoundingClientRect();
      return {
        viewport: document.documentElement.scrollWidth, canvas: innerWidth,
        gap: innerWidth <= 540 ? box('.node-result').top - box('.mind').bottom
          : box('.node-result').left - box('.mind').right,
        action: box('.server-brief .task-primary').bottom
      };
    });
    expect(layout.viewport, String(width)).toBeLessThanOrEqual(layout.canvas + 1);
    expect(layout.gap, String(width)).toBeGreaterThan(0);
    if (width >= 1280) expect(layout.action).toBeLessThanOrEqual(height);
  }
  expect(state.errors).toEqual([]);
});
test('после перезапуска сохраняется только выбор сервера; выход возвращает прежнее демо', async ({ page }) => {
  const state = await mock(page);
  await page.goto('/#/');
  await expect(page.locator('h1')).toHaveText('Пока тебя не было, Артём');
  await link(page, 'Локальное демо').click();
  await expect(page.locator('.server h1')).toHaveText('Пока тебя не было, Ирина');

  state.mode = 'offline';
  // Новый запуск Electron, как и эта навигация, открывает URL без hash.
  await page.goto('/');
  await expect(page).toHaveURL(/#\/server$/);
  await expect(page.getByRole('alert')).toContainText('503');
  await expect(page.locator('.memory')).toHaveCount(0);

  await link(page, 'Выйти').click();
  await expect(page.locator('h1')).toHaveText('Пока тебя не было, Артём');
  await page.goto('/');
  await expect(page.locator('.server')).toHaveCount(0);
  expect(state.writes).toEqual([]);
});

test('сервер может отключиться без смены сети: статус обновится и запись недоступна до синхронизации', async ({ page }) => {
  const state = await mock(page);
  await page.goto('/#/server/tasks/FE-12');
  const badge = page.locator('.workspace-source');
  await expect(badge).toContainText('Сервер · Демо');
  await expect(button(page, 'Взять в работу')).toBeEnabled();
  state.mode = 'offline';
  await expect(badge).toHaveText('Нет связи', { timeout: 8_500 });
  await expect(page.getByRole('alert')).toContainText('Изменения отключены');
  await expect(button(page, 'Взять в работу')).toBeDisabled();
  state.mode = 'ok';
  await expect(badge).toContainText('Сервер · Демо', { timeout: 8_500 });
  await expect(button(page, 'Взять в работу')).toBeEnabled();
  expect(state.writes).toEqual([]);
});

test('браузер сигнализирует offline: индикатор погаснет без ожидания heartbeat', async ({ page, context }) => {
  const state = await mock(page);
  await page.goto('/#/server/tasks/FE-12');
  const badge = page.locator('.workspace-source');
  await expect(badge).toContainText('Сервер · Демо');
  await context.setOffline(true);
  await expect(badge).toHaveText('Нет связи', { timeout: 2_000 });
  await expect(page.getByRole('alert')).toContainText('Устройство не в сети');
  await expect(button(page, 'Взять в работу')).toBeDisabled();
  await context.setOffline(false);
  await expect(badge).toContainText('Сервер · Демо', { timeout: 8_500 });
  expect(state.writes).toEqual([]);
});

test('причина серверной задачи открывается только в её карточке и использует данные API', async ({ page }) => {
  const state = await mock(page);
  await page.goto('/#/server');
  await expect(page.locator('.memory')).toBeVisible();
  await expect(button(page, 'Почему задача доступна?')).toHaveCount(0);
  await link(page, 'Открыть задачу').click();
  const why = button(page, 'Почему задача доступна?');
  await why.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Почему задача доступна?' })).toContainText('Обновили контракт');
  await page.keyboard.press('Escape');
  await expect(why).toBeFocused();
  expect(state.writes).toEqual([]);
});
