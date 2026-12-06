import { expect, test, type Page } from '@playwright/test';
import { savedWorkspace } from './workspaceFixture';
import { blankDraft } from '../src/data/onboarding';
import { localWorkspaceKey } from '../src/data/useLocalWorkspace';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function settings(page: Page, profileLabel = 'Профиль Артёма') {
  await button(page, profileLabel).click();
  await button(page, 'Настройки').click();
  return page.getByRole('dialog', { name: 'Настройки', exact: true });
}

test('настройки открываются из профиля, масштабируются и поддерживают три режима движения', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const dialog = await settings(page);
  const category = (name: string) => dialog.getByRole('button', { name, exact: true });
  await expect(dialog.getByRole('switch', { name: 'Открывать последний проект при запуске' })).toBeChecked();
  await page.mouse.click(3, 3);
  await expect(dialog).toBeVisible();
  await category('Внешний вид').click();
  const scale = dialog.getByRole('button', { name: /Масштаб интерфейса/ });
  const motion = dialog.getByRole('button', { name: /Анимации/ });
  const root = page.locator('html');
  const close = dialog.getByRole('button', { name: 'Закрыть окно' });
  const originalHeight = (await close.boundingBox())!.height;
  for (const value of [80, 90, 110, 125, 100]) {
    await scale.click();
    await dialog.getByRole('option', { name: value + '%', exact: true }).click();
    await expect(root).toHaveAttribute('data-scale', String(value));
    expect((await close.boundingBox())!.height).toBeCloseTo(originalHeight * value / 100, 0);
    await expect(close).toBeInViewport({ ratio: 1 });
  }
  await expect(root).toHaveAttribute('data-motion', 'minimal');
  await motion.press('ArrowDown');
  await expect(dialog.getByRole('option', { name: 'Как в системе' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(root).toHaveAttribute('data-motion', 'full');
  await motion.click();
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('listbox')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await motion.click();
  await dialog.getByRole('option', { name: 'Минимальные' }).click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(root).toHaveAttribute('data-motion', 'minimal');

  await category('Уведомления').click();
  await expect(dialog.getByRole('switch', { name: 'Системные уведомления' })).toBeDisabled();
  await category('Управление данными').click();
  await expect(dialog.getByRole('button', { name: 'Сбросить демоданные' })).toBeVisible();
  await category('О приложении').click();
  await expect(dialog.getByRole('link', { name: 'GitHub проекта' })).toHaveAttribute('href', 'https://github.com/donon1303/Hakaton');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(root).toHaveAttribute('data-motion', 'minimal');
  await button(page, 'Профиль Артёма').click();
  await button(page, 'Выйти').click();
  const orbit = page.locator('.onboarding-orbit-point').first();
  await expect(orbit).toHaveCSS('animation-name', 'none');
});

test('последний доступный проект восстанавливается, настройки сохраняются отдельно для каждого профиля', async ({ page }) => {
  const draft = blankDraft('lab', 'owner');
  await page.goto('/');
  await page.evaluate(({ key, draft }) => {
    const canvas = document.createElement('canvas');
    const avatar = { image: canvas.toDataURL('image/jpeg'), crop: { zoom: 1, x: 0, y: 0 } };
    localStorage.setItem(key, JSON.stringify({
      profiles: ['Мария', 'София'].map((name, index) => ({ id: index ? 'member' : 'owner', name,
        profileLabel: 'Локальный профиль: ' + name, demoMembership: !index,
        avatar: index ? undefined : avatar, personal: index ? undefined : { skills: 'React', about: 'Биография' } })),
      drafts: [{ ...draft, active: true, details: { ...draft.details, name: 'Лаборатория' } }],
      session: { mode: 'project', profileId: 'owner', projectId: draft.id }
    }));
  }, { key: localWorkspaceKey, draft });
  await page.goto('/?restart=1');
  await expect(page.locator('.topbar .project-name')).toHaveText('Лаборатория');
  const label = 'Локальный профиль: Мария';
  const dialog = await settings(page, label);
  const launch = dialog.getByRole('switch', { name: 'Открывать последний проект при запуске' });
  await launch.uncheck();
  await dialog.getByRole('button', { name: 'Внешний вид' }).click();
  await dialog.getByRole('button', { name: /Масштаб интерфейса/ }).click();
  await dialog.getByRole('option', { name: '110%' }).click();
  await page.goto('/?restart=2');
  await expect(page.getByRole('heading', { name: 'Твои проекты' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-scale', '110');
  await expect(button(page, label).locator('canvas')).toBeVisible();
  await settings(page, label);
  await dialog.getByRole('button', { name: 'Управление данными' }).click();
  const workspace = async () => JSON.stringify(await savedWorkspace(page));
  await page.evaluate(() => localStorage.setItem('ai-teamlead.tasks.v1:trainer:owner', '{}'));
  const before = await workspace();
  await dialog.getByRole('button', { name: 'Сбросить демоданные' }).click();
  await button(page, 'Подтвердить сброс').click();
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('ai-teamlead.tasks.v1:trainer:owner'))).toBeNull();
  expect(await workspace()).toBe(before);
  await dialog.getByRole('button', { name: 'Общие' }).click();
  await launch.check();
  await page.goto('/?restart=3');
  await expect(page.locator('.topbar .project-name')).toHaveText('Лаборатория');

  await button(page, label).click();
  await button(page, 'Сменить профиль').click();
  await page.getByRole('combobox', { name: 'Локальный профиль' }).selectOption({ label: 'София' });
  await button(page, 'Войти локально').click();
  await expect(page.locator('html')).toHaveAttribute('data-scale', '100');
  await settings(page, 'Локальный профиль: София');
  await expect(launch).toBeChecked();
  await dialog.getByRole('button', { name: 'Управление данными' }).click();
  await expect(dialog.getByRole('button', { name: 'Сбросить демоданные' })).toBeDisabled();
  const persisted = await savedWorkspace(page);
  await page.evaluate(({ key, data }) => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('ai-teamlead.workspace-')) localStorage.removeItem(k);
    sessionStorage.removeItem(key + '.tab');
    data.session = { mode: 'project', profileId: 'owner', projectId: 'lab' };
    data.drafts[0].ownerId = 'another-user';
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: localWorkspaceKey, data: persisted });
  await page.goto('/?restart=4');
  await expect(page.getByRole('heading', { name: 'Твои проекты' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-scale', '110');
});

test('доставка реагирует на новые события и категории, прочтение и сброс работают отдельно', async ({ page }) => {
  await page.addInitScript(() => {
    const delivery = { native: [] as string[], sounds: 0 };
    Object.assign(window, { delivery, teamLeadDesktop: {
      setScale: () => {}, openProjectRepository: async () => true, supportsNotifications: async () => true,
      showNotification: (title: string, body: string) => { delivery.native.push(title + ' · ' + body); }
    } });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function(...args) { delivery.sounds++; return start.apply(this, args); };
  });
  await page.goto('/#/team?tab=council');
  const dialog = await settings(page);
  const category = (name: string) => dialog.getByRole('button', { name, exact: true });
  await category('Уведомления').click();
  await dialog.getByRole('switch', { name: 'Системные уведомления' }).check();
  await dialog.getByRole('switch', { name: 'Звуки уведомлений' }).check();
  await dialog.getByRole('switch', { name: 'Командные решения' }).uncheck();
  const close = () => dialog.getByRole('button', { name: 'Закрыть окно' }).click();
  await close();

  async function propose(title: string) {
    await button(page, '+ Новое предложение').click();
    await page.getByLabel('Название предложения').fill(title);
    await page.getByLabel('Предлагаемое изменение').fill('Обновить рабочий план');
    await page.getByLabel('Обоснование').fill('Добавить критерии к демонстрации');
    await button(page, 'Создать предложение').click();
  }
  const delivery = () => page.evaluate(() => (window as unknown as { delivery: { native: string[]; sounds: number } }).delivery);
  await propose('Тихое предложение');
  expect(await delivery()).toEqual({ native: [], sounds: 0 });
  const bell = page.getByRole('button', { name: /Уведомления, непрочитанных/ });
  await bell.click();
  const panel = page.getByRole('region', { name: 'Панель уведомлений' });
  await expect(panel).toContainText('Тихое предложение');
  await panel.getByRole('button', { name: /Новое предложение.*Тихое предложение/ }).click();
  await page.keyboard.press('Escape');
  await bell.click();
  await expect(panel).not.toContainText('Тихое предложение');
  await page.keyboard.press('Escape');

  await settings(page);
  await category('Уведомления').click();
  await dialog.getByRole('switch', { name: 'Командные решения' }).check();
  await close();
  await propose('Со звуком');
  await expect.poll(delivery).toEqual({ native: ['Новое предложение · Со звуком'], sounds: 1 });

  await settings(page);
  await category('Управление данными').click();
  const snapshot = async () => JSON.stringify(await savedWorkspace(page));
  const before = await snapshot();
  const reset = () => dialog.getByRole('button', { name: 'Сбросить демоданные' }).click();
  await reset();
  const confirmation = page.getByRole('dialog', { name: 'Сбросить демоданные?' });
  await page.keyboard.press('Escape');
  await expect(confirmation).toHaveCount(0);
  await expect(dialog).toBeVisible();
  expect(await snapshot()).toBe(before);
  await reset();
  await confirmation.getByRole('button', { name: 'Подтвердить сброс' }).click();
  await expect(confirmation).toHaveCount(0);
  expect(await snapshot()).toBe(before);
  await close();
  await expect(bell).toHaveAccessibleName('Уведомления, непрочитанных: 4');
});
