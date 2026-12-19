import { expect, test } from '@playwright/test';

for (const [width, height] of [[1581,995], [1920,1080], [1440,900], [1280,800], [1024,768]]) {
  test(`главная помещается в ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Пока тебя не было, Артём');
    await expect(page.getByRole('button', { name: 'Поиск', exact: true })).toHaveCount(0);
    await expect(page.locator('.sprint-tag, .intro time, .next-copy, .primary-action svg, .ask label')).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const text = (e: Element) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        return range.getBoundingClientRect();
      };
      const aside = box('.context');
      const inside = (r: DOMRect) => r.x >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
      return {
        scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        fits: [...document.querySelectorAll('.topbar button, .arc-item, .ask')].every(e => inside(e.getBoundingClientRect())),
        gap: box('.secondary-action').left - box('.primary-action').right,
        contextFits: [...document.querySelectorAll('.milestones li, .record p, .record h3')].every(e => text(e).right <= aside.right - 4),
        fonts: [...document.fonts].every(f => f.status === 'loaded'),
        ports: box('.node-change').right < box('.mind').left && box('.mind').right < box('.node-result').left
      };
    });
    expect(layout.scroll).toEqual([width, height]);
    expect(layout.gap).toBeGreaterThan(4);
    expect([layout.fits, layout.contextFits, layout.fonts, layout.ports]).toEqual([true,true,true,true]);
    await page.screenshot({ path: info.outputPath('home.png') });
  });
}

test('граф, источник и отправка с клавиатуры на главной', async ({ page }) => {
  await page.goto('/');
  const id = (key: string) => page.locator(`[data-node="${key}"]`);
  await id('change').hover();
  await expect(page.locator('#wire-change')).toHaveAttribute('data-lit', '');
  await expect(page.locator('#wire-decision')).not.toHaveAttribute('data-lit', '');
  await expect(id('mind')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByRole('button', { name: 'Почему задача доступна?' })).toHaveCount(0);
  await id('decision').click();
  const record = page.getByRole('dialog', {name: 'Решение команды'});
  await expect(record).toContainText('Согласование формата API');
  await record.getByRole('button', {name: 'Спецификация API'}).click();
  await expect(page.locator('#wire-decision')).toHaveAttribute('data-lit', '');
  const source = page.getByRole('dialog', { name: 'Спецификация API' });
  await expect(source).toContainText('Реальный контракт ещё не опубликован');
  await page.keyboard.press('Escape');
  const input = page.getByRole('textbox');
  await page.getByRole('button', {name: 'Отправить в деморежиме'}).click();
  await expect(input).toBeFocused();
  await input.fill('Мой вопрос команде');
  await input.press('Enter');
  await expect(page).toHaveURL(/#\/assistant\?dialog=/);
  await expect(page.getByRole('log')).toContainText('Мой вопрос команде');
  await expect(page.getByRole('log')).toContainText('нет подтверждённого ответа');
});

test('сфера останавливается, освобождает кадры и оживает после возврата', async ({ page }) => {
  // Count actual pending animation callbacks, including callbacks from old mounts.
  await page.addInitScript(() => {
    const pending = new Set<number>();
    const request = window.requestAnimationFrame.bind(window);
    const cancel = window.cancelAnimationFrame.bind(window);
    Object.defineProperty(window, 'pendingFrameCount', { get: () => pending.size });
    window.requestAnimationFrame = cb => {
      const id = request(t => { pending.delete(id); cb(t); });
      pending.add(id);
      return id;
    };
    window.cancelAnimationFrame = id => { pending.delete(id); cancel(id); };
  });
  await page.goto('/');
  const frames = () => page.evaluate(() => Reflect.get(window, 'pendingFrameCount'));
  const canvas = page.locator('canvas');
  const pixels = () => canvas.evaluate(el => (el as HTMLCanvasElement).toDataURL());
  for (let visit = 0; visit < 4; visit++) {
    await expect.poll(frames).toBe(1);
    const initial = await pixels();
    await expect.poll(pixels).not.toBe(initial);
    await page.getByRole('link', {name: 'Команда'}).click();
    await expect(canvas).toHaveCount(0);
    await expect.poll(frames).toBe(0);
    await page.getByRole('link', {name: 'Главная'}).click();
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(frames).toBe(0);
  const still = await pixels();
  await page.waitForTimeout(250);
  expect(await pixels()).toBe(still);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(pixels).not.toBe(still);
});

test('пять ссылок остаются доступны в узком окне и работают с клавиатуры', async ({ page }) => {
  await page.setViewportSize({width: 700, height: 800});
  await page.goto('/#/missing');
  await expect(page.getByRole('link', {name: 'Главная'})).toHaveAttribute('aria-current', 'page');
  const next = page.getByRole('link', {name: 'Мои задачи'});
  await page.getByRole('link', {name: 'Главная'}).focus();
  await page.keyboard.press('Tab');
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', {name: 'Мои задачи'})).toBeVisible();
  await expect(next).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(5);
});
