import { useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { App } from './App';
import { localProjectWorkspace } from '../data/localProject';
import type { WorkspaceData } from '../data/model';
import { setupFor, splitProfileSkills } from '../data/onboarding';
import { teamMembers } from '../data/teamModel';
import { useLocalWorkspace, type LocalWorkspaceStore } from '../data/useLocalWorkspace';
import { LocalProfileForm, Projects, Welcome } from '../pages/onboarding/OnboardingScreens';
import { ProjectSetup } from '../pages/onboarding/ProjectSetup';
import { PersonalProfile } from '../pages/onboarding/PersonalProfile';
import '../pages/onboarding/onboarding.css';

export function EntryRouter({ demo }: { demo: WorkspaceData }) {
  const store = useLocalWorkspace();
  const navigate = useNavigate();
  const [editingProfile, setEditingProfile] = useState<string>();
  const { session } = store.data;
  const profile = store.profile;
  const projects = profile ? store.data.drafts.filter(project =>
    project.ownerId === profile.id || setupFor(project).memberIds.includes(profile.id)) : [];
  const active = session.mode === 'project' ? projects.find(item => item.active && item.id === session.projectId) : undefined;
  const allowedProfile = profile && session.mode !== 'welcome';
  const showingDemo = session.mode === 'demo' && (!session.profileId || profile?.demoMembership);
  const startPage = profile && session.mode !== 'welcome' ? '/projects' : '/welcome';

  function welcome() {
    if (store.welcome()) navigate('/welcome');
  }
  function enterDemo(local: boolean) {
    if (store.openDemo(local)) navigate('/');
  }
  function leaveProject() {
    if (profile && store.openProfile(profile.id)) navigate('/projects');
    else if (!profile) welcome();
  }
  function openProject(id: string) {
    if (id === demo.project.id) enterDemo(!!profile);
    else if (store.openProject(id)) navigate('/');
  }
  function createProject() {
    const draft = store.createDraft();
    if (draft) navigate('/create/' + encodeURIComponent(draft.id));
  }

  const guest = store.data.demoProfile ?? demo.user;
  const demoScope = {
    ...demo, user: profile ?? guest,
    memberSkills: profile || store.data.demoProfile ? splitProfileSkills(
      (profile ?? store.data.demoProfile)?.personal?.skills ?? '') : undefined,
    tasks: profile ? demo.tasks.map(task => ({ ...task, assigneeId: profile.id })) : demo.tasks
  };
  const editableProfile = allowedProfile ? profile : showingDemo ? guest : undefined;
  const profileActions = {
    onEdit: () => setEditingProfile(editableProfile?.id),
    onSwitch: () => navigate('/welcome/sign-in')
  };
  const scope = active && profile ? localProjectWorkspace(active, profile, store.data.profiles) : showingDemo ? demoScope : undefined;
  const home = scope ? '/' : '/welcome';
  const options = [
    ...(!profile || profile.demoMembership ? [demo.project] : []),
    ...projects.filter(project => project.active).map(project => ({ id: project.id, name: project.details.name }))
  ];

  return <><Routes>
    <Route path="/welcome" element={<Welcome onDemo={() => enterDemo(false)} error={store.error} />} />
    <Route path="/welcome/new" element={<LocalProfileForm key="new" mode="new" store={store} onSuccess={() => navigate('/projects')} />} />
    <Route path="/welcome/sign-in" element={<LocalProfileForm key="sign-in" mode="sign-in" store={store} onSuccess={() => navigate('/projects')} />} />
    <Route path="/projects" element={allowedProfile ? <Projects key={profile.id} profile={profile} demo={demo}
      people={teamMembers(profile).length} drafts={projects}
      store={store} profileActions={profileActions} onNew={createProject} onOpenDemo={() => enterDemo(true)} onOpenProject={openProject} onWelcome={welcome} />
      : <Navigate to={home} replace />} />
    <Route path="/create/:draftId" element={allowedProfile ? <DraftRoute store={store} onEditProfile={profileActions.onEdit} />
      : <Navigate to={home} replace />} />
    <Route path="*" element={scope ? <App key={scope.project.id + ':' + scope.user.id} data={scope} profileActions={profileActions}
      leaveLabel={profile ? 'Твои проекты' : 'На экран приветствия'} onLeave={leaveProject}
      onSettingsChange={active && active.ownerId === profile?.id
        ? settings => store.updateDraft({ ...active, setup: { ...setupFor(active), settings } }) : undefined}
      picker={{ options, onSelect: openProject, onProjects: profile ? leaveProject : () => navigate('/welcome/sign-in') }}
      /> : <Navigate to={startPage} replace />} />
  </Routes>
    {editableProfile && editingProfile === editableProfile.id && <PersonalProfile key={editableProfile.id}
      profile={editableProfile} onClose={() => setEditingProfile(undefined)}
      onSave={(name, details) => store.updateProfile(editableProfile, name, details)} />}
  </>;
}

function DraftRoute({ store, onEditProfile }: { store: LocalWorkspaceStore; onEditProfile: () => void }) {
  const { draftId } = useParams();
  const navigate = useNavigate();
  const draft = store.data.drafts.find(item => item.id === draftId && item.ownerId === store.profile?.id);
  if (!draft) return <Navigate to="/projects" replace />;
  if (draft.active) return <Navigate to={store.data.session.mode === 'project' && store.data.session.projectId === draft.id
    ? '/' : '/projects'} replace />;
  const members = new Set([draft.ownerId, ...setupFor(draft).memberIds]);
  return <ProjectSetup key={draft.id} draft={draft} error={store.error} profiles={store.data.profiles
    .filter(item => members.has(item.id)).sort((a, b) => Number(b.id === draft.ownerId) - Number(a.id === draft.ownerId))}
    onSave={store.updateDraft} onEditProfile={onEditProfile} onExit={() => navigate('/projects')}
    onStart={() => { store.openProject(draft.id, true); }} />;
}
