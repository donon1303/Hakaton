import { NavLink } from 'react-router-dom';
import { sections } from '../app/sections';
import { Icon } from './Icon';

const mobileLabels: Record<string, string> = {
  '/': 'Главная', '/tasks': 'Задачи', '/project': 'Проект', '/team': 'Команда', '/assistant': 'ИИ-тимлид'
};
export function OrbitalNavigation({ prefix = '' }: { prefix?: string }) {
  return <nav className="arc" aria-label="Навигация по проекту">
    <img className="arc-shell" src="./assets/orbital-shell.svg" alt="" />
    <div className="arc-items">{sections.map(section =>
      <NavLink key={section.path} to={section.path === '/' && prefix ? prefix : prefix + section.path} end={section.path !== '/tasks'} className={'arc-item ' + section.position} title={section.label} aria-label={section.label}>
        <Icon name={section.icon} />
        <span className="arc-caption" aria-hidden="true">{mobileLabels[section.path] || section.label}</span>
      </NavLink>
    )}</div>
  </nav>;
}
