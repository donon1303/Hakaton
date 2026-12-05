import { expect, test, type Page } from '@playwright/test';
import { personalMemoryKey } from '../src/data/personalMemory';
import { blankDraft } from '../src/data/onboarding';
import { localWorkspaceKey } from '../src/data/useLocalWorkspace';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const memoryDialog = (page: Page) => page.getByRole('dialog', { name: 'Персональная память', exact: true });
async function openMemory(page: Page, profile = 'Профиль Артёма') {
  await button(page, profile).click();
  await button(page, 'Персональная память ИИ').click();
  return memoryDialog(page);
}

test('категории, ручные записи, защита черновика и постоянное удаление демопримеров', async ({ page }) => {
  await page.goto('/');
  const memory = await openMemory(page);
  const records = memory.getByRole('list', { name: 'Записи персональной памяти' });
  const rowCount = (count: number) => expect(records.getByRole('listitem')).toHaveCount(count);
  await expect(memory).toContainText('Деморежим');
  await rowCount(6);
  await page.mouse.click(4, 4);
  await expect(memory).toBeVisible();
  const category = (name: string) => memory.getByRole('group', { name: 'Категории памяти' }).getByRole('button', { name, exact: true });
  for (const name of ['Предпочтения', 'Навыки и развитие', 'Стиль работы']) {
    await category(name).click();
    await rowCount(2);
  }
  await category('Все').click();
  await rowCount(6);

  const content = memory.getByRole('textbox', { name: 'Содержание записи' });
  const pick = async (name: string) => {
    await memory.getByRole('button', { name: /^Категория / }).click();
    await memory.getByRole('option', { name, exact: true }).click();
  };
  const first = await records.getByRole('listitem').first().locator('p').innerText();
  await button(page, 'Добавить').click();
  await button(page, 'Сохранить').click();
  await expect(memory.getByRole('alert')).toContainText('Введите содержание записи');
  await content.fill('  ' + first + '  ');
  await button(page, 'Сохранить').click();
  await expect(memory.getByRole('alert')).toContainText('Такая запись уже есть');
  await content.fill('Проверяю контракты перед интеграцией.');
  await pick('Навыки и развитие');
  await button(page, 'Сохранить').click();
  await rowCount(7);
  const added = records.getByRole('listitem').filter({ hasText: 'Проверяю контракты перед интеграцией.' });
  await expect(added).toContainText('Добавлено пользователем');

  await records.getByRole('button', { name: 'Редактировать запись: ' + first, exact: true }).click();
  await content.fill('Хочу видеть один короткий пример.');
  await pick('Стиль работы');
  await memory.getByRole('button', { name: /^Категория / }).click();
  await page.keyboard.press('Escape');
  await expect(memory.getByRole('listbox')).toHaveCount(0);
  await expect(content).toHaveValue('Хочу видеть один короткий пример.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Отменить изменения?' })).toBeVisible();
  await button(page, 'Продолжить редактирование').click();
  await button(page, 'Сохранить').click();
  const edited = records.getByRole('listitem').filter({ hasText: 'Хочу видеть один короткий пример.' });
  await expect(edited).toContainText('Уточнено пользователем');
  await expect(edited).toContainText('Демонстрационная запись');
  await expect(edited).toContainText('Стиль работы');

  await edited.getByRole('button', { name: /Редактировать запись/ }).click();
  await content.fill('Несохранённый текст');
  await memory.getByRole('button', { name: 'Закрыть окно' }).click();
  await button(page, 'Не сохранять').click();
  await expect(memory).toHaveCount(0);
  await openMemory(page);
  await expect(edited).toBeVisible();
  await edited.getByRole('button', { name: /Удалить запись/ }).click();
  await page.reload();
  await openMemory(page);
  await rowCount(6);
  await expect(memory).not.toContainText(first);
  await expect(edited).toHaveCount(0);
  await button(page, 'Очистить память').click();
  await page.keyboard.press('Escape');
  await rowCount(6);
  await button(page, 'Очистить память').click();
  await button(page, 'Очистить все записи').click();
  await expect(memory.getByText('Пока здесь пусто')).toBeVisible();
  await category('Стиль работы').click();
  await expect(memory.getByText('В этой категории пока пусто')).toBeVisible();
  await page.reload();
  await openMemory(page);
  await expect(memory.getByText('Пока здесь пусто')).toBeVisible();
});

