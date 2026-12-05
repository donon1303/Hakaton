import { useRef, useState } from 'react';
import { normalizeAppPreferences, type AppPreferences } from './appPreferences';
import type { ProfileAvatar } from './avatar';
import type { User } from './model';
import { defaultDemoProfile, isSkillProposalCurrent, proposalsForProfile, reconcileSkillProposals, withDemoSkillProposal,
  type SkillProposal, type SkillProposalDecision } from './skillProposals';
import { blankDraft, demoInvitation, projectCode, requiredProjectDetails, setupFor, type MemberIntake, type LocalProfile, type PersonalDetails, type ProjectDraft, type WorkspaceSession } from './onboarding';

import { migrateLocalProfiles, normalizeProfile, type StoredProfile } from './migrateLocalProfiles';

export const localWorkspaceKey = 'ai-teamlead.local-workspace.v1';

type LastProject = { mode: 'demo' } | { mode: 'project'; projectId: string };

export interface LocalWorkspace {
  profiles: LocalProfile[];
  demoProfile?: LocalProfile;
  drafts: ProjectDraft[];
  session: WorkspaceSession;
  preferences?: Record<string, AppPreferences>;
  lastProjects?: Record<string, LastProject>;
  skillProposals?: SkillProposal[];
}

const emptyWorkspace: LocalWorkspace = { profiles: [], drafts: [], session: { mode: 'welcome' } };

function readWorkspace(): LocalWorkspace {
  const raw = localStorage.getItem(localWorkspaceKey);
  if (!raw) return emptyWorkspace;
  const saved = JSON.parse(raw) as Omit<LocalWorkspace, 'profiles' | 'demoProfile'> & { profiles: StoredProfile[]; demoProfile?: StoredProfile };
  if (!saved || !Array.isArray(saved.profiles) || !Array.isArray(saved.drafts) ||
      !saved.session || !['demo', 'projects', 'welcome', 'project'].includes(saved.session.mode)) {
    throw new Error('Invalid local workspace');
  }
  return { ...saved, ...migrateLocalProfiles(saved.profiles, saved.drafts),
    demoProfile: saved.demoProfile && normalizeProfile(saved.demoProfile) };
}

function restoreWorkspace(data: LocalWorkspace, path: string): LocalWorkspace {
  const { session } = data;
  if (session.mode === 'welcome' || /^\/(welcome|create)(?:\/|$)/.test(path)) return data;
  const profile = data.profiles.find(item => item.id === session.profileId);
  const key = profile ? 'profile:' + profile.id : 'guest';
  const preferences = normalizeAppPreferences(data.preferences?.[key]);
  if (!profile) {
    return session.mode === 'demo' && !session.profileId && preferences.reopenProject
      ? data : { ...data, session: { mode: 'welcome' } };
  }

  const fromSession: LastProject | undefined = session.mode === 'demo' ? { mode: 'demo' }
    : session.mode === 'project' && session.projectId ? { mode: 'project', projectId: session.projectId } : undefined;
  const lastProject = data.lastProjects?.[key] ?? fromSession;
  const lastProjects = lastProject ? { ...data.lastProjects, [key]: lastProject } : data.lastProjects;
  const project = lastProject?.mode === 'project' && data.drafts.find(item => item.id === lastProject.projectId && item.active &&
    (item.ownerId === profile.id || setupFor(item).memberIds.includes(profile.id)));
  const available = lastProject?.mode === 'demo' ? profile.demoMembership : project;
  const restore = preferences.reopenProject && path !== '/projects' && (session.mode !== 'projects' || !path || path === '/');
  return { ...data, lastProjects, session: restore && available && lastProject
    ? { ...lastProject, profileId: profile.id } : { mode: 'projects', profileId: profile.id } };
}

