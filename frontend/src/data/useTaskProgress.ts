import { useRef, useState } from 'react';
import type { Task, TaskProgress } from './model';
import { initialProgress, readTaskProgress, saveTaskProgress } from './taskService';

export function useTaskProgress(userId: string, projectId: string) {
  const key = `ai-teamlead.tasks.v1:${projectId}:${userId}`;
  const [loaded] = useState(() => {
    try { return { progress: readTaskProgress(key), error: '' }; }
    catch { return { progress: {}, error: 'Не удалось прочитать сохранённое состояние задач.' }; }
  });
  const [progress, setProgress] = useState(loaded.progress);
  const [error, setError] = useState(loaded.error);
  const latest = useRef(progress);
  function update(task: Task, change: (current: TaskProgress) => TaskProgress) {
    if (loaded.error) return false;
    const next = { ...latest.current, [task.id]: change(latest.current[task.id] ?? initialProgress(task)) };
    try {
      saveTaskProgress(key, next);
      latest.current = next;
      setProgress(next);
      setError('');
      return true;
    } catch {
      setError('Не удалось сохранить изменения в локальном хранилище.');
      return false;
    }
  }
  return { get: (task: Task) => progress[task.id] ?? initialProgress(task), update, error };
}
export type TaskProgressStore = ReturnType<typeof useTaskProgress>;
