import type { MemoryEntry } from './personalMemory';
import type { CouncilProposal, TeamSettings } from './teamModel';
import type { Task, TaskProgress, WorkspaceData } from './model';
import type { ChatAnswer, ChatContext, ChatIntent, ChatReference } from './chatModel';
import { canWork, createAgentPrompt, documentsFor, mentorModes, priorityText, recommendTask, statusLabels } from './taskService';

export const quickActions = [
  { intent: 'recommendation', label: 'Что мне сейчас делать?' },
  { intent: 'changes', label: 'Что изменилось в проекте?' },
  { intent: 'requirements', label: 'Помоги разобраться с задачей' },
  { intent: 'agent', label: 'Подготовь задание агенту' }
] as const;

const taskLink = (task: Task): ChatReference => ({ type: 'task', taskId: task.id, label: 'Задача ' + task.id });
const criteriaLink = (task: Task): ChatReference => ({ type: 'criteria', taskId: task.id, label: 'Просмотреть критерии приёмки' });
const agentLink = (task: Task): ChatReference => ({ type: 'agent', taskId: task.id, label: 'Подготовить задание агенту' });
const text = (value: string) => ({ kind: 'text' as const, text: value });
const heading = (value: string) => ({ kind: 'heading' as const, text: value });

interface Request { text: string; context: ChatContext; intent?: ChatIntent }

