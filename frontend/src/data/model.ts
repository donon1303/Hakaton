export interface User { id: string; name: string; profileLabel: string }
export interface Project { id: string; name: string }
export interface Sprint {
  id: string; number: number; title: string;
  milestones: { title: string; state: 'done' | 'current' | 'pending' }[];
}
export interface Task { id: string; title: string; statusLabel: string; agentDraft: string }
export interface ProjectEvent { id: string; label: string; summary: string }
export interface Source { id: string; title: string }
export interface Decision extends ProjectEvent { description: string; source: Source }
export interface WorkspaceData {
  user: User; project: Project; sprint: Sprint; task: Task; change: ProjectEvent; decision: Decision;
  briefing: { date: string; dateLabel: string; summary: string };
}
