import type { User, Project, Sprint } from '../data/model';
import { Icon } from './Icon';
import { Button } from './Button';

export function Header({ user, project, sprint }: { user: User; project: Project; sprint: Sprint }) {
  return <header className="topbar">
    <div className="identity"><img src="./assets/signal.svg" alt="" /><span>AI TeamLead</span></div>
    <span className="brand-divider" aria-hidden="true" />
    <Button className="project">{project.name} <Icon name="down" /></Button>
    <span className="sprint-tag">Спринт {sprint.number} · {sprint.title}</span>
    <div className="personal-tools">
      <Button className="tool" aria-label="Поиск" title="Поиск"><Icon name="search" /></Button>
      <Button className="tool bell" aria-label="Уведомления, есть новое" title="Уведомления"><Icon name="bell" /></Button>
      <Button className="avatar" aria-label={user.profileLabel} title={user.name}>{user.name[0]}</Button>
    </div>
  </header>;
}
