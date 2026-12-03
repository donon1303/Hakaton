import type { CriterionReview, MentorMode, Task, TaskProgress, TaskStatus, WorkResult } from './model';

export const statusLabels: Record<TaskStatus, string> = {
  planned: 'Запланирована', available: 'Доступна', 'in-progress': 'В работе',
  blocked: 'Заблокирована', 'in-review': 'На проверке', done: 'Завершена'
};
export const mentorModes: Record<MentorMode, string> = {
  independent: 'Самостоятельно', mentor: 'Наставник', guided: 'Пошагово'
};
export const uncheckedReview: CriterionReview = { status: 'unchecked', comment: '' };
export const emptyResult: WorkResult = { description: '', output: '', link: '', comment: '' };

export function initialProgress(task: Task): TaskProgress {
  return {
    status: task.status, mode: 'mentor', step: 0,
    reviews: task.status === 'done'
      ? Object.fromEntries(task.criteria.map(criterion => [criterion.id, { status: 'passed', comment: 'Демонстрационные данные.' }]))
      : {}
  };
}

export function canWork(task: Task, progress: TaskProgress) {
  return task.dependencies.every(dependency => dependency.satisfied)
    && (progress.status === 'available' || progress.status === 'in-progress');
}

export function canComplete(task: Task, progress: TaskProgress) {
  return progress.status === 'in-review' && Boolean(progress.result)
    && task.dependencies.every(dependency => dependency.satisfied)
    && task.criteria.length > 0
    && task.criteria.every(criterion => progress.reviews[criterion.id]?.status === 'passed');
}

export function createAgentPrompt(task: Task, mode: MentorMode) {
  const dependencies = task.dependencies.map(item => `- ${item.label} (${item.satisfied ? 'выполнена' : 'ожидается'})`);
  const documents = [...new Set([task.document, ...task.dependencies.map(item => item.source)].flatMap(doc => doc ? [doc.title] : []))];
  return [
    `${task.id} · ${task.title}`,
    task.description,
    dependencies.length ? `Зависимости\n${dependencies.join('\n')}` : '',
    documents.length ? `Документы\n${documents.map(title => '- ' + title).join('\n')}\nУточни актуальный контракт у команды, если его нет в документах.` : '',
    `Критерии приёмки\n${task.criteria.map(item => '- ' + item.label).join('\n')}`,
    `Режим работы — ${mentorModes[mode]}.\n` +
      (mode === 'guided' ? task.mentorship.steps.map((item, index) => `${index + 1}. ${item.title}`).join('\n')
        : mode === 'mentor' ? task.mentorship.next.title : 'Выбери подход самостоятельно и опиши результат.'),
  ].filter(Boolean).join('\n\n');
}

export type ProgressByTask = Partial<Record<string, TaskProgress>>;

export function readTaskProgress(key: string): ProgressByTask {
  const value: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid progress');
  return value as ProgressByTask;
}

export function saveTaskProgress(key: string, progress: ProgressByTask) {
  localStorage.setItem(key, JSON.stringify(progress));
}

export function documentsFor(task: Task) {
  const documents = [task.document, ...task.dependencies.map(item => item.source)];
  return documents.flatMap(document => document ? [document] : [])
    .filter((item, index, all) => all.findIndex(other => other.id === item.id) === index);
}
