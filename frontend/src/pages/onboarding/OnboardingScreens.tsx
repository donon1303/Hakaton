import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AISphere } from '../../components/AISphere';
import { Icon } from '../../components/Icon';
import type { WorkspaceData } from '../../data/model';
import { demoInvitation, emptyIntake, setupFor, teamCountLabel, type LocalProfile, type ProjectDraft } from '../../data/onboarding';
import { ProjectPreferences } from './SetupSteps';
import { UserMenu } from '../../components/UserMenu';
import type { ProfileActions } from './PersonalProfile';
import type { LocalWorkspaceStore } from '../../data/useLocalWorkspace';

export function OnboardingShell({ children, label, action, welcome = false }: {
  children: ReactNode; label?: string; action?: ReactNode; welcome?: boolean;
}) {
  return <div className={'screen compact-screen onboarding-screen' + (welcome ? ' onboarding-welcome-screen' : '')}>
    <header className="topbar">
      <div className="identity"><img src="./assets/signal.svg" alt="" /><span>AI TeamLead</span></div>
      {label && <span className="onboarding-scope">{label}</span>}
      {action && <div className="onboarding-header-action">{action}</div>}
    </header>
    {!welcome && <img className="onboarding-orbit" src="./assets/orbital-shell.svg" alt="" />}
    <img className="foreground onboarding-foreground" src="./assets/foreground.svg" alt="" />
    {children}
  </div>;
}

const advantages = [
  ['people', 'Решения команды'], ['sparks', 'Задание агенту'], ['layers', 'Ручная приёмка']
] as const;

export function Welcome({ onDemo, error }: { onDemo: () => void; error: string }) {
  return <OnboardingShell welcome action={<Link className="workspace-source" to="/server">
    <Icon name="plug" />Подключиться к серверу</Link>}>
    <main className="onboarding-content onboarding-welcome">
      <div className="onboarding-hero" aria-hidden="true">
        <div className="onboarding-planet"><AISphere /><img src="./assets/signal.svg" alt="" /></div>
        {(['back', 'front'] as const).flatMap(depth => (['first', 'second', 'third'] as const).map(orbit =>
          <div key={depth + orbit} className={`onboarding-trajectory trajectory-${orbit} trajectory-${depth}`}>
            <svg focusable="false"><ellipse cx="50%" cy="50%" /></svg>
            <span className="onboarding-orbit-point" />
          </div>
        ))}
      </div>
      <div className="onboarding-welcome-copy">
        <h1>Вернись в проект без догадок</h1>
        <p className="onboarding-intro">Узнай, что решила команда, почему открылась задача и что делать дальше.</p>
        <ul className="onboarding-advantages">{advantages.map(([icon, title]) =>
          <li key={icon}><Icon name={icon} /><span>{title}</span></li>
        )}</ul>
        <div className="onboarding-welcome-actions">
          <Link className="task-button task-primary" to="/welcome/new">Начать работу <Icon name="arrow" /></Link>
          <Link className="task-button task-secondary" to="/welcome/sign-in">Войти в аккаунт</Link>
          <button type="button" className="onboarding-demo-link" aria-describedby="welcome-demo-hint"
            onClick={onDemo}>Попробовать демоверсию <Icon name="arrow" /></button>
          <p id="welcome-demo-hint" className="onboarding-demo-hint">Согласование API → открытая задача. Без регистрации.</p>
        </div>
        {error && <p role="alert" className="onboarding-error">{error}</p>}
      </div>
    </main>
  </OnboardingShell>;
}

export function LocalProfileForm({ mode, store, onSuccess }: {
  mode: 'new' | 'sign-in'; store: LocalWorkspaceStore; onSuccess: () => void;
}) {
  const [name, setName] = useState('');
  const [selected, setSelected] = useState(store.profile?.id ?? store.data.profiles[0]?.id ?? '');
  const [error, setError] = useState('');
  const creating = mode === 'new';
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating && store.data.profiles.some(profile => profile.name.toLocaleLowerCase('ru') === name.trim().toLocaleLowerCase('ru'))) {
      setError('Профиль с таким именем уже есть. Его можно выбрать на экране входа.');
      return;
    }
    if (creating ? store.createProfile(name) : store.openProfile(selected)) onSuccess();
  }

  return <OnboardingShell welcome action={<Link to="/welcome" className="onboarding-text-link">На экран приветствия</Link>}>
    <main className="onboarding-content onboarding-auth">
      <section aria-labelledby="local-profile-heading" className={creating ? "onboarding-auth-form onboarding-auth-create" : "onboarding-auth-form"}>
        <h1 id="local-profile-heading">{creating ? 'Создание профиля' : 'Вход в аккаунт'}</h1>
        <p className="onboarding-intro">{creating ? 'Как к вам обращаться?' : 'Выберите сохранённый профиль.'}</p>
        <form onSubmit={submit} className="onboarding-form">
          {creating ? <label className="task-field"><span className="sr-only">Имя</span>
            <input required placeholder="Введите имя" maxLength={60} autoComplete="given-name" value={name} onChange={event => { setName(event.target.value); setError(''); }} />
          </label> : store.data.profiles.length > 0 ? <label className="task-field">Локальный профиль
            <select required value={selected} onChange={event => setSelected(event.target.value)}>
              {store.data.profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
            </select>
          </label> : <p className="onboarding-muted">На этом устройстве ещё нет локальных профилей.</p>}
          {error || store.error ? <p role="alert" className="onboarding-error">{error || store.error}</p> : null}
          {creating || store.data.profiles.length > 0
            ? <button className="task-button task-primary" type="submit" disabled={creating ? !name.trim() : !selected}>{creating ? 'Создать профиль' : 'Войти локально'}</button>
            : <Link className="task-button task-primary" to="/welcome/new">Создать профиль</Link>}
        </form>
        <p className="onboarding-muted">Демонстрационный вход на этом устройстве. Пароль и электронная почта не нужны.</p>
        <Link className="onboarding-text-link" to={creating ? '/welcome/sign-in' : '/welcome'}>{creating ? 'Выбрать существующий профиль' : 'Назад'}</Link>
      </section>
    </main>
  </OnboardingShell>;
}

