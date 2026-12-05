import { emptyPersonalDetails, type LocalProfile, type ProfileSkill, type SkillLevel } from './onboarding';
import { demoSkillNames } from './teamModel';
import type { User } from './model';

export type SkillProposalStatus = 'pending' | 'accepted' | 'declined' | 'stale';
export type SkillProposalDecision = Extract<SkillProposalStatus, 'accepted' | 'declined'>;
export type SkillEvidenceSource =
  | { kind: 'task'; projectId: string; taskId: string; label: string }
  | { kind: 'memory'; entryId: string; label: string };

export interface SkillProposal {
  id: string;
  ownerId: string;
  skillId: string;
  skillName: string;
  from: SkillLevel;
  to: SkillLevel;
  explanation: string;
  evidence: { text: string; source?: SkillEvidenceSource }[];
  createdAt: string;
  status: SkillProposalStatus;
  decidedAt?: string;
  demo?: boolean;
}

export function defaultDemoProfile(user: User): LocalProfile {
  const skills: ProfileSkill[] = demoSkillNames.map(name => ({
    id: 'demo-' + name.toLowerCase(), name, level: name === 'React' ? 2 : null
  }));
  return { ...user, personal: { ...emptyPersonalDetails, skills } };
}

export function proposalsForProfile(proposals: readonly SkillProposal[], ownerId: string, guest: boolean) {
  return proposals.filter(proposal => proposal.ownerId === ownerId && Boolean(proposal.demo) === guest);
}

export function isSkillProposalCurrent(proposal: SkillProposal, skills: readonly ProfileSkill[]) {
  return skills.some(skill => skill.id === proposal.skillId && skill.level === proposal.from);
}

export function reconcileSkillProposals(proposals: readonly SkillProposal[], profile: LocalProfile, guest: boolean): SkillProposal[] {
  return proposals.map(proposal => proposal.ownerId === profile.id && Boolean(proposal.demo) === guest &&
    proposal.status === 'pending' && !isSkillProposalCurrent(proposal, profile.personal?.skills ?? [])
    ? { ...proposal, status: 'stale' } : proposal);
}

export function withDemoSkillProposal(proposals: readonly SkillProposal[], profile: LocalProfile): SkillProposal[] {
  const existing = reconcileSkillProposals(proposals, profile, true);
  const id = 'demo-react-development-v1';
  if (existing.some(proposal => proposal.demo && proposal.ownerId === profile.id && proposal.id === id)) return existing;
  const react = profile.personal?.skills.find(skill => skill.name.toLowerCase() === 'react' && skill.level === 2);
  if (!react) return existing;

  return [...existing, {
    id, ownerId: profile.id, skillId: react.id, skillName: react.name, from: 2, to: 3,
    explanation: 'В учебном примере уровень пересматривают после самостоятельной практики и разбора решений.',
    evidence: [
      { text: 'Собрать компонент и проверить его состояния.' },
      { text: 'Объяснить выбор свойств и состояния.' }
    ],
    createdAt: '2026-12-05T09:00:00.000Z', status: 'pending', demo: true
  }];
}

export const skillNotificationPrefix = 'personal-skill:';
export const skillNotificationId = (proposalId: string) => skillNotificationPrefix + proposalId;
