import { useState } from 'react';
import { blankDraft, demoInvitation, projectCode, requiredProjectDetails, setupFor, type MemberIntake, type LocalProfile, type PersonalDetails, type ProjectDraft, type WorkspaceSession } from './onboarding';

import { migrateLocalProfiles } from './migrateLocalProfiles';

export const localWorkspaceKey = 'ai-teamlead.local-workspace.v1';

export interface LocalWorkspace {
  profiles: LocalProfile[];
  demoProfile?: LocalProfile;
  drafts: ProjectDraft[];
  session: WorkspaceSession;
}

const emptyWorkspace: LocalWorkspace = { profiles: [], drafts: [], session: { mode: 'welcome' } };

function readWorkspace(): LocalWorkspace {
  const raw = localStorage.getItem(localWorkspaceKey);
  if (!raw) return emptyWorkspace;
  const saved = JSON.parse(raw) as LocalWorkspace;
  if (!saved || !Array.isArray(saved.profiles) || !Array.isArray(saved.drafts) ||
      !saved.session || !['demo', 'projects', 'welcome', 'project'].includes(saved.session.mode)) {
    throw new Error('Invalid local workspace');
  }
  return { ...saved, ...migrateLocalProfiles(saved.profiles, saved.drafts) };
}

export function useLocalWorkspace() {
  const [loaded] = useState(() => {
    try { return { data: readWorkspace(), error: '' }; }
    catch { return { data: emptyWorkspace, error: 'Не удалось прочитать локальное рабочее пространство.' }; }
  });
  const [data, setData] = useState(loaded.data);
  const [error, setError] = useState('');
  const profile = data.profiles.find(item => item.id === data.session.profileId);

  function save(next: LocalWorkspace) {
    if (loaded.error) return false;
    try { localStorage.setItem(localWorkspaceKey, JSON.stringify(next)); }
    catch { setError('Не удалось сохранить локальные данные.'); return false; }
    setData(next);
    setError('');
    return true;
  }

  function createProfile(value: string) {
    const name = value.trim();
    if (!name || name.length > 60 || data.profiles.some(item => item.name.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'))) return false;
    const id = crypto.randomUUID();
    const next: LocalProfile = { id, name, profileLabel: 'Локальный профиль: ' + name };
    return save({ ...data, profiles: [...data.profiles, next], session: { mode: 'projects', profileId: id } });
  }

  function updateProfile(current: LocalProfile, value: string, fields: PersonalDetails): string {
    const guest = data.session.mode === 'demo' && !data.session.profileId;
    if (!guest && (data.session.mode === 'welcome' || profile?.id !== current.id)) return 'Этот профиль недоступен.';
    const name = value.trim();
    if (!name || name.length > 60) return 'Введи имя длиной до 60 символов.';
    if (!guest && data.profiles.some(item => item.id !== current.id && item.name.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'))) {
      return 'Профиль с таким именем уже есть.';
    }
    const next = { ...current, name, personal: fields,
      profileLabel: name === current.name ? current.profileLabel : (guest ? 'Профиль ' : 'Локальный профиль: ') + name };
    return save(guest ? { ...data, demoProfile: next }
      : { ...data, profiles: data.profiles.map(item => item.id === current.id ? next : item) })
      ? '' : 'Не удалось сохранить личный профиль.';
  }

  function openProfile(id: string) {
    return data.profiles.some(item => item.id === id) && save({ ...data, session: { mode: 'projects', profileId: id } });
  }
  function openDemo(asLocalProfile = false) {
    if (asLocalProfile && (!profile || !profile.demoMembership)) return false;
    return save({ ...data, session: { mode: 'demo', profileId: asLocalProfile ? profile?.id : undefined } });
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
      drafts: project.active ? data.drafts : data.drafts.map(item => item.id === id ? { ...item, active: true } : item) });
  }

  return { data, profile, error: loaded.error || error,
    createProfile, updateProfile, openProfile, openDemo, welcome, joinDemo, createDraft, updateDraft, joinProject, updateIntake, openProject };
}

export type LocalWorkspaceStore = ReturnType<typeof useLocalWorkspace>;