export function useLocalWorkspace(demoUser?: User) {
  const [loaded] = useState(() => {
    try {
      const restored = restoreWorkspace(readWorkspace(), location.hash.slice(1).split('?')[0]);
      if (!demoUser) return { data: restored, error: '' };
      const guest = restored.demoProfile ?? defaultDemoProfile(demoUser);
      const reconciled = restored.profiles.reduce((items, profile) => reconcileSkillProposals(items, profile, false),
        restored.skillProposals ?? []);
      const skillProposals = withDemoSkillProposal(reconciled, guest);
      return { data: { ...restored, skillProposals }, error: '' };
    }
    catch { return { data: emptyWorkspace, error: 'Не удалось прочитать локальное рабочее пространство.' }; }
  });
  const [data, setData] = useState(loaded.data);
  const latest = useRef(loaded.data);
  const [error, setError] = useState('');
  const profile = data.profiles.find(item => item.id === data.session.profileId);

  function save(next: LocalWorkspace) {
    if (loaded.error) return false;
    try { localStorage.setItem(localWorkspaceKey, JSON.stringify(next)); }
    catch { setError('Не удалось сохранить локальные данные.'); return false; }
    latest.current = next;
    setData(next);
    setError('');
    return true;
  }

  const preferenceKey = profile ? 'profile:' + profile.id : 'guest';
  const preferences = normalizeAppPreferences(data.preferences?.[preferenceKey]);
  function updatePreferences(next: AppPreferences) {
    return save({ ...data, preferences: { ...data.preferences, [preferenceKey]: next } });
  }

  function createProfile(value: string) {
    const name = value.trim();
    if (!name || name.length > 60 || data.profiles.some(item => item.name.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'))) return false;
    const id = crypto.randomUUID();
    const next: LocalProfile = { id, name, profileLabel: 'Локальный профиль: ' + name };
    return save({ ...data, profiles: [...data.profiles, next], session: { mode: 'projects', profileId: id } });
  }

  function updateProfile(current: LocalProfile, value: string, fields: PersonalDetails, avatar?: ProfileAvatar): string {
    const guest = data.session.mode === 'demo' && !data.session.profileId;
    if (!guest && (data.session.mode === 'welcome' || profile?.id !== current.id)) return 'Этот профиль недоступен.';
    const name = value.trim();
    if (!name || name.length > 60) return 'Введи имя длиной до 60 символов.';
    if (!guest && data.profiles.some(item => item.id !== current.id && item.name.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'))) {
      return 'Профиль с таким именем уже есть.';
    }
    const next = { ...current, name, personal: fields, avatar,
      profileLabel: name === current.name ? current.profileLabel : (guest ? 'Профиль ' : 'Локальный профиль: ') + name };
    const skillProposals = reconcileSkillProposals(data.skillProposals ?? [], next, guest);
    const updated = { ...data, skillProposals };
    return save(guest ? { ...updated, demoProfile: next }
      : { ...updated, profiles: data.profiles.map(item => item.id === current.id ? next : item) })
      ? '' : 'Не удалось сохранить личный профиль.';
  }

  function decideSkillProposal(id: string, decision: SkillProposalDecision): string {
    const snapshot = latest.current;
    const guest = snapshot.session.mode === 'demo' && !snapshot.session.profileId;
    const owner = guest && demoUser ? snapshot.demoProfile ?? defaultDemoProfile(demoUser)
      : snapshot.profiles.find(item => item.id === snapshot.session.profileId);
    if (!owner || snapshot.session.mode === 'welcome') return 'Этот профиль недоступен.';
    const proposals = snapshot.skillProposals ?? [];
    const offer = proposalsForProfile(proposals, owner.id, guest).find(item => item.id === id);
    if (!offer || offer.status !== 'pending') return '';
    const skills = owner.personal?.skills ?? [];
    const current = isSkillProposalCurrent(offer, skills);
    const status = current ? decision : 'stale';
    const resolved: LocalWorkspace = { ...snapshot, skillProposals: proposals.map(item => item === offer
      ? { ...offer, status, decidedAt: current ? new Date().toISOString() : undefined } : item) };
    if (status !== 'accepted' || !owner.personal) {
      return save(resolved) ? '' : 'Не удалось сохранить решение.';
    }
    const updated = { ...owner, personal: { ...owner.personal, skills: skills.map(skill =>
      skill.id === offer.skillId ? { ...skill, level: offer.to } : skill) } };
    return save(guest ? { ...resolved, demoProfile: updated }
      : { ...resolved, profiles: resolved.profiles.map(item => item.id === updated.id ? updated : item) })
      ? '' : 'Не удалось обновить уровень.';
  }

  function openProfile(id: string) {
    return data.profiles.some(item => item.id === id) && save({ ...data, session: { mode: 'projects', profileId: id } });
  }
  function openDemo(asLocalProfile = false) {
    if (asLocalProfile && (!profile || !profile.demoMembership)) return false;
    const lastProjects = asLocalProfile
      ? { ...data.lastProjects, [preferenceKey]: { mode: 'demo' } as const } : data.lastProjects;
    return save({ ...data, lastProjects, session: { mode: 'demo', profileId: asLocalProfile ? profile?.id : undefined } });
  }
  function welcome() {
    return save({ ...data, session: { mode: 'welcome', profileId: profile?.id } });
  }

  function joinDemo(code: string) {
    if (!profile || code.trim().toUpperCase() !== demoInvitation) return false;
    return save({ ...data, profiles: data.profiles.map(item => item.id === profile.id ? { ...item, demoMembership: true } : item) });
  }

  function createDraft() {
    if (!profile) return;
    const draft = blankDraft(crypto.randomUUID(), profile.id);
    if (save({ ...data, session: { mode: 'projects', profileId: profile.id }, drafts: [draft, ...data.drafts] })) return draft;
  }
  function updateDraft(draft: ProjectDraft) {
    if (!profile || !data.drafts.some(item => item.id === draft.id && item.ownerId === profile.id)) return false;
    return save({ ...data, drafts: data.drafts.map(item => item.id === draft.id
      ? { ...draft, ownerId: item.ownerId } : item) });
  }

  function joinProject(code: string) {
    if (!profile) return;
    const project = data.drafts.find(item => projectCode(item) === code.trim().toUpperCase());
    if (!project) return;
    const setup = setupFor(project);
    if (project.ownerId === profile.id || setup.memberIds.includes(profile.id)) return project;
    if (save({ ...data, drafts: data.drafts.map(item => item.id === project.id
      ? { ...item, setup: { ...setup, memberIds: [...setup.memberIds, profile.id] } } : item) })) return project;
  }

  function updateIntake(projectId: string, intake: MemberIntake) {
    const project = data.drafts.find(item => item.id === projectId);
    if (!project || !profile) return false;
    const setup = setupFor(project);
    if (project.ownerId !== profile.id && !setup.memberIds.includes(profile.id)) return false;
    return save({ ...data, drafts: data.drafts.map(item => item.id === projectId
      ? { ...item, setup: { ...setup, intake: { ...setup.intake, [profile.id]: intake } } } : item) });
  }

  function openProject(id: string, activate = false) {
    if (!profile) return false;
    const project = data.drafts.find(item => item.id === id);
    if (!project) return false;
    const setup = setupFor(project);
    if (project.ownerId !== profile.id && !setup.memberIds.includes(profile.id)) return false;
    if (!project.active && (!activate || project.ownerId !== profile.id || setup.step !== 5 ||
      !project.stepComplete || requiredProjectDetails.some(field => !project.details[field].trim()))) return false;
    return save({ ...data, session: { mode: 'project', profileId: profile.id, projectId: id },
      lastProjects: { ...data.lastProjects, [preferenceKey]: { mode: 'project', projectId: id } },
      drafts: project.active ? data.drafts : data.drafts.map(item => item.id === id ? { ...item, active: true } : item) });
  }

  return { data, profile, preferences, updatePreferences, error: loaded.error || error,
    createProfile, updateProfile, decideSkillProposal, openProfile, openDemo, welcome, joinDemo, createDraft, updateDraft, joinProject, updateIntake, openProject };
}

export type LocalWorkspaceStore = ReturnType<typeof useLocalWorkspace>;
