import { Link } from 'react-router-dom';
import { AvatarPhoto } from '../../components/AvatarPhoto';
import type { ProfileAvatar } from '../../data/avatar';
import { Icon } from '../../components/Icon';
import type { WorkspaceData } from '../../data/model';
import { autonomyModes, initiativeModes, intellectualMembers, permissionLabels, permissionReason, type Permission, type TeamMember, type TeamSettings } from '../../data/teamModel';
import { statusLabels } from '../../data/taskService';
import type { TeamStore } from '../../data/useTeam';
import type { TaskProgressStore } from '../../data/useTaskProgress';

export function TeamAvatar({ name, index = 0, assistant = false, photo }: { name: string; index?: number; assistant?: boolean; photo?: ProfileAvatar }) {
  return <span className="team-avatar" data-tone={index % 7} aria-hidden="true">
    {assistant ? <img src="./assets/signal.svg" alt="" /> : <AvatarPhoto name={name} photo={photo} />}
  </span>;
}

export function MemberProfile({ member, index, data, store }: {
  member: TeamMember; index: number; data: WorkspaceData; store: TaskProgressStore;
}) {
  const own = member.id === data.user.id;
  const tasks = own ? data.tasks.filter(task => store.get(task).status !== 'done') : [];

  return <div className="team-profile team-scroll" role="region" aria-label={'Профиль: ' + member.name} tabIndex={0}>
    <div className="team-profile-heading">
      <TeamAvatar name={member.name} photo={member.avatar} index={index} />
      <div><h2>{member.name}</h2><p>{member.role}{own && ' · Ты'}</p></div>
    </div>
    <div className="team-profile-block"><h3>Зона ответственности</h3><p>{member.responsibility || 'Пока не определена.'}</p></div>
    <div className="team-profile-block"><h3>Навыки</h3>
      {member.skills.length ? <ul className="team-skills">{member.skills.map(skill => <li key={skill}>{skill}</li>)}</ul> : <p>Пока не указаны.</p>}
    </div>
    <div className="team-profile-block"><h3>Текущие задачи</h3>
      {tasks.length ? <ul className="team-plain-list">{tasks.map(task => {
        const status = store.get(task).status;
        return <li key={task.id}><Link className="team-task-row" to={'/tasks/' + encodeURIComponent(task.id)}>
          <Icon name="document" /><span><span className="team-task-number">{task.id}</span> · {task.title}</span>
          <span className={'task-status--' + status}>{statusLabels[status]}</span>
        </Link></li>;
      })}</ul> : <p>У участника пока нет доступных задач.</p>}
    </div>
  </div>;
}

function SegmentedSetting<T extends string>({ title, value, options, onChange }: {
  title: string; value: T; options: Record<T, { label: string; description: string }>; onChange: (value: T) => void;
}) {
  return <fieldset className="team-setting">
    <legend>{title}</legend>
    <div className="team-segment">
      {(Object.keys(options) as T[]).map(key => <label key={key}>
        <input className="sr-only" type="radio" name={title} value={key} checked={value === key} onChange={() => onChange(key)} />
        <span>{options[key].label}</span>
      </label>)}
    </div>
    <p className="team-muted">{options[value].description}</p>
  </fieldset>;
}

export function AssistantProfile({ team, data, store }: { team: TeamStore; data: WorkspaceData; store: TaskProgressStore }) {
  const { settings, changeSettings } = team;
  const blocked = data.tasks.find(task => store.get(task).status === 'blocked');
  const notice = settings.permissions.analyze && settings.initiative !== 'minimal' && blocked
    ? `${blocked.id} · ${blocked.blocker ?? 'Задача заблокирована.'}${settings.initiative === 'maximal' ? ' Вынеси условие разблокировки на совет команды.' : ''}`
    : undefined;
  return <div className="team-profile team-scroll" role="region" aria-label="Профиль ИИ-тимлида" tabIndex={0}>
    <div className="team-profile-heading">
      <TeamAvatar name="ИИ-тимлид" assistant />
      <div><h2>ИИ-тимлид</h2><p>Координатор и наставник команды</p></div>
    </div>
    <AISettingsControls settings={settings} onChange={changeSettings} disabled={!team.settingsEditable} />
    {!team.settingsEditable && <p className="team-muted team-note">Командные настройки меняет организатор.</p>}
      <p className="team-muted team-note">Деморежим · автоматическое изменение задач недоступно</p>
      {notice && <p className="team-note"><strong>К вниманию команды</strong> · {notice}</p>}
      {team.error && <p role="alert" className="team-note">{team.error}</p>}
  </div>;
}

