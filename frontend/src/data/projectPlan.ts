import type { WorkspaceData } from './model';
import type { InitialStage } from './onboarding';

export type StageId = 'idea' | 'research' | 'design' | 'development' | 'validation';
export type StageStatus = 'pending' | 'active' | 'done' | 'revisit';
export type MaterialKind = 'decision' | 'document' | 'research';
export type MaterialStatus = 'confirmed' | 'review' | 'draft' | 'missing' | 'proposal' | 'demo-accepted' | 'rejected';

export interface ProjectMaterial {
  id: string;
  title: string;
  kind: MaterialKind;
  status: MaterialStatus;
  stage: StageId;
  author?: string;
  description?: string;
  body?: string;
  taskIds?: string[];
  sourceId?: string;
  relatedMaterialIds?: string[];
  decisionIds?: string[];
}

export interface ProjectStage {
  id: StageId;
  title: string;
  subtitle: string;
  detailTitle: string;
  status: StageStatus;
  goal: string;
  description?: string;
  recommendation?: string;
}

export interface ProjectPlan {
  currentStage: StageId;
  stages: readonly ProjectStage[];
  materials: readonly ProjectMaterial[];
}

const stages: ProjectStage[] = [
  {
    id: 'idea', title: 'Идея и концепция', subtitle: 'ИКР, продуктовые идеи и гипотезы', detailTitle: 'Идея и концепция',
    status: 'done', goal: 'Сформулировать проблему, ожидаемую ценность и идеальный конечный результат.',
    description: 'Концепция описывает сценарий возвращения к командной работе после перерыва.',
    recommendation: 'Выбери одну гипотезу о пользе общего контекста и задай наблюдаемый критерий её проверки.'
  },
  {
    id: 'research', title: 'Исследование', subtitle: 'План, аудитория, интервью и потребности', detailTitle: 'Исследование потребностей',
    status: 'revisit', goal: 'Проверить, в какой момент студенческие команды теряют контекст и как он влияет на работу.',
    description: 'План и гипотезы готовы к обсуждению. Результаты интервью ещё не собраны.',
    recommendation: 'На интервью попроси участников восстановить последний случай, когда они потеряли контекст задачи. Сверь ответы с гипотезами.'
  },
  {
    id: 'design', title: 'Проектирование', subtitle: 'SMARTER, Canvas и User Story Map', detailTitle: 'Проектирование продукта',
    status: 'done', goal: 'Связать продуктовые цели с пользовательскими сценариями и выделить объём MVP.',
    description: 'Модель продукта и карта историй фиксируют сценарий от командного решения до результата задачи.',
    recommendation: 'Сверь SMARTER-цели с User Story Map. У каждой цели MVP должен быть сценарий, который можно проверить на демо.'
  },
  {
    id: 'development', title: 'Разработка', subtitle: 'Бэклог, спринты, реализация MVP и Daily', detailTitle: 'Разработка MVP',
    status: 'active', goal: 'Цель — подготовить рабочий прототип продукта к промежуточной защите.',
    recommendation: 'Завершите интеграцию frontend и backend перед подготовкой демонстрации.'
  },
  {
    id: 'validation', title: 'Проверка и развитие', subtitle: 'Тестирование, Demo, Retro и обратная связь', detailTitle: 'Проверка и развитие',
    status: 'pending', goal: 'Проверить основные сценарии и собрать обратную связь для следующего спринта.',
    description: 'После тестирования наблюдения из Demo и Retro помогут уточнить приоритеты бэклога.',
    recommendation: 'На Demo покажи путь от командного решения до результата задачи. Зафиксируй ошибки и наблюдения для Retro.'
  }
];

function document(stage: StageId, id: string, title: string, status: MaterialStatus, body?: string): ProjectMaterial {
  return { stage, id, title, status, body, author: 'Команда', kind: 'document' };
}

