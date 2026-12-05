import { expect, test, type Page } from '@playwright/test';
import { blankDraft, initialPlan, projectStages } from '../src/data/onboarding';

test.use({ storageState: { cookies: [], origins: [] } });

const next = (page: Page) => page.getByRole('button', { name: 'Далее', exact: true }).click();
const welcome = (page: Page) => page.getByRole('button', { name: 'На экран приветствия' }).click();

async function createProfile(page: Page, name: string) {
  await page.getByRole('link', { name: 'Начать работу' }).click();
  await page.getByRole('textbox', { name: 'Имя', exact: true }).fill(name);
  await page.getByRole('button', { name: 'Создать профиль' }).click();
}
async function createDraft(page: Page, name: string) {
  await page.getByRole('button', { name: '+ Создать проект' }).click();
  await page.getByRole('textbox', { name: 'Название проекта', exact: true }).fill(name);
  await page.getByRole('textbox', { name: 'Цель проекта', exact: true }).fill('Собрать материалы курса');
  await page.getByRole('combobox', { name: 'Текущий этап' }).selectOption('Концепция уже сформирована');
  await next(page);
  await expect(page.getByRole('heading', { name: 'Соберём команду' })).toBeVisible();
}
async function openProfile(page: Page, name: string) {
  await page.getByRole('link', { name: 'Войти в аккаунт' }).click();
  await page.getByRole('combobox', { name: 'Локальный профиль' }).selectOption({ label: name });
  await page.getByRole('button', { name: 'Войти локально' }).click();
}

test('предварительные планы зависят от исходного состояния проекта', () => {
  const draft = blankDraft('new', 'owner');
  const expected = ['проблему', 'требования', 'гипотезы', 'состояние', 'соответствие'];
  for (const [index, stage] of projectStages.entries()) {
    expect(initialPlan({ ...draft, details: { ...draft.details, stage } })).toContain(expected[index]);
  }
});

