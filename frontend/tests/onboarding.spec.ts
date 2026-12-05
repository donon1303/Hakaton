import { expect, test, type Page } from '@playwright/test';
import { localWorkspaceKey } from '../src/data/useLocalWorkspace';

test.use({ storageState: { cookies: [], origins: [] } });

async function createProfile(page: Page, name: string) {
  await page.getByRole('link', { name: 'Начать работу' }).click();
  await page.getByRole('textbox', { name: 'Имя', exact: true }).fill(name);
  await page.getByRole('button', { name: 'Создать профиль' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Твои проекты');
}
async function newDraft(page: Page) {
  await page.getByRole('button', { name: '+ Создать проект' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Создание проекта');
}

test('чистый старт, компактный локальный вход и быстрый переход к FE-12', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Создавайте вместе/);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await page.getByRole('link', { name: 'Войти в аккаунт' }).click();
  await expect(page.getByText('На этом устройстве ещё нет локальных профилей.')).toBeVisible();
  await page.getByRole('link', { name: 'На экран приветствия' }).click();
  await page.getByRole('button', { name: 'Попробовать демоверсию' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Пока тебя не было, Артём');
  await page.getByRole('button', { name: 'Открыть задачу' }).click();
  await expect(page.locator('.task-detail-status')).toContainText('FE-12 · Доступна');
  await page.getByRole('button', { name: 'Профиль Артёма' }).click();
  await page.getByRole('button', { name: 'На экран приветствия' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Создавайте вместе/);
});

test('уточнение, подтверждение сведений, материалы и возобновление черновика', async ({ page }) => {
  await page.goto('/');
  await createProfile(page, 'Мария');
  await expect(page.getByText(/пока нет проектов/)).toBeVisible();
  await newDraft(page);
  await page.getByRole('button', { name: 'Далее' }).click();
  await expect(page.getByRole('alert')).toContainText('название проекта');
  await expect(page.getByRole('radio', { name: 'Вручную' })).toBeChecked();
  await page.getByLabel('Сроки', { exact: true }).fill('До конца семестра');
  await page.getByText('С помощью ИИ', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Расскажи о своей идее' })).toBeVisible();
  await expect(page.getByLabel('Название проекта', { exact: true })).toHaveCount(0);
  const description = page.getByRole('textbox', { name: 'Описание проекта' });
  await page.getByRole('button', { name: 'У меня есть идея' }).click();
  await expect(description).toHaveValue(/Этап: Есть только идея/);
  await description.fill('Название: Доска семинара\nЦель: Составить план занятий\nСроки: До пятницы');
  await page.getByRole('button', { name: 'Отправить описание' }).click();
  await expect(page.getByRole('log')).toContainText('На каком этапе проект сейчас?');
  await expect(page.getByRole('heading', { name: 'Расскажи о своей идее' })).toHaveCount(0);
  const pending = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).drafts[0], localWorkspaceKey);
  expect(pending.details.name).toBe('');
  expect(pending.suggestions.name).toBe('Доска семинара');
  await page.getByRole('button', { name: 'Сохранить и выйти' }).click();
  await page.reload();
  await page.getByRole('link', { name: /^Проект без названия/ }).click();
  await expect(page.getByRole('radio', { name: 'С помощью ИИ' })).toBeChecked();
  await expect(page.getByRole('log')).toContainText('На каком этапе проект сейчас?');
  await page.getByRole('button', { name: 'Проверить сведения' }).click();
  await expect(page.getByRole('textbox', { name: 'Название проекта', exact: true })).toHaveValue('Доска семинара');
  await expect(page.getByLabel('Сроки', { exact: true })).toHaveValue('До конца семестра');
  await expect(page.getByRole('button', { name: 'Применить предложение: Сроки' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Цель проекта', exact: true }).fill('Собрать материалы семинаров');
  await page.getByLabel('Текущий этап', { exact: true }).selectOption('Концепция уже сформирована');
  const upload = page.locator('#setup-attachments');
  await upload.setInputFiles([
    { name: 'ТЗ.md', mimeType: 'text/markdown', buffer: Buffer.from('Бинарные данные не сохраняются') },
    { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('unsupported') },
    { name: 'заметки.txt', mimeType: 'text/plain', buffer: Buffer.from('удалить') }
  ]);
  await expect(page.getByRole('alert')).toContainText('PDF, DOCX, TXT и MD');
  await expect(page.getByRole('list', { name: 'Прикреплённые материалы' })).toContainText('MD ·');
  await page.getByRole('button', { name: 'Удалить: заметки.txt' }).click();
  await expect(page.getByRole('textbox', { name: 'Ссылка на материал' })).toBeHidden();
  await page.getByRole('button', { name: 'Прикрепить материалы' }).click();
  await page.getByRole('button', { name: 'Добавить ссылку' }).click();
  await page.getByRole('textbox', { name: 'Ссылка на материал' }).fill('https://example.com/assignment');
  await page.getByRole('button', { name: 'Сохранить ссылку' }).click();
  await page.getByText('С помощью ИИ', { exact: true }).click();
  await expect(page.getByRole('list', { name: 'Прикреплённые материалы' })).toContainText('https://example.com/assignment');
  await page.getByRole('button', { name: 'Далее' }).click();
  await expect(page.getByRole('radio', { name: 'Вручную' })).toBeChecked();
  await page.getByRole('button', { name: 'Далее' }).click();
  await expect(page.getByRole('heading', { name: 'Соберём команду' })).toBeVisible();
  await page.getByRole('button', { name: 'Сохранить и выйти' }).click();
  await page.reload();
  await expect(page.getByLabel('Локальный профиль: Мария')).toBeVisible();
  await page.getByRole('link', { name: /^Доска семинара/ }).click();
  await expect(page.getByRole('heading', { name: 'Соберём команду' })).toBeVisible();
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await expect(page.getByLabel('Цель проекта', { exact: true })).toHaveValue('Собрать материалы семинаров');
  await expect(page.getByLabel('Текущий этап', { exact: true })).toHaveValue('Концепция уже сформирована');
  await expect(page.getByRole('list', { name: 'Прикреплённые материалы' })).toContainText('https://example.com/assignment');
  await expect(page.getByRole('list', { name: 'Прикреплённые материалы' })).not.toContainText('заметки.txt');
  await expect(page.getByRole('textbox', { name: 'Название проекта', exact: true })).toHaveValue('Доска семинара');
  const stored = await page.evaluate(key => localStorage.getItem(key), localWorkspaceKey);
  expect(stored).not.toContain('Бинарные данные не сохраняются');
  await page.getByRole('button', { name: 'Удалить: https://example.com/assignment' }).click();
  await expect(page.getByRole('list', { name: 'Прикреплённые материалы' })).not.toContainText('https://example.com/assignment');
  await expect(page.getByLabel('Сроки', { exact: true })).toHaveValue('До конца семестра');
});

test('приглашение, изоляция черновиков и сохранение после сброса демо', async ({ page }) => {
  await page.goto('/');
  await createProfile(page, 'Анна');
  await newDraft(page);
  await page.getByRole('textbox', { name: 'Название проекта', exact: true }).fill('Проект Анны');
  const annaDraft = page.url();
  await page.getByRole('button', { name: 'Сохранить и выйти' }).click();
  await newDraft(page);
  await page.getByRole('textbox', { name: 'Название проекта', exact: true }).fill('Второй черновик');
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await page.getByRole('textbox', { name: 'Код приглашения' }).fill('WRONG');
  await page.getByRole('button', { name: 'Присоединиться' }).click();
  await expect(page.getByRole('alert')).toContainText('Код не распознан');
  await page.getByRole('textbox', { name: 'Код приглашения' }).fill('TEAMLEAD-DEMO');
  await page.getByRole('button', { name: 'Присоединиться' }).click();
  await page.getByRole('button', { name: /AI-native PDLC тренер/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Пока тебя не было, Анна');
  await page.getByRole('button', { name: 'Локальный профиль: Анна' }).click();
  await page.getByRole('button', { name: 'Сбросить демоданные', exact: true }).click();
  await page.getByRole('button', { name: 'Подтвердить сброс' }).click();
  await page.getByRole('button', { name: 'Локальный профиль: Анна' }).click();
  await page.getByRole('button', { name: 'Твои проекты' }).click();
  await expect(page.getByRole('link', { name: /^Проект Анны/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Второй черновик/ })).toBeVisible();
  await page.getByRole('button', { name: 'На экран приветствия' }).click();
  await createProfile(page, 'Борис');
  await page.goto(annaDraft);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Твои проекты');
  await expect(page.getByRole('link', { name: /^Проект Анны/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /AI-native PDLC тренер/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'На экран приветствия' }).click();
  await page.getByRole('link', { name: 'Войти в аккаунт' }).click();
  await page.getByRole('combobox', { name: 'Локальный профиль', exact: true }).selectOption({ label: 'Анна' });
  await page.getByRole('button', { name: 'Войти локально' }).click();
  await page.getByRole('link', { name: /^Проект Анны/ }).click();
  await expect(page.getByRole('textbox', { name: 'Название проекта', exact: true })).toHaveValue('Проект Анны');
});
