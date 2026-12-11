import type { MentorMode, Task, TaskProgress, WorkspaceData } from './model';
import { canComplete, documentsFor, readTaskProgress } from './taskService';
import { teamMembers } from './teamModel';
import { taskProgressKey } from './workspaceStorage';

export const contributionTypes = { task: 'Задачи', artifact: 'Артефакты', review: 'Проверки' } as const;
export type ContributionType = keyof typeof contributionTypes;
export const contributionMethods = {
  independent: 'Самостоятельная работа',
  mentored: 'Работа с наставником',
  delegated: 'Делегирование ИИ-агенту',
  collaborative: 'Совместная работа',
  reviewing: 'Проверка чужого результата'
} as const;

export interface ContributionMaterial { id: string; title: string; body?: string }
export interface ContributionProject {
  id: string;
  name: string;
  description: string;
  role?: string;
  preview?: { src: string; alt: string };
}

export interface ContributionAcceptance {
  id: string;
  ownerId: string;
  project: ContributionProject;
  title: string;
  type: ContributionType;
  taskId?: string;
  description: string;
  outcome?: string;
  version: number;
  acceptedAt: string;
  reviewer?: string;
  localReview?: boolean;
  materials: ContributionMaterial[];
  related: ContributionMaterial[];
  impact?: string;
  method?: keyof typeof contributionMethods;
  mentorMode?: MentorMode;
  skills?: string[];
  demo?: boolean;
  gratitude?: { author: string; date: string; message: string };
}

export type Contribution = ContributionAcceptance & { status: 'accepted' | 'revoked' };
export interface ContributionHistorySource {
  read(ownerId: string, scopes: readonly WorkspaceData[]): { rows: Contribution[]; hasError: boolean };
}

export function contributionId(projectId: string, taskId: string, version: number) {
  return JSON.stringify([projectId, taskId, version]);
}

export function contributionFromReview(data: WorkspaceData, task: Task, progress: TaskProgress): ContributionAcceptance | undefined {
  const { completedAt, result, resultVersion } = progress;
  if (task.assigneeId !== data.user.id || task.status === 'done' || !completedAt || !Number.isFinite(Date.parse(completedAt)) ||
    !result || !resultVersion || progress.status !== 'done' || !canComplete(task, { ...progress, status: 'in-review' })) return;
  const members = data.onboarding?.members ?? (data.demo ? teamMembers(data.user, data.memberSkills) : []);
  const role = members.find(member => member.id === data.user.id)?.role;
  const decision = task.id === data.recommendedTaskId ? data.decision : undefined;
  const documents = documentsFor(task);
  return {
    id: contributionId(data.project.id, task.id, resultVersion), ownerId: data.user.id,
    project: { ...data.project, role, description: data.onboarding?.details.goal ?? (data.demo ? 'Учебный проект AI TeamLead.' : '') },
    title: task.title, type: 'task', taskId: task.id, description: result.description, outcome: result.output || undefined,
    version: resultVersion, acceptedAt: completedAt, reviewer: data.user.name, localReview: true, mentorMode: progress.mode,
    materials: [
      ...(result.output ? [{ id: 'output', title: 'Текст результата', body: result.output }] : []),
      ...(result.link ? [{ id: 'link', title: 'Ссылка на результат', body: result.link }] : []),
      ...documents
    ],
    related: [{ id: 'task', title: 'Задача ' + task.id, body: task.description },
      ...(decision ? [{ id: decision.id, title: decision.title ?? decision.label, body: decision.description }] : []), ...documents]
  };
}

function validSnapshot(entry: ContributionAcceptance, data: WorkspaceData, task: Task) {
  const validMaterials = (items: ContributionMaterial[]) => Array.isArray(items) && items.every(item =>
    typeof item?.id === 'string' && typeof item.title === 'string' && (item.body === undefined || typeof item.body === 'string'));
  return entry?.ownerId === data.user.id && entry.project?.id === data.project.id && entry.taskId === task.id &&
    Number.isSafeInteger(entry.version) && entry.version > 0 && entry.id === contributionId(data.project.id, task.id, entry.version) &&
    Number.isFinite(Date.parse(entry.acceptedAt)) && typeof entry.project.name === 'string' &&
    typeof entry.title === 'string' && typeof entry.description === 'string' &&
    (entry.outcome === undefined || typeof entry.outcome === 'string') && Object.hasOwn(contributionTypes, entry.type) &&
    (!entry.gratitude || (Number.isFinite(Date.parse(entry.gratitude.date)) && typeof entry.gratitude.message === 'string')) &&
    (!entry.skills || (Array.isArray(entry.skills) && entry.skills.every(skill => typeof skill === 'string'))) &&
    validMaterials(entry.materials) && validMaterials(entry.related);
}

export const localContributionHistory: ContributionHistorySource = {
  read(ownerId, scopes) {
    const rows = new Map<string, Contribution>();
    let hasError = false;
    for (const data of scopes) {
      if (data.user.id !== ownerId) continue;
      try {
        const progress = readTaskProgress(taskProgressKey(ownerId, data.project.id));
        for (const task of data.tasks) {
          if (task.assigneeId !== ownerId) continue;
          const item = progress[task.id];
          if (!item) continue;
          const active = contributionFromReview(data, task, item);
          const archive = Array.isArray(item.contributionAcceptances) ? item.contributionAcceptances : [];
          for (const entry of archive) {
            if (!validSnapshot(entry, data, task)) { hasError = true; continue; }
            rows.set(entry.id, { ...entry, status: entry.id === active?.id ? 'accepted' : 'revoked' });
          }
          if (active && !rows.has(active.id)) rows.set(active.id, { ...active, status: 'accepted' });
        }
      } catch { hasError = true; }
    }
    return { rows: [...rows.values()], hasError };
  }
};
