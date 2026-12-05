import { expect, test, type Page } from '@playwright/test';
import { migrateLocalProfiles, normalizeProfile } from '../src/data/migrateLocalProfiles';
import { blankDraft, emptyIntake, emptyPersonalDetails, setupFor, suggestRole, type LocalProfile } from '../src/data/onboarding';
import { localWorkspaceKey } from '../src/data/useLocalWorkspace';

test.use({ storageState: { cookies: [], origins: [] } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const avatar = (page: Page, name: string) => button(page, 'Локальный профиль: ' + name);
const personal = (page: Page) => page.getByRole('dialog', { name: 'Мой профиль' });
const next = (page: Page) => button(page, 'Далее').click();
async function editProfile(page: Page, name: string) {
  await avatar(page, name).click();
  await button(page, 'Мой профиль').click();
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
    personal: { ...emptyPersonalDetails, skills: [{ id: 'design', name: 'Figma', level: 4 }] }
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
  expect(result.profiles[0].personal).toMatchObject({ skills: [{ name: 'React', level: null }], experience: 'Вёрстка страниц', interests: '' });
  expect(result.profiles[1]).toEqual(member);
  for (const [index, draft] of result.drafts.entries()) {
    expect(draft.setup!.intake.owner).toEqual({
      interests: projects[index].setup.intake.owner.interests, preference: 'Аналитик', availability: 'Вечером'
    });
    expect(draft.setup!.intake.member).toEqual(projects[index].setup.intake.member);
    expect(draft.setup!.roles).toEqual(projects[index].setup.roles);
  }
  expect(migrateLocalProfiles(result.profiles, result.drafts)).toEqual(result);
  const old = normalizeProfile({ ...owner, personal: { skills: 'React, react; Figma', about: 'Биография', experience: 'Старый опыт' } });
  expect(old.personal).toMatchObject({ about: 'Биография', experience: 'Старый опыт', learningGoals: '',
    skills: [{ name: 'React', level: null }, { name: 'Figma', level: null }] });
  expect(normalizeProfile(old)).toEqual(old);
  const rated = { ...old, personal: { ...old.personal!, skills: old.personal!.skills.map(skill =>
    skill.name === 'Figma' ? { ...skill, level: 4 as const } : skill) } };
  expect(suggestRole(rated, emptyIntake)?.role).toBe('Дизайнер');
  expect(suggestRole(result.profiles[0], result.drafts[0].setup!.intake.owner)?.role).toBe('Аналитик');
  expect(suggestRole({ ...owner, personal: { ...emptyPersonalDetails, experience: 'Создавала сервисы на Node.js.' } }, emptyIntake)?.role).toBe('Backend-разработчик');
  expect(suggestRole({ ...owner, personal: { ...emptyPersonalDetails, interests: 'Изучаю Playwright' } }, emptyIntake)?.role).toBe('QA-инженер');
});

test('личный профиль общий для проектов, назначенные роли и приватные сведения изолированы', async ({ page }) => {
  await page.goto('/');
  await createProfile(page, 'Мария');
  await editProfile(page, 'Мария');
  for (const skill of ['React', 'TypeScript']) {
    await button(page, '+ Добавить навык').click();
    const search = page.getByLabel('Поиск навыков');
    await search.fill(skill);
    await search.press('Enter');
    await button(page, 'Указать позже').click();
  }
  await personal(page).getByLabel('О себе', { exact: true }).fill('Личная заметка Марии');
  await personal(page).getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(personal(page).getByRole('status')).toContainText('Сохранить изменения перед закрытием?');
  await button(page, 'Сохранить').click();

  await reachRoles(page, 'Семинар');
  await button(page, 'Принять роль для Мария').click();
  await page.getByLabel('Доступное время', { exact: true }).fill('По будням вечером');
  await next(page);
  await next(page);
  await button(page, 'Начать работу').click();
  await editProfile(page, 'Мария');
  await personal(page).getByLabel('Имя', { exact: true }).fill('Марина');
  await personal(page).getByLabel('Предпочтительная специализация').fill('Инженер интерфейсов');
  await button(page, 'Сохранить').click();
  await expect(avatar(page, 'Марина')).toBeVisible();
  await page.getByRole('link', { name: 'Команда', exact: true }).click();
  const member = page.getByRole('region', { name: 'Профиль: Марина' });
  await expect(member).toContainText('Frontend-разработчик');
  await expect(member).toContainText('TypeScript');
  await expect(member).not.toContainText('Личная заметка Марии');
  await avatar(page, 'Марина').click();
  await expect(button(page, 'Сбросить демоданные')).toHaveCount(0);
  await button(page, 'Мои проекты').click();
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
  await expect(personal(page).getByRole('region', { name: 'Навыки' })).toContainText('Всего: 0');
  await expect(personal(page).getByLabel('О себе', { exact: true })).toHaveValue('');
  await personal(page).getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(page.getByRole('button', { name: /^Семинар/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'На экран приветствия' }).click();
  await button(page, 'Попробовать демоверсию').click();
  await button(page, 'Профиль Артёма').click();
  await button(page, 'Мой профиль').click();
  await personal(page).getByLabel('О себе', { exact: true }).fill('Отдельный демопрофиль');
  await button(page, 'Сохранить').click();
  const guestAvatar = button(page, 'Профиль Артёма');
  await guestAvatar.click();
  await button(page, 'Сбросить демоданные').click();
  await expect(page.getByRole('dialog', { name: 'Сбросить демоданные?' })).toBeVisible();
  await button(page, 'Подтвердить сброс').click();
  await guestAvatar.click();
  await button(page, 'Мой профиль').click();
  await expect(personal(page).getByLabel('О себе', { exact: true })).toHaveValue('Отдельный демопрофиль');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), localWorkspaceKey);
  expect(saved.profiles.find((item: LocalProfile) => item.name === 'Марина').personal.about).toBe('Личная заметка Марии');
  expect(saved.drafts.map((project: { details: { name: string } }) => project.details.name)).toEqual(['Практикум', 'Семинар']);
});

