import { expect, test } from '@playwright/test';

test('стадии, материалы спринта и текущий этап проекта', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Проект', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('AI-native PDLC тренер');
  const stages = page.getByRole('list', { name: 'Стадии проекта' });
  const current = stages.getByRole('button', { name: /^Разработка/ });
  await expect(current).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('heading', { name: 'Разработка MVP' })).toBeVisible();

  const others = [
    ['Идея и концепция', 'Идея и концепция'], ['Исследование', 'Исследование потребностей'],
    ['Проектирование', 'Проектирование продукта'], ['Проверка и развитие', 'Проверка и развитие']
  ];
  for (const [name, heading] of others) {
    await stages.getByRole('button', { name: new RegExp('^' + name) }).click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await expect(current).toHaveAttribute('aria-current', 'step');
  }

  await page.getByRole('button', { name: /^Материалы Retro/ }).click();
  await expect(page.getByRole('region', { name: 'Материалы Retro' })).toContainText('Материал ещё не подготовлен');
  await page.getByRole('button', { name: 'Материалы этапа' }).click();
  await current.click();
  await page.getByRole('button', { name: 'Бэклог проекта' }).click();
  await expect(page.getByRole('region', { name: 'Бэклог проекта' })).toContainText('FE-12 · Подключить API проектов');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await stages.getByRole('button', { name: /^Исследование/ }).click();
  await expect(page.getByRole('heading', { name: 'Исследование потребностей' })).toBeVisible();
  const tab = page.getByRole('tab', { name: 'Жизненный цикл' });
  await tab.focus();
  await tab.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Коллективная память' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Память команды' })).toBeVisible();
});

test('поиск и фильтры, единый источник и возврат из задачи к материалу', async ({ page }) => {
  await page.goto('/#/project?tab=memory');
  const search = page.getByRole('searchbox', { name: 'Найти в памяти' });
  await search.fill('Backend');
  await expect(page.getByRole('button', { name: /^Согласование формата API/ })).toBeVisible();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Согласование формата API/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Спецификация API/ })).toBeVisible();
  await search.fill('случайная строка');
  await expect(page.getByRole('status')).toHaveText('По этим условиям ничего не найдено.');
  await search.fill('Backend');
  await page.getByRole('button', { name: 'Решения', exact: true }).click();
  await page.getByRole('button', { name: /^Согласование формата API/ }).click();
  const decision = page.getByRole('region', { name: 'Согласование формата API' });
  await expect(decision).toContainText('Backend согласовал формат API.');
  await expect(page.getByRole('button', { name: /^Согласование формата API/ })).toHaveAttribute('aria-current', 'true');
  await decision.getByRole('button', { name: 'Спецификация API' }).click();
  const source = page.getByRole('region', { name: 'Спецификация API' });
  await source.getByRole('button', { name: 'Предыдущий материал' }).click();
  await expect(decision).toBeVisible();
  await decision.getByRole('button', { name: 'Спецификация API' }).click();
  await expect(source).toContainText('Реальный контракт ещё не опубликован');
  const content = await source.locator('.project-material-body').innerText();
  await source.getByRole('link', { name: /^FE-12/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Подключить API проектов');
  await page.getByRole('button', { name: 'Спецификация API' }).click();
  await expect(page.getByRole('dialog', { name: 'Спецификация API' })).toContainText(content);
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'К материалу проекта' }).click();
  await expect(source).toBeVisible();
  await page.reload();
  await expect(source).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Все материалы памяти' }).click();
  await expect(source).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toBeVisible();
});

test('память показывает структурированное предложение и его статус без текста личного диалога', async ({ page }) => {
  await page.goto('/#/assistant?task=FE-12');
  const prompt = 'Повышу ли я приоритет FE-12? Личный черновик беседы';
  const composer = page.getByRole('textbox', { name: 'Сообщение', exact: true });
  await composer.fill(prompt);
  await composer.press('Enter');
  const proposal = page.getByRole('region', { name: 'Предложение ИИ' });
  await expect(proposal).toBeVisible();
  await proposal.getByRole('button', { name: 'Вынести на совет' }).click();
  const dialogue = page.url();
  const project = page.getByRole('link', { name: 'Проект', exact: true });
  await project.click();
  await page.getByRole('tab', { name: 'Коллективная память' }).click();
  const row = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Приоритет задачи FE-12/ }) });
  await expect(row).toContainText('Предложение');
  await expect(page.getByText(prompt, { exact: true })).toHaveCount(0);
  await page.goto(dialogue);
  await proposal.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(proposal).toContainText('Подтверждено в демо');
  await project.click();
  await page.getByRole('tab', { name: 'Коллективная память' }).click();
  await expect(row).toContainText('Подтверждено в демо');
  await expect(page.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Согласование формата API/ }) }))
    .toContainText('Подтверждено');
});

test('память сохраняет ноль, один и несколько связанных материалов', async ({ page }) => {
  await page.goto('/#/team?tab=council');
  const sources = ['Спецификация API', 'Согласование формата API'];
  for (const count of [0, 1, 2]) {
    await page.getByRole('button', { name: '+ Новое предложение' }).click();
    const title = 'Предложение с материалами ' + count;
    await page.getByLabel('Название предложения').fill(title);
    await page.getByLabel('Предлагаемое изменение').fill('Сверить материалы проекта.');
    await page.getByLabel('Обоснование').fill('Проверка всех связей.');
    await page.getByText('Связанные задачи и материалы', { exact: true }).click();
    for (const source of sources.slice(0, count)) await page.getByRole('checkbox', { name: source, exact: true }).check();
    await page.getByRole('button', { name: 'Создать предложение' }).click();
    await page.getByRole('link', { name: 'Открыть в коллективной памяти' }).click();
    const viewer = page.getByRole('region', { name: title });
    await expect(viewer.getByRole('heading', { name: 'Связанные материалы' })).toHaveCount(count ? 1 : 0);
    for (const [index, source] of sources.entries()) {
      await expect(viewer.getByRole('button', { name: source, exact: true })).toHaveCount(index < count ? 1 : 0);
    }
    for (const source of sources.slice(0, count)) {
      await viewer.getByRole('button', { name: source, exact: true }).click();
      await page.getByRole('region', { name: source }).getByRole('button', { name: 'Предыдущий материал' }).click();
      await expect(viewer).toBeVisible();
    }
    await page.goto('/#/team?tab=council');
  }
});
