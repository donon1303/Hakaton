import { useRef, useState } from 'react';
import type { User, Project, Sprint } from '../data/model';
import { TaskDialog } from '../pages/tasks/TaskDialogs';
import { Icon } from './Icon';
import { Button } from './Button';
import { UserMenu } from './UserMenu';
import type { ProfileActions } from '../pages/onboarding/PersonalProfile';

export interface ProjectPicker {
  options: { id: string; name: string }[];
  onSelect: (id: string) => void;
  onProjects: () => void;
}

export function Header({ user, project, sprint, compact, onReset, onLeave, leaveLabel, picker, profileActions }: {
  user: User; project: Project; sprint?: Sprint; compact: boolean; onReset?: () => boolean; onLeave?: () => void; leaveLabel?: string; picker?: ProjectPicker; profileActions: ProfileActions;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerButton = useRef<HTMLButtonElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetError, setResetError] = useState(false);

  function closeConfirmation() {
    setConfirmReset(false);
    setResetError(false);
  }

  return <header className="topbar">
    <div className="identity"><img src="./assets/signal.svg" alt="" /><span>AI TeamLead</span></div>
    {!compact && <span className="brand-divider" aria-hidden="true" />}
    <div className="project-control" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) setPickerOpen(false);
    }} onKeyDown={e => {
      if (e.key === 'Escape' && pickerOpen) {
        setPickerOpen(false);
        pickerButton.current?.focus();
      }
    }}>
      <button type="button" ref={pickerButton} className="project" aria-expanded={picker ? pickerOpen : undefined}
        aria-controls={pickerOpen ? 'project-picker' : undefined} onClick={() => picker && setPickerOpen(open => !open)}>
        <span className="project-name">{project.name}</span><Icon name="down" />
      </button>
      {pickerOpen && picker && <div id="project-picker" className="project-picker" aria-label="Доступные проекты">
        {picker.options.map(option => <button key={option.id} type="button" aria-current={option.id === project.id ? 'true' : undefined}
          onClick={() => { setPickerOpen(false); picker.onSelect(option.id); }}>{option.name}</button>)}
        <button type="button" onClick={() => { setPickerOpen(false); picker.onProjects(); }}>Твои проекты</button>
      </div>}
    </div>
    {!compact && sprint && <span className="sprint-tag">Спринт {sprint.number} · {sprint.title}</span>}
    <div className="personal-tools">
      {!compact && <Button className="tool" aria-label="Поиск" title="Поиск"><Icon name="search" /></Button>}
      <Button className="tool bell" aria-label="Уведомления, есть новое" title="Уведомления"><Icon name="bell" /></Button>
      <UserMenu user={user} {...profileActions} onReset={onReset && (() => setConfirmReset(true))}
        onLeave={onLeave} leaveLabel={leaveLabel} />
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
