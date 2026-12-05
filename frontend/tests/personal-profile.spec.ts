import { expect, test, type Page } from '@playwright/test';
import { migrateLocalProfiles } from '../src/data/migrateLocalProfiles';
import { blankDraft, emptyIntake, emptyPersonalDetails, setupFor, suggestRole, type LocalProfile } from '../src/data/onboarding';
import { localWorkspaceKey } from '../src/data/useLocalWorkspace';

test.use({ storageState: { cookies: [], origins: [] } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const avatar = (page: Page, name: string) => button(page, 'Локальный профиль: ' + name);
const personal = (page: Page) => page.getByRole('dialog', { name: 'Личный профиль' });
const next = (page: Page) => button(page, 'Далее').click();
async function editProfile(page: Page, name: string) {
  await avatar(page, name).click();
  await button(page, 'Личный профиль').click();
}
async function createProfile(page: Page, name: string) {
  await page.getByRole('link', { name: 'Начать работу', exact: true }).click();
  await page.getByRole('textbox', { name: 'Имя', exact: true }).fill(name);
  await button(page, 'Создать профиль').click();
}
async function reachRoles(page: Page, name: string) {
  await button(page, '+ Создать проект').click();
  await page.getByLabel('Название проекта', { exact: true }).fill(name);
  await page.getByLabel('Цель проекта', { exact: true }).fill('Собрать учебный прототип');
  await page.getByLabel('Текущий этап', { exact: true }).selectOption('Есть только идея');
  await next(page);
  await button(page, 'Продолжить самостоятельно').click();
  await expect(page.getByRole('heading', { name: 'Распределение ролей' })).toBeVisible();
}

test('миграция переносит только согласованные личные сведения, сохраняя конфликтующие данные и роли', () => {
  const owner: LocalProfile = { id: 'owner', name: 'Мария', profileLabel: 'Локальный профиль: Мария' };
  const member: LocalProfile = {
    id: 'member', name: 'София', profileLabel: 'Локальный профиль: София',
    personal: { ...emptyPersonalDetails, skills: 'Figma' }
  };
  const makeProject = (id: string, interests: string) => {
    const draft = blankDraft(id, owner.id);
    return { ...draft, setup: { ...setupFor(draft), memberIds: [member.id],
      intake: {
        owner: { skills: 'React', experience: 'Вёрстка страниц', interests, preference: 'Аналитик', availability: 'Вечером' },
        member: { ...emptyIntake, skills: 'Python' }
      },
      roles: { owner: [{ id: 'role', title: 'Координатор', responsibility: 'Подготовка встреч' }] }
    } };
  };
  const projects = [makeProject('one', 'Интервью'), makeProject('two', 'Автоматизация')];
  const result = migrateLocalProfiles([owner, member], projects);
  expect(result.profiles[0].personal).toMatchObject({ skills: 'React', experience: 'Вёрстка страниц', interests: '' });
  expect(result.profiles[1]).toEqual(member);
  for (const [index, draft] of result.drafts.entries()) {
    expect(draft.setup!.intake.owner).toEqual({
      interests: projects[index].setup.intake.owner.interests, preference: 'Аналитик', availability: 'Вечером'
    });
    expect(draft.setup!.intake.member).toEqual(projects[index].setup.intake.member);
    expect(draft.setup!.roles).toEqual(projects[index].setup.roles);
  }
  expect(migrateLocalProfiles(result.profiles, result.drafts)).toEqual(result);
  expect(suggestRole(result.profiles[0], result.drafts[0].setup!.intake.owner)?.role).toBe('Аналитик');
  expect(suggestRole({ ...owner, personal: { ...emptyPersonalDetails, experience: 'Создавала сервисы на Node.js.' } }, emptyIntake)?.role).toBe('Backend-разработчик');
  expect(suggestRole({ ...owner, personal: { ...emptyPersonalDetails, interests: 'Изучаю Playwright' } }, emptyIntake)?.role).toBe('QA-инженер');
});

test('личный профиль общий для проектов, назначенные роли и приватные сведения изолированы', async ({ page }) => {
  await page.goto('/');
  await createProfile(page, 'Мария');
  await editProfile(page, 'Мария');
  await personal(page).getByLabel('Навыки', { exact: true }).fill('React, TypeScript');
  await personal(page).getByLabel('О себе', { exact: true }).fill('Личная заметка Марии');
  await personal(page).getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(personal(page).getByRole('status')).toContainText('Сохранить изменения перед закрытием?');
  await button(page, 'Сохранить изменения').click();

  await reachRoles(page, 'Семинар');
  await button(page, 'Принять роль для Мария').click();
  await page.getByLabel('Доступное время', { exact: true }).fill('По будням вечером');
  await next(page);
  await next(page);
  await button(page, 'Начать работу').click();
  await editProfile(page, 'Мария');
  await personal(page).getByLabel('Имя', { exact: true }).fill('Марина');
  await personal(page).getByLabel('Предпочтительная специализация').fill('Инженер интерфейсов');
  await button(page, 'Сохранить изменения').click();
  await expect(avatar(page, 'Марина')).toBeVisible();
  await page.getByRole('link', { name: 'Команда', exact: true }).click();
  const member = page.getByRole('region', { name: 'Профиль: Марина' });
  await expect(member).toContainText('Frontend-разработчик');
  await expect(member).toContainText('TypeScript');
  await expect(member).not.toContainText('Личная заметка Марии');
  await avatar(page, 'Марина').click();
  await expect(button(page, 'Сбросить демоданные')).toHaveCount(0);
  await button(page, 'Твои проекты').click();
  await reachRoles(page, 'Практикум');
  await expect(page.getByText('Инженер интерфейсов', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Доступное время', { exact: true })).toHaveValue('');
  await button(page, 'Сохранить и выйти').click();

  await editProfile(page, 'Марина');
  await personal(page).getByLabel('О себе', { exact: true }).fill('Удаляемое изменение');
  await page.keyboard.press('Escape');
  await button(page, 'Не сохранять').click();
  await page.reload();
  await editProfile(page, 'Марина');
  await expect(personal(page).getByLabel('О себе', { exact: true })).toHaveValue('Личная заметка Марии');
  await personal(page).getByRole('button', { name: 'Закрыть окно' }).click();
  await avatar(page, 'Марина').click();
  await button(page, 'Сменить профиль').click();
  await expect(page.getByRole('heading', { name: 'Вход в аккаунт' })).toBeVisible();
  await page.getByRole('link', { name: 'На экран приветствия' }).click();
  await createProfile(page, 'София');
  await editProfile(page, 'София');
  await expect(personal(page).getByLabel('Навыки', { exact: true })).toHaveValue('');
  await expect(personal(page).getByLabel('О себе', { exact: true })).toHaveValue('');
  await personal(page).getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(page.getByRole('button', { name: /^Семинар/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'На экран приветствия' }).click();
  await button(page, 'Попробовать демоверсию').click();
  await button(page, 'Профиль Артёма').click();
  await button(page, 'Личный профиль').click();
  await personal(page).getByLabel('О себе', { exact: true }).fill('Отдельный демопрофиль');
  await button(page, 'Сохранить изменения').click();
  const guestAvatar = button(page, 'Профиль Артёма');
  await guestAvatar.click();
  await button(page, 'Сбросить демоданные').click();
  await expect(page.getByRole('dialog', { name: 'Сбросить демоданные?' })).toBeVisible();
  await button(page, 'Подтвердить сброс').click();
  await guestAvatar.click();
  await button(page, 'Личный профиль').click();
  await expect(personal(page).getByLabel('О себе', { exact: true })).toHaveValue('Отдельный демопрофиль');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), localWorkspaceKey);
  expect(saved.profiles.find((item: LocalProfile) => item.name === 'Марина').personal.about).toBe('Личная заметка Марии');
  expect(saved.drafts.map((project: { details: { name: string } }) => project.details.name)).toEqual(['Практикум', 'Семинар']);
});
