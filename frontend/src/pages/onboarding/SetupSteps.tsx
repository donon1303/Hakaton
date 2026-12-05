import { useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../../components/Icon';
import { emptyIntake, initialPlan, projectCode, projectRoles, suggestRole, teamCountLabel, legacyProfileFields,
  type LocalProfile, type MemberIntake, type ProjectDraft, type ProjectSetupState, type RoleAssignment, type SetupStep } from '../../data/onboarding';
import type { MentorMode } from '../../data/model';
import { mentorModes } from '../../data/taskService';
import { autonomyModes, initiativeModes, normalizeTeamSettings } from '../../data/teamModel';
import { AISettingsControls, TeamAvatar } from '../team/TeamProfiles';

export function StepColumns({ leftTitle, rightTitle, left, right }: {
  leftTitle: string; rightTitle: string; left: ReactNode; right: ReactNode;
}) {
  return <div className="onboarding-setup-columns">
    <section className="onboarding-input-side onboarding-scroll" aria-label={leftTitle} tabIndex={0}>
      <h2>{leftTitle}</h2>{left}
    </section>
    <section className="onboarding-detail-side onboarding-scroll" aria-label={rightTitle} tabIndex={0}>
      <h2>{rightTitle}</h2>{right}
    </section>
  </div>;
}

const projectPreferenceFields = [
  ['preference', 'Предпочтительная роль'], ['availability', 'Доступное время']
] as const;

export function ProjectPreferences({ value, onChange }: { value: MemberIntake; onChange: (value: MemberIntake) => void }) {
  const previous = legacyProfileFields.filter(field => value[field]?.trim());
  const labels = { skills: 'Навыки', experience: 'Опыт', interests: 'Интересы' };
  return <><div className="setup-intake-fields">{projectPreferenceFields.map(([key, label]) => <label key={key} className="task-field">{label}
    <input value={value[key]} maxLength={key === 'preference' ? 70 : 220}
      onChange={event => onChange({ ...value, [key]: event.target.value })} />
  </label>)}</div>
    {previous.length > 0 && <details className="legacy-preferences onboarding-muted">
      <summary>Прежние сведения в этом проекте</summary>
      {previous.map(field => <p key={field}><strong>{labels[field]}</strong> · {value[field]}</p>)}
    </details>}
  </>;
}

function SetupNote({ name, icon, children }: { name: string; icon: IconName; children: ReactNode }) {
  return <div className="setup-note"><span className="onboarding-project-icon"><Icon name={icon} /></span>
    <div><strong>{name}</strong><p className="onboarding-muted">{children}</p></div>
  </div>;
}

export function TeamSetup({ draft, setup, profiles, onSolo }: {
  draft: ProjectDraft; setup: ProjectSetupState; profiles: LocalProfile[]; onSolo: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [feedback, setFeedback] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const code = projectCode(draft);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback('Код скопирован.');
    } catch {
      input.current?.select();
      try {
        setFeedback(document.execCommand('copy') ? 'Код скопирован.' : 'Код выделен. Скопируй его вручную.');
      } catch { setFeedback('Код выделен. Скопируй его вручную.'); }
    }
  }
  return <section className="project-intake team-setup" aria-labelledby="setup-team-title">
    <header className="project-intake-heading">
      <h2 id="setup-team-title">Соберём команду</h2>
      <p className="onboarding-intro">Пригласи участников сейчас или продолжи самостоятельно</p>
    </header>
    <div className="team-setup-scroll onboarding-scroll">
      <div className="team-setup-body project-intake-fields">
        <div className="team-setup-roster-heading">
          <h3 id="setup-roster-title">Участники проекта</h3>
          <span>{teamCountLabel(profiles.length)}</span>
        </div>
        <ul className="team-setup-roster onboarding-scroll" aria-labelledby="setup-roster-title" tabIndex={0}>
          {profiles.map((profile, index) => {
            const organizer = profile.id === draft.ownerId;
            const roles = (setup.roles[profile.id] ?? []).map(role => role.title.trim()).filter(Boolean);
            return <li key={profile.id}>
              <TeamAvatar name={profile.name} photo={profile.avatar} index={index} />
              <div><strong>{profile.name}</strong>
                <p className="onboarding-muted">{[organizer ? 'Организатор проекта' : roles.length ? '' : 'Участник команды',
                  ...roles, organizer ? 'Ты' : ''].filter(Boolean).join(' · ')}</p>
              </div>
            </li>;
          })}
        </ul>
        <div className="setup-code">
          <label htmlFor="setup-invite-code">Код приглашения</label>
          <div><input ref={input} id="setup-invite-code" title={code} value={code} readOnly />
            <button type="button" className="task-button task-secondary" onClick={() => void copy()} aria-label="Скопировать код">
              <Icon name="copy" />
            </button>
          </div>
          <p className="onboarding-muted">Код работает для локальных профилей на этом устройстве.</p>
          {feedback && <p role="status">{feedback}</p>}
        </div>
        <button type="button" className="task-button task-primary setup-invite-button"
          aria-expanded={expanded} aria-controls="setup-invite-help" onClick={() => setExpanded(!expanded)}>
          <Icon name="people" />Пригласить участника
        </button>
        <p hidden={!expanded} id="setup-invite-help" className="onboarding-muted">
          Участник входит в свой профиль и вводит код в разделе «Твои проекты». Рабочая область откроется после запуска проекта.
        </p>
        <button type="button" className="onboarding-text-link setup-inline-link team-setup-solo" onClick={onSolo}>
          Продолжить самостоятельно <Icon name="arrow" />
        </button>
      </div>
    </div>
  </section>;
}

