import type { Sprint } from './model';

// Server state is deliberately separate from the local trainer. Nothing from
// /api is written to demo progress, local profiles, chat or the portfolio.
const env = import.meta.env;
export const apiBase = (env.VITE_API_BASE_URL || (env.MODE === 'development' ? '/api' : 'http://127.0.0.1:8000/api')).replace(/\/+$/, '');
export const identity = env.VITE_DEMO_USER_ID || 'frontend';
export const defaultProject = env.VITE_PROJECT_ID || 'project-1';
const id = encodeURIComponent;
type Person = { id: string; name: string };
export type Member = Person & { role: string };
export type Project = Person & { description: string; stage: string };
export type Source = { id: string; title: string; url: string };
export type Decision = {
  id: string; title: string; description: string; reason: string | null; status: string;
  author: Person; document: Source | null; relatedTaskIds: string[];
};
export type ServerTask = {
  id: string; projectId: string; title: string; description: string; assignee: Person | null;
  status: 'planned' | 'blocked' | 'ready' | 'in_progress' | 'review' | 'done';
  statusLabel: string; priority: string; dependsOn: string[]; unblockedBy: string | null;
  availableBecause: string | null; nextStep: string; acceptanceCriteria: string[]; result: string | null;
};
export type Recap = {
  user: Member; project: Project; sprint: Sprint | null; decision: Decision | null;
  briefing: { status: 'ready' | 'empty' | 'needsClarification'; summary: string | null;
    unreadEventCount: number; responsible?: Person | null };
  changes: { id: string; title: string; decisionId?: string; createdAt: string }[];
  nextTask: ServerTask | null; throughEventId: number;
};
export type Snapshot = { recap: Recap; tasks: ServerTask[]; projects: Project[]; fetched: Date };
export type SubmissionFields = { description?: string; comment?: string; commitUrl?: string; pullRequestUrl?: string };
export type Submission = SubmissionFields & { id: string; taskId: string; submittedBy: string; createdAt: string };
export type Feedback = { summary: string; reviewedMaterials: string[]; findings: { criterion: string; comment: string }[] };
export type Reply = { conversationId: string; message: {
  text: string; sources: Source[]; evidence: { confirmedDecisions: DecisionTitle[]; unconfirmedDecisions: DecisionTitle[] }
} };
type DecisionTitle = Pick<Decision, 'id' | 'title'>;

export function problem(error: unknown) {
  return error instanceof Error ? error.message : 'Не удалось получить ответ сервера.';
}
function valid(condition: unknown): asserts condition {
  if (!condition) throw new Error('Сервер вернул данные в неизвестном формате. Проверь версию API.');
}
function text(value: unknown): value is string { return typeof value === 'string'; }
function person(value: Person) { return value && text(value.name) && text(value.id); }
function source(value: Pick<Source, 'id' | 'title'>) { return value && text(value.id) && text(value.title); }
function decision(value: Decision) {
  return source(value) && person(value.author) && text(value.description)
    && (!value.document || source(value.document)) && Array.isArray(value.relatedTaskIds);
}
function task(value: ServerTask) {
  return value && text(value.id) && text(value.title) && text(value.description) && text(value.statusLabel)
    && text(value.nextStep) && (!value.assignee || person(value.assignee))
    && ['planned', 'blocked', 'ready', 'in_progress', 'review', 'done'].includes(value.status)
    && Array.isArray(value.dependsOn) && value.dependsOn.every(text)
    && Array.isArray(value.acceptanceCriteria) && value.acceptanceCriteria.every(text);
}

const reachability = new EventTarget();
export function watchConnection(onFailure: (reason: string) => void, onFreshSnapshot: () => void) {
  const notify = (event: Event) => onFailure((event as CustomEvent<string>).detail);
  reachability.addEventListener('unreachable', notify);
  reachability.addEventListener('fresh-snapshot', onFreshSnapshot);
  return () => {
    reachability.removeEventListener('unreachable', notify);
    reachability.removeEventListener('fresh-snapshot', onFreshSnapshot);
  };
}
function failure(message: string, path: string, signal?: AbortSignal): Error {
  if (path !== '/health' && !signal?.aborted) {
    reachability.dispatchEvent(new CustomEvent('unreachable', { detail: message }));
  }
  return new Error(message);
}

