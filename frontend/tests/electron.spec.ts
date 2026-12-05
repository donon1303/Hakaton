import { test, expect } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

for (const mode of ['production', 'dev'] as const) {
  test(`Electron · ${mode} · окно, ресурсы, маршруты и изоляция`, async () => {
    const projectTitle = 'AI-native PDLC тренер';
    const profile = await mkdtemp(join(tmpdir(), 'ai-teamlead-test-'));
    const app = await electron.launch({
      args: ['.', '--user-data-dir=' + profile], chromiumSandbox: true,
      env: { ...process.env, TEAMLEAD_DEV_URL: mode === 'dev' ? 'http://127.0.0.1:42751/' : '' }
    });
    try {
      const page = await app.firstWindow();
      const errors: string[] = [], requests: string[] = [];
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      page.on('pageerror', e => errors.push(e.message));
      page.on('requestfailed', req => errors.push(req.url() + ' ' + req.failure()?.errorText));
      page.on('response', res => {
        requests.push(res.url());
        if (res.status() >= 400) errors.push(res.url());
      });
      await page.getByRole('button', { name: 'Попробовать демоверсию' }).click();
      await expect(page.locator('canvas')).toBeVisible();
      await page.evaluate(() => window.document.fonts.ready);
      const document = await page.reload();
      expect(document?.headers()['content-security-policy']).toContain("script-src 'self'");
      await expect(page.getByRole('heading', {name: 'Пока тебя не было, Артём'})).toBeVisible();
      await page.evaluate(() => window.document.fonts.ready);
      const originalHeader = await page.locator('.topbar').elementHandle();
      const originalNav = await page.getByRole('navigation').elementHandle();
      const windowID = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].id);
      for (const title of ['ИИ-тимлид', 'Мои задачи', 'Проект', 'Команда', 'Главная']) {
        const link = page.getByRole('link', {name: title, exact: true});
        await link.click();
        await expect(link).toHaveAttribute('aria-current', 'page');
        await expect(page.getByRole('heading', {level: 1})).toHaveText(title === 'Главная' ? 'Пока тебя не было, Артём' : title === 'Проект' ? projectTitle : title);
      }
      expect(await originalHeader!.evaluate(el => el.isConnected)).toBe(true);
      expect(await originalNav!.evaluate(el => el.isConnected)).toBe(true);
      const native = await app.evaluate(({ BrowserWindow, app }) => {
        const [win] = BrowserWindow.getAllWindows();
        win.setContentSize(1024, 768);
        const renderer = app.getAppMetrics().find(process => process.pid === win.webContents.getOSProcessId());
        return { id: win.id, sandbox: renderer?.sandboxed };
      });
      expect(native).toEqual({id: windowID, sandbox: true});
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1024,768]);
      expect(await page.evaluate(() => [typeof Reflect.get(window,'require'),typeof Reflect.get(window,'process')])).toEqual(['undefined','undefined']);
      await page.getByRole('link', {name:'Проект'}).click();
      await page.reload();
      await expect(page.getByRole('heading', {level: 1, name: projectTitle})).toBeVisible();
      expect(app.windows()).toHaveLength(1);
      if (mode === 'production') {
        expect(requests.every(url => url.startsWith('teamlead://app/'))).toBe(true);
        expect(new Set(requests.filter(url => url.endsWith('.woff2'))).size).toBe(4);
      }
      expect(errors).toEqual([]);
    } finally {
      await app.close();
      await rm(profile, {recursive: true, force: true, maxRetries: 3});
    }
  });
}

test('Electron · системное уведомление и ссылка GitHub проходят через ограниченный мост', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'ai-teamlead-settings-'));
  const app = await electron.launch({
    args: ['.', '--user-data-dir=' + profile], chromiumSandbox: true,
    env: { ...process.env, TEAMLEAD_DEV_URL: '' }
  });
  try {
    await app.evaluate(({ Notification, shell }) => {
      const output = { notifications: 0, links: [] as string[] };
      Object.assign(globalThis, { settingsTestOutput: output });
      Notification.isSupported = () => true;
      Notification.prototype.show = () => { output.notifications++; };
      shell.openExternal = async url => { output.links.push(url); };
    });
    const page = await app.firstWindow();
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Попробовать демоверсию').click();
    await button('Профиль Артёма').click();
    await button('Настройки').click();
    await button('Уведомления').click();
    await page.getByRole('switch', { name: 'Системные уведомления' }).check();
    await button('О приложении').click();
    await page.getByRole('link', { name: 'GitHub проекта' }).click();
    const output = () => app.evaluate(() => (globalThis as unknown as {
      settingsTestOutput: { notifications: number; links: string[] };
    }).settingsTestOutput);
    await expect.poll(output).toEqual({ notifications: 0, links: ['https://github.com/donon1303/Hakaton'] });
    await button('Закрыть окно').click();
    await page.goto('teamlead://app/index.html#/team?tab=council');
    await button('+ Новое предложение').click();
    await page.getByLabel('Название предложения').fill('Новый план показа');
    await page.getByLabel('Предлагаемое изменение').fill('Обновить рабочий план');
    await page.getByLabel('Обоснование').fill('Проверить сценарий');
    await button('Создать предложение').click();
    await expect.poll(output).toEqual({ notifications: 1, links: ['https://github.com/donon1303/Hakaton'] });
  } finally {
    await app.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
});
