import { priorityText } from './taskService';
import type { ChatDialogue, ChatProposal } from './chatModel';
import type { User, WorkspaceData } from './model';

export interface TeamMember {
  avatar?: User['avatar'];
  id: string;
  name: string;
  role: string;
  responsibility: string;
  skills: string[];
}
export const demoSkillNames = ['React', 'TypeScript', 'CSS', 'Electron'] as const;
export const assistantName = 'ИИ-тимлид';
export const intellectualMembers = [{ id: 'assistant', name: assistantName, role: 'Интеллектуальный участник' }];

export function teamMembers(user: User, memberSkills?: string[]): TeamMember[] {
  return [
    { id: user.id, name: user.name, avatar: user.avatar, role: 'Frontend-разработчик',
      responsibility: 'Интерфейс приложения, пользовательские сценарии и интеграция с API.',
      skills: memberSkills ?? [...demoSkillNames] },
    { id: 'lead', name: 'Михаил', role: 'Team Lead', responsibility: 'Координация разработки, планирование спринта и снятие блокировок.', skills: ['Планирование', 'Фасилитация'] },
    { id: 'backend-dan', name: 'Даниил', role: 'Backend-разработчик', responsibility: 'Контракт API и сервис проектов.', skills: ['API', 'Моделирование данных'] },
    { id: 'backend-ilya', name: 'Илья', role: 'Backend-разработчик', responsibility: 'Контракт чата и обработка серверных ошибок.', skills: ['Интеграция', 'Серверная разработка'] },
    { id: 'design', name: 'Кирилл', role: 'Дизайнер', responsibility: 'Пользовательские сценарии и визуальное оформление приложения.', skills: ['Прототипирование', 'Дизайн-система'] },
    { id: 'analytics', name: 'София', role: 'Аналитик', responsibility: 'Проверка гипотез и описание требований.', skills: ['Интервью', 'Анализ требований'] },
    { id: 'qa', name: 'Никита', role: 'QA-инженер', responsibility: 'Проверка ключевых сценариев и подготовка критериев приёмки.', skills: ['Тестирование', 'Приёмка'] }
  ];
}

export const autonomyModes = {
  advisor: { label: 'Советник', description: 'ИИ анализирует доступную информацию и даёт рекомендации.' },
  managed: { label: 'Управляемый', description: 'ИИ формирует предложения. Для согласования изменений требуется отдельное подтверждение.' },
  autonomous: { label: 'Автономный', description: 'Самостоятельные действия допустимы только в пределах явно предоставленных полномочий.' }
};
export const initiativeModes = {
  minimal: { label: 'Минимальная', description: 'ИИ преимущественно отвечает на обращения участников.' },
  balanced: { label: 'Сбалансированная', description: 'ИИ обращает внимание на важные изменения, блокировки и риски.' },
  maximal: { label: 'Максимальная', description: 'ИИ также предлагает улучшения и темы для обсуждения.' }
};
export const permissionLabels = {
  analyze: 'Анализировать состояние проекта',
  propose: 'Предлагать изменения задач',
  edit: 'Самостоятельно изменять задачи'
};
export type Permission = keyof typeof permissionLabels;
export interface TeamSettings {
  autonomy: keyof typeof autonomyModes;
  initiative: keyof typeof initiativeModes;
  permissions: Record<Permission, boolean>;
}
export const defaultTeamSettings: TeamSettings = {
  autonomy: 'managed', initiative: 'balanced', permissions: { analyze: true, propose: true, edit: false }
};
export function permissionReason(settings: TeamSettings, permission: Permission) {
  if (permission === 'edit' && settings.autonomy !== 'autonomous') return 'Доступно только в автономном режиме.';
  if (permission === 'propose' && settings.autonomy === 'advisor') return 'Советник даёт рекомендации.';
}

export function normalizeTeamSettings(settings: TeamSettings): TeamSettings {
  return { ...settings, permissions: { ...settings.permissions, edit: settings.autonomy === 'autonomous' && settings.permissions.edit } };
}

export interface CouncilDraft {
  title: string;
  proposed: string;
  reason: string;
  taskIds: string[];
  materialIds: string[];
}
export interface CouncilProposal extends CouncilDraft {
  id: string;
  author: string;
  current?: string;
  dialogueId?: string;
  status: ChatProposal['status'];
  publishedAt?: string;
  resolvedAt?: string;
}
export type PositionKind = 'support' | 'amend' | 'oppose';
export interface CouncilPosition { kind: PositionKind; reason?: string }

export function demoCouncilProposals(data: WorkspaceData): CouncilProposal[] {
  const task = data.tasks.find(task => task.id === 'FE-14');
  if (!task) return [];
  return [{
    id: 'council-demo-chat-priority', author: assistantName, title: 'Повысить приоритет задачи ' + task.id,
    proposed: 'Рассмотреть высокий приоритет для интеграции чата в текущем спринте.',
    reason: 'Интеграция чата нужна для демонстрации MVP. Перед началом работы нужно согласовать контракт сервиса.',
    current: priorityText(task), status: 'pending', taskIds: [task.id], materialIds: []
  }];
}

export function sharedChatProposals(dialogues: ChatDialogue[]): CouncilProposal[] {
  return dialogues.flatMap(dialogue => dialogue.messages.flatMap((message): CouncilProposal[] => {
    const proposal = message.reply.state === 'ready' ? message.reply.answer.proposal : undefined;
    if (!proposal?.shared) return [];
    const taskId = message.context.taskId;
    const documentId = message.context.document?.documentId;
    return [{
      id: 'proposal-' + message.id, dialogueId: dialogue.id, author: assistantName,
      title: proposal.title, reason: proposal.reason, current: proposal.current, proposed: proposal.proposed,
      status: proposal.status, publishedAt: proposal.publishedAt, resolvedAt: proposal.resolvedAt, taskIds: taskId ? [taskId] : [], materialIds: documentId ? ['document-' + documentId] : []
    }];
  }));
}