test('запуск без команды, свои настройки и переключение со сбросом демо', async ({ page }) => {
  await page.goto('/');
  await createProfile(page, 'Полина');
  await page.getByRole('textbox', { name: 'Код приглашения' }).fill('TEAMLEAD-DEMO');
  await page.getByRole('button', { name: 'Присоединиться' }).click();
  await createDraft(page, 'Лаборатория');
  await page.getByRole('button', { name: 'Продолжить самостоятельно' }).click();
  await page.getByRole('button', { name: 'Пропустить этот шаг' }).click();
  await expect(page.getByRole('heading', { name: 'Как будем работать?' })).toBeVisible();
  await page.getByText('Автономный', { exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Самостоятельно изменять задачи' })).not.toBeChecked();
  await page.getByText('Минимальная', { exact: true }).click();
  await page.getByText('Пошагово', { exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить и выйти' }).click();
  await page.reload();
  await page.getByRole('link', { name: /^Лаборатория/ }).click();
  await expect(page.getByRole('radio', { name: 'Автономный' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Пошагово', exact: false })).toBeChecked();
  await next(page);
  await expect(page.getByRole('heading', { name: 'Всё готово к старту' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Распределение ролей/ })).toContainText('Этап пропущен');
  await page.getByRole('button', { name: 'Изменить план' }).click();
  await page.getByRole('textbox', { name: 'Предложенные действия' }).fill('Подготовить материалы к встрече.');
  await page.getByRole('button', { name: 'Готово', exact: true }).click();
  await page.getByRole('button', { name: 'Начать работу', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Лаборатория');
  await expect(page.getByText('Подготовить материалы к встрече.')).toBeVisible();
  await expect(page.getByText(/FE-12/)).toHaveCount(0);
  await page.getByRole('link', { name: 'Мои задачи' }).click();
  await expect(page.getByText(/пока нет задач/)).toBeVisible();
  await page.getByRole('link', { name: 'Проект' }).click();
  await page.getByRole('tab', { name: 'Коллективная память' }).click();
  await expect(page.getByText('В памяти проекта пока нет материалов.')).toBeVisible();
  await page.getByRole('link', { name: 'Команда' }).click();
  await page.getByRole('button', { name: /ИИ-тимлид.*Интеллектуальный/ }).click();
  await expect(page.getByRole('radio', { name: 'Минимальная' })).toBeChecked();
  const picker = () => page.locator('#project-picker');
  await page.locator('.topbar .project').click();
  await picker().getByRole('button', { name: 'AI-native PDLC тренер' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Пока тебя не было, Полина');
  await page.getByRole('button', { name: 'Локальный профиль: Полина' }).click();
  await page.getByRole('button', { name: 'Сбросить демоданные', exact: true }).click();
  await page.getByRole('button', { name: 'Подтвердить сброс' }).click();
  await page.locator('.topbar .project').click();
  await picker().getByRole('button', { name: 'Лаборатория' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Лаборатория');
  await expect(page.getByText('Подготовить материалы к встрече.')).toBeVisible();
  await page.locator('.topbar .project').click();
  await picker().getByRole('button', { name: 'Твои проекты' }).click();
  await expect(page.getByRole('button', { name: /^Лаборатория/ })).toHaveCount(1);
});

test('приглашение, собственный профиль и несколько подтверждённых ролей', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await createProfile(page, 'Организатор');
  await page.getByRole('button', { name: 'Локальный профиль: Организатор' }).click();
  await page.getByRole('button', { name: 'Мой профиль', exact: true }).click();
  await page.getByRole('button', { name: '+ Добавить навык', exact: true }).click();
  await page.getByLabel('Поиск навыков').fill('React');
  await page.getByLabel('Поиск навыков').press('Enter');
  await page.getByRole('button', { name: 'Указать позже', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await createDraft(page, 'Практикум');
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await page.locator('#setup-attachments').setInputFiles({
    name: 'Требования.md', mimeType: 'text/markdown', buffer: Buffer.from('Условия семинара')
  });
  await next(page);
  await expect(page.getByLabel('Навыки', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Участники проекта' })).toContainText('Организатор проекта · Ты');
  await page.getByRole('button', { name: 'Пригласить участника' }).click();
  await expect(page.getByText(/вводит код в разделе/)).toBeVisible();
  const code = await page.getByRole('textbox', { name: 'Код приглашения' }).inputValue();
  await page.getByRole('button', { name: 'Скопировать код' }).click();
  await expect(page.getByText('Код скопирован.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
  const privateDraft = page.url();
  await page.getByRole('button', { name: 'Сохранить и выйти' }).click();
  await welcome(page);
  await createProfile(page, 'Участник');
  await page.getByRole('textbox', { name: 'Код приглашения' }).fill(code);
  await page.getByRole('button', { name: 'Присоединиться' }).click();
  await expect(page.getByText('Ожидает запуска')).toBeVisible();
  await page.getByText('Мой профиль в проекте').click();
  await page.getByLabel('Предпочтительная роль').fill('Аналитик');
  await page.goto(privateDraft);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Твои проекты');
  await expect(page.getByText('Практикум', { exact: true })).toHaveCount(0);
  await welcome(page);
  await openProfile(page, 'Организатор');
  await page.getByRole('link', { name: /^Практикум/ }).click();
  await expect(page.getByRole('textbox', { name: 'Код приглашения' })).toHaveValue(code);
  await expect(page.getByRole('list', { name: 'Участники проекта' }).getByRole('listitem')).toHaveCount(2);
  await next(page);
  await page.getByRole('button', { name: 'Принять роль для Организатор' }).click();
  await page.getByRole('button', { name: 'Принять роль для Участник' }).click();
  await page.getByRole('button', { name: '+ Добавить роль Организатор' }).click();
  await page.getByRole('textbox', { name: 'Название: Роль 2 · Организатор' }).fill('Координатор');
  await page.getByRole('textbox', { name: 'Зона ответственности: Роль 2 · Организатор', exact: true }).fill('Подготовка встреч');
  await next(page);
  await next(page);
  await page.getByRole('button', { name: 'Начать работу', exact: true }).click();
  await page.getByRole('link', { name: 'ИИ-тимлид', exact: true }).click();
  const message = page.getByRole('textbox', { name: 'Сообщение', exact: true });
  await message.fill('Личный вопрос организатора');
  await message.press('Enter');
  await expect(page.getByRole('log')).toContainText('Личный вопрос организатора');
  await page.getByRole('link', { name: 'Команда' }).click();
  await expect(page.getByRole('button', { name: /Организатор.*Frontend-разработчик.*Координатор/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Участник.*Аналитик/ })).toBeVisible();
  await page.locator('.topbar .project').click();
  await page.locator('#project-picker').getByRole('button', { name: 'Твои проекты' }).click();
  await welcome(page);
  await openProfile(page, 'Участник');
  await page.getByRole('button', { name: /^Практикум/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Практикум');
  await page.getByRole('link', { name: 'Команда' }).click();
  await expect(page.getByRole('button', { name: /Участник.*Ты.*Аналитик/ })).toBeVisible();
  await page.getByRole('link', { name: 'Проект', exact: true }).click();
  await page.getByRole('tab', { name: 'Коллективная память' }).click();
  await page.getByRole('button', { name: /Требования\.md/ }).click();
  await expect(page.getByRole('heading', { name: 'Требования.md' })).toBeVisible();
  await page.getByRole('link', { name: 'ИИ-тимлид', exact: true }).click();
  await page.getByRole('button', { name: 'История диалогов' }).click();
  await expect(page.getByRole('complementary', { name: 'История диалогов' })).toContainText('пока нет сохранённых диалогов');
});
