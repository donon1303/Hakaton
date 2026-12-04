import { expect, test } from '@playwright/test';
import { localWorkspaceKey } from '../src/data/useLocalWorkspace';

test('сброс требует подтверждения и затрагивает только текущий демопроект', async ({ page }) => {
  await page.goto('/#/tasks/FE-12');
  await page.evaluate(() => {
    localStorage.setItem('unrelated-settings', 'preserved');
    localStorage.setItem('ai-teamlead.tasks.v1:another-project:artem', 'preserved');
    localStorage.setItem('ai-teamlead.chat.v1:trainer:another-user', 'preserved');
    localStorage.setItem('ai-teamlead.team.v1:another-project:artem', 'preserved');
  });
  await page.getByRole('button', { name: 'Начать выполнение' }).click();
  await page.getByRole('button', { name: 'Прикрепить результат' }).click();
  await page.getByRole('textbox', { name: 'Описание выполненной работы' }).fill('Результат до сброса');
  await page.getByRole('button', { name: 'Сохранить результат' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/#/assistant');
  const input = page.getByRole('textbox', { name: 'Сообщение', exact: true });
  await input.fill('Диалог до сброса');
  await input.press('Enter');
  await expect(page.getByRole('log')).toContainText('Диалог до сброса');
  await page.goto('/#/team?tab=council');
  await page.getByRole('button', { name: /Повысить приоритет задачи FE-14/ }).click();
  await page.getByRole('button', { name: 'Поддержать' }).click();
  await page.getByRole('button', { name: '+ Новое предложение' }).click();
  await page.getByLabel('Название предложения').fill('Предложение до сброса');
  await page.getByLabel('Предлагаемое изменение').fill('Добавить проверку');
  await page.getByLabel('Обоснование').fill('Проверка сброса');
  await page.getByRole('button', { name: 'Создать предложение' }).click();
  await page.goto('/#/team?member=assistant');
  await page.getByText('Советник', { exact: true }).click();

  const profile = page.getByRole('button', { name: 'Профиль Артёма' });
  const reset = async () => {
    await profile.click();
    await page.getByRole('button', { name: 'Сбросить демоданные', exact: true }).click();
  };
  const confirm = page.getByRole('dialog', { name: 'Сбросить демоданные?' });
  const storage = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
  const before = await storage();
  await reset();
  await confirm.getByRole('button', { name: 'Отмена' }).click();
  expect(await storage()).toEqual(before);

  await reset();
  await confirm.getByRole('button', { name: 'Подтвердить сброс' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Пока тебя не было, Артём');
  expect(await storage()).toEqual({
    [localWorkspaceKey]: before[localWorkspaceKey],
    'unrelated-settings': 'preserved',
    'ai-teamlead.tasks.v1:another-project:artem': 'preserved',
    'ai-teamlead.chat.v1:trainer:another-user': 'preserved',
    'ai-teamlead.team.v1:another-project:artem': 'preserved'
  });

  await page.getByRole('button', { name: 'Открыть задачу' }).click();
  await expect(page.locator('.task-detail-status')).toContainText('FE-12 · Доступна');
  await page.getByRole('button', { name: 'Начать выполнение' }).click();
  await page.getByRole('button', { name: 'Прикрепить результат' }).click();
  const result = page.getByRole('textbox', { name: 'Описание выполненной работы' });
  await expect(result).toHaveValue('');
  await result.fill('Повторное прохождение');
  await page.getByRole('button', { name: 'Проверить результат' }).click();
  const review = page.getByRole('region', { name: 'Ручная приёмка' });
  for (const select of await review.getByRole('combobox').all()) await select.selectOption('passed');
  await review.getByRole('button', { name: 'Завершить задачу' }).click();
  await expect(page.locator('.task-detail-status')).toContainText('Завершена');

  await page.goto('/#/assistant');
  await page.getByRole('button', { name: 'История диалогов' }).click();
  await expect(page.getByRole('complementary', { name: 'История диалогов' })).toContainText('пока нет сохранённых диалогов');
  await page.goto('/#/team?member=assistant');
  await expect(page.getByRole('radio', { name: 'Управляемый' })).toBeChecked();
  await page.goto('/#/team?tab=council&item=council-demo-chat-priority');
  await expect(page.getByRole('region', { name: 'Подробности совета' })).toContainText('Позиций пока нет');
  await expect(page.getByRole('button', { name: /Предложение до сброса/ })).toHaveCount(0);
});

test('предыдущая версия локальных данных сохраняет результат без зачёта старых отметок', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('ai-teamlead.tasks.v1:trainer:artem', JSON.stringify({
    'FE-12': { status: 'in-review', mode: 'guided', step: 1,
      result: { description: 'Результат из предыдущей версии', output: '', link: '', comment: '' },
      reviews: Object.fromEntries(['projects', 'types', 'errors', 'loading'].map(id => [id, {
        status: 'passed', comment: id === 'projects' ? 'Комментарий из предыдущей версии' : ''
      }])) }
  })));
  await page.goto('/#/tasks/FE-12');
  await page.reload();
  await page.getByRole('button', { name: 'Открыть ручную приёмку' }).click();
  const review = page.getByRole('region', { name: 'Ручная приёмка' });
  await expect(review.getByRole('button', { name: 'Завершить задачу' })).toBeDisabled();
  await expect(review.getByRole('combobox').first()).toHaveValue('unchecked');
  await expect(review.getByRole('textbox', { name: 'Комментарий к проверке' }).first()).toHaveValue('Комментарий из предыдущей версии');
  await page.getByText('Приложенный результат', { exact: true }).click();
  await expect(page.getByLabel('Описание выполненной работы')).toHaveValue('Результат из предыдущей версии');
});
