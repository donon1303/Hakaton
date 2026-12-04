import type { WorkspaceData } from './model';
import { initialPlan, setupFor, type LocalProfile, type ProjectDraft } from './onboarding';

export function localProjectWorkspace(project: ProjectDraft, user: LocalProfile, profiles: LocalProfile[]): WorkspaceData {
  const setup = setupFor(project);
  const members = [project.ownerId, ...setup.memberIds].flatMap(id => {
    const profile = profiles.find(item => item.id === id);
    if (!profile) return [];
    const roles = (setup.roles[id] ?? []).filter(role => role.title.trim());
    return [{
      id, name: profile.name,
      role: roles.map(role => role.title).join(' · ') || (id === project.ownerId ? 'Организатор проекта' : 'Участник команды'),
      responsibility: roles.map(role => role.responsibility.trim()).filter(Boolean).join(' · '),
      skills: setup.intake[id]?.skills.split(/[,;\n]+/).map(skill => skill.trim()).filter(Boolean) ?? []
    }];
  });
  return {
    user, project: { id: project.id, name: project.details.name.trim() }, tasks: [],
    onboarding: {
      details: project.details,
      description: project.messages.map(message => message.description).join('\n\n'),
      materials: project.materials, members, ownerId: project.ownerId,
      settings: setup.settings,
      mentorMode: user.id === project.ownerId ? setup.mentorMode : 'mentor',
      plan: initialPlan(project).split('\n').map(line => line.trim()).filter(Boolean)
    }
  };
}
