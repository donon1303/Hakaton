import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('из черновика до ручной приёмки без закрытия формы, затем явный переход к FE-13 с фокусом', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Открыть задачу').click();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Критерии приёмки' })).toBeVisible();
  await expect(button(page, 'Начать выполнение')).toBeVisible();
  await button(page, 'Передать результат').click();
  const draft = page.getByRole('dialog', { name: 'Передать результат' });
  const description = draft.getByRole('textbox', { name: 'Описание выполненной работы' });
  await description.fill('Проверил запрос списка проектов.');
  await draft.getByRole('button', { name: 'Сохранить черновик' }).click();
  await expect(draft).toContainText('Черновик сохранён');
  await draft.getByRole('button', { name: 'Начать выполнение' }).click();
  await expect(description).toHaveValue('Проверил запрос списка проектов.');
  await draft.getByRole('button', { name: 'Отправить на приёмку' }).click();
  const review = page.getByRole('region', { name: 'Ручная приёмка' });
  await expect(review.getByRole('heading')).toBeFocused();
  await expect(review).toContainText('Подтверждено 0/4');
  const finish = review.getByRole('button', { name: 'Завершить задачу' });
  await expect(finish).toBeDisabled();
  const criteria = await review.getByRole('combobox').all();
  await criteria[1].selectOption('insufficient');
  await expect(review.getByRole('textbox', { name: 'Комментарий к проверке' })).toBeVisible();
  for (const criterion of criteria) await criterion.selectOption('passed');
  await expect(review).toContainText('Подтверждено 4/4');
  await finish.click();
  await page.getByRole('link', { name: 'Главная', exact: true }).click();
  await expect(page.locator('.recap-history')).toHaveText('История · FE-12');
  await expect(button(page, 'Как разблокировали FE-12?')).toHaveCount(0);
  await page.locator('[data-node="result"]').click();
  await expect(page).toHaveURL(/#\/tasks\/FE-12$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.locator('.task-detail-status')).toContainText('Завершена');
  await button(page, 'Посмотреть результат').click();
  await expect(page.getByRole('textbox', { name: 'Описание выполненной работы' })).toHaveValue('Проверил запрос списка проектов.');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Главная', exact: true }).click();
  const next = button(page, 'Продолжить FE-13');
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/tasks\/FE-13$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

for (const width of [320, 390]) {
  test('граф и подписи навигации читаются на ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Пока тебя не было, Артём');
    await expect(page.locator('.arc-caption')).toHaveText(['Главная', 'Задачи', 'Проект', 'Команда', 'ИИ-тимлид']);
    for (const label of await page.locator('.arc-caption').all()) await expect(label).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const fit = await page.evaluate(() => {
      const graph = document.querySelector('.memory')!;
      const buttons = [...graph.querySelectorAll<HTMLButtonElement>('.node')];
      const fits = buttons.every(button => {
        const box = button.getBoundingClientRect();
        return [...button.querySelectorAll('.node-copy > *')].every(text => {
          const range = document.createRange();
          range.selectNodeContents(text);
          const textBox = range.getBoundingClientRect();
          return textBox.right <= box.right - 4 && textBox.left >= box.left + 4;
        });
      });
      return { fits, horizontal: document.documentElement.scrollWidth - innerWidth,
        target: Math.min(...[...document.querySelectorAll('.arc-item')].map(item => item.getBoundingClientRect().height)) };
    });
    expect(fit).toMatchObject({ fits: true, horizontal: 0 });
    expect(fit.target).toBeGreaterThanOrEqual(44);
  });
}

test('решение в памяти ведёт к затронутой задаче, чат отмечает конкретный контекст', async ({ page }) => {
  await page.goto('/#/project?tab=memory');
  const confirmed = page.getByRole('region', { name: 'Подтверждённые решения' });
  await expect(confirmed).toContainText('Согласование формата API');
  await confirmed.getByRole('link', { name: 'Открыть FE-12' }).click();
  await expect(page).toHaveURL(/#\/tasks\/FE-12$/);
  await page.getByRole('link', { name: 'Обсудить с ИИ-тимлидом' }).click();
  const context = page.locator('.chat-task-context');
  await expect(context).toContainText('Контекст');
  await expect(context.getByRole('link')).toHaveAttribute('href', '#/tasks/FE-12');
});

test('на desktop кнопки приёмки видны до прокрутки, а критерии не перекрыты ими', async ({ page }, info) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/#/tasks/FE-12');
  await button(page, 'Начать выполнение').click();
  await button(page, 'Передать результат').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Описание выполненной работы' }).fill('Результат макета.');
  await dialog.getByRole('button', { name: 'Отправить на приёмку' }).click();
  const review = dialog.getByRole('region', { name: 'Ручная приёмка' });
  const finish = review.getByRole('button', { name: 'Завершить задачу' });
  await expect(finish).toBeInViewport({ ratio: 1 });
  await expect(finish).toBeDisabled();
  const rows = await review.getByRole('combobox').all();
  expect(rows).toHaveLength(4);
  await rows[3].selectOption('insufficient');
  const comment = review.getByRole('textbox', { name: 'Комментарий к проверке' });
  await comment.focus();
  await expect(comment).toBeInViewport();
  const spaced = await review.evaluate(el => {
    const body = el.querySelector('.review-scroll')!.getBoundingClientRect();
    const footer = el.querySelector('.review-actions')!.getBoundingClientRect();
    return footer.top >= body.bottom - 1;
  });
  expect(spaced).toBe(true);
  await expect(finish).toBeInViewport({ ratio: 1 });
  for (const criterion of rows) await criterion.selectOption('passed');
  await expect(finish).toBeEnabled();
  await page.screenshot({ path: info.outputPath('footer.png') });
  await finish.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
