import type { CouncilProposal } from './teamModel';
import type { Task, TaskProgress, WorkspaceData } from './model';
import type { MaterialStatus, ProjectMaterial, ProjectPlan, ProjectStage } from './projectPlan';
import { documentsFor, statusLabels } from './taskService';

export function projectMaterials(
  data: WorkspaceData, plan: ProjectPlan, proposals: CouncilProposal[], progressFor: (task: Task) => TaskProgress
): ProjectMaterial[] {
  const confirmedDecision = data.decision;
  const documents = new Map<string, ProjectMaterial>();
  for (const task of data.tasks) {
    for (const document of documentsFor(task)) {
      const id = 'document-' + document.id;
      const known = documents.get(id);
      if (known) {
        known.taskIds?.push(task.id);
        continue;
      }
      const confirmed = confirmedDecision?.source.id === document.id;
      documents.set(id, {
        id, title: document.title, body: document.body, kind: 'document', stage: 'development',
        status: confirmed ? 'confirmed' : 'draft', author: confirmed ? confirmedDecision?.author : undefined,
        taskIds: [task.id], decisionIds: confirmedDecision && confirmed ? [confirmedDecision.id] : undefined
      });
    }
  }

  const source = documents.get('document-' + confirmedDecision?.source.id);
  const decision: ProjectMaterial | undefined = confirmedDecision && {
    id: confirmedDecision.id, title: confirmedDecision.title ?? confirmedDecision.label, description: confirmedDecision.summary,
    body: confirmedDecision.description, kind: 'decision', status: 'confirmed', author: confirmedDecision.author,
    stage: 'development', sourceId: source?.id, taskIds: source?.taskIds
  };

  const proposalStatus: Record<CouncilProposal['status'], MaterialStatus> = {
    pending: 'proposal', accepted: 'demo-accepted', rejected: 'rejected'
  };
  const proposalMaterials = proposals.map((proposal): ProjectMaterial => ({
    id: proposal.id, kind: 'decision', stage: 'development',
    title: proposal.title, description: proposal.reason,
    body: [proposal.current && `Текущее значение — ${proposal.current}.`, `Предлагаемое изменение — ${proposal.proposed}`].filter(Boolean).join('\n'),
    author: proposal.author, status: proposalStatus[proposal.status], taskIds: proposal.taskIds,
    relatedMaterialIds: proposal.materialIds
  }));

  const featured = plan.materials.filter(item => item.status === 'confirmed' || item.status === 'review');
  return [...documents.values(), ...(decision ? [decision] : []), ...featured, ...proposalMaterials,
    ...plan.materials.filter(item => !featured.includes(item)), ...sprintMaterials(data, progressFor)];
}

export function stageMaterials(stage: ProjectStage, data: WorkspaceData, materials: ProjectMaterial[]) {
  const related = materials.filter(item => item.stage === stage.id && !item.id.startsWith('proposal-') && !item.id.startsWith('council-'));
  if (stage.id !== 'development') return related;
  const primary = new Set(['backlog', 'sprint-' + (data.sprint?.id ?? '')]);
  return [...related.filter(item => primary.has(item.id)), ...related.filter(item => !primary.has(item.id))];
}

function sprintMaterials(data: WorkspaceData, progressFor: (task: Task) => TaskProgress): ProjectMaterial[] {
  const sprint = data.sprint;
  if (!sprint) return [];
  const taskIds = data.tasks.map(task => task.id);
  const shared = { kind: 'document', stage: 'development', status: 'draft', taskIds } as const;
  return [
    { ...shared, id: 'backlog', title: 'Бэклог проекта',
      body: data.tasks.map(task => `${task.id} · ${task.title} — ${statusLabels[progressFor(task).status]}`).join('\n') || 'В бэклоге пока нет задач.' },
    { ...shared, id: 'sprint-' + sprint.id, title: `Спринт ${sprint.number} · ${sprint.title}`,
      body: sprint.milestones.map(item => `${item.title} — ${milestoneLabels[item.state]}`).join('\n') }
  ];
}

const milestoneLabels = { done: 'выполнено', current: 'в процессе', pending: 'запланировано' };

export function stageRecommendation(stage: ProjectStage, data: WorkspaceData, progressFor: (task: Task) => TaskProgress) {
  if (data.onboarding || stage.id !== 'development') return stage.recommendation;
  const integration = data.tasks.find(task => task.id === data.recommendedTaskId);
  if (!integration) return;
  const status = progressFor(integration).status;
  if (status === 'done') return 'Интеграция завершена. Проверьте сценарий демонстрации и обработку ошибок на demo-данных.';
  if (status === 'in-review') return 'Проверьте результат интеграции по критериям приёмки перед подготовкой демонстрации.';
  if (status === 'blocked') return 'Уточните причину блокировки интеграции перед подготовкой демонстрации.';
  return stage.recommendation;
}
