import { useMemo, useState } from 'react';
import { personalMemoryKey, readPersonalMemory, type MemoryDraft, type PersonalMemory } from './personalMemory';

const emptyMemory: PersonalMemory = { enabled: true, entries: [] };

export function usePersonalMemory(ownerId: string | undefined, guest: boolean) {
  const key = ownerId === undefined ? undefined : personalMemoryKey(ownerId, guest);
  const initial = useMemo(() => {
    try { return { memory: ownerId === undefined ? emptyMemory : readPersonalMemory(ownerId, guest), error: '' }; }
    catch { return { memory: emptyMemory, error: 'Не удалось прочитать персональную память. Сохранённые данные оставлены без изменений.' }; }
  }, [ownerId, guest]);
  const [state, setState] = useState<{ key: string; memory: PersonalMemory; error: string }>();
  const { memory, error } = state && state.key === key ? state : initial;

  function commit(next: PersonalMemory) {
    if (key === undefined || initial.error) return false;
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setState({ key, memory: next, error: '' });
      return true;
    } catch {
      setState({ key, memory, error: 'Не удалось сохранить персональную память на этом устройстве.' });
      return false;
    }
  }
  function save(draft: MemoryDraft, id?: string): string {
    if (ownerId === undefined || initial.error) return 'Персональная память недоступна.';
    const text = draft.text.trim();
    if (!text) return 'Введите содержание записи.';
    if (memory.entries.some(entry => entry.id !== id && entry.text === text)) return 'Такая запись уже есть.';
    const previous = id === undefined ? undefined : memory.entries.find(entry => entry.id === id);
    if (id !== undefined && !previous) return 'Запись больше недоступна.';
    const now = new Date().toISOString();
    const content = { text, category: draft.category, updatedAt: now };
    const entries = previous
      ? memory.entries.map(entry => entry.id === previous.id ? { ...entry, ...content, editedByUser: true } : entry)
      : [{ ...content, id: crypto.randomUUID(), ownerId, createdAt: now, source: { kind: 'manual' } as const }, ...memory.entries];
    return commit({ ...memory, entries }) ? '' : 'Не удалось сохранить запись. Текст остался в форме.';
  }

  return {
    ...memory, error, available: key !== undefined && !initial.error, save,
    setEnabled: (enabled: boolean) => commit({ ...memory, enabled }),
    remove: (id: string) => commit({ ...memory, entries: memory.entries.filter(entry => entry.id !== id) }),
    clear: () => commit({ ...memory, entries: [] })
  };
}
export type PersonalMemoryStore = ReturnType<typeof usePersonalMemory>;
