import type { SkillDevelopmentActions } from './SkillProposalDetails';
import { useRef, useState } from 'react';
import type { User, Project, Sprint, Task } from '../data/model';
import { Link } from 'react-router-dom';
import { QuickSwitch } from './QuickSwitch';
import './workspaceTools.css';
import { Icon } from './Icon';
import { Button } from './Button';
import { Notifications } from './Notifications';
import type { NotificationStore } from '../data/notifications';
import { UserMenu } from './UserMenu';
import type { ProfileActions } from '../pages/onboarding/PersonalProfile';

export interface ProjectPicker {
  options: { id: string; name: string }[];
  onSelect: (id: string) => void;
  onProjects: () => void;
}

export function Header({ user, tasks, project, sprint, compact, onReset, picker, profileActions, notifications, development }: {
  user: User; tasks: Task[]; project: Project; sprint?: Sprint; compact: boolean; onReset?: () => void; picker?: ProjectPicker; profileActions: ProfileActions; notifications: NotificationStore; development: SkillDevelopmentActions;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerButton = useRef<HTMLButtonElement>(null);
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
      <Link className="workspace-source" to="/server" title="Открыть проект на сервере">
        <Icon name="plug" />{onReset ? 'Локальное демо' : 'На устройстве'}
      </Link>
      <QuickSwitch tasks={tasks} />
      {!compact && <Button className="tool" aria-label="Поиск" title="Поиск"><Icon name="search" /></Button>}
      <Notifications development={development} {...notifications} />
      <UserMenu user={user} {...profileActions} onReset={onReset} />
    </div>
  </header>;
}