test('меню аватара и индивидуальные уровни навыков сохраняют только подтверждённые правки', async ({ page }) => {
  await page.goto('/');
  await createProfile(page, 'Никита');
  const trigger = avatar(page, 'Никита');
  await trigger.click();
  await expect(button(page, 'Настройки')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await page.getByRole('heading', { name: 'Твои проекты' }).click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await editProfile(page, 'Никита');
  const search = page.getByLabel('Поиск навыков');
  await button(page, '+ Добавить навык').click();
  await search.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Введи название навыка');
  await search.fill('reAC');
  await button(page, 'React').click();
  await button(page, 'Указать позже').click();
  await button(page, '+ Добавить навык').click();
  await search.fill('rEaCT');
  await expect(button(page, 'React')).toHaveCount(0);
  await search.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Такой навык уже есть');
  await page.keyboard.press('Escape');
  await expect(personal(page)).toBeVisible();
  await button(page, 'React · Уровень не указан').click();
  const basic = page.getByRole('radio', { name: 'Базовый', exact: true });
  await basic.focus();
  await basic.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Средний', exact: true })).toBeChecked();
  await expect(button(page, 'React · Средний')).toHaveAttribute('title', 'Средний');
  const field = page.getByLabel('Название навыка', { exact: true });
  await expect(field).toHaveCount(0);
  await button(page, 'Переименовать навык').click();
  await field.fill('Отменённое имя');
  await button(page, 'Отменить переименование').click();
  await expect(button(page, 'React · Средний')).toBeVisible();
  await button(page, 'Переименовать навык').click();
  await field.fill('React Native');
  await button(page, 'Подтвердить').click();
  await expect(button(page, 'React Native · Средний')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Средний', exact: true })).toBeChecked();
  await page.keyboard.press('Escape');
  await page.getByLabel('Цели обучения', { exact: true }).fill('Собрать мобильное приложение');
  await button(page, 'Сохранить').click();
  await page.reload();
  await editProfile(page, 'Никита');
  await expect(page.getByLabel('Цели обучения', { exact: true })).toHaveValue('Собрать мобильное приложение');
  await button(page, 'React Native · Средний').click();
  await button(page, 'Удалить навык').click();
  await expect(button(page, 'React Native · Средний')).toHaveCount(0);
  await button(page, 'Отмена').click();
  await editProfile(page, 'Никита');
  await button(page, 'React Native · Средний').click();
  await button(page, 'Удалить навык').click();
  await button(page, 'Сохранить').click();
  await editProfile(page, 'Никита');
  await expect(button(page, 'React Native · Средний')).toHaveCount(0);
});

test('специализация, каталог и вложенные меню работают с клавиатуры и мышью', async ({ page }) => {
  await page.goto('/');
  await createProfile(page, 'Саша');
  await editProfile(page, 'Саша');

  const specialization = page.getByRole('combobox', { name: 'Предпочтительная специализация' });
  await specialization.fill('back');
  await expect(page.getByRole('option', { name: 'Backend-разработчик' })).toBeVisible();
  await specialization.press('ArrowDown');
  await specialization.press('Enter');
  await expect(specialization).toHaveValue('Backend-разработчик');
  await specialization.fill('Инженер прототипов');
  await specialization.press('Escape');
  await expect(personal(page)).toBeVisible();
  await expect(specialization).toHaveValue('Инженер прототипов');
  await button(page, '+ Добавить навык').click();
  await expect(button(page, 'Python')).toBeVisible();
  await page.getByLabel('Поиск навыков').fill('Фасилитация ретро');
  await button(page, 'Добавить «Фасилитация ретро»').click();
  await button(page, 'Продвинутый').click();
  await expect(button(page, 'Фасилитация ретро · Продвинутый')).toBeVisible();

  await button(page, 'Фасилитация ретро · Продвинутый').click();
  await page.getByRole('heading', { name: 'Мой профиль' }).click();
  await expect(page.getByRole('dialog', { name: 'Уровень навыка Фасилитация ретро' })).toHaveCount(0);
  await page.mouse.click(3, 3);
  await expect(personal(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(personal(page).getByRole('status')).toContainText('Сохранить изменения перед закрытием?');
  await button(page, 'Сохранить').click();
  await page.reload();
  await editProfile(page, 'Саша');
  await expect(specialization).toHaveValue('Инженер прототипов');
  await expect(button(page, 'Фасилитация ретро · Продвинутый')).toBeVisible();
});

test('аватар проверяет файлы, сохраняет кадрирование и изолирует фотографии профилей', async ({ page }) => {
  await page.goto('/');
  await createProfile(page, 'Никита');
  await editProfile(page, 'Никита');
  const editAvatar = button(page, 'Изменить аватар');
  await editAvatar.press('Enter');
  await expect(button(page, 'Загрузить изображение')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editAvatar).toBeFocused();
  const file = page.locator('input[aria-label="Файл фотографии"]');
  await file.setInputFiles({ name: 'wrong.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  await expect(personal(page).getByRole('alert')).toContainText('PNG, JPEG или WebP');
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  await file.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: signature });
  await expect(personal(page).getByRole('alert')).toContainText('файл не повреждён');
  const large = Buffer.alloc(5 * 1024 * 1024 + 1);
  signature.copy(large);
  await file.setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: large });
  await expect(personal(page).getByRole('alert')).toContainText('не больше 5 МБ');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 100;
    const paint = canvas.getContext('2d')!;
    paint.fillStyle = '#fda98c';
    paint.fillRect(0, 0, 200, 100);
    paint.fillStyle = '#605366';
    paint.fillRect(100, 0, 100, 100);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const upload = () => file.setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const crop = page.getByRole('dialog', { name: 'Кадрирование аватара' });
  await upload();
  await expect(crop.locator('canvas.user-avatar-photo')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(crop).toHaveCount(0);
  await expect(editAvatar.locator('canvas')).toHaveCount(0);
  await upload();
  await crop.getByRole('slider', { name: 'Масштаб фотографии' }).press('ArrowRight');
  await button(page, 'Применить фото').click();
  await expect(editAvatar.locator('canvas')).toBeVisible();
  await button(page, 'Отмена').click();
  const navAvatar = avatar(page, 'Никита');
  await expect(navAvatar.locator('canvas')).toHaveCount(0);

  await editProfile(page, 'Никита');
  await upload();
  await crop.getByRole('slider', { name: 'Масштаб фотографии' }).press('ArrowRight');
  await button(page, 'Применить фото').click();
  await button(page, 'Сохранить').click();
  await page.reload();
  await expect(navAvatar.locator('canvas')).toBeVisible();
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), localWorkspaceKey);
  expect(saved.profiles[0].avatar.image).toMatch(/^data:image\/jpeg;base64,/);
  expect(saved.profiles[0].avatar.crop.zoom).toBe(1.05);

  await navAvatar.click();
  await button(page, 'Сменить профиль').click();
  await page.getByRole('link', { name: 'На экран приветствия' }).click();
  await createProfile(page, 'Ира');
  await expect(avatar(page, 'Ира').locator('canvas')).toHaveCount(0);
  await avatar(page, 'Ира').click();
  await button(page, 'Сменить профиль').click();
  await page.getByRole('combobox', { name: 'Локальный профиль' }).selectOption({ label: 'Никита' });
  await button(page, 'Войти локально').click();
  await expect(navAvatar.locator('canvas')).toBeVisible();
  await editProfile(page, 'Никита');
  await editAvatar.click();
  await button(page, 'Изменить кадрирование').click();
  await expect(crop.getByRole('slider', { name: 'Масштаб фотографии' })).toHaveValue('1.05');
  await button(page, 'Отменить кадрирование').click();
  await editAvatar.click();
  await button(page, 'Удалить фотографию').click();
  await button(page, 'Сохранить').click();
  await page.reload();
  await expect(navAvatar).toHaveText('Н');
});