const materials: ProjectMaterial[] = [
  document('idea', 'concept', 'Концепция AI TeamLead', 'confirmed', 'Рабочее пространство студенческой команды связывает решения и материалы с задачами. ИИ-тимлид помогает восстановить контекст и разобраться со следующим шагом.'),
  document('idea', 'ideal-outcome', 'Идеальный конечный результат', 'draft', 'После перерыва участник понимает, какое решение изменило его работу, где найти источник и с какой задачи продолжить.'),
  document('idea', 'hypotheses', 'Продуктовые гипотезы', 'draft', 'Если показать задачу вместе с решением и его источником, участнику понадобится меньше уточнений перед началом работы. Эту гипотезу предстоит проверить.'),
  { id: 'research-needs', stage: 'research', title: 'Исследование потребностей студентов', kind: 'research', status: 'review', author: 'Аналитик',
    description: 'Потеря контекста при возвращении к работе над командным проектом.',
    body: 'На рассмотрении находится план исследования. Выводы будут добавлены после интервью.' },
  document('research', 'research-plan', 'План исследования', 'draft', 'Попросить студентов описать последнее изменение задачи в командном проекте. Уточнить, откуда они узнали о нём и где нашли решение и его источник.'),
  document('research', 'audience', 'Описание целевой аудитории', 'draft', 'Рабочая гипотеза об аудитории — студенческие команды, которые ведут продуктовый проект в учебном спринте.'),
  document('research', 'interviews', 'Результаты интервью', 'missing'),
  document('design', 'smarter', 'SMARTER-цели', 'draft', 'К промежуточной защите показать в MVP путь от командного решения до связанной задачи. На демонстрации проверить, что участник находит источник и понимает следующий шаг.'),
  document('design', 'canvas', 'Canvas', 'draft', 'Проблема — рабочий контекст разбросан по источникам. Ценность — решения, их основания и задачи доступны в одном рабочем пространстве. Гипотеза требует проверки.'),
  document('design', 'story-map', 'User Story Map', 'draft', 'Вернуться к проекту → увидеть изменение → открыть решение и источник → перейти к своей задаче → проверить результат.'),
  document('development', 'daily', 'Материалы Daily', 'missing'),
  document('validation', 'test-plan', 'План тестирования', 'draft', 'Проверить навигацию, открытие источников, передачу задачи на приёмку и сохранение состояния после перезапуска.'),
  document('validation', 'demo-plan', 'Материалы Demo', 'draft', 'Показать, как решение об API разблокирует задачу интеграции и где команда может найти его источник.'),
  document('validation', 'retro', 'Материалы Retro', 'missing'),
  document('validation', 'feedback', 'Обратная связь', 'missing')
];

const initialStageIds: Record<InitialStage, StageId> = {
  'Есть только идея': 'idea', 'Есть готовое задание': 'research', 'Концепция уже сформирована': 'design',
  'Проект уже разрабатывается': 'development', 'Есть работающий продукт': 'validation'
};

export async function loadProjectPlan(local?: WorkspaceData['onboarding']): Promise<ProjectPlan> {
  if (!local) return { currentStage: 'development', stages, materials };
  const currentStage = local.details.stage ? initialStageIds[local.details.stage] : 'idea';
  const localMaterials = local.materials.map((item): ProjectMaterial => ({
    id: item.id, stage: currentStage, kind: 'document', status: 'draft',
    title: item.kind === 'file' ? item.name : item.url,
    body: item.kind === 'file' ? `${item.format} · ${item.size} байт. Сохранены сведения о файле.` : item.url
  }));
  return { currentStage, materials: localMaterials, stages: stages.map(stage => ({
    id: stage.id, title: stage.title, subtitle: stage.subtitle, detailTitle: stage.title,
    status: stage.id === currentStage ? 'active' : 'pending',
    goal: stage.id === currentStage ? local.details.goal : 'Работы на этом этапе пока не запланированы.',
    description: stage.id === currentStage
      ? [local.description, local.details.deadline && 'Сроки · ' + local.details.deadline,
        local.details.constraints && 'Ограничения · ' + local.details.constraints].filter(Boolean).join('\n\n') : undefined
  })) };
}
