import { expect, test } from '@playwright/test';
import { demoTasks } from '../src/data/demoTasks';
import type { Task } from '../src/data/model';
import { initialProgress, recommendTask, sprintWithProgress } from '../src/data/taskService';

test('рекомендация учитывает исполнителя, зависимости, приоритет и начатые задачи', () => {
  const base = { ...demoTasks[0], assigneeId: 'artem', priority: 0 };
  const high = { ...base, id: 'high', priority: 1 };
  const started: Task = { ...base, id: 'started', status: 'in-progress' };
  const unavailable: Task[] = [
    { ...high, id: 'other', assigneeId: 'other' },
    { ...high, id: 'blocked', status: 'blocked' },
    { ...high, id: 'done', status: 'done' },
    { ...high, id: 'waiting', dependencies: [{ label: 'Блокер', satisfied: false }] }
  ];
  expect(recommendTask(unavailable, 'artem', initialProgress)).toBeUndefined();
  expect(recommendTask([...unavailable, base, started], 'artem', initialProgress)?.id).toBe('started');
  expect(recommendTask([...unavailable, started, high], 'artem', initialProgress)?.id).toBe('high');
});

test('спринт завершает только этап с полным набором выполненных связанных задач', () => {
  const sprint = { id: 'demo', number: 2, title: 'Demo', milestones: [
    { title: 'Связанный этап', state: 'current' as const, taskIds: ['FE-12', 'FE-13'] },
    { title: 'Самостоятельный этап', state: 'current' as const }
  ] };
  const onlyFirstDone = (task: Task) => ({ ...initialProgress(task), status: task.id === 'FE-12' ? 'done' as const : task.status });
  expect(sprintWithProgress(sprint, demoTasks, onlyFirstDone).milestones.map(stage => stage.state)).toEqual(['current', 'current']);
  expect(sprintWithProgress(sprint, demoTasks, task => ({ ...initialProgress(task), status: 'done' }))
    .milestones.map(stage => stage.state)).toEqual(['done', 'current']);
});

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
  for (const checkbox of await page.locator('.task-criteria').getByRole('checkbox').all()) await checkbox.check();
  await page.getByRole('button', { name: 'Пошагово', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Шаг 1 из 3/ })).toBeVisible();
  await page.getByRole('button', { name: 'Следующий шаг' }).click();
  await expect(page.getByRole('heading', { name: /Шаг 2 из 3/ })).toBeVisible();
  await page.getByRole('button', { name: 'Самостоятельно', exact: true }).click();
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
  await page.getByRole('button', { name: 'Передать результат' }).click();
  const description = page.getByRole('textbox', { name: 'Описание выполненной работы' });
  await description.fill('Добавил получение проектов.');
  await page.getByRole('textbox', { name: 'Код или текстовый результат' }).fill('Пример ответа для ручной проверки.');
  await page.getByRole('textbox', { name: 'Ссылка на коммит или Pull Request' }).fill('https://example.com/commit/123');
  await page.getByRole('textbox', { name: 'Комментарий', exact: true }).fill('Нужно сверить типы.');
  await page.getByRole('button', { name: 'Сохранить результат' }).click();
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button', { name: 'Передать результат' }).click();
  await expect(description).toHaveValue('Добавил получение проектов.');
  await page.getByRole('button', { name: 'Отправить на приёмку' }).click();
  const review = page.getByRole('region', { name: 'Ручная приёмка' });
  const complete = review.getByRole('button', { name: 'Завершить задачу' });
  await expect(complete).toBeDisabled();
  for (const select of await review.getByRole('combobox').all()) await expect(select).toHaveValue('unchecked');
  await review.getByRole('combobox').nth(1).selectOption('insufficient');
  await review.locator('fieldset').nth(1).getByRole('textbox', { name: 'Комментарий к проверке' }).fill('Нужен вывод типов.');
  await review.getByRole('combobox').first().selectOption('passed');
  await review.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await expect(page.locator('.task-detail-status')).toContainText('В работе');
  await page.getByRole('button', { name: 'Передать результат' }).click();
  await page.getByRole('button', { name: 'Сохранить результат' }).click();
  await page.getByRole('button', { name: 'Отправить на приёмку' }).click();
  await expect(review.getByRole('combobox').nth(1)).toHaveValue('insufficient');
  await expect(review.locator('fieldset').nth(1).getByRole('textbox', { name: 'Комментарий к проверке' })).toHaveValue('Нужен вывод типов.');
  await expect(review.getByRole('combobox').first()).toHaveValue('passed');
  await review.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await page.getByRole('button', { name: 'Передать результат' }).click();
  await description.fill('Обновлённый результат FE-12.');
  await page.getByRole('button', { name: 'Сохранить результат' }).click();
  await page.getByRole('button', { name: 'Отправить на приёмку' }).click();
  await expect(complete).toBeDisabled();
  for (const select of await review.getByRole('combobox').all()) await expect(select).toHaveValue('unchecked');
  await page.reload();
  await page.getByRole('button', { name: 'Открыть ручную приёмку' }).click();
  await expect(complete).toBeDisabled();
  for (const select of await review.getByRole('combobox').all()) await select.selectOption('passed');
  await complete.click();
  await expect(page.locator('.task-detail-status')).toContainText('Завершена');
  await page.locator('button.bell').click();
  await expect(page.getByRole('region', { name: 'Панель уведомлений' }).getByRole('button', {
    name: /^Результат задачи FE-12 принят/
  })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Подготовить задание агенту' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Все задачи' }).click();
  await expect(page.getByRole('link', { name: /FE-12.*Завершена/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Рекомендация ИИ-тимлида' })).toContainText('FE-13');
  await page.getByRole('link', { name: 'Главная' }).click();
  await expect(page.getByText('Продолжи работу над задачей FE-13.', { exact: false })).toBeVisible();
  await expect(page.getByText('Обновить главную', { exact: false })).toHaveAttribute('aria-current', 'step');
  await expect(page.getByText('Реализовать интеграцию', { exact: false })).toHaveAttribute('aria-current', 'step');
  await page.getByRole('link', { name: 'ИИ-тимлид', exact: true }).click();
  await page.getByRole('button', { name: 'Что мне сейчас делать?' }).click();
  await expect(page.getByRole('log')).toContainText('FE-13');
  await page.goto('/#/tasks/FE-12');
  await expect(page.locator('.task-detail-status')).toContainText('Завершена');
  await page.getByRole('button', { name: 'Посмотреть результат' }).click();
  await expect(description).toHaveValue('Обновлённый результат FE-12.');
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
  for (const name of ['Начать выполнение', 'Передать результат', 'Подготовить задание агенту']) {
    await expect(page.getByRole('button', { name })).toHaveCount(0);
  }
  await expect(page.getByRole('checkbox').first()).toBeDisabled();
  await page.goto('/#/tasks/unknown');
  await expect(page.getByRole('heading', { name: 'Задача не найдена' })).toBeVisible();
  await page.getByRole('link', { name: 'Все задачи' }).click();
  await expect(rows).toHaveCount(4);
});

test('исходная рекомендация, клавиатурный вход в задачу и поиск без видимой клавиши', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 650 });
  await page.goto('/#/tasks');
  await expect(page.getByRole('heading', { name: 'Мои задачи', exact: true })).toBeFocused();
  const recommended = page.getByRole('region', { name: 'Рекомендация ИИ-тимлида' });
  await expect(recommended).toContainText('FE-12');
  await recommended.getByRole('link', { name: 'Открыть задачу' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Твой ИИ-наставник' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Начать выполнение', exact: true })).toBeVisible();
  const trigger = page.getByRole('button', { name: 'Быстрый переход', exact: true });
  await expect(trigger).toHaveText('');
  await expect(trigger).toHaveAttribute('aria-keyshortcuts', 'Meta+K Control+K');
  await trigger.focus();
  await page.keyboard.press('Meta+k');
  await expect(page.getByRole('dialog', { name: 'Быстрый переход' }).getByRole('combobox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test.describe('очередь и рабочая страница с сенсорной навигацией', () => {
  test.use({ hasTouch: true });
  for (const width of [320, 390]) {
    test('оригинальная карточка и источники доступны с сенсорного окна на ' + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto('/#/tasks');
      await page.locator('.task-row').filter({ hasText: 'FE-12' }).tap();
      const detail = page.locator('.task-details');
      expect(await detail.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      const source = detail.getByRole('button', { name: /^API согласован/ });
      await source.tap();
      await expect(page.getByRole('dialog')).toContainText('Демонстрационный документ');
      await page.getByRole('button', { name: 'Закрыть окно' }).tap();
      await expect(source).toBeFocused();
    });
  }
});
