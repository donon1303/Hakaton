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

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '');
const identity = import.meta.env.VITE_DEMO_USER_ID || 'frontend';
const dateLabel = new Intl.DateTimeFormat('ru', { weekday: 'short', day: 'numeric', month: 'long' });

type ApiPerson = { id: string; name: string; profileLabel?: string };
type ApiProject = { id: string; name: string };
type ApiTask = {
  id: string; title: string; description: string; status: string; priority: string; assignee: ApiPerson | null;
  dependsOn: string[]; availableBecause: string | null; nextStep: string; acceptanceCriteria: string[]; result: string | null;
};
type ApiRecap = {
  user: ApiPerson; project: ApiProject;
  briefing: { status: 'ready' | 'empty' | 'needsClarification'; summary: string | null; responsible?: ApiPerson };
  changes: { id: string; title: string; createdAt: string }[];
  decision: { id: string; title: string; description: string; author: ApiPerson; document: { id: string; title: string } | null } | null;
  nextTask: ApiTask | null;
  sprint: { id: string; number: number; title: string; milestones: { title: string; state: 'done' | 'current' | 'pending' }[] } | null;
};

async function request<T>(path: string): Promise<T> {
  const response = await fetch(apiBaseUrl + path, { headers: { 'X-Demo-User-Id': identity } });
  if (!response.ok) throw new Error(`Backend вернул ${response.status}`);
  return response.json() as Promise<T>;
}

const taskStatus: Record<string, 'planned' | 'blocked' | 'available' | 'in-progress' | 'in-review' | 'done'> = {
  planned: 'planned', blocked: 'blocked', ready: 'available', in_progress: 'in-progress', review: 'in-review', done: 'done'
};
const priorities: Record<string, number> = { low: 0, normal: 1, medium: 2, high: 3 };

function mapTask(task: ApiTask, tasks: ApiTask[], document?: { id: string; title: string; body: string }) {
  return {
    id: task.id, title: task.title, description: task.description, status: taskStatus[task.status] ?? 'planned',
    assigneeId: task.assignee?.id, priority: priorities[task.priority] ?? 1,
    dependencies: task.dependsOn.map(id => {
      const prerequisite = tasks.find(item => item.id === id);
      return { label: prerequisite ? `${id} · ${prerequisite.title}` : id,
        satisfied: task.status !== 'blocked' && (prerequisite ? prerequisite.status === 'done' : true),
        source: document };
    }),
    next: task.nextStep || undefined,
    document: document ? { ...document } : undefined,
    blocker: task.status === 'blocked' ? 'Задача ожидает выполнения зависимости или подтверждения решения команды.' : undefined,
    criteria: task.acceptanceCriteria.map((label, index) => ({ id: `${task.id}-criterion-${index + 1}`, label })),
    mentorship: {
      next: { title: task.nextStep || 'Продолжи работу над задачей.', explanation: task.availableBecause ?? 'Сверь результат с критериями приёмки.' },
      steps: [
        { title: 'Изучи критерии приёмки', explanation: task.acceptanceCriteria.join(' · ') || 'Согласуй критерии с командой.' },
        { title: task.nextStep || 'Подготовь результат', explanation: task.description }
      ]
    }
  };
}

// The entry point owns data acquisition. Pages only receive typed display data.
export async function loadWorkspace(): Promise<WorkspaceData> {
  try {
    const projectId = import.meta.env.VITE_PROJECT_ID || 'project-1';
    const [projects, recap] = await Promise.all([
      request<ApiProject[]>('/projects'),
      request<ApiRecap>(`/projects/${encodeURIComponent(projectId)}/recap`)
    ]);
    const project = projects.find(item => item.id === projectId);
    if (!project) throw new Error('В Backend не найден выбранный проект');
    const tasks = await request<ApiTask[]>(`/projects/${encodeURIComponent(projectId)}/tasks`);
    let document: { id: string; title: string; body: string } | undefined;
    if (recap.decision?.document) {
      const source = recap.decision.document;
      const item = await request<{ content: string }>(`/documents/${encodeURIComponent(source.id)}`).catch(() => undefined);
      document = { id: source.id, title: source.title, body: item?.content ?? 'Документ доступен в Backend.' };
    }
    const change = recap.changes[0];
    const briefing = recap.briefing.summary ?? (recap.briefing.status === 'needsClarification'
      ? `Ожидается согласование${recap.briefing.responsible ? ` от ${recap.briefing.responsible.name}` : ''}.`
      : 'Новых изменений пока нет.');
    return {
      demo: true,
      user: { id: recap.user.id, name: recap.user.name, profileLabel: recap.user.profileLabel ?? `Профиль ${recap.user.name}` },
      project: { id: project.id, name: project.name },
      sprint: recap.sprint ? { id: recap.sprint.id, number: recap.sprint.number, title: recap.sprint.title, milestones: recap.sprint.milestones } : undefined,
      tasks: tasks.map(task => mapTask(task, tasks, document)), recommendedTaskId: recap.nextTask?.id,
      change: change ? { id: change.id, label: 'Изменение', summary: change.title } : undefined,
      decision: recap.decision ? { id: recap.decision.id, title: recap.decision.title, author: recap.decision.author.name,
        label: 'Решение', summary: recap.decision.title, description: recap.decision.description,
        source: recap.decision.document ?? { id: recap.decision.id, title: 'Решение команды' } } : undefined,
      briefing: { date: change?.createdAt.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
        dateLabel: change ? dateLabel.format(new Date(change.createdAt)) : dateLabel.format(new Date()), summary: briefing }
    };
  } catch {
    // Keep the existing standalone demo usable when the API is not running.
    return demo;
  }
}
