import type { ChatDialogue } from './chatModel';
import type { Task, TaskProgress, WorkspaceData } from './model';
import type { MaterialStatus, ProjectMaterial, ProjectPlan, ProjectStage } from './projectPlan';
import { documentsFor, statusLabels } from './taskService';

export function projectMaterials(
  data: WorkspaceData, plan: ProjectPlan, dialogues: ChatDialogue[], progressFor: (task: Task) => TaskProgress
): ProjectMaterial[] {
  const documents = new Map<string, ProjectMaterial>();
  for (const task of data.tasks) {
    for (const document of documentsFor(task)) {
      const id = 'document-' + document.id;
      const known = documents.get(id);
      if (known) {
        known.taskIds?.push(task.id);
        continue;
      }
      const confirmed = data.decision.source.id === document.id;
      documents.set(id, {
        id, title: document.title, body: document.body, kind: 'document', stage: 'development',
        status: confirmed ? 'confirmed' : 'draft', author: confirmed ? data.decision.author : undefined,
        taskIds: [task.id], decisionIds: confirmed ? [data.decision.id] : undefined
      });
    }
  }

  const source = documents.get('document-' + data.decision.source.id);
  const decision: ProjectMaterial = {
    id: data.decision.id, title: data.decision.title ?? data.decision.label, description: data.decision.summary,
    body: data.decision.description, kind: 'decision', status: 'confirmed', author: data.decision.author,
    stage: 'development', sourceId: source?.id, taskIds: source?.taskIds
  };

  // Only structured demo proposals reach this local view. Chat titles and messages stay private.
  const proposalStatus: Record<'pending' | 'accepted' | 'rejected', MaterialStatus> = {
    pending: 'proposal', accepted: 'demo-accepted', rejected: 'rejected'
  };
  const proposals = dialogues.flatMap(dialogue => dialogue.messages.flatMap((message): ProjectMaterial[] => {
    const proposal = message.reply.state === 'ready' ? message.reply.answer.proposal : undefined;
    if (!proposal) return [];
    return [{
      id: 'proposal-' + message.id, kind: 'decision', stage: 'development',
      title: proposal.title, description: proposal.reason,
      body: `Текущее значение — ${proposal.current}.\nПредлагаемое значение — ${proposal.proposed}.`,
      author: 'ИИ-тимлид', status: proposalStatus[proposal.status],
      taskIds: message.context.taskId ? [message.context.taskId] : []
    }];
  }));

  const featured = plan.materials.filter(item => item.status === 'confirmed' || item.status === 'review');
  return [...documents.values(), decision, ...featured, ...proposals,
    ...plan.materials.filter(item => !featured.includes(item)), ...sprintMaterials(data, progressFor)];
}

export function stageMaterials(stage: ProjectStage, data: WorkspaceData, materials: ProjectMaterial[]) {
  const related = materials.filter(item => item.stage === stage.id && !item.id.startsWith('proposal-'));
  if (stage.id !== 'development') return related;
  const primary = new Set(['backlog', 'sprint-' + data.sprint.id]);
  return [...related.filter(item => primary.has(item.id)), ...related.filter(item => !primary.has(item.id))];
}

function sprintMaterials(data: WorkspaceData, progressFor: (task: Task) => TaskProgress): ProjectMaterial[] {
  const taskIds = data.tasks.map(task => task.id);
  const shared = { kind: 'document', stage: 'development', status: 'draft', taskIds } as const;
  return [
    { ...shared, id: 'backlog', title: 'Бэклог проекта',
      body: data.tasks.map(task => `${task.id} · ${task.title} — ${statusLabels[progressFor(task).status]}`).join('\n') || 'В бэклоге пока нет задач.' },
    { ...shared, id: 'sprint-' + data.sprint.id, title: `Спринт ${data.sprint.number} · ${data.sprint.title}`,
      body: data.sprint.milestones.map(item => `${item.title} — ${milestoneLabels[item.state]}`).join('\n') }
  ];
}

const milestoneLabels = { done: 'выполнено', current: 'в процессе', pending: 'запланировано' };

export function stageRecommendation(stage: ProjectStage, data: WorkspaceData, progressFor: (task: Task) => TaskProgress) {
  if (stage.id !== 'development') return stage.recommendation;
  const integration = data.tasks.find(task => task.id === data.recommendedTaskId);
  if (!integration) return;
  const status = progressFor(integration).status;
  if (status === 'done') return 'Интеграция завершена. Проверьте сценарий демонстрации и обработку ошибок на demo-данных.';
  if (status === 'in-review') return 'Проверьте результат интеграции по критериям приёмки перед подготовкой демонстрации.';
  if (status === 'blocked') return 'Уточните причину блокировки интеграции перед подготовкой демонстрации.';
  return stage.recommendation;
}