test('память общая для проектов владельца, но закрыта для других профилей и командных сущностей', async ({ page }) => {
  const drafts = ['Лаборатория', 'Семинар'].map((name, index) => {
    const draft = blankDraft('project-' + index, 'owner');
    return { ...draft, active: true, details: { ...draft.details, name } };
  });
  await page.addInitScript(({ key, drafts }) => {
    if (sessionStorage.getItem('memory-test')) return;
    sessionStorage.setItem('memory-test', 'seeded');
    localStorage.setItem(key, JSON.stringify({
      profiles: [
        { id: 'owner', name: 'Мария', profileLabel: 'Локальный профиль: Мария', demoMembership: true,
          personal: { skills: 'React', about: 'Биография Марии' } },
        { id: 'member', name: 'София', profileLabel: 'Локальный профиль: София' }
      ],
      preferences: { 'profile:owner': { scale: 90, motion: 'minimal' } },
      drafts, session: { mode: 'project', profileId: 'owner', projectId: drafts[0].id }
    }));
  }, { key: localWorkspaceKey, drafts });
  await page.goto('/');
  const maria = 'Локальный профиль: Мария';
  const memory = await openMemory(page, maria);
  await expect(memory.getByText('Пока здесь пусто')).toBeVisible();
  const personal = 'Сначала показать мне небольшой разбор интерфейса.';
  const on = memory.getByRole('switch', { name: 'Персональная память ИИ' });
  await button(page, 'Добавить').click();
  await memory.getByRole('textbox', { name: 'Содержание записи' }).fill(personal);
  await button(page, 'Сохранить').click();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'ИИ-тимлид', exact: true }).click();
  const chat = page.getByRole('textbox', { name: 'Сообщение', exact: true });
  async function ask() {
    await chat.fill('Что ты помнишь обо мне?');
    await chat.press('Enter');
  }
  await ask();
  const memoryAnswer = page.getByRole('list', { name: 'Записи из персональной памяти' });
  await expect(memoryAnswer).toContainText(personal);
  await expect(page.getByRole('button', { name: 'Вынести на совет' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('ai-teamlead.chat.v1:project-0:owner'))).not.toContain(personal);

  await openMemory(page, maria);
  await on.uncheck();
  await expect(memory).toContainText(personal);
  await page.keyboard.press('Escape');
  await expect(memoryAnswer).toHaveCount(0);
  await ask();
  await expect(page.getByText(/Персональная память сейчас недоступна/)).toBeVisible();
  await page.getByRole('link', { name: 'Команда', exact: true }).click();
  await expect(page.getByRole('main')).not.toContainText(personal);
  await page.getByRole('link', { name: 'Проект', exact: true }).click();
  await page.getByRole('tab', { name: 'Коллективная память' }).click();
  await expect(page.getByRole('main')).not.toContainText(personal);

  async function project(name: string) {
    await page.locator('.topbar .project').click();
    await page.locator('#project-picker').getByRole('button', { name, exact: true }).click();
  }
  await project('Семинар');
  await openMemory(page, maria);
  await expect(on).not.toBeChecked();
  await expect(memory).toContainText(personal);
  await on.check();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'ИИ-тимлид', exact: true }).click();
  await ask();
  await expect(memoryAnswer).toContainText(personal);

  await project('AI-native PDLC тренер');
  const memoryKey = personalMemoryKey('owner', false);
  const snapshot = () => page.evaluate(({ workspace, memory }) => [localStorage.getItem(workspace), localStorage.getItem(memory)],
    { workspace: localWorkspaceKey, memory: memoryKey });
  const beforeReset = await snapshot();
  await button(page, maria).click();
  await button(page, 'Сбросить демоданные').click();
  await button(page, 'Подтвердить сброс').click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await snapshot()).toEqual(beforeReset);
  await openMemory(page, maria);
  await expect(memory).toContainText(personal);
  await page.keyboard.press('Escape');

  await button(page, maria).click();
  await button(page, 'Сменить профиль').click();
  await page.getByRole('combobox', { name: 'Локальный профиль' }).selectOption({ label: 'София' });
  await button(page, 'Войти локально').click();
  await openMemory(page, 'Локальный профиль: София');
  await expect(memory.getByText('Пока здесь пусто')).toBeVisible();
  await expect(memory).not.toContainText(personal);
});

test('длинный список прокручивается независимо, недоступный источник обозначен', async ({ page }) => {
  await page.addInitScript(key => {
    const date = '2026-12-05T09:00:00.000Z';
    const entries = Array.from({ length: 40 }, (_, index) => ({
      id: 'note-' + index, ownerId: 'artem', text: 'Запись для проверки прокрутки ' + (index + 1),
      category: 'workflow', createdAt: date, updatedAt: date,
      source: index === 0 ? { kind: 'task', id: 'missing-task', projectId: 'trainer' } : { kind: 'demo' }
    }));
    localStorage.setItem(key, JSON.stringify({ enabled: false, entries }));
  }, personalMemoryKey('artem', true));
  await page.goto('/');
  const memory = await openMemory(page);
  const close = memory.getByRole('button', { name: 'Закрыть окно' });
  await expect(memory.getByText('Источник недоступен')).toBeVisible();
  for (const [width, height] of [[1024,768],[1280,800],[1440,900],[1920,1080]]) {
    await page.setViewportSize({ width, height });
    const scroll = memory.locator('.memory-scroll');
    await expect(memory).toBeInViewport({ ratio: 1 });
    const position = await scroll.evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
    expect(position).toBeGreaterThan(0);
    await expect(memory.getByText('Запись для проверки прокрутки 40')).toBeInViewport();
    await expect(close).toBeInViewport({ ratio: 1 });
    await expect(button(page, 'Добавить')).toBeInViewport({ ratio: 1 });
    await expect(button(page, 'Очистить память')).toBeInViewport({ ratio: 1 });
    expect(await scroll.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});
