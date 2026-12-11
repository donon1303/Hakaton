import { useState } from 'react';
import { taskProgressKey } from './workspaceStorage';
import { contributionFromReview } from './contributions';
import type { MentorMode, Task, TaskProgress, WorkspaceData } from './model';
import { canComplete, initialProgress, readTaskProgress, saveTaskProgress } from './taskService';

export function useTaskProgress(userId: string, projectId: string, mode?: MentorMode, workspace?: WorkspaceData) {
  const key = taskProgressKey(userId, projectId);
  const [loaded] = useState(() => {
    try { return { progress: readTaskProgress(key), error: '' }; }
    catch { return { progress: {}, error: 'Не удалось прочитать сохранённое состояние задач.' }; }
  });
  const [progress, setProgress] = useState(loaded.progress);
  const [error, setError] = useState(loaded.error);
  function current(task: Task, saved = progress[task.id]) {
    if (!saved) return initialProgress(task, mode);
    if (saved.status === 'done' && (saved.result || task.status !== 'done')) {
      const review = { ...saved, status: 'in-review' as const };
      if (!canComplete(task, review)) return { ...review, completedAt: undefined };
    }
    return saved;
  }
  function update(task: Task, change: (current: TaskProgress) => TaskProgress) {
    if (loaded.error) return false;
    try {
      const saved = readTaskProgress(key);
      const previous = current(task, saved[task.id] ?? initialProgress(task, mode));
      const changed = change(previous);
      const completed = changed.status === 'done' && previous.status !== 'done';
      if (completed && !canComplete(task, previous)) return false;
      let next = completed ? { ...changed, completedAt: new Date().toISOString() } : changed;
      const acceptance = completed && workspace ? contributionFromReview(workspace, task, next) : undefined;
      const archive = Array.isArray(next.contributionAcceptances) ? next.contributionAcceptances : [];
      if (acceptance && !archive.some(entry => entry?.id === acceptance.id)) {
        next = { ...next, contributionAcceptances: [...archive, acceptance] };
      }
      saveTaskProgress(key, { [task.id]: next });
      setProgress({ ...saved, [task.id]: next });
      setError('');
      return true;
    } catch {
      setError('Не удалось сохранить изменения в локальном хранилище.');
      return false;
    }
  }
  return { get: (task: Task) => current(task), update, error };
}
export type TaskProgressStore = ReturnType<typeof useTaskProgress>;
