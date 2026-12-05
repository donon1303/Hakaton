import { useId, useState, type FormEvent } from 'react';
import { emptyPersonalDetails, projectRoles, type LocalProfile, type PersonalDetails } from '../../data/onboarding';
import { TaskDialog } from '../tasks/TaskDialogs';

export interface ProfileActions {
  onEdit: () => void;
  onSwitch: () => void;
}

export function PersonalProfile({ profile, onClose, onSave }: {
  profile: LocalProfile;
  onClose: () => void;
  onSave: (name: string, details: PersonalDetails) => string;
}) {
  const original = profile.personal ?? emptyPersonalDetails;
  const [name, setName] = useState(profile.name);
  const [details, setDetails] = useState(original);
  const [confirmClose, setConfirmClose] = useState(false);
  const [error, setError] = useState('');
  const roles = useId();
  const about = useId();
  const experience = useId();
  const skills = useId();
  const skillsHint = skills + '-hint';
  const changed = name !== profile.name || Object.keys(details).some(key => {
    const field = key as keyof PersonalDetails;
    return details[field] !== original[field];
  });

  function change(field: keyof PersonalDetails, value: string) {
    setDetails(previous => ({ ...previous, [field]: value }));
    setError('');
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = onSave(name, details);
    if (error) setError(error);
    else onClose();
  }
  function requestClose() {
    if (changed) setConfirmClose(true);
    else onClose();
  }

  return <TaskDialog className="personal-profile-dialog" title="Личный профиль" onClose={requestClose}>
    <form className="personal-profile-form" onSubmit={submit}>
      <div className="personal-profile-fields">
        <div className="personal-profile-identity">
          <span className="onboarding-avatar" aria-hidden="true">{Array.from(profile.name)[0]}</span>
          <div><strong>{profile.name}</strong><p>Локальный профиль</p></div>
        </div>
        <label className="task-field">Имя
          <input required maxLength={60} autoComplete="given-name" value={name}
            onChange={event => { setName(event.target.value); setError(''); }} />
        </label>
        <div className="task-field">
          <label htmlFor={about}>О себе</label>
          <textarea id={about} rows={2} maxLength={1000} placeholder="Расскажи немного о себе" value={details.about}
            onChange={event => change('about', event.target.value)} />
        </div>
        <div className="task-field">
          <label htmlFor={skills}>Навыки</label>
          <input id={skills} maxLength={300} placeholder="Например, React, Python, Figma" aria-describedby={skillsHint}
            value={details.skills} onChange={event => change('skills', event.target.value)} />
          <small id={skillsHint} className="onboarding-muted">Навыки видны участникам твоих проектов.</small>
        </div>
        <div className="task-field">
          <label htmlFor={experience}>Опыт</label>
          <textarea id={experience} rows={2} maxLength={800} placeholder="Расскажи о своём опыте" value={details.experience}
            onChange={event => change('experience', event.target.value)} />
        </div>
        <label className="task-field">Интересы
          <input maxLength={300} placeholder="Какими направлениями интересуешься?" value={details.interests}
            onChange={event => change('interests', event.target.value)} />
        </label>
        <label className="task-field">Предпочтительная специализация
          <input list={roles} maxLength={70} placeholder="Выбери или укажи свою" value={details.specialization}
            onChange={event => change('specialization', event.target.value)} />
          <datalist id={roles}>{projectRoles.map(role => <option key={role} value={role} />)}</datalist>
        </label>
      </div>
      <div className="personal-profile-footer">
        {error && <p role="alert" className="onboarding-error">{error}</p>}
        {confirmClose && <><p role="status">Сохранить изменения перед закрытием?</p>
          <button type="button" className="task-button task-secondary" onClick={onClose}>Не сохранять</button></>}
        <button type="submit" className="task-button task-primary">Сохранить изменения</button>
      </div>
    </form>
  </TaskDialog>;
}
