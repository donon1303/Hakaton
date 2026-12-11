import { expect, test, type Page } from '@playwright/test';
import { taskProgressKey } from '../src/data/workspaceStorage';
import { portfolioPrefix } from '../src/data/contributionPortfolio';
import { localWorkspaceKey } from '../src/data/useLocalWorkspace';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Мой вклад', exact: true });
const work = (page: Page, title: string) => dialog(page).getByRole('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const switchTab = (page: Page, tab: 'История' | 'Портфолио') => dialog(page).getByRole('tab', { name: tab }).click();
async function open(page: Page, profile = 'Профиль Артёма') {
  await button(page, profile).click();
  await button(page, 'Мой вклад').click();
  return dialog(page);
}
async function filter(page: Page, label: RegExp, option: string) {
  await dialog(page).getByRole('button', { name: label }).click();
  await dialog(page).getByRole('option', { name: option, exact: true }).click();
}

test('история открывается поверх исходного экрана, поддерживает фильтры, источники и отзыв', async ({ page }) => {
  await page.goto('/#/project?tab=memory');
  const before = page.url();
  const panel = await open(page);
  await expect(panel.getByRole('tab', { name: 'История' })).toHaveAttribute('aria-selected', 'true');
  await expect(panel).toContainText('Демонстрационные данные');
  const timeline = panel.getByRole('region', { name: 'Хронология вклада' });
  const detail = panel.getByRole('region', { name: 'Подробности работы' });
  await expect(timeline.getByRole('listitem')).toHaveCount(6);
  await expect(detail).toContainText('Личная благодарность');
  await button(page, 'Сценарии проверки · демо').click();
  await expect(page.getByRole('dialog', { name: 'Сценарии проверки · демо' })).toContainText('индикатор');
  await page.keyboard.press('Escape');
  await timeline.getByRole('button', { name: /Первый макет карты корпусов/ }).click();
  await expect(detail).toContainText('Приёмка отозвана');
  await expect(detail).toContainText('Благодарностей пока нет');
  await filter(page, /^Проект Все проекты/, 'Навигатор кампуса');
  await filter(page, /^Тип вклада Все типы/, 'Артефакты');
  await expect(timeline.getByRole('listitem')).toHaveCount(2);
  const search = panel.getByRole('searchbox', { name: 'Поиск по истории' });
  await search.fill('несуществующее');
  await expect(panel.getByText('По запросу ничего не найдено')).toBeVisible();
  await switchTab(page, 'Портфолио');
  await expect(panel.getByRole('region', { name: 'Проекты портфолио' }).getByRole('listitem')).toHaveCount(3);
  await expect(panel).not.toContainText('Личная благодарность');
  await expect(panel).not.toContainText('Первый макет карты корпусов');
  await panel.getByRole('button', { name: /Лаборатория данных/ }).click();
  await expect(work(page, 'Тестовая таблица для импорта')).toContainText('Делегирование ИИ-агенту');
  await switchTab(page, 'История');
  await expect(search).toHaveValue('несуществующее');
  await switchTab(page, 'Портфолио');
  await panel.getByRole('button', { name: 'Закрыть окно' }).click();
  expect(page.url()).toBe(before);
  await open(page);
  await expect(panel.getByRole('tab', { name: 'Портфолио' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  expect(page.url()).toBe(before);
});

test('профессиональное описание, скрытие и кейс сохраняются отдельно от истории', async ({ page }) => {
  await page.goto('/');
  const panel = await open(page);
  await switchTab(page, 'Портфолио');
  const actions = work(page, 'Состояния списка проектов');
  await actions.getByRole('button', { name: 'Редактировать описание' }).click();
  const editor = page.getByRole('dialog', { name: 'Профессиональное описание' });
  const field = editor.getByRole('textbox', { name: 'Описание для портфолио' });
  await field.fill('Профессиональное описание состояний.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Отказаться от изменений?' })).toBeVisible();
  await button(page, 'Продолжить редактирование').click();
  await expect(field).toHaveValue('Профессиональное описание состояний.');
  await editor.getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(page.getByRole('dialog', { name: 'Отказаться от изменений?' })).toBeVisible();
  await button(page, 'Продолжить редактирование').click();
  await expect(field).toHaveValue('Профессиональное описание состояний.');
  const unload = page.waitForEvent('dialog', { predicate: prompt => prompt.type() === 'beforeunload', timeout: 5000 });
  await page.evaluate(() => { setTimeout(() => location.reload(), 0); });
  await (await unload).dismiss();
  await expect(field).toHaveValue('Профессиональное описание состояний.');
  await button(page, 'Сохранить').click();
  await expect(actions).toContainText('Профессиональное описание состояний.');
  await button(page, 'Создать кейс').click();
  await page.getByLabel('Название кейса').fill('Кейс проверки интерфейса');
  await page.getByRole('checkbox', { name: 'Состояния списка проектов' }).check();
  await page.getByRole('checkbox', { name: 'Чек-лист проверки API' }).check();
  await button(page, 'Сохранить').click();
  await expect(button(page, 'Кейс проверки интерфейса')).toBeVisible();
  await actions.getByRole('button', { name: 'Скрыть работу' }).click();
  await expect(actions).toHaveCount(0);
  await button(page, 'Кейс проверки интерфейса').click();
  const caseDialog = page.getByRole('dialog', { name: 'Кейс проверки интерфейса' });
  await expect(caseDialog.getByRole('listitem')).toHaveCount(1);
  await expect(caseDialog).toContainText('Чек-лист проверки API');
  await expect(caseDialog).not.toContainText('Состояния списка проектов');
  await page.keyboard.press('Escape');
  await switchTab(page, 'История');
  await expect(panel).toContainText('Состояния списка проектов');
  await expect(panel).not.toContainText('Профессиональное описание состояний.');
  await page.reload();
  await open(page);
  await switchTab(page, 'Портфолио');
  await expect(actions).toHaveCount(0);
  await panel.getByRole('checkbox', { name: 'Показать скрытые' }).check();
  await actions.getByRole('button', { name: 'Восстановить' }).click();
  await expect(actions.getByRole('button', { name: 'Скрыть работу' })).toBeVisible();
  await button(page, 'Кейс проверки интерфейса').click();
  await expect(caseDialog.getByRole('listitem')).toHaveCount(2);
  await expect(caseDialog).toContainText('Профессиональное описание состояний.');
});

test('новому локальному профилю недоступны примеры и настройки демогостя', async ({ page }) => {
  await page.goto('/');
  await open(page);
  await switchTab(page, 'Портфолио');
  await work(page, 'Состояния списка проектов').getByRole('button', { name: 'Редактировать описание' }).click();
  await page.getByRole('textbox', { name: 'Описание для портфолио' }).fill('Личное описание демогостя.');
  await button(page, 'Сохранить').click();
  await expect(dialog(page)).toContainText('Личное описание демогостя.');
  await expect(page.getByRole('dialog', { name: 'Профессиональное описание' })).toHaveCount(0);
  await button(page, 'Создать кейс').click();
  await page.getByLabel('Название кейса').fill('Личный кейс демогостя');
  await page.getByRole('checkbox', { name: 'Состояния списка проектов' }).check();
  await page.getByRole('checkbox', { name: 'Чек-лист проверки API' }).check();
  await button(page, 'Сохранить').click();
  await expect(button(page, 'Личный кейс демогостя')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Закрыть окно' }).click();
  await button(page, 'Профиль Артёма').click();
  await button(page, 'Выйти').click();
  await page.getByRole('link', { name: 'Начать работу', exact: true }).click();
  await page.getByRole('textbox', { name: 'Имя', exact: true }).fill('Мария');
  await button(page, 'Создать профиль').click();
  const panel = await open(page, 'Локальный профиль: Мария');
  await expect(panel.getByText('История пока пуста')).toBeVisible();
  await expect(panel).not.toContainText('Личная благодарность');
  await switchTab(page, 'Портфолио');
  await expect(panel.getByText('Портфолио пока пусто')).toBeVisible();
  await expect(panel).not.toContainText('Маршрут к аудитории');
  await expect(panel).not.toContainText('Личное описание демогостя.');
  await expect(panel).not.toContainText('Личный кейс демогостя');
});

test('вкладки восстанавливают прокрутку, а окно помещается при изменении масштаба', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await button(page, 'Профиль Артёма').click();
  await button(page, 'Настройки').click();
  await button(page, 'Внешний вид').click();
  await page.getByRole('button', { name: /Масштаб интерфейса/ }).click();
  await page.getByRole('option', { name: '125%' }).click();
  await page.keyboard.press('Escape');
  const panel = await open(page);
  const history = panel.getByRole('region', { name: 'Хронология вклада' });
  const portfolio = panel.getByRole('region', { name: 'Работы проекта' });
  const top = (region: typeof history) => region.evaluate(element => element.scrollTop);
  await history.evaluate(element => { element.scrollTop = 160; });
  const historyTop = await top(history);
  expect(historyTop).toBeGreaterThan(0);
  await switchTab(page, 'Портфолио');
  await portfolio.evaluate(element => { element.scrollTop = 195; });
  const portfolioTop = await top(portfolio);
  expect(portfolioTop).toBeGreaterThan(0);
  await switchTab(page, 'История');
  await expect.poll(() => top(history)).toBe(historyTop);
  await switchTab(page, 'Портфолио');
  await expect.poll(() => top(portfolio)).toBe(portfolioTop);
  await page.keyboard.press('Escape');
  await open(page);
  await expect.poll(() => top(portfolio)).toBe(portfolioTop);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(panel.getByRole('button', { name: 'Закрыть окно' })).toBeInViewport({ ratio: 1 });
  await expect(panel.getByText('Видно только мне')).toBeInViewport({ ratio: 1 });
});

test('ошибка чтения истории оставляет исходные данные и доступные записи', async ({ page }) => {
  await page.goto('/');
  const key = taskProgressKey('artem', 'trainer');
  await page.evaluate(key => localStorage.setItem(key, '{незавершённая запись'), key);
  const panel = await open(page);
  await expect(panel.getByRole('alert')).toContainText('Часть данных не загрузилась');
  await expect(panel.getByRole('button', { name: /Состояния списка проектов/ })).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe('{незавершённая запись');
});

test('приёмка FE-12 сохраняет версии, исключает дубли и убирает отозванное из кейса', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Открыть задачу').click();
  await button(page, 'Начать выполнение').click();
  await button(page, 'Прикрепить результат').click();
  await page.getByRole('textbox', { name: 'Описание выполненной работы' }).fill('Подключил API проектов.');
  await page.getByRole('textbox', { name: 'Код или текстовый результат' }).fill('Тестовый ответ API.');
  await button(page, 'Сохранить результат').click();
  await button(page, 'Проверить результат').click();
  const review = page.getByRole('region', { name: 'Ручная приёмка' });
  for (const select of await review.getByRole('combobox').all()) await select.selectOption('passed');
  await button(page, 'Завершить задачу').click();
  const panel = await open(page);
  const entry = panel.getByRole('button', { name: /^FE-12 — Подключить API проектов/ });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(panel).toContainText('Подключил API проектов.');
  await switchTab(page, 'Портфолио');
  await expect(work(page, 'Подключить API проектов')).toContainText('Не подтверждён');
  await button(page, 'Создать кейс').click();
  await page.getByLabel('Название кейса').fill('Кейс интеграции FE-12');
  await page.getByRole('checkbox', { name: 'Подключить API проектов' }).check();
  await page.getByRole('checkbox', { name: 'Чек-лист проверки API' }).check();
  await button(page, 'Сохранить').click();
  await expect(button(page, 'Кейс интеграции FE-12')).toBeVisible();
  await panel.getByRole('button', { name: 'Закрыть окно' }).click();
  const key = taskProgressKey('artem', 'trainer');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!)['FE-12'].contributionAcceptances.length, key)).toBe(1);
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data['FE-12'].status = 'in-review';
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.reload();
  await open(page);
  await expect(work(page, 'Подключить API проектов')).toHaveCount(0);
  await button(page, 'Кейс интеграции FE-12').click();
  const caseDialog = page.getByRole('dialog', { name: 'Кейс интеграции FE-12' });
  await expect(caseDialog.getByRole('listitem')).toHaveCount(1);
  await expect(caseDialog).not.toContainText('Подключить API проектов');
  await caseDialog.getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(caseDialog).toHaveCount(0);
  await switchTab(page, 'История');
  await expect(entry).toHaveCount(1);
  await expect(entry).toContainText('Приёмка отозвана');
  await panel.getByRole('button', { name: 'Закрыть окно' }).click();

  const deliver = async (version: number) => {
    await page.evaluate(({ key, version }) => {
      const data = JSON.parse(localStorage.getItem(key)!);
      const task = data['FE-12'];
      task.status = 'in-review';
      task.resultVersion = task.reviewVersion = version;
      if (version === 2) task.result.description = 'Обновил интеграцию во второй версии.';
      localStorage.setItem(key, JSON.stringify(data));
    }, { key, version });
    await page.goto('/#/tasks/FE-12');
    await page.reload();
    await button(page, 'Открыть ручную приёмку').click();
    await button(page, 'Завершить задачу').click();
  };
  await deliver(1);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!)['FE-12'].contributionAcceptances.length, key)).toBe(1);
  await deliver(2);
  await open(page);
  await expect(entry).toHaveCount(2);
  await entry.filter({ hasText: 'Приёмка отозвана' }).click();
  await expect(panel).toContainText('Подключил API проектов.');
  await entry.filter({ hasText: 'Подтверждено' }).click();
  await expect(panel).toContainText('Обновил интеграцию во второй версии.');
});

