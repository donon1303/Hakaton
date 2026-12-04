import type { MentorMode, User } from './model';
import { defaultTeamSettings, type TeamSettings } from './teamModel';

export const projectStages = [
  'Есть только идея', 'Есть готовое задание', 'Концепция уже сформирована',
  'Проект уже разрабатывается', 'Есть работающий продукт'
] as const;
export type InitialStage = (typeof projectStages)[number];

export interface LocalProfile extends User {
  demoMembership?: boolean;
}
export interface ProjectDetails {
  name: string;
  goal: string;
  deadline: string;
  stage: InitialStage | '';
  constraints: string;
}
export type DraftMaterial =
  | { id: string; kind: 'file'; name: string; format: string; size: number }
  | { id: string; kind: 'link'; url: string };
export interface IntakeMessage { id: string; description: string; reply: string }
export interface ProjectDraft {
  id: string;
  ownerId: string;
  details: ProjectDetails;
  suggestions: Partial<ProjectDetails>;
  input: string;
  messages: IntakeMessage[];
  materials: DraftMaterial[];
  stepComplete: boolean;
  setup?: ProjectSetupState;
  active?: boolean;
}
export type WorkspaceSession =
  | { mode: 'welcome'; profileId?: string }
  | { mode: 'projects'; profileId: string }
  | { mode: 'demo'; profileId?: string }
  | { mode: 'project'; profileId: string; projectId: string };

export const projectDetailLabels = {
  name: 'Название проекта', goal: 'Цель', deadline: 'Сроки', stage: 'Текущий этап', constraints: 'Ограничения'
};
const labels = new Map<string, keyof ProjectDetails>(Object.entries(projectDetailLabels)
  .map(([key, label]) => [label.toLocaleLowerCase('ru'), key as keyof ProjectDetails]));
labels.set('название', 'name');
labels.set('этап', 'stage');

export const demoInvitation = 'TEAMLEAD-DEMO';
export const allowedFileTypes = ['pdf', 'docx', 'txt', 'md'] as const;
export const detailLimits = { name: 100, goal: 500, deadline: 120, stage: 100, constraints: 500 };

export function blankDraft(id: string, ownerId: string): ProjectDraft {
  return {
    id, ownerId, details: { name: '', goal: '', deadline: '', stage: '', constraints: '' },
    suggestions: {}, input: '', messages: [], materials: [], stepComplete: false
  };
}

export function reviewDescription(draft: ProjectDraft, description: string) {
  const suggestions = { ...draft.suggestions };
  for (const line of description.split('\n')) {
    const match = /^([^:]+):\s*(.+)$/.exec(line);
    if (!match) continue;
    const field = labels.get(match[1].trim().toLocaleLowerCase('ru'));
    const value = match[2].trim();
    if (!field || !value || value.length > detailLimits[field] || draft.details[field] === value) continue;
    if (field === 'stage') {
      const stage = projectStages.find(stage => stage.toLocaleLowerCase('ru') === value.toLocaleLowerCase('ru'));
      if (stage && draft.details.stage !== stage) suggestions.stage = stage;
    } else {
      suggestions[field] = value;
    }
  }
  const missing = requiredProjectDetails.find(field => !draft.details[field].trim() && !suggestions[field]);
  const proposed = Object.keys(suggestions).length > 0;
  const question = missing ? intakeQuestions[missing]
    : proposed ? 'Проверь и подтверди предложенные сведения справа.' : 'Основные сведения уже заполнены. Проверь их перед продолжением.';
  const reply = proposed && missing ? 'Справа предложены сведения из твоего сообщения. Проверь их. ' + question : question;
  return { suggestions, reply };
}

export const requiredProjectDetails = ['name', 'goal', 'stage'] as const;
const intakeQuestions = {
  name: 'Как называется проект? Укажи название справа или напиши «Название: …».',
  goal: 'Какой результат должен дать проект? Укажи цель справа или напиши «Цель: …».',
  stage: 'На каком этапе проект сейчас? Выбери подходящий вариант справа.'
};

export type SetupStep = 1 | 2 | 3 | 4 | 5;
export type StepState = 'done' | 'skipped';
export interface MemberIntake {
  skills: string;
  experience: string;
  interests: string;
  preference: string;
  availability: string;
}
export interface RoleAssignment { id: string; title: string; responsibility: string }
export const projectRoles = ['Team Lead', 'Frontend-разработчик', 'Backend-разработчик', 'Дизайнер',
  'Аналитик', 'QA-инженер', 'Product Manager'] as const;

export interface ProjectSetupState {
  step: SetupStep;
  reached: SetupStep;
  results: Partial<Record<SetupStep, StepState>>;
  memberIds: string[];
  intake: Record<string, MemberIntake>;
  roles: Record<string, RoleAssignment[]>;
  settings: TeamSettings;
  mentorMode: MentorMode;
  planText?: string;
}
export const emptyIntake: MemberIntake = { skills: '', experience: '', interests: '', preference: '', availability: '' };

export function setupFor(draft: ProjectDraft): ProjectSetupState {
  return draft.setup ?? {
    step: draft.stepComplete ? 2 : 1, reached: draft.stepComplete ? 2 : 1,
    results: draft.stepComplete ? { 1: 'done' } : {},
    memberIds: [], intake: {}, roles: {}, settings: defaultTeamSettings, mentorMode: 'mentor'
  };
}

export function projectCode(project: ProjectDraft) {
  // UUIDs already form the project registry's unique identity. Use the same identity for the invitation.
  return 'TEAM-' + project.id.toUpperCase();
}

const plans: Record<InitialStage, string[]> = {
  'Есть только идея': ['Определить проблему и целевую аудиторию.', 'Сформировать концепцию.', 'Запланировать исследование потребностей.'],
  'Есть готовое задание': ['Проанализировать требования.', 'Определить критерии результата.', 'Составить первоначальный план работы.'],
  'Концепция уже сформирована': ['Проверить гипотезы.', 'Уточнить требования.', 'Подготовить бэклог.'],
  'Проект уже разрабатывается': ['Зафиксировать текущее состояние.', 'Определить блокировки и ближайшие задачи.', 'Согласовать следующий спринт.'],
  'Есть работающий продукт': ['Проверить соответствие требованиям.', 'Собрать обратную связь.', 'Запланировать улучшения.']
};

export function initialPlan(draft: ProjectDraft) {
  const stage = draft.details.stage;
  return draft.setup?.planText ?? (stage ? plans[stage].join('\n') : '');
}

const skillRoles = [
  ['React|Vue|TypeScript|CSS|HTML', 'Frontend-разработчик'],
  ['Node.js|Django|FastAPI|Spring|PostgreSQL|SQL', 'Backend-разработчик'],
  ['Figma|Sketch|UX|UI', 'Дизайнер'],
  ['Playwright|Selenium|Cypress|QA', 'QA-инженер'],
  ['BPMN|UML', 'Аналитик']
] as const;

export function suggestRole(intake: MemberIntake) {
  if (intake.preference.trim()) return { role: intake.preference.trim(), reason: 'Указана предпочтительная роль.' };
  for (const [keywords, role] of skillRoles) {
    const found = keywords.split('|').find(skill => intake.skills.toLowerCase().split(/[,;\s]+/).includes(skill.toLowerCase()));
    if (found) return { role, reason: 'Указан навык ' + found + '.' };
  }
}
