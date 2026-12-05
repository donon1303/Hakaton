export const memoryCategories = {
  preferences: 'Предпочтения',
  skills: 'Навыки и развитие',
  workflow: 'Стиль работы'
} as const;
export type MemoryCategory = keyof typeof memoryCategories;

export type MemorySource =
  | { kind: 'manual' | 'demo' | 'feedback' }
  | { kind: 'dialogue' | 'task'; projectId: string; id: string };

export interface MemoryEntry {
  id: string;
  ownerId: string;
  category: MemoryCategory;
  text: string;
  source: MemorySource;
  createdAt: string;
  updatedAt: string;
  editedByUser?: boolean;
}

export type MemoryDraft = Pick<MemoryEntry, 'text' | 'category'>;

export interface PersonalMemory {
  enabled: boolean;
  entries: MemoryEntry[];
}

export function personalMemoryKey(ownerId: string, guest: boolean) {
  return 'ai-teamlead.personal-memory.v1:' + (guest ? 'demo:' : 'profile:') + encodeURIComponent(ownerId);
}

function demoMemory(ownerId: string): MemoryEntry[] {
  const examples: MemoryDraft[] = [
    { category: 'preferences', text: 'Предпочитает практические примеры вместо длинной теории.' },
    { category: 'preferences', text: 'Хочет сначала самостоятельно попробовать решить задачу.' },
    { category: 'skills', text: 'Хочет потренироваться в типизации ответов API.' },
    { category: 'skills', text: 'Изучает способы проверки интерфейсов в Playwright.' },
    { category: 'workflow', text: 'Предпочитает уточнять критерии приёмки перед началом работы.' },
    { category: 'workflow', text: 'Разбивает сложные задачи на короткие шаги.' }
  ];
  const date = '2026-12-05T09:00:00.000Z';
  return examples.map((entry, index) => ({
    ...entry, id: 'demo-memory-' + index, ownerId, source: { kind: 'demo' }, createdAt: date, updatedAt: date
  }));
}

function isEntry(value: unknown, ownerId: string, guest: boolean): value is MemoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<MemoryEntry>;
  const source = entry.source;
  if (!source || !['manual', 'demo', 'feedback', 'dialogue', 'task'].includes(source.kind)) return false;
  if (source.kind === 'demo' && !guest) return false;
  if ((source.kind === 'dialogue' || source.kind === 'task') &&
    (typeof source.id !== 'string' || typeof source.projectId !== 'string')) return false;
  return typeof entry.id === 'string' && !!entry.id && entry.ownerId === ownerId &&
    typeof entry.category === 'string' && Object.hasOwn(memoryCategories, entry.category) &&
    typeof entry.text === 'string' && !!entry.text.trim() &&
    typeof entry.createdAt === 'string' && Number.isFinite(Date.parse(entry.createdAt)) &&
    typeof entry.updatedAt === 'string' && Number.isFinite(Date.parse(entry.updatedAt));
}

export function readPersonalMemory(ownerId: string, guest: boolean): PersonalMemory {
  const raw = localStorage.getItem(personalMemoryKey(ownerId, guest));
  if (raw === null) return { enabled: true, entries: guest ? demoMemory(ownerId) : [] };
  const saved = JSON.parse(raw) as Partial<PersonalMemory> | null;
  if (!saved || typeof saved.enabled !== 'boolean' || !Array.isArray(saved.entries) ||
      !saved.entries.every(entry => isEntry(entry, ownerId, guest)) ||
      new Set(saved.entries.map(entry => entry.id)).size !== saved.entries.length) {
    throw new Error('Invalid personal memory');
  }
  return { enabled: saved.enabled, entries: saved.entries };
}
