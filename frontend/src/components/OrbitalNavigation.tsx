import { NavLink } from 'react-router-dom';
import { sections } from '../app/sections';
import { Icon } from './Icon';

export function OrbitalNavigation() {
  return <nav className="arc" aria-label="Навигация по проекту">
    <img className="arc-shell" src="./assets/orbital-shell.svg" alt="" />
    <div className="arc-items">{sections.map(section =>
      <NavLink key={section.path} to={section.path} end={section.path !== '/tasks'} className={'arc-item ' + section.position} aria-label={section.label}>
        <Icon name={section.icon} />
      </NavLink>
    )}</div>
  </nav>;
}
