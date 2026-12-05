import { useRef, useState } from 'react';
import { taskProgressKey } from './workspaceStorage';
import type { MentorMode, Task, TaskProgress } from './model';
import { initialProgress, readTaskProgress, saveTaskProgress } from './taskService';

export function useTaskProgress(userId: string, projectId: string, mode?: MentorMode) {
  const key = taskProgressKey(userId, projectId);
  const [loaded] = useState(() => {
    try { return { progress: readTaskProgress(key), error: '' }; }
    catch { return { progress: {}, error: 'Не удалось прочитать сохранённое состояние задач.' }; }
  });
  const [progress, setProgress] = useState(loaded.progress);
  const [error, setError] = useState(loaded.error);
  const latest = useRef(progress);
  function update(task: Task, change: (current: TaskProgress) => TaskProgress) {
    if (loaded.error) return false;
    const previous = latest.current[task.id] ?? initialProgress(task, mode);
    const changed = change(previous);
    const next = { ...latest.current, [task.id]: changed.status === 'done' && previous.status !== 'done'
      ? { ...changed, completedAt: new Date().toISOString() } : changed };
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
  return { get: (task: Task) => progress[task.id] ?? initialProgress(task, mode), update, error };
}
export type TaskProgressStore = ReturnType<typeof useTaskProgress>;
