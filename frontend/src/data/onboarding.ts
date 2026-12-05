import type { MentorMode, User } from './model';
import { defaultTeamSettings, type TeamSettings } from './teamModel';

export const projectStages = [
  'Есть только идея', 'Есть готовое задание', 'Концепция уже сформирована',
  'Проект уже разрабатывается', 'Есть работающий продукт'
] as const;
export type InitialStage = (typeof projectStages)[number];

export const skillLevels = ['Изучаю', 'Базовый', 'Средний', 'Продвинутый', 'Эксперт'] as const;
export type SkillLevel = 1 | 2 | 3 | 4 | 5;
export interface ProfileSkill { id: string; name: string; level: SkillLevel | null }

export interface PersonalDetails {
  about: string;
  skills: ProfileSkill[];
  experience: string;
  interests: string;
  specialization: string;
  learningGoals: string;
}
export const emptyPersonalDetails: PersonalDetails = {
  about: '', skills: [], experience: '', interests: '', specialization: '', learningGoals: ''
};
export interface LocalProfile extends User {
  demoMembership?: boolean;
  personal?: PersonalDetails;
}

export function profileSkillNames(profile?: LocalProfile) {
  return profile?.personal?.skills.map(skill => skill.name) ?? [];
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
export type ProjectIntakeMode = 'manual' | 'assistant';
export interface ProjectDraft {
  id: string;
  ownerId: string;
  details: ProjectDetails;
  suggestions: Partial<ProjectDetails>;
  input: string;
  messages: IntakeMessage[];
  materials: DraftMaterial[];
  stepComplete: boolean;
  intakeMode?: ProjectIntakeMode;
  setup?: ProjectSetupState;
  active?: boolean;
}
export type WorkspaceSession =
  | { mode: 'welcome'; profileId?: string }
  | { mode: 'projects'; profileId: string }
  | { mode: 'demo'; profileId?: string }
  | { mode: 'project'; profileId: string; projectId: string };

export const projectDetailLabels = {
  name: 'Название проекта', goal: 'Цель проекта', deadline: 'Сроки', stage: 'Текущий этап', constraints: 'Ограничения'
};
const labels = new Map<string, keyof ProjectDetails>(Object.entries(projectDetailLabels)
  .map(([key, label]) => [label.toLocaleLowerCase('ru'), key as keyof ProjectDetails]));
labels.set('название', 'name');
labels.set('цель', 'goal');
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
    : proposed ? 'Основные сведения собраны. Открой «Проверить сведения», чтобы сверить и подтвердить их.' : 'Основные сведения уже заполнены. Проверь их перед продолжением.';
  const reply = proposed && missing ? 'Я выделил сведения из твоего сообщения. ' + question : question;
  return { suggestions, reply };
}

export const requiredProjectDetails = ['name', 'goal', 'stage'] as const;
const intakeQuestions = {
  name: 'Как называется проект? Напиши «Название: …».',
  goal: 'Какой результат должен дать проект? Напиши «Цель: …».',
  stage: 'На каком этапе проект сейчас? Напиши «Этап: Есть только идея» или выбери текущий этап в форме.'
};

export function detailsForReview({ details, suggestions }: ProjectDraft): ProjectDetails {
  return {
    name: details.name || suggestions.name || '',
    goal: details.goal || suggestions.goal || '',
    stage: details.stage || suggestions.stage || '',
    deadline: details.deadline || suggestions.deadline || '',
    constraints: details.constraints || suggestions.constraints || ''
  };
}

export type SetupStep = 1 | 2 | 3 | 4 | 5;
export type StepState = 'done' | 'skipped';
export const legacyProfileFields = ['skills', 'experience', 'interests'] as const;
export interface MemberIntake extends Partial<Record<typeof legacyProfileFields[number], string>> {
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
export const emptyIntake: MemberIntake = { preference: '', availability: '' };

export function setupFor(draft: ProjectDraft): ProjectSetupState {
  return draft.setup ?? {
    step: draft.stepComplete ? 2 : 1, reached: draft.stepComplete ? 2 : 1,
    results: draft.stepComplete ? { 1: 'done' } : {},
    memberIds: [], intake: {}, roles: {}, settings: defaultTeamSettings, mentorMode: 'mentor'
  };
}

const memberCount = new Intl.PluralRules('ru');
export function teamCountLabel(count: number) {
  const form = memberCount.select(count);
  return count + ' ' + (form === 'one' ? 'участник' : form === 'few' ? 'участника' : 'участников');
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

export function suggestRole(profile: LocalProfile, intake: MemberIntake) {
  if (intake.preference.trim()) return { role: intake.preference.trim(), reason: 'Указана предпочтительная роль в проекте.' };
  const personal = profile.personal;
  if (!personal) return;
  if (personal.specialization.trim()) {
    return { role: personal.specialization.trim(), reason: 'Учтена специализация из личного профиля.' };
  }
  const words = (source: string) =>
    new Set(source.toLowerCase().split(/[^\p{L}\p{N}.]+/u).map(word => word.replace(/\.$/, '')));
  function match(source: string) {
    const tokens = words(source);
    return skillRoles.find(([keywords]) => keywords.split('|').some(skill => tokens.has(skill.toLowerCase())))?.[1];
  }
  const byLevel = [...personal.skills].sort((a, b) => (b.level ?? 0) - (a.level ?? 0));
  for (const skill of byLevel) {
    const role = match(skill.name);
    if (role) return { role, reason: 'Учтены навыки из личного профиля.' };
  }
  const sources = [
    [personal.experience, 'Учтён опыт из личного профиля.'],
    [personal.interests, 'Учтены интересы из личного профиля.']
  ] as const;
  for (const [source, reason] of sources) {
    const role = match(source);
    if (role) return { role, reason };
  }
}
