import { useRef, useState } from 'react';
import type { User, Project, Sprint } from '../data/model';
import { TaskDialog } from '../pages/tasks/TaskDialogs';
import { Icon } from './Icon';
import { Button } from './Button';

export function Header({ user, project, sprint, compact, onReset }: {
  user: User; project: Project; sprint: Sprint; compact: boolean; onReset?: () => boolean;
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetError, setResetError] = useState(false);
  const profile = useRef<HTMLDivElement>(null);

  function closeConfirmation() {
    setConfirmReset(false);
    setResetError(false);
    requestAnimationFrame(() => profile.current?.querySelector('button')?.focus());
  }

  return <header className="topbar">
    <div className="identity"><img src="./assets/signal.svg" alt="" /><span>AI TeamLead</span></div>
    {!compact && <span className="brand-divider" aria-hidden="true" />}
    <Button className="project">{project.name} <Icon name="down" /></Button>
    {!compact && <span className="sprint-tag">Спринт {sprint.number} · {sprint.title}</span>}
    <div className="personal-tools">
      {!compact && <Button className="tool" aria-label="Поиск" title="Поиск"><Icon name="search" /></Button>}
      <Button className="tool bell" aria-label="Уведомления, есть новое" title="Уведомления"><Icon name="bell" /></Button>
      <div className="profile-control" ref={profile} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setProfileOpen(false);
      }} onKeyDown={event => {
        if (event.key === 'Escape' && profileOpen) {
          event.stopPropagation();
          setProfileOpen(false);
          profile.current?.querySelector('button')?.focus();
        }
      }}>
        <Button className="avatar" aria-label={user.profileLabel} title={user.name} aria-expanded={onReset ? profileOpen : undefined}
          aria-controls={profileOpen ? 'profile-actions' : undefined}
          onClick={onReset ? () => setProfileOpen(open => !open) : undefined}>{user.name[0]}</Button>
        {profileOpen && <div id="profile-actions" className="profile-actions">
          <button type="button" onClick={() => { setProfileOpen(false); setConfirmReset(true); }}>Сбросить демоданные</button>
        </div>}
      </div>
    </div>
    {confirmReset && onReset && <TaskDialog title="Сбросить демоданные?" onClose={closeConfirmation}>
      <p className="task-dialog-summary">Задачи, результаты, диалоги, предложения и настройки ИИ этого демопроекта вернутся к исходному состоянию.</p>
      <div className="task-dialog-actions">
        <button type="button" autoFocus className="task-button task-secondary" onClick={closeConfirmation}>Отмена</button>
        <button type="button" className="task-button task-primary" onClick={() => {
          if (!onReset()) setResetError(true);
        }}>Подтвердить сброс</button>
      </div>
      {resetError && <p role="alert">Не удалось завершить сброс. Попробуй ещё раз.</p>}
    </TaskDialog>}
  </header>;
}