export function Projects({ profile, demo, drafts, store, people, profileActions, onNew, onOpenDemo, onOpenProject, onWelcome }: {
  profile: LocalProfile; demo: WorkspaceData; drafts: ProjectDraft[]; store: LocalWorkspaceStore; people: number; profileActions: ProfileActions;
  onNew: () => void; onOpenDemo: () => void; onOpenProject: (id: string) => void; onWelcome: () => void;
}) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.trim().toUpperCase() === demoInvitation) {
      if (store.joinDemo(code)) {
        setCode('');
        setMessage({ text: 'Демопроект добавлен в твоё рабочее пространство.' });
      }
      return;
    }
    const project = store.joinProject(code);
    if (!project) {
      setMessage({ text: 'Код не распознан. Проверь код локального проекта.', error: true });
      return;
    }
    setCode('');
    setMessage({ text: project.active ? 'Проект добавлен в твоё рабочее пространство.'
      : 'Ты присоединился к команде. Рабочая область откроется после запуска проекта.' });
  }
  return <OnboardingShell label="Рабочее пространство" action={<div className="onboarding-profile">
    <UserMenu user={profile} avatarClass="onboarding-avatar" {...profileActions} />
    <button type="button" className="onboarding-text-link" onClick={onWelcome}>На экран приветствия</button>
  </div>}>
    <main className="onboarding-content onboarding-projects">
      <div className="onboarding-section-heading">
        <h1>Твои проекты</h1>
        <button type="button" className="task-button task-primary" onClick={onNew}>+ Создать проект</button>
        <p className="onboarding-intro">Продолжи работу, создай новый проект или присоединись к команде.</p>
      </div>
      {store.error && <p role="alert" className="onboarding-error">{store.error}</p>}
      {profile.demoMembership || drafts.length > 0 ? <ul className="onboarding-project-list">
        {profile.demoMembership && <li><button type="button" className="onboarding-project-row onboarding-demo-project" onClick={onOpenDemo}>
          <span className="onboarding-project-icon"><Icon name="folder" /></span>
          <span><strong>{demo.project.name}</strong><small>Frontend-разработчик · {teamCountLabel(people)}</small>
            <small>{demo.sprint && `Спринт ${demo.sprint.number} · ${demo.sprint.title}`}</small></span>
          <span className="onboarding-badge active-project">Активный · демо</span><Icon name="arrow" />
        </button></li>}
        {drafts.map(draft => {
          const owner = draft.ownerId === profile.id;
          const canEnter = !!draft.active || owner;
          const setup = setupFor(draft);
          const roles = setup.roles[profile.id]?.map(role => role.title).filter(Boolean).join(' · ');
          const row = <>
            <span className="onboarding-project-icon"><Icon name="folder" /></span>
            <span><strong>{canEnter ? draft.details.name.trim() || 'Проект без названия' : 'Команда локального проекта'}</strong>
              <small>{roles || (owner ? 'Организатор проекта' : 'Участник команды')} · {teamCountLabel(1 + setup.memberIds.length)}</small>
              <small>{canEnter ? draft.details.stage || 'Знакомство с проектом' : 'Организатор ещё настраивает проект'}</small></span>
            <span className={'onboarding-badge' + (draft.active ? ' active-project' : '')}>
              {draft.active ? 'Активный' : owner ? 'Черновик' : 'Ожидает запуска'}</span>
            {canEnter && <Icon name="arrow" />}
          </>;
          return <li key={draft.id}>
            {draft.active ? <button type="button" className="onboarding-project-row" onClick={() => onOpenProject(draft.id)}>{row}</button>
              : owner ? <Link className="onboarding-project-row" to={'/create/' + encodeURIComponent(draft.id)}>{row}</Link>
                : <div className="onboarding-project-row project-pending">{row}</div>}
            {!owner && <details className="onboarding-member-settings">
              <summary>Мой профиль в проекте</summary>
              <ProjectPreferences value={setup.intake[profile.id] ?? emptyIntake} onChange={value => store.updateIntake(draft.id, value)} />
            </details>}
          </li>;
        })}
      </ul> : <p className="onboarding-empty">У тебя пока нет проектов. Создай первый проект или открой демопроект по коду.</p>}
      <section className="onboarding-join" aria-labelledby="onboarding-join-title">
        <div className="onboarding-join-copy"><span className="onboarding-project-icon"><Icon name="people" /></span><div>
          <h2 id="onboarding-join-title">Присоединиться к команде</h2>
          <p className="onboarding-muted">Локальный демосценарий. Тестовый код <code>{demoInvitation}</code>.</p>
        </div></div>
        <form onSubmit={join}>
          <label className="sr-only" htmlFor="onboarding-code">Код приглашения</label>
          <input required id="onboarding-code" maxLength={60} placeholder="Код приглашения" value={code} onChange={event => setCode(event.target.value)} />
          <button type="submit" className="task-button task-secondary">Присоединиться</button>
        </form>
        {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'onboarding-error' : 'onboarding-muted'}>{message.text}</p>}
      </section>
    </main>
  </OnboardingShell>;
}