const customRole = 'Другая роль';
export function RolesSetup({ setup, profiles, ownerId, onEditProfile, onChange }: {
  setup: ProjectSetupState; profiles: LocalProfile[]; ownerId: string;
  onEditProfile: () => void; onChange: (value: ProjectSetupState) => void;
}) {
  function storeRoles(id: string, roles: RoleAssignment[]) {
    onChange({ ...setup, roles: { ...setup.roles, [id]: roles } });
  }
  function addRole(id: string, title = '') {
    const roles = setup.roles[id] ?? [];
    if (!title || !roles.some(role => role.title === title)) {
      storeRoles(id, [...roles, { id: crypto.randomUUID(), title, responsibility: '' }]);
    }
  }
  return <StepColumns leftTitle="Распределение ролей" rightTitle="Распределение ответственности" left={<>
    <p className="onboarding-intro">Назначь участникам одну или несколько ролей. Роль можно уточнить позже.</p>
    <ul className="setup-members">{profiles.map(profile => {
      const roles = setup.roles[profile.id] ?? [];
      const preferences = setup.intake[profile.id] ?? emptyIntake;
      return <li className="setup-role-group" key={profile.id}>
        <header><TeamAvatar name={profile.name} photo={profile.avatar} /><div><strong>{profile.name}</strong>
          <p className="onboarding-muted">{roles.map(role => role.title).filter(Boolean).join(' · ') || 'Роль не определена'}</p></div></header>
        {roles.map((role, index) => {
          const known = projectRoles.some(option => option === role.title);
          const label = 'Роль ' + (index + 1) + ' · ' + profile.name;
          function update(change: Partial<RoleAssignment>) {
            storeRoles(profile.id, roles.map(item => item.id === role.id ? { ...item, ...change } : item));
          }
          return <div className="setup-role-editor" key={role.id}>
            <select aria-label={label} value={known ? role.title : customRole}
              onChange={event => update({ title: event.target.value === customRole ? '' : event.target.value })}>
              {projectRoles.map(option => <option key={option}>{option}</option>)}<option>{customRole}</option>
            </select>
            <button type="button" className="setup-remove-role" aria-label="Удалить роль" title="Удалить роль"
              onClick={() => storeRoles(profile.id, roles.filter(item => item.id !== role.id))}><Icon name="trash" /></button>
            {!known && <input aria-label={'Название: ' + label} value={role.title} maxLength={70}
              placeholder="Своя роль" onChange={event => update({ title: event.target.value })} />}
            <label className="task-field setup-role-responsibility">Зона ответственности
              <input aria-label={'Зона ответственности: ' + label} value={role.responsibility} maxLength={140}
                placeholder="Разработка интерфейса, интеграция с API…" onChange={event => update({ responsibility: event.target.value })} />
            </label>
          </div>;
        })}
        <button className="onboarding-text-link setup-inline-link" type="button" onClick={() => addRole(profile.id)}>
          + Добавить роль <span className="sr-only">{profile.name}</span>
        </button>
        {profile.id === ownerId ? <div className="setup-role-preferences">
          <ProjectPreferences value={preferences} onChange={value => onChange({
            ...setup, intake: { ...setup.intake, [profile.id]: value }
          })} />
        </div> : preferences.availability && <p className="onboarding-muted">Доступное время · {preferences.availability}</p>}
      </li>;
    })}</ul>
  </>} right={<div className="setup-notes">{profiles.map(profile => {
    const suggestion = suggestRole(profile, setup.intake[profile.id] ?? emptyIntake);
    const accepted = suggestion && setup.roles[profile.id]?.some(role => role.title === suggestion.role);
    return <SetupNote key={profile.id} name={profile.name} icon="sparks">
      {suggestion ? <>{suggestion.reason} Предложение: <strong>{suggestion.role}</strong>.
        {!accepted && <button type="button" className="onboarding-text-link setup-inline-link" onClick={() => addRole(profile.id, suggestion.role)}>
          Принять роль <span className="sr-only">для {profile.name}</span>
        </button>}</> : 'Недостаточно сведений для рекомендации. Роль можно выбрать вручную.'}
      {profile.id === ownerId && <button type="button" className="onboarding-text-link setup-inline-link" onClick={onEditProfile}>
        Личный профиль
      </button>}
    </SetupNote>;
  })}</div>} />;
}

