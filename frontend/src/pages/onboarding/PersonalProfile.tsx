import { useId, useState, type FormEvent } from 'react';
import { emptyPersonalDetails, type LocalProfile, type PersonalDetails, type ProfileSkill } from '../../data/onboarding';
import { TaskDialog } from '../tasks/TaskDialogs';
import { ProfileSkills } from './ProfileSkills';
import { ProfileSpecialization } from './ProfileSpecialization';
import { ProfileAvatarEditor } from './ProfileAvatarEditor';
import { SkillProposalDetails, type SkillDevelopmentActions } from '../../components/SkillProposalDetails';
import type { ProfileAvatar } from '../../data/avatar';

export interface ProfileActions {
  onEdit: () => void;
  onContribution: () => void;
  onSettings: () => void;
  onMemory: () => void;
  onSwitch: () => void;
  onProjects: () => void;
  onSignOut: () => void;
}

export function PersonalProfile({ profile, onClose, onSave, development }: {
  profile: LocalProfile;
  development: SkillDevelopmentActions;
  onClose: () => void;
  onSave: (name: string, details: PersonalDetails, avatar?: ProfileAvatar, original?: LocalProfile) => string;
}) {
  const [opened] = useState(profile);
  const original = profile.personal ?? emptyPersonalDetails;
  const [avatar, setAvatar] = useState(profile.avatar);
  const [name, setName] = useState(profile.name);
  const [fields, setFields] = useState(original);
  const [skillDraft, setSkillDraft] = useState<ProfileSkill[]>();
  const [proposalId, setProposalId] = useState<string>();
  const details = { ...fields, skills: skillDraft ?? original.skills };
  const waiting = development.offers.filter(offer => offer.status === 'pending');
  const proposal = development.offers.find(offer => offer.id === proposalId);
  const [confirmClose, setConfirmClose] = useState(false);
  const [error, setError] = useState('');
  const id = useId();
  const changed = avatar !== profile.avatar || name !== profile.name || (Object.keys(details) as (keyof PersonalDetails)[])
    .some(field => details[field] !== original[field]);

  function change<K extends keyof PersonalDetails>(field: K, value: PersonalDetails[K]) {
    setFields(previous => ({ ...previous, [field]: value }));
    setError('');
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = onSave(name, details, avatar, opened);
    if (error) setError(error);
    else onClose();
  }
  function requestClose() {
    if (changed) setConfirmClose(true);
    else onClose();
  }

  return <TaskDialog className="personal-profile-dialog" title="Мой профиль" onClose={requestClose}>
    <form className="personal-profile-form" onSubmit={submit}>
      <div className="personal-profile-fields">
        <div className="personal-profile-identity">
          <ProfileAvatarEditor name={name.trim() || profile.name} photo={avatar} onChange={setAvatar} />
          <label className="task-field">Имя
            <input required maxLength={60} autoComplete="given-name" value={name}
              onChange={event => { setName(event.target.value); setError(''); }} />
          </label>
          <ProfileSpecialization value={details.specialization} onChange={value => change('specialization', value)} />
        </div>
        <div className="task-field">
          <label htmlFor={id + '-about'}>О себе</label>
          <textarea id={id + '-about'} rows={2} maxLength={1000} placeholder="Расскажи немного о себе"
            value={details.about} onChange={event => change('about', event.target.value)} />
        </div>
        <ProfileSkills skills={details.skills} onChange={setSkillDraft} proposals={waiting.length > 0 &&
          <button type="button" className="profile-skill-proposals" onClick={() => setProposalId(waiting[0].id)}>
            Предложения ИИ · {waiting.length}
          </button>} />
        <div className="personal-profile-pair">
          <div className="task-field">
            <label htmlFor={id + '-interests'}>Интересы</label>
            <textarea id={id + '-interests'} rows={2} maxLength={300} placeholder="Какими направлениями интересуешься?"
              value={details.interests} onChange={event => change('interests', event.target.value)} />
          </div>
          <div className="task-field">
            <label htmlFor={id + '-goals'}>Цели обучения</label>
            <textarea id={id + '-goals'} rows={2} maxLength={800} placeholder="Чему хочешь научиться?"
              value={details.learningGoals} onChange={event => change('learningGoals', event.target.value)} />
          </div>
        </div>
      </div>
      <div className="personal-profile-footer">
        {error && <p role="alert" className="onboarding-error">{error}</p>}
        {confirmClose && <p role="status">Сохранить изменения перед закрытием?</p>}
        <button type="button" className="task-button task-secondary" onClick={onClose}>
          {confirmClose ? 'Не сохранять' : 'Отмена'}
        </button>
        <button type="submit" className="task-button task-primary">Сохранить</button>
      </div>
    </form>
    {proposal && <TaskDialog title="Предложение ИИ-тимлида" className="skill-proposal-dialog" onClose={() => setProposalId(undefined)}>
      {waiting.length > 1 && <div className="skill-proposal-picker" aria-label="Ожидающие предложения">
        {waiting.map(offer => <button key={offer.id} className="task-button task-secondary" type="button"
          aria-pressed={proposal.id === offer.id} onClick={() => setProposalId(offer.id)}>{offer.skillName}</button>)}
      </div>}
      <SkillProposalDetails key={proposal.id} offer={proposal} actions={development} blocked={Boolean(skillDraft)}
        onFollowSource={changed ? undefined : onClose} />
    </TaskDialog>}
  </TaskDialog>;
}
