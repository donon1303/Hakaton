import type { CriterionReview, MentorMode, Sprint, Task, TaskProgress, TaskStatus, WorkResult } from './model';

export const statusLabels: Record<TaskStatus, string> = {
  planned: 'Запланирована', available: 'Доступна', 'in-progress': 'В работе',
  blocked: 'Заблокирована', 'in-review': 'На проверке', done: 'Завершена'
};
export const mentorModes: Record<MentorMode, string> = {
  independent: 'Самостоятельно', mentor: 'Наставник', guided: 'Пошагово'
};
export const uncheckedReview: CriterionReview = { status: 'unchecked', comment: '' };
export const emptyResult: WorkResult = { description: '', output: '', link: '', comment: '' };

export function initialProgress(task: Task, mode: MentorMode = 'mentor'): TaskProgress {
  return {
    status: task.status, mode, step: 0, selfChecks: {},
    reviews: task.status === 'done'
      ? Object.fromEntries(task.criteria.map(criterion => [criterion.id, { status: 'passed', comment: 'Демонстрационные данные.' }]))
      : {}
  };
}

export function canWork(task: Task, progress: TaskProgress) {
  return task.dependencies.every(dependency => dependency.satisfied)
    && (progress.status === 'available' || progress.status === 'in-progress');
}

export function recommendTask(tasks: Task[], userId: string, progressFor: (task: Task) => TaskProgress) {
  return tasks
    .filter(task => (task.assigneeId === undefined || task.assigneeId === userId) && canWork(task, progressFor(task)))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)
      || Number(progressFor(b).status === 'in-progress') - Number(progressFor(a).status === 'in-progress'))[0];
}

export function sprintWithProgress(sprint: Sprint, tasks: Task[], progressFor: (task: Task) => TaskProgress): Sprint {
  return { ...sprint, milestones: sprint.milestones.map(milestone => {
    if (!milestone.taskIds?.length) return milestone;
    const linked = milestone.taskIds.map(id => tasks.find(task => task.id === id));
    if (!linked.every(task => task !== undefined)) return milestone;
    const statuses = linked.map(task => progressFor(task).status);
    const state = statuses.every(status => status === 'done') ? 'done'
      : statuses.some(status => status === 'in-progress' || status === 'in-review' || status === 'done') ? 'current'
        : milestone.state;
    return { ...milestone, state };
  }) };
}

export function saveWorkResult(progress: TaskProgress, result: WorkResult, submit: boolean): TaskProgress {
  const changed = !progress.result || (Object.keys(emptyResult) as (keyof WorkResult)[])
    .some(key => progress.result?.[key] !== result[key]);
  const resultVersion = changed ? (progress.resultVersion ?? 0) + 1 : progress.resultVersion ?? 1;
  const sameReview = !changed && progress.reviewVersion === resultVersion;
  return { ...progress, result, resultVersion,
    status: submit ? 'in-review' : progress.status,
    reviewVersion: submit || sameReview ? resultVersion : undefined,
    reviews: sameReview ? progress.reviews : {}
  };
}

export function canComplete(task: Task, progress: TaskProgress) {
  return progress.status === 'in-review' && !!progress.result && !!(progress.result.description.trim() || progress.result.output.trim() || progress.result.link.trim())
    && progress.resultVersion !== undefined && progress.reviewVersion === progress.resultVersion
    && task.dependencies.every(dependency => dependency.satisfied)
    && task.criteria.length > 0
    && task.criteria.every(criterion => criterion.optional || progress.reviews[criterion.id]?.status === 'passed');
}

export function priorityText(task: Task) {
  return task.priority === undefined ? 'Приоритет не указан' : 'Приоритет: ' + task.priority;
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
  const record = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  const version = (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0;
  return Object.fromEntries(Object.entries(value as Record<string, TaskProgress>).flatMap(([id, p]) => {
    if (!record(p)) return [];
    const status = Object.hasOwn(statusLabels, p.status) ? p.status : 'in-progress';
    const legacy = p.selfChecks === undefined && p.reviewVersion === undefined && p.resultVersion === undefined;
    let result: WorkResult | undefined;
    if (p.result && record(p.result)) {
      result = { ...emptyResult };
      for (const key of Object.keys(emptyResult) as (keyof WorkResult)[]) {
        if (typeof p.result[key] === 'string') result[key] = p.result[key];
      }
    }
    const resultVersion = result ? version(p.resultVersion) ? p.resultVersion : 1 : undefined;
    const validReview = version(p.resultVersion) && p.reviewVersion === p.resultVersion;
    const reviews: TaskProgress['reviews'] = {};
    const selfChecks = Object.fromEntries(Object.entries(record(p.selfChecks) ? p.selfChecks! : {}).filter(([, v]) => typeof v === 'boolean'));
    for (const [key, r] of Object.entries(record(p.reviews) ? p.reviews : {})) {
      if (!r || !record(r)) continue;
      if (legacy && r.status === 'passed') selfChecks[key] = true;
      const trusted = validReview || (legacy && p.status === 'done');
      reviews[key] = { status: trusted && ['passed','failed','insufficient'].includes(r.status) ? r.status : 'unchecked',
        comment: typeof r.comment === 'string' ? r.comment : '' };
    }
    return [[id, { ...p, status, mode: Object.hasOwn(mentorModes, p.mode) ? p.mode : 'mentor',
      step: Number.isInteger(p.step) && p.step >= 0 ? p.step : 0,
      result, resultVersion, selfChecks, reviews, reviewVersion: p.status === 'in-review' || validReview || (legacy && p.status === 'done')
        ? resultVersion : undefined }]];
  }));
}

export function saveTaskProgress(key: string, progress: ProgressByTask) {
  const records = JSON.parse(localStorage.getItem(key) ?? '{}');
  localStorage.setItem(key, JSON.stringify({ ...records, ...progress }));
}

export function documentsFor(task: Task) {
  const documents = [task.document, ...task.dependencies.map(item => item.source)];
  return documents.flatMap(document => document ? [document] : [])
    .filter((item, index, all) => all.findIndex(other => other.id === item.id) === index);
}
