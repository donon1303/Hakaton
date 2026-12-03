import { expect, test } from '@playwright/test';

test('из главной до завершения FE-12 с сохранением поручения и результата', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Открыть задачу' }).click();
  await expect(page).toHaveURL(/#\/tasks\/FE-12$/);
  await expect(page.getByRole('link', { name: 'Мои задачи' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Подключить API проектов');
  for (const name of ['API согласован', 'Спецификация API']) {
    await page.getByRole('button', { name }).click();
    await expect(page.getByRole('dialog')).toContainText('Демонстрационный документ');
    await page.keyboard.press('Escape');
  }

  const criteria = page.getByRole('checkbox', { name: 'Получение списка проектов' });
  await criteria.check();
  await page.reload();
  await expect(criteria).toBeChecked();
  await page.getByRole('button', { name: 'Пошагово' }).click();
  await expect(page.getByRole('heading', { name: /Шаг 1 из 3/ })).toBeVisible();
  await page.getByRole('button', { name: 'Следующий шаг' }).click();
  await expect(page.getByRole('heading', { name: /Шаг 2 из 3/ })).toBeVisible();
  await page.getByRole('button', { name: 'Самостоятельно' }).click();
  await expect(page.getByText('Выбери способ выполнения самостоятельно.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Наставник', exact: true }).click();
  await expect(page.getByText('Создай API-клиент и проверь ответ сервера перед интеграцией.')).toBeVisible();
  await page.getByRole('button', { name: 'Подготовить задание агенту' }).click();
  const prompt = page.getByRole('textbox', { name: 'Текст поручения' });
  await expect(prompt).toHaveValue(/Критерии приёмки[\s\S]+Наставник/);
  await prompt.fill('Моё поручение для FE-12.');
  await page.getByRole('button', { name: 'Копировать' }).click();
  await expect(page.getByText('Поручение скопировано.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Моё поручение для FE-12.');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Главная' }).click();
  await page.getByRole('button', { name: 'Подготовить задание агенту' }).click();
  await expect(prompt).toHaveValue('Моё поручение для FE-12.');
  await page.getByRole('button', { name: 'Закрыть окно' }).click();

  await page.getByRole('button', { name: 'Начать выполнение' }).click();
  await page.getByRole('button', { name: 'Прикрепить результат' }).click();
  const description = page.getByRole('textbox', { name: 'Описание выполненной работы' });
  await description.fill('Добавил получение проектов.');
  await page.getByRole('textbox', { name: 'Код или текстовый результат' }).fill('Пример ответа для ручной проверки.');
  await page.getByRole('textbox', { name: 'Ссылка на коммит или Pull Request' }).fill('https://example.com/commit/123');
  await page.getByRole('textbox', { name: 'Комментарий', exact: true }).fill('Нужно сверить типы.');
  await page.getByRole('button', { name: 'Сохранить результат' }).click();
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button', { name: 'Прикрепить результат' }).click();
  await expect(description).toHaveValue('Добавил получение проектов.');
  await page.getByRole('button', { name: 'Проверить результат' }).click();
  const review = page.getByRole('region', { name: 'Ручная приёмка' });
  const complete = review.getByRole('button', { name: 'Завершить задачу' });
  await expect(complete).toBeDisabled();
  await expect(review.getByRole('combobox').nth(1)).toHaveValue('unchecked');
  await review.getByRole('combobox').nth(1).selectOption('insufficient');
  await review.getByRole('textbox', { name: 'Комментарий к проверке' }).nth(1).fill('Нужен вывод типов.');
  await review.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await expect(page.locator('.task-detail-status')).toContainText('В работе');
  await page.getByRole('button', { name: 'Прикрепить результат' }).click();
  await page.getByRole('button', { name: 'Проверить результат' }).click();
  await expect(review.getByRole('combobox').nth(1)).toHaveValue('insufficient');
  await expect(review.getByRole('textbox', { name: 'Комментарий к проверке' }).nth(1)).toHaveValue('Нужен вывод типов.');
  for (const select of await review.getByRole('combobox').all()) await select.selectOption('passed');
  await complete.click();
  await expect(page.locator('.task-detail-status')).toContainText('Завершена');
  await expect(page.getByRole('button', { name: 'Подготовить задание агенту' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Все задачи' }).click();
  await expect(page.getByRole('link', { name: /FE-12.*Завершена/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Рекомендация ИИ-тимлида' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Главная' }).click();
  await expect(page.getByText('Пока нет задачи, которую можно рекомендовать.', { exact: false })).toBeVisible();
  await page.goto('/#/tasks/FE-12');
  await expect(page.locator('.task-detail-status')).toContainText('Завершена');
  await page.getByRole('button', { name: 'Посмотреть результат' }).click();
  await expect(description).toHaveValue('Добавил получение проектов.');
  await expect(description).not.toBeEditable();
});

test('обзор фильтрует задачи, блокировка ограничивает действия, неизвестная задача даёт путь назад', async ({ page }) => {
  await page.goto('/#/tasks');
  const rows = page.locator('.task-row');
  await expect(rows).toHaveCount(4);
  for (const [filter, task] of [['В работе', 'FE-13'], ['Заблокированы', 'FE-14'], ['Завершены', 'FE-15']]) {
    await page.getByRole('button', { name: filter, exact: true }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(task);
  }
  await page.getByRole('button', { name: 'В работе', exact: true }).click();
  await rows.first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Обновить интерфейс главной');
  await expect(page.getByRole('list', { name: 'Цепочка зависимостей' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Все задачи' }).click();
  await page.getByRole('button', { name: 'Заблокированы', exact: true }).click();
  await rows.first().click();
  await expect(page.getByText('Контракт сервиса чата ещё не согласован.')).toBeVisible();
  for (const name of ['Начать выполнение', 'Прикрепить результат', 'Подготовить задание агенту']) {
    await expect(page.getByRole('button', { name })).toHaveCount(0);
  }
  await expect(page.getByRole('checkbox').first()).toBeDisabled();
  await page.goto('/#/tasks/unknown');
  await expect(page.getByRole('heading', { name: 'Задача не найдена' })).toBeVisible();
  await page.getByRole('link', { name: 'Все задачи' }).click();
  await expect(rows).toHaveCount(4);
});
