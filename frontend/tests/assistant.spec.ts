import { expect, test } from '@playwright/test';

test('личный диалог, быстрые действия, история и восстановление после обновления', async ({ page }) => {
  await page.goto('/#/assistant');
  await expect(page.getByRole('heading', { name: 'Над чем поработаем?' })).toBeVisible();
  await page.getByRole('button', { name: 'История диалогов' }).click();
  const history = page.getByRole('complementary', { name: 'История диалогов' });
  await expect(history).toContainText('пока нет сохранённых диалогов');
  await page.getByRole('button', { name: 'История диалогов' }).click();
  await expect(page.getByRole('button', { name: 'Отправить сообщение' })).toBeDisabled();
  await page.getByRole('button', { name: 'Что мне сейчас делать?' }).click();
  const log = page.getByRole('log');
  await expect(log).toContainText('FE-12 · Подключить API проектов');
  await page.getByRole('button', { name: 'Новый чат' }).click();
  await page.getByRole('button', { name: 'Что изменилось в проекте?' }).click();
  await expect(log).toContainText('Backend согласовал формат API.');
  await page.getByRole('button', { name: 'История диалогов', exact: true }).click();
  await history.getByRole('button', { name: /Что мне сейчас делать/ }).click();
  await expect(history).toBeVisible();
  await expect(log).toContainText('FE-12 · Подключить API проектов');
  await page.reload();
  await expect(page.locator('.chat-turn')).toHaveCount(1);

  const message = page.getByRole('textbox', { name: 'Сообщение', exact: true });
  await message.fill('Произвольный вопрос');
  await message.press('Shift+Enter');
  await expect(message).toHaveValue('Произвольный вопрос\n');
  await message.press('Enter');
  await expect(log).toContainText('нет подтверждённого ответа');
  await expect(page.locator('.chat-turn')).toHaveCount(2);
  await page.reload();
  await expect(page.locator('.chat-turn')).toHaveCount(2);
});

test('контекст задачи и документы открывают существующие экраны и поручение', async ({ page }) => {
  await page.goto('/#/assistant');
  await page.getByRole('button', { name: 'Помоги разобраться с задачей' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /FE-12/ }).click();
  await expect(page.getByRole('log')).toContainText('Подключить получение списка проектов');
  await page.getByRole('link', { name: 'Спецификация API' }).click();
  await expect(page.getByRole('dialog')).toContainText('Демонстрационный документ');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Обсудить с ИИ-тимлидом' }).click();
  await expect(page.getByRole('button', { name: 'Убрать задачу FE-12' })).toBeVisible();
  await page.getByRole('button', { name: 'Добавить контекст' }).click();
  await page.getByRole('button', { name: 'Спецификация API', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Убрать документ Спецификация API' })).toBeVisible();
  await page.getByRole('button', { name: 'Подготовь задание агенту' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /FE-12/ }).click();
  await expect(page.getByRole('log')).toContainText('Черновик поручения');
  await page.getByRole('link', { name: 'Подготовить задание агенту' }).click();
  await expect(page.getByRole('textbox', { name: 'Текст поручения' })).toHaveValue(/FE-12/);
});

test('решения, причины блокировки и демопредложение используют данные задачи', async ({ page }) => {
  await page.goto('/#/assistant');
  const ask = async (question: string) => {
    const input = page.getByRole('textbox', { name: 'Сообщение', exact: true });
    await input.fill(question);
    await input.press('Enter');
  };
  await ask('Почему FE-14 заблокирована?');
  await expect(page.getByRole('log')).toContainText('Контракт сервиса чата ещё не согласован.');
  await ask('Почему FE-12 разблокировали?');
  await page.getByRole('link', { name: 'Решение команды' }).click();
  await expect(page.getByRole('dialog')).toContainText('Backend согласовал формат API.');
  await page.goBack();
  await ask('Повысь приоритет FE-12');
  const proposal = page.getByRole('region', { name: 'Предложение ИИ' });
  await expect(proposal).toContainText('Ожидает решения');
  await proposal.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(proposal).toContainText('Подтверждено в демо');
  await page.reload();
  await expect(proposal).toContainText('Подтверждено в демо');
});

test('не рекомендует завершённую задачу и позволяет повторить прерванный запрос', async ({ page }) => {
  await page.goto('/#/assistant');
  await page.evaluate(() => {
    localStorage.setItem('ai-teamlead.tasks.v1:trainer:artem', JSON.stringify({
      'FE-12': { status: 'done', mode: 'mentor', step: 0, reviews: {} }
    }));
    localStorage.setItem('ai-teamlead.chat.v1:trainer:artem', JSON.stringify([{
      id: 'interrupted', title: 'Незавершённый запрос', updatedAt: new Date().toISOString(), context: {}, messages: [{
        id: 'message', text: 'Что мне сейчас делать?', context: {}, intent: 'recommendation', reply: { state: 'pending' }
      }]
    }]));
  });
  await page.goto('/#/assistant?dialog=interrupted');
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Ответ не удалось получить');
  await page.getByRole('button', { name: 'Повторить запрос' }).click();
  await expect(page.getByRole('log')).toContainText('FE-13 · Обновить интерфейс главной');
  await expect(page.getByRole('log')).not.toContainText('FE-12');
  await expect(page.locator('.chat-turn')).toHaveCount(1);
});

test('панель истории сжимает чат, сохраняет черновик и остаётся открытой при отправке', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/#/assistant');
  const toggle = page.getByRole('button', { name: 'История диалогов' });
  const composer = page.getByRole('form', { name: 'Сообщение ИИ-тимлиду' });
  const editor = page.getByRole('textbox', { name: 'Сообщение', exact: true });
  const width = () => composer.evaluate(form => form.getBoundingClientRect().width);
  const start = await composer.boundingBox();
  await editor.fill('Что мне сейчас делать?');
  await toggle.click();
  const sidebar = page.getByRole('complementary', { name: 'История диалогов' });
  await expect(sidebar.getByRole('button', { name: 'Новый чат' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Новый чат' })).toHaveCount(1);
  await expect(editor).toHaveValue('Что мне сейчас делать?');
  await expect.poll(width).toBeLessThan(start!.width);
  await editor.press('Enter');
  await expect(page.getByRole('log')).toContainText('FE-12');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Личный диалог', { exact: true })).toHaveCount(0);
  await expect(page.locator('.chat-reply img, .chat-author')).toHaveCount(0);
  const active = await composer.boundingBox();
  expect(active!.y).toBeGreaterThan(start!.y);
  const answer = await page.locator('.chat-answer').boundingBox();
  expect(answer!.x).toBeCloseTo(active!.x);
  const activeWidth = await width();
  await editor.fill('Черновик при смене компоновки');
  await toggle.click();
  await expect.poll(width).toBeGreaterThan(activeWidth);
  await expect(editor).toHaveValue('Черновик при смене компоновки');
  await page.getByRole('button', { name: 'Новый чат' }).click();
  await expect(page.getByRole('heading', { name: 'Над чем поработаем?' })).toBeVisible();
  await toggle.click();
  await sidebar.getByRole('button', { name: 'Что мне сейчас делать?' }).click();
  await expect(page.getByRole('log')).toContainText('FE-12');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await sidebar.getByRole('button', { name: 'Новый чат' }).click();
  await expect(page.getByRole('heading', { name: 'Над чем поработаем?' })).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
});
