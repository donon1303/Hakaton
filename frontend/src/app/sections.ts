import type { IconName } from '../components/Icon';

interface Section { path: string; label: string; icon: IconName; position: string }
export const sections: Section[] = [
  { path: '/', label: 'Главная', icon: 'home', position: 'home' },
  { path: '/tasks', label: 'Мои задачи', icon: 'square-check', position: 'tasks' },
  { path: '/project', label: 'Проект', icon: 'layers', position: 'project-icon' },
  { path: '/team', label: 'Команда', icon: 'people', position: 'team' },
  { path: '/assistant', label: 'ИИ-тимлид', icon: 'sparks', position: 'assistant' }
];