const mentorDescriptions: Record<MentorMode, string> = {
  independent: 'Минимум подсказок.', mentor: 'Объяснения и рекомендации.', guided: 'Подробные инструкции и сопровождение.'
};
export function AISetup({ setup, onChange }: { setup: ProjectSetupState; onChange: (value: ProjectSetupState) => void }) {
  return <StepColumns leftTitle="Как будем работать?" rightTitle="Формат наставничества" left={<>
    <p className="onboarding-intro">Выбери, как ИИ будет участвовать в работе команды.</p>
    <div className="setup-ai-controls"><AISettingsControls settings={setup.settings}
      onChange={settings => onChange({ ...setup, settings: normalizeTeamSettings(settings) })} /></div>
    <p className="onboarding-muted">Автоматическое изменение задач в деморежиме недоступно.</p>
  </>} right={<>
    <p className="onboarding-intro">Эта настройка применяется только к твоим задачам.</p>
    <div className="setup-mentor-options" role="radiogroup" aria-label="Личный формат наставничества">
      {(Object.keys(mentorDescriptions) as MentorMode[]).map(mode => <label className="setup-choice" key={mode}>
        <input type="radio" name="setup-mentor-mode" checked={setup.mentorMode === mode}
          onChange={() => onChange({ ...setup, mentorMode: mode })} />
        <span><strong>{mode === 'mentor' ? 'С наставником' : mentorModes[mode]}</strong><small>{mentorDescriptions[mode]}</small></span>
      </label>)}
    </div>
  </>} />;
}

export function StartSetup({ draft, setup, profiles, onEdit, onChange }: {
  draft: ProjectDraft; setup: ProjectSetupState; profiles: LocalProfile[];
  onEdit: (step: SetupStep) => void; onChange: (value: ProjectSetupState) => void;
}) {
  const rolesCount = profiles.filter(profile => setup.roles[profile.id]?.some(role => role.title.trim())).length;
  const summary = [
    [1, 'Сведения о проекте', draft.stepComplete ? 'Указаны название, цель и текущий этап.' : 'Нужно заполнить обязательные поля.', 'folder'],
    [2, 'Состав команды', 'Участников: ' + profiles.length + (profiles.length === 1 ? ' · работа самостоятельно' : ''), 'people'],
    [3, 'Распределение ролей', rolesCount ? 'Участников с назначенными ролями: ' + rolesCount : 'Роли ещё не назначены.', 'layers'],
    [4, 'Настройки ИИ', autonomyModes[setup.settings.autonomy].label + ' · ' + initiativeModes[setup.settings.initiative].label, 'sparks']
  ] as const;
  const [editing, setEditing] = useState(false);
  const text = initialPlan(draft);
  const plan = text.split('\n').map(line => line.trim()).filter(Boolean);
  return <StepColumns leftTitle="Всё готово к старту" rightTitle="Первоначальный план" left={<>
    <p className="onboarding-intro">Проверь сведения перед открытием рабочей области.</p>
    <ul className="setup-summary">{summary.map(([step, title, description, icon]) => {
      const status = setup.results[step];
      const done = step === 1 ? draft.stepComplete : status === 'done' && (step !== 3 || rolesCount > 0);
      return <li key={step}><button type="button" className="setup-member" onClick={() => onEdit(step)}>
        <span className="onboarding-project-icon"><Icon name={icon} /></span>
        <span><strong>{title}</strong><small>{status === 'skipped' ? 'Этап пропущен · ' : ''}{description}</small></span>
        {done ? <span className="setup-complete" aria-label="Завершено"><Icon name="check" /></span> : <span aria-hidden="true">·</span>}
      </button></li>;
    })}</ul>
  </>} right={<>
    <p className="onboarding-intro">{draft.details.stage}. Локальный шаблон, который можно изменить.</p>
    <div className="setup-plan">
      <h3><Icon name="sparks" /> Что дальше</h3>
      {editing ? <label className="task-field">Предложенные действия
        <textarea rows={5} value={text} maxLength={1800} onChange={event => onChange({ ...setup, planText: event.target.value })} />
      </label> : plan.length ? <ul>{plan.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p>План пока пуст.</p>}
      <button type="button" className="onboarding-text-link setup-inline-link" onClick={() => setEditing(!editing)}>
        {editing ? 'Готово' : 'Изменить план'}
      </button>
    </div>
    <p className="onboarding-muted">Действия из плана появятся на главной как предложения.</p>
  </>} />;
}
