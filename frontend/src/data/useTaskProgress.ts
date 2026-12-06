import { useRef, useState } from 'react';
import { taskProgressKey } from './workspaceStorage';
import type { MentorMode, Task, TaskProgress } from './model';
import { canComplete, initialProgress, readTaskProgress, saveTaskProgress } from './taskService';

export function useTaskProgress(userId: string, projectId: string, mode?: MentorMode) {
  const key = taskProgressKey(userId, projectId);
  const [loaded] = useState(() => {
    try { return { progress: readTaskProgress(key), error: '' }; }
    catch { return { progress: {}, error: 'Не удалось прочитать сохранённое состояние задач.' }; }
  });
  const [progress, setProgress] = useState(loaded.progress);
  const [error, setError] = useState(loaded.error);
  const latest = useRef(progress);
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
    const previous = current(task, latest.current[task.id]);
    const changed = change(previous);
    if (changed.status === 'done' && previous.status !== 'done' && !canComplete(task, previous)) return false;
    const next = { ...latest.current, [task.id]: changed.status === 'done' && previous.status !== 'done'
      ? { ...changed, completedAt: new Date().toISOString() } : changed };
    try {
      saveTaskProgress(key, { [task.id]: next[task.id] });
      latest.current = next;
      setProgress(next);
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