// Uses workspace facts and current task progress. The interface also supports an asynchronous backend.
export async function answerFromWorkspace(request: Request, data: WorkspaceData, progressFor: (task: Task) => TaskProgress,
  settings: TeamSettings, shared: CouncilProposal[], privateMemory?: readonly MemoryEntry[]): Promise<ChatAnswer> {
  const query = request.text.toLowerCase();
  const { context, intent } = request;
  if (!intent && /что (ты )?(помнишь|знаешь) о(бо)? мне|персональн[а-яё]+ памят[а-яё]*|личн[а-яё]+ памят[а-яё]*/.test(query)) {
    if (!privateMemory) return { blocks: [text('Персональная память сейчас недоступна для ответа. Проверь переключатель в меню профиля.')] };
    const entries = privateMemory.filter(entry => entry.ownerId === data.user.id);
    if (!entries.length) return { blocks: [text('В твоей персональной памяти пока нет записей. Их можно добавить через меню профиля.')] };
    return { blocks: [heading('Из твоей персональной памяти')], privateMemoryIds: entries.slice(0, 3).map(entry => entry.id) };
  }
  const idInQuestion = request.text.match(/\bFE-\d+\b/i)?.[0].toUpperCase();
  const decisionTask = data.tasks.find(item => item.id === data.recommendedTaskId);
  const attachedDoc = context.document;
  const docOwner = attachedDoc && data.tasks.find(item => item.id === attachedDoc.taskId);
  const doc = docOwner && documentsFor(docOwner).find(item => item.id === attachedDoc?.documentId);
  const task = data.tasks.find(item => item.id === (idInQuestion ?? context.taskId)) ?? (idInQuestion ? undefined : docOwner);
  const decisionSource: ChatReference[] = decisionTask && data.decision
    ? [{ type: 'decision', taskId: decisionTask.id, label: 'Решение команды' }]
    : [];

  function taskSources(item: Task): ChatReference[] {
    return [
      ...documentsFor(item).map(document => ({ type: 'document' as const, taskId: item.id, documentId: document.id, label: document.title })),
      ...(item.id === decisionTask?.id ? decisionSource : []), taskLink(item)
    ];
  }

  if (idInQuestion && !task) {
    return { blocks: [text(`В личных задачах проекта «${data.project.name}» нет ${idInQuestion}.`)] };
  }
  if (intent === 'recommendation' || /что мне (сейчас )?делать|с чего начать|следующ.{0,10} задач|что (сейчас |мне )?(взять|выполнять)/.test(query)) {
    if (!settings.permissions.analyze) return { blocks: [text('Анализ проекта отключён в настройках ИИ-тимлида. Статусы задач доступны в разделе «Мои задачи».')] };
    const ready = recommendTask(data.tasks, data.user.id, progressFor);
    if (!ready) return { blocks: [text('Среди твоих задач сейчас нет доступных или уже начатых задач. Проверь статусы в разделе «Мои задачи».')] };
    const progress = progressFor(ready);
    return {
      blocks: [
        heading(progress.status === 'in-progress' ? 'Продолжи текущую задачу' : 'Можно начать задачу'),
        { kind: 'strong', text: `${ready.id} · ${ready.title}` }, text(ready.description),
        text(progress.mode === 'independent' ? 'У тебя включён самостоятельный режим. В задаче доступны требования и критерии.'
          : progress.mode === 'guided' ? ready.mentorship.steps[progress.step]?.title ?? ready.mentorship.next.title
            : ready.mentorship.next.title)
      ], sources: taskSources(ready),
      actions: [{ ...taskLink(ready), label: 'Открыть задачу' }, agentLink(ready)]
    };
  }
  if (intent === 'changes' || /что изменилось|решени.{0,10} команд/.test(query)) {
    const accepted = shared.filter(item => item.status === 'accepted');
    return {
      blocks: [...(data.change && data.decision ? [heading(data.change.summary), text(data.decision.description)]
          : [text('В проекте пока нет подтверждённых изменений.')]),
        ...(decisionTask ? [text(`Связанная задача ${decisionTask.id} · ${statusLabels[progressFor(decisionTask).status]}.`)] : []),
        ...accepted.map(item => text(`Подтверждено в демо — ${item.title}: ${item.proposed}`))],
      sources: [...(decisionTask ? taskSources(decisionTask) : decisionSource),
        ...accepted.map(item => ({ type: 'project-material' as const, materialId: item.id, label: item.title }))]
    };
  }
  if (intent === 'agent' || /задани.{0,20} агент|поручени.{0,18} агент|промпт/.test(query)) {
    if (!task) return { blocks: [text('Укажи задачу для поручения. Её можно добавить через «+» или назвать по номеру, например FE-12.')] };
    const progress = progressFor(task);
    if (!canWork(task, progress)) return { blocks: [text(`Поручение для ${task.id} сейчас недоступно. Статус задачи — «${statusLabels[progress.status]}».`)], sources: [taskLink(task)] };
    return { blocks: [heading('Черновик поручения'), { kind: 'code', text: progress.prompt ?? createAgentPrompt(task, progress.mode) }],
      sources: taskSources(task), actions: [agentLink(task)] };
  }
  if (/приоритет/.test(query)) {
    if (!task || !canWork(task, progressFor(task))) return { blocks: [text('Для примера изменения приоритета укажи доступную задачу или задачу в работе.')] };
    if (settings.autonomy === 'advisor' || !settings.permissions.propose || !settings.permissions.analyze) {
      return { blocks: [text('Сопоставь приоритет с целью спринта и зависимостями задачи. В текущих настройках ИИ даёт рекомендацию без создания предложения.')], sources: [taskLink(task)] };
    }
    return { blocks: [text('Можно рассмотреть повышение приоритета этой задачи. Это демонстрационное предложение. Локальное подтверждение меняет статус предложения в демо. Чтобы обсудить его с командой, вынеси предложение на совет.')],
      sources: [taskLink(task)], proposal: {
        title: `Приоритет задачи ${task.id}`,
        reason: 'Если от задачи зависит ближайшая работа, высокий приоритет поможет выделить её при планировании.',
        current: priorityText(task), proposed: 'Рассмотреть повышение приоритета', status: 'pending'
      } };
  }
  if (/спецификац|контракт api|адрес.*запрос|эндпоинт/.test(query) || doc && /документ|источник/.test(query)) {
    const owner = idInQuestion ? task : docOwner ?? task ?? decisionTask;
    const source = (owner === docOwner ? doc : undefined) ?? (owner && documentsFor(owner)[0]);
    if (owner && source) return { blocks: [heading(source.title), text(source.body)],
      sources: [{ type: 'document', taskId: owner.id, documentId: source.id, label: source.title }] };
    return { blocks: [text('В доступных данных нет подтверждённой спецификации для этой задачи.')] };
  }
  if (/почему|блокиров|разблок|зависимост/.test(query) && task) {
    const progress = progressFor(task);
    const waiting = task.dependencies.filter(item => !item.satisfied).map(item => item.label);
    const reason = progress.status === 'blocked'
      ? task.blocker ?? 'Причина блокировки в данных задачи отсутствует.'
      : task.id === decisionTask?.id && data.decision ? `${data.decision.description} Это выполнило зависимость «${task.dependencies[0]?.label ?? data.change?.summary ?? 'задачи'}».`
        : task.dependencies.length ? 'В задаче перечислены следующие зависимости.' : 'У задачи нет указанных зависимостей.';
    return { blocks: [heading(`${task.id} · ${statusLabels[progress.status]}`), text(reason),
      ...(waiting.length ? [text('Ожидается: ' + waiting.join(', ') + '.')] : [])], sources: taskSources(task) };
  }
  if (/критери|при[её]мк|как провер/.test(query) && task) {
    return { blocks: [heading('Критерии приёмки · ' + task.id),
      { kind: 'list', items: task.criteria.map(item => item.label) },
      text('Подтверди пункты вручную после проверки результата и добавь комментарии там, где нужны пояснения.')],
      sources: [taskLink(task)], actions: [criteriaLink(task)] };
  }
  if (task && (intent === 'requirements' || /требован|по задач|что нужно |объясни|разобрать|помоги/.test(query))) {
    const progress = progressFor(task);
    return { blocks: [heading(`${task.id} · ${task.title}`), text(task.description), text(`Статус — «${statusLabels[progress.status]}». Режим наставничества — «${mentorModes[progress.mode]}».`),
      ...(task.blocker && progress.status === 'blocked' ? [text(task.blocker)] : [])],
      sources: taskSources(task), actions: [criteriaLink(task)] };
  }
  if (/требован|критери|при[её]мк/.test(query) || intent === 'requirements') {
    return { blocks: [text('Укажи номер задачи или прикрепи её через «+». Тогда я покажу требования или критерии из её карточки.')] };
  }
  return { blocks: [text('В деморежиме для этого вопроса нет подтверждённого ответа. Могу помочь с текущими задачами, командным решением, спецификацией API или поручением агенту.')] };
}