async function request<T>(path: string, method = 'GET', body?: object, signal?: AbortSignal, timeout = 9000) {
  const timer = AbortSignal.timeout(timeout);
  const headers: Record<string, string> = { 'X-Demo-User-Id': identity };
  if (body) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(apiBase + path, {
      method, headers, credentials: 'omit', redirect: 'error', cache: 'no-store',
      signal: signal ? AbortSignal.any([timer, signal]) : timer,
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw failure(timer.aborted
      ? 'Время ожидания истекло. Обнови данные, прежде чем повторять операцию.'
      : 'Нет связи с API. Проверь, что сервер запущен и разрешает доступ из приложения.', path, signal);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.error?.message;
    if (data?.error?.code === 'AI_UNAVAILABLE') {
      throw new Error('ИИ сейчас недоступен. Сервер задач работает отдельно, можно продолжить без модели.');
    }
    const detail = 'HTTP ' + response.status + ' · ' + (text(message) ? message.slice(0, 300) : 'Запрос отклонён сервером.');
    throw response.status >= 500 ? failure(detail, path, signal) : new Error(detail);
  }
  valid(data !== null && typeof data === 'object');
  return data as T;
}

export async function loadSnapshot(projectId: string, signal: AbortSignal): Promise<Snapshot> {
  const base = '/projects/' + id(projectId);
  const [projects, recap, tasks] = await Promise.all([
    request<Project[]>('/projects', 'GET', undefined, signal),
    request<Recap>(base + '/recap', 'GET', undefined, signal),
    request<ServerTask[]>(base + '/tasks', 'GET', undefined, signal)
  ]);
  valid(Array.isArray(projects) && projects.every(person) && projects.some(project => project.id === projectId));
  valid(person(recap.user) && recap.user.id === identity && person(recap.project) && recap.project.id === projectId
    && text(recap.project.description) && ['empty', 'ready', 'needsClarification'].includes(recap.briefing?.status)
    && (recap.briefing.summary == null || text(recap.briefing.summary))
    && (!recap.briefing.responsible || person(recap.briefing.responsible))
    && Number.isSafeInteger(recap.throughEventId) && recap.throughEventId >= 0
    && Number.isSafeInteger(recap.briefing.unreadEventCount)
    && Array.isArray(recap.changes) && recap.changes.every(c => c && text(c.title) && text(c.id) && text(c.createdAt))
    && (!recap.sprint || (text(recap.sprint.title) && Array.isArray(recap.sprint.milestones)
      && recap.sprint.milestones.every(m => m && text(m.title) && ['pending', 'current', 'done'].includes(m.state))))
    && (!recap.decision || decision(recap.decision))
    && (!recap.nextTask || task(recap.nextTask)));
  valid(Array.isArray(tasks) && tasks.every(t => task(t) && t.projectId === projectId));
  if (!signal.aborted) reachability.dispatchEvent(new Event('fresh-snapshot'));
  return { projects, recap, tasks, fetched: new Date() };
}

const taskPath = (taskId: string) => '/tasks/' + id(taskId);
export const api = {
  async health(signal: AbortSignal) {
    const data = await request<{ status: string; identityMode: string }>('/health', 'GET', undefined, signal, 2_000);
    valid(data.status === 'ok' && data.identityMode === 'demo');
  },
  async team(projectId: string, signal: AbortSignal) {
    const people = await request<Member[]>('/projects/' + id(projectId) + '/team', 'GET', undefined, signal);
    valid(Array.isArray(people) && people.every(p => person(p) && text(p.role)));
    return people;
  },
  read(projectId: string, throughEventId: number) {
    return request('/projects/' + id(projectId) + '/recap/read', 'POST', { throughEventId });
  },
  async document(doc: Source, signal: AbortSignal) {
    // Never forward the demo header to an arbitrary URL supplied in a response.
    const data = await request<{ id: string; content: string }>('/documents/' + id(doc.id), 'GET', undefined, signal);
    valid(data.id === doc.id && text(data.content));
    return data.content;
  },
  async decision(decisionId: string, signal: AbortSignal) {
    const data = await request<Decision>('/decisions/' + id(decisionId), 'GET', undefined, signal);
    valid(data.id === decisionId && decision(data));
    return data;
  },
  async brief(taskId: string, signal: AbortSignal) {
    const data = await request<{ taskId: string; promptText: string }>(taskPath(taskId) + '/agent-brief', 'POST', undefined, signal);
    valid(data.taskId === taskId && text(data.promptText) && data.promptText.trim());
    return data.promptText;
  },
  async detail(taskId: string) {
    const data = await request<ServerTask>(taskPath(taskId));
    valid(task(data) && data.id === taskId);
    return data;
  },
  async status(taskId: string, status: ServerTask['status']) {
    const data = await request<ServerTask>(taskPath(taskId), 'PATCH', { status });
    valid(task(data) && data.id === taskId && data.status === status);
    return data;
  },
  async submissions(taskId: string, signal?: AbortSignal) {
    const data = await request<Submission[]>(taskPath(taskId) + '/submissions', 'GET', undefined, signal);
    valid(Array.isArray(data) && data.every(item => item && text(item.id) && item.taskId === taskId
      && text(item.description) && text(item.createdAt) && (!item.comment || text(item.comment))
      && (!item.commitUrl || text(item.commitUrl)) && (!item.pullRequestUrl || text(item.pullRequestUrl))));
    return data;
  },
  async submit(taskId: string, body: SubmissionFields) {
    const data = await request<Submission>(taskPath(taskId) + '/submissions', 'POST', body);
    valid(text(data.id) && data.taskId === taskId);
    return data;
  },
  async review(submissionId: string) {
    const data = await request<Feedback>('/submissions/' + id(submissionId) + '/review', 'POST', undefined, undefined, 38000);
    valid(text(data.summary) && Array.isArray(data.findings) && data.findings.every(f => f && text(f.comment) && text(f.criterion)));
    return data;
  },
  async ask(projectId: string, question: string, conversationId?: string) {
    const data = await request<Reply>('/chat/messages', 'POST', { projectId, text: question, conversationId }, undefined, 38000);
    const m = data.message;
    valid(text(data.conversationId) && text(m?.text) && Array.isArray(m.sources) && m.sources.every(source)
      && [m.evidence?.confirmedDecisions, m.evidence?.unconfirmedDecisions]
        .every(items => Array.isArray(items) && items.every(item => item && text(item.title))));
    return data;
  }
};