test('потеря локального доступа скрывает уже открытые материалы проекта', async ({ page, context }) => {
  const profile = { id: 'member', name: 'Мария', profileLabel: 'Локальный профиль: Мария', demoMembership: true };
  const workspace = { profiles: [profile], drafts: [], session: { mode: 'demo', profileId: profile.id } };
  await page.addInitScript(({ key, progressKey, workspace }) => {
    if (sessionStorage.getItem('contribution-access-seeded')) return;
    sessionStorage.setItem('contribution-access-seeded', 'true');
    localStorage.setItem(key, JSON.stringify(workspace));
    localStorage.setItem(progressKey, JSON.stringify({ 'FE-12': {
      contributionAcceptances: [{
        id: JSON.stringify(['trainer', 'FE-12', 1]), ownerId: workspace.profiles[0].id,
        project: { id: 'trainer', name: 'AI-native PDLC тренер' },
        type: 'task', title: 'Личный результат проекта', taskId: 'FE-12',
        version: 1, description: 'Архив приёмки', acceptedAt: '2026-12-11T07:37:00Z',
        materials: [{ id: 'private', title: 'Материал проекта', body: 'Закрытое содержимое проекта.' }], related: []
      }]
    } }));
  }, { key: localWorkspaceKey, progressKey: taskProgressKey(profile.id, 'trainer'), workspace });
  await page.goto('/');
  await open(page, profile.profileLabel);
  await button(page, 'Материал проекта').click();
  await expect(page.getByRole('dialog', { name: 'Материал проекта' })).toContainText('Закрытое содержимое проекта.');
  const other = await context.newPage();
  await other.goto('/#/projects');
  await other.evaluate(async workspace => {
    const journalPath = '/src/data/workspaceJournal.ts';
    const { saveAction } = await import(journalPath);
    const next = structuredClone(workspace);
    next.profiles[0].demoMembership = false;
    saveAction(workspace, workspace, next);
  }, workspace);
  await expect(page.getByRole('dialog', { name: 'Источник недоступен' })).toBeVisible();
  await expect(page.getByText('Закрытое содержимое проекта.')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toContainText('История пока пуста');
});

test('два окна сохраняют разные правки, а конфликт описания оставляет черновик', async ({ page, context }) => {
  const other = await context.newPage();
  async function editing(tab: Page, title: string) {
    await tab.goto('/');
    await open(tab);
    await switchTab(tab, 'Портфолио');
    await work(tab, title).getByRole('button', { name: 'Редактировать описание' }).click();
    return tab.getByRole('textbox', { name: 'Описание для портфолио' });
  }
  const field = await editing(page, 'Состояния списка проектов');
  const otherField = await editing(other, 'Чек-лист проверки API');
  await field.fill('Первое окно.');
  await otherField.fill('Второе окно.');
  await Promise.all([button(page, 'Сохранить').click(), button(other, 'Сохранить').click()]);
  await expect(dialog(page)).toContainText('Второе окно.');
  await expect(dialog(other)).toContainText('Первое окно.');
  for (const tab of [page, other]) {
    await work(tab, 'Состояния списка проектов').getByRole('button', { name: 'Редактировать описание' }).click();
  }
  await field.fill('Сохранённый вариант.');
  await otherField.fill('Несохранённый вариант.');
  await button(page, 'Сохранить').click();
  await button(other, 'Сохранить').click();
  await expect(other.getByRole('alert')).toContainText('изменилась в другом окне');
  await expect(otherField).toHaveValue('Несохранённый вариант.');
  const prefix = portfolioPrefix('artem', true);
  const descriptions = await page.evaluate(prefix => Object.keys(localStorage)
    .filter(key => key.startsWith(prefix + 'description:')).map(key => JSON.parse(localStorage.getItem(key)!)), prefix);
  expect(descriptions.sort()).toEqual(['Второе окно.', 'Сохранённый вариант.']);
});
