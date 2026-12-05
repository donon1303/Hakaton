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

export function notificationsStorageKey(userId: string, projectId: string) {
  return `ai-teamlead.notifications.v1:${encodeURIComponent(projectId)}:${encodeURIComponent(userId)}`;
}

export function resetDemoState(data: WorkspaceData) {
  if (!data.demo) return false;
  const keys = [taskProgressKey, chatStorageKey, teamStorageKey, notificationsStorageKey].map(key => key(data.user.id, data.project.id));
  try {
    for (const key of keys) localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
