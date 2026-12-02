import type { WorkspaceData } from './model';

const demo: WorkspaceData = {
  user: { id: 'artem', name: 'Артём', profileLabel: 'Профиль Артёма' },
  project: { id: 'trainer', name: 'AI-native PDLC тренер' },
  sprint: { id: 's2', number: 2, title: 'Разработка MVP', milestones: [
    { title: 'Согласовать API', state: 'done' }, { title: 'Реализовать интеграцию', state: 'current' },
    { title: 'Обновить главную', state: 'pending' }, { title: 'Подготовить демо', state: 'pending' }
  ] },
  task: { id: 'FE-12', title: 'Подключить API проектов', statusLabel: 'Разблокирована',
    agentDraft: 'Подготовь задание агенту по FE-12: подключить API проектов.' },
  change: { id: 'api-format', label: 'Изменение', summary: 'Формат API согласован' },
  decision: { id: 'api-approved', label: 'Решение', summary: 'Утверждено командой',
    description: 'Backend согласовал формат API.', source: { id: 'spec', title: 'Спецификация API' } },
  briefing: { date: '2026-11-30', dateLabel: 'Пн, 30 ноября', summary: 'Команда согласовала важное решение — формат API.' }
};

// The entry point owns data acquisition. Pages only receive typed display data.
export async function loadWorkspace(): Promise<WorkspaceData> { return demo; }
