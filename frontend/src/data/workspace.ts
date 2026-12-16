import type { WorkspaceData } from './model';
import { demoTasks } from './demoTasks';

const demoUser = { id: 'artem', name: 'Артём', profileLabel: 'Профиль Артёма' };

const demo: WorkspaceData = {
  demo: true,
  user: demoUser,
  project: { id: 'trainer', name: 'AI-native PDLC тренер' },
  sprint: { id: 's2', number: 2, title: 'Разработка MVP', milestones: [
    { title: 'Согласовать API', state: 'done' }, { title: 'Реализовать интеграцию', state: 'current' },
    { title: 'Обновить главную', state: 'pending', taskIds: ['FE-13'] }, { title: 'Подготовить демо', state: 'pending' }
  ] },
  tasks: demoTasks.map(task => ({ ...task, assigneeId: demoUser.id })), recommendedTaskId: 'FE-12',
  change: { id: 'api-format', label: 'Изменение', summary: 'Формат API согласован' },
  decision: { id: 'api-approved', title: 'Согласование формата API', author: 'Backend', label: 'Решение', summary: 'Утверждено командой',
    description: 'Backend согласовал формат API.', source: { id: 'spec', title: 'Спецификация API' } },
  briefing: { date: '2026-11-30', dateLabel: 'Пн, 30 ноября', summary: 'Команда согласовала важное решение — формат API.' }
};

// This source is always the offline trainer. The server workspace has its own client.
export async function loadWorkspace(): Promise<WorkspaceData> { return demo; }
