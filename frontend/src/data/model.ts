import type { ContributionAcceptance } from './contributions';
import type { ProfileAvatar } from './avatar';
import type { DraftMaterial, ProjectDetails } from './onboarding';
import type { TeamMember, TeamSettings } from './teamModel';

export interface User { id: string; name: string; profileLabel: string; avatar?: ProfileAvatar }
export interface Project { id: string; name: string }
export interface Sprint {
  id: string; number: number; title: string;
  milestones: { title: string; state: 'done' | 'current' | 'pending'; taskIds?: string[] }[];
}
export type TaskStatus = 'planned' | 'available' | 'in-progress' | 'blocked' | 'in-review' | 'done';
export type MentorMode = 'independent' | 'mentor' | 'guided';
export type CriterionStatus = 'unchecked' | 'passed' | 'failed' | 'insufficient';
export interface TaskDocument extends Source { body: string }
export interface TaskDependency { label: string; satisfied: boolean; source?: TaskDocument }
export interface Criterion { id: string; label: string; optional?: boolean }
export interface CriterionReview { status: CriterionStatus; comment: string }
export interface WorkResult { description: string; output: string; link: string; comment: string }
export interface MentorStep { title: string; explanation: string }
export interface Task {
  id: string;
  title: string;
  assigneeId?: string;
  priority?: number;
  status: TaskStatus;
  description: string;
  dependencies: TaskDependency[];
  next?: string;
  document?: TaskDocument;
  blocker?: string;
  criteria: Criterion[];
  mentorship: { next: MentorStep; steps: MentorStep[] };
}
export interface TaskProgress {
  status: TaskStatus;
  mode: MentorMode;
  step: number;
  prompt?: string;
  result?: WorkResult;
  selfChecks?: Partial<Record<string, boolean>>;
  resultVersion?: number;
  reviewVersion?: number;
  completedAt?: string;
  contributionAcceptances?: ContributionAcceptance[];
  reviews: Partial<Record<string, CriterionReview>>;
}
export interface ProjectEvent { id: string; label: string; summary: string }
export interface Source { id: string; title: string }
export interface Decision extends ProjectEvent { title?: string; author?: string; description: string; source: Source }
export interface WorkspaceData {
  demo?: boolean;
  memberSkills?: string[];
  user: User; project: Project; sprint?: Sprint; tasks: Task[]; recommendedTaskId?: string; change?: ProjectEvent; decision?: Decision;
  briefing?: { date: string; dateLabel: string; summary: string };
  onboarding?: {
    details: ProjectDetails; description: string; materials: DraftMaterial[];
    members: TeamMember[]; ownerId: string; settings: TeamSettings; mentorMode: MentorMode; plan: string[];
  };
}