export function AISettingsControls({ settings, onChange: changeSettings, disabled }: {
  settings: TeamSettings; onChange: (settings: TeamSettings) => void; disabled?: boolean;
}) {
  function toggle(key: Permission, checked: boolean) {
    if (!permissionReason(settings, key)) changeSettings({ ...settings, permissions: { ...settings.permissions, [key]: checked } });
  }

  return <fieldset className="team-ai-settings" disabled={disabled}>
    <SegmentedSetting title="Уровень автономности" options={autonomyModes} value={settings.autonomy}
      onChange={autonomy => changeSettings({ ...settings, autonomy })} />
    <SegmentedSetting title="Проактивность" options={initiativeModes} value={settings.initiative}
      onChange={initiative => changeSettings({ ...settings, initiative })} />
    <section className="team-profile-block"><h3>Полномочия</h3>
      {(Object.keys(permissionLabels) as Permission[]).map(key => {
        const reason = permissionReason(settings, key);
        return <label className="team-permission" key={key}>
          <span>{permissionLabels[key]}{reason && <small>{reason}</small>}</span>
          <input type="checkbox" role="switch" checked={!reason && settings.permissions[key]} disabled={!!reason}
            aria-label={permissionLabels[key]} onChange={event => toggle(key, event.target.checked)} />
        </label>;
      })}
    </section>
  </fieldset>;
}

export function Members({ selected, onSelect, data, team, store, members }: {
  selected: string; onSelect: (id: string) => void; data: WorkspaceData; team: TeamStore;
  store: TaskProgressStore; members: TeamMember[];
}) {
  const assistant = intellectualMembers.some(member => member.id === selected);
  const index = Math.max(0, members.findIndex(member => member.id === selected));
  const count = new Intl.PluralRules('ru').select(members.length);
  const people = count === 'one' ? 'участник' : count === 'few' ? 'участника' : 'участников';
  return <div className="team-columns">
    <div className="team-list team-scroll" role="region" aria-label="Список участников" tabIndex={0}>
      <p className="team-muted team-count">{members.length} {people} · {intellectualMembers.length} ИИ-тимлид</p>
      <ul className="team-plain-list">
        {members.map((member, i) => <li key={member.id}>
          <button className="team-member" type="button" aria-pressed={!assistant && index === i} onClick={() => onSelect(member.id)}>
            <TeamAvatar name={member.name} photo={member.avatar} index={i} />
            <span><strong>{member.name}{member.id === data.user.id && <span className="team-you"> · Ты</span>}</strong><small>{member.role}</small></span>
          </button>
        </li>)}
      </ul>
      <div className="team-ai-row">{intellectualMembers.map(member => <button key={member.id} className="team-member" type="button"
        aria-pressed={selected === member.id} onClick={() => onSelect(member.id)}>
        <TeamAvatar name={member.name} assistant /><span><strong>{member.name}</strong><small>{member.role}</small></span>
      </button>)}</div>
      <p className="team-muted team-note">{data.demo ? 'Демонстрационный состав' : 'Локальная команда'}</p>
    </div>
    {assistant ? <AssistantProfile team={team} data={data} store={store} />
      : <MemberProfile key={members[index].id} member={members[index]} index={index} data={data} store={store} />}
  </div>;
}
