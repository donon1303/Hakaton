import type { WorkspaceData } from './model';

export function taskProgressKey(userId: string, projectId: string) {
  return `ai-teamlead.tasks.v1:${projectId}:${userId}`;
}
export function chatStorageKey(userId: string, projectId: string) {
  return `ai-teamlead.chat.v1:${encodeURIComponent(projectId)}:${encodeURIComponent(userId)}`;
}
export function teamStorageKey(userId: string, projectId: string) {
  return `ai-teamlead.team.v1:${encodeURIComponent(projectId)}:${encodeURIComponent(userId)}`;
}

export function councilPrefix(project: string, user?: string) {
  const match = 'ai-teamlead.council.v2:' + encodeURIComponent(project) + ':';
  return user === undefined ? match : match + encodeURIComponent(user) + ':';
}

export function councilKeys(project: string, user?: string) {
  const match = councilPrefix(project, user);
  return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    .filter((key): key is string => !!key?.startsWith(match));
}

export function notificationsStorageKey(userId: string, projectId: string) {
  return `ai-teamlead.notifications.v1:${encodeURIComponent(projectId)}:${encodeURIComponent(userId)}`;
}

export function resetDemoState(data: WorkspaceData) {
  if (!data.demo) return false;
  const keys = [taskProgressKey, chatStorageKey, teamStorageKey, notificationsStorageKey].map(key => key(data.user.id, data.project.id));
  try {
    for (const key of [...keys, ...councilKeys(data.project.id, data.user.id)]) localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
