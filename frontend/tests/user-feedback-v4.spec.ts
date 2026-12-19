import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('порядок и роли исходных кнопок; клавиатурный вход и чистый запуск демо', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, storageState: { cookies: [], origins: [] } });
  try {
    await page.goto('/');
    const start = page.getByRole('link', { name: 'Начать работу', exact: true });
    const signIn = page.getByRole('link', { name: 'Войти в аккаунт', exact: true });
    const demo = button(page, 'Попробовать демоверсию');
    await expect(start).toHaveClass('task-button task-primary');
    await expect(signIn).toHaveClass('task-button task-secondary');
    const [primary, secondary] = await Promise.all([start.boundingBox(), signIn.boundingBox()]);
    expect(primary).not.toBeNull();
    expect(secondary).not.toBeNull();
    expect(primary!.width).toBeCloseTo(secondary!.width, 1);
    expect(secondary!.y).toBeGreaterThan(primary!.y + primary!.height);
    await start.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Создание профиля' })).toBeVisible();
    await page.getByRole('link', { name: 'На экран приветствия' }).click();
    await signIn.click();
    await expect(page.getByRole('heading', { name: 'Вход в аккаунт', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'На экран приветствия' }).click();
    await demo.click();
    await expect(page.getByRole('heading', { name: 'Пока тебя не было, Артём' })).toBeVisible();
    await expect(button(page, 'Почему задача доступна?')).toHaveCount(0);
  } finally { await page.context().close(); }
});

for (const height of [650, 720]) {
  test('у восстановленной карточки сохранены источники и действия на 1024×' + height, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height });
    await page.goto('/');
    await button(page, 'Открыть задачу').click();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    const source = button(page, 'Спецификация API');
    await source.click();
    const document = page.getByRole('dialog', { name: 'Спецификация API' });
    await expect(document).toContainText('Реальный контракт ещё не опубликован');
    await page.keyboard.press('Escape');
    await expect(source).toBeFocused();
    await expect(page.getByRole('checkbox')).toHaveCount(4);
    const agent = button(page, 'Подготовить задание агенту');
    await agent.click();
    await expect(page.getByRole('dialog', { name: 'Подготовить задание агенту' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(agent).toBeFocused();
    await button(page, 'Начать выполнение').click();
    await button(page, 'Передать результат').click();
    await expect(page.getByRole('dialog', { name: 'Передать результат' })).toBeVisible();
  });
}

for (const width of [320, 390]) {
  test('карточка задачи и плоская память помещаются на ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 690 });
    await page.goto('/#/tasks/FE-12');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(4);
    expect(await page.locator('.task-details').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
    await page.screenshot({ path: info.outputPath('task.png'), animations: 'disabled' });
    await page.goto('/#/project?tab=memory');
    const confirmed = page.getByRole('region', { name: 'Подтверждённые решения' });
    const decision = confirmed.getByRole('listitem').first();
    const source = page.getByRole('region', { name: 'Другие материалы' }).getByRole('listitem').first();
    await expect(decision.getByRole('button', { name: /^Согласование формата API/ })).toBeVisible();
    await expect(source.getByRole('button', { name: /^Спецификация API/ })).toBeVisible();
    const task = decision.getByRole('link', { name: 'Открыть FE-12' });
    await expect(task).toHaveText('FE-12');
    await expect(page.locator('button .project-task-reference')).toHaveCount(0);
    expect(await confirmed.evaluate(el => getComputedStyle(el).borderInlineStartWidth)).toBe('0px');
    const fit = await decision.evaluate(el => Array.from(el.querySelectorAll('button, a, .project-material-state')).every(item => {
      const row = el.getBoundingClientRect(), control = item.getBoundingClientRect();
      return control.right <= row.right + 1 && control.left >= row.left - 1 &&
        item.scrollWidth <= item.clientWidth + 1;
    }));
    expect(fit).toBe(true);
    await page.screenshot({ path: info.outputPath('memory.png'), animations: 'disabled' });
    await task.click();
    await expect(page).toHaveURL(/FE-12$/);
  });
}

test('чистый чат не рекомендует задачу, из карточки остаётся явный контекст', async ({ page }) => {
  await page.goto('/#/assistant');
  await expect(page.getByText('Над чем поработаем?', { exact: true })).toBeVisible();
  await expect(page.locator('.chat-task-context')).toHaveCount(0);
  await page.goto('/#/tasks/FE-12');
  await page.getByRole('link', { name: 'Обсудить с ИИ-тимлидом' }).click();
  await expect(page.locator('.chat-task-context')).toContainText('Контекст');
  await expect(page.locator('.chat-task-context a')).toHaveAttribute('href', '#/tasks/FE-12');
  await button(page, 'Новый чат').click();
  await expect(page.locator('.chat-task-context')).toHaveCount(0);
});

for (const [width, height] of [[1024, 650], [320, 600], [390, 740]]) {
  test('Быстрый переход сохраняет рамку, ввод и навигацию при фильтре ' + width + '×' + height, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    if (width < 600) await page.addInitScript(() => {
      const vv = new EventTarget() as VisualViewport;
      Object.defineProperties(vv, { height: { value: 264 }, scale: { value: 1 }, offsetTop: { value: 32 } });
      Object.defineProperty(window, 'visualViewport', { value: vv });
    });
    await page.goto('/');
    const trigger = button(page, 'Быстрый переход');
    await trigger.focus();
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: 'Быстрый переход' });
    const input = dialog.getByRole('combobox', { name: 'Раздел или задача' });
    await expect(input).toBeFocused();
    await expect(dialog.getByRole('option')).toHaveCount(9);
    const geometry = () => dialog.evaluate(el => {
      const box = (node: Element) => {
        const rect = node.getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height].map(n => Math.round(n * 2) / 2);
      };
      return { dialog: box(el), heading: box(el.querySelector('h2')!), input: box(el.querySelector('input')!) };
    });
    const first = await geometry();
    expect(first.dialog[0]).toBeGreaterThanOrEqual(0);
    expect(first.dialog[0] + first.dialog[2]).toBeLessThanOrEqual(width);
    expect(first.dialog[1] + first.dialog[3]).toBeLessThan(width < 600 ? 296 : height);
    expect(first.dialog[1]).toBeGreaterThanOrEqual(width < 600 ? 32 : 0);
    for (const query of ['к', 'ка', 'несуществующая задача', 'к', '']) {
      await input.fill(query);
      expect(await geometry()).toEqual(first);
      if (query === 'несуществующая задача') {
        await expect(dialog.getByRole('status')).toContainText('Ничего не найдено');
        await expect(dialog.getByRole('option')).toHaveCount(0);
        if (width === 1024) await page.screenshot({ path: info.outputPath('quick-empty.png') });
      }
    }
    const selected = await input.getAttribute('aria-activedescendant');
    await input.press('ArrowDown');
    expect(await input.getAttribute('aria-activedescendant')).not.toEqual(selected);
    await input.press('ArrowUp');
    await expect(input).toHaveAttribute('aria-activedescendant', selected!);
    await input.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.press('Enter');
    await input.fill('fe-13');
    await input.press('Enter');
    await expect(page).toHaveURL(/FE-13$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  });
}
