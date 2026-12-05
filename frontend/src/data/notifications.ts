import { useRef, useState } from 'react';
import type { IconName } from '../components/Icon';
import type { Task, TaskProgress, WorkspaceData } from './model';
import { assistantName, type CouncilProposal } from './teamModel';
import type { AppPreferences, NotificationCategory } from './appPreferences';
import { useNotificationDelivery } from './notificationDelivery';
import { skillNotificationId, skillNotificationPrefix, type SkillProposal } from './skillProposals';
import { notificationsStorageKey } from './workspaceStorage';

export interface NotificationEvent {
  id: string;
  category: NotificationCategory;
  icon: IconName;
  title: string;
  summary: string;
  body: string;
  time?: string;
  source?: string;
  skillProposalId?: string;
  target?: { to: string; label: string };
}

export function notificationEvents(data: WorkspaceData, proposals: CouncilProposal[], progressFor: (task: Task) => TaskProgress, skillProposals: readonly SkillProposal[] = []) {
  const events: NotificationEvent[] = skillProposals.filter(offer => offer.status === 'pending').map(offer => ({
    id: skillNotificationId(offer.id), category: 'recommendations', icon: 'graduation-cap',
    title: 'Развитие навыка: ' + offer.skillName, summary: 'ИИ-тимлид предлагает пересмотреть уровень владения навыком.',
    body: offer.explanation, time: offer.createdAt, skillProposalId: offer.id
  }));
  const council = (id: string) => '/team?tab=council&item=' + encodeURIComponent(id);
  const decision = data.decision;
  const task = data.tasks.find(task => task.id === data.recommendedTaskId && task.assigneeId === data.user.id);
  const demoTime = data.demo ? data.briefing?.date : undefined;
  if (data.demo && task?.status === 'available' && decision && data.change) {
    events.push({
      category: 'tasks', id: 'unlocked:' + task.id + ':' + data.change.id, icon: 'unlock',
      title: 'Задача ' + task.id + ' разблокирована', summary: decision.description,
      body: decision.description + ' Можно приступить к задаче «' + task.title + '».',
      time: demoTime, source: decision.title ?? decision.label,
      target: { to: '/tasks/' + encodeURIComponent(task.id), label: 'Открыть задачу ' + task.id }
    });
  }
  if (decision) events.push({
    category: 'decisions', id: 'decision:' + decision.id, icon: 'square-check', title: decision.title ?? decision.label,
    summary: decision.summary, body: decision.description, source: decision.source.title,
    time: demoTime, target: { to: council(decision.id), label: 'Открыть решение' }
  });
  for (const proposal of proposals) {
    const target = { to: council(proposal.id), label: 'Открыть предложение' };
    const resolved = proposal.status !== 'pending';
    if (!resolved || proposal.publishedAt) events.push({
      category: proposal.author === assistantName ? 'recommendations' : 'decisions', id: 'published:' + proposal.id, icon: 'message', title: 'Новое предложение',
      summary: proposal.title, body: proposal.proposed + '\n\n' + proposal.reason,
      source: proposal.author, time: proposal.publishedAt ?? (proposal.id === 'council-demo-chat-priority' ? demoTime : undefined),
      target
    });
    if (resolved) events.push({
      category: 'decisions', id: 'resolved:' + proposal.id + ':' + proposal.status, icon: 'check',
      title: proposal.status === 'accepted' ? 'Предложение подтверждено' : 'Предложение отклонено',
      summary: proposal.title, body: proposal.proposed, source: 'Совет команды', time: proposal.resolvedAt, target
    });
  }
  for (const item of data.tasks) {
    if (!data.demo && item.assigneeId === data.user.id) {
      events.push({
        category: 'tasks', id: 'assigned:' + item.id, icon: 'square-check',
        title: 'Назначена задача ' + item.id, summary: item.title, body: item.description,
        target: { to: '/tasks/' + encodeURIComponent(item.id), label: 'Открыть задачу ' + item.id }
      });
    }
    const progress = progressFor(item);
    if (item.assigneeId !== data.user.id || item.status === 'done' || progress.status !== 'done') continue;
    events.push({
      category: 'reviews', id: 'completed:' + item.id, icon: 'square-check', title: 'Результат задачи ' + item.id + ' принят',
      summary: item.title, body: 'Задача «' + item.title + '» завершена после ручной проверки.',
      source: 'Ручная приёмка', time: progress.completedAt,
      target: { to: '/tasks/' + encodeURIComponent(item.id), label: 'Открыть задачу ' + item.id }
    });
  }
  return events.sort((a, b) => (b.time ?? '').localeCompare(a.time ?? ''));
}

function readNotificationIds(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch { return []; }
}

export function personalNotificationsKey(userId: string) {
  return 'ai-teamlead.personal-notifications.v1:' + encodeURIComponent(userId);
}
const isPersonal = (id: string) => id.startsWith(skillNotificationPrefix);

export function useNotifications(data: WorkspaceData, events: NotificationEvent[], preferences: AppPreferences) {
  useNotificationDelivery(events, preferences);
  const key = notificationsStorageKey(data.user.id, data.project.id);
  const personalKey = personalNotificationsKey(data.user.id);
  const [read, setRead] = useState(() => new Set([...readNotificationIds(key), ...readNotificationIds(personalKey)]));
  const [error, setError] = useState('');
  const latestRead = useRef(read);
  function markRead(ids: string[]) {
    const next = new Set([...latestRead.current, ...ids]);
    latestRead.current = next;
    try {
      if (ids.some(id => !isPersonal(id))) localStorage.setItem(key, JSON.stringify([...next].filter(id => !isPersonal(id))));
      if (ids.some(isPersonal)) localStorage.setItem(personalKey, JSON.stringify([...next].filter(isPersonal)));
      setError('');
    } catch { setError('Не удалось сохранить отметки на этом устройстве.'); }
    setRead(next);
  }
  return { unread: events.filter(event => !read.has(event.id)), markRead, error };
}

export type NotificationStore = ReturnType<typeof useNotifications>;
