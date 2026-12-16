import { lazy, Suspense, useLayoutEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { App } from './App';
import { rememberWorkspace } from '../data/activeWorkspace';
import { localProjectWorkspace } from '../data/localProject';
import type { WorkspaceData } from '../data/model';
import { setupFor, profileSkillNames } from '../data/onboarding';
import { teamMembers } from '../data/teamModel';
import { useLocalWorkspace, type LocalWorkspaceStore } from '../data/useLocalWorkspace';
import { LocalProfileForm, Projects, Welcome } from '../pages/onboarding/OnboardingScreens';
import { ProjectSetup } from '../pages/onboarding/ProjectSetup';
import { PersonalProfile } from '../pages/onboarding/PersonalProfile';
import { ContributionDialog } from '../pages/contribution/ContributionDialog';
import { AppSettings } from '../pages/preferences/AppSettings';
import { DemoResetDialog } from '../components/DemoResetDialog';
import { PersonalMemoryDialog } from '../pages/memory/PersonalMemoryDialog';
import { usePersonalMemory } from '../data/usePersonalMemory';
import type { MemorySource } from '../data/personalMemory';
import { chatStorageKey, resetDemoState } from '../data/workspaceStorage';
import { defaultDemoProfile, proposalsForProfile } from '../data/skillProposals';
import type { SkillDevelopmentActions } from '../components/SkillProposalDetails';
import { applyAppearance, motionQuery } from '../data/appPreferences';
import '../pages/onboarding/onboarding.css';

const ServerWorkspace = lazy(() => import('../pages/server/ServerWorkspace'));

export function EntryRouter({ demo }: { demo: WorkspaceData }) {
  const store = useLocalWorkspace(demo.user);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useLayoutEffect(() => rememberWorkspace(pathname), [pathname]);
  const [editingProfile, setEditingProfile] = useState<string>();
  const [memoryOwner, setMemoryOwner] = useState<string>();
  const [contributionOwner, setContributionOwner] = useState<string>();
  const [settingsOwner, setSettingsOwner] = useState<string>();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const { session } = store.data;
  const { preferences } = store;
  useLayoutEffect(() => {
    const motion = matchMedia(motionQuery);
    const apply = () => applyAppearance(preferences, motion.matches);
    apply();
    motion.addEventListener('change', apply);
    return () => motion.removeEventListener('change', apply);
  }, [preferences.scale, preferences.motion]);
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
    if (!profile) navigate('/welcome/sign-in');
    else if (session.mode === 'projects' || store.openProfile(profile.id)) navigate('/projects');
  }
  function openProject(id: string) {
    if (id === demo.project.id) enterDemo(!!profile);
    else if (store.openProject(id)) navigate('/');
  }
  function createProject() {
    const draft = store.createDraft();
    if (draft) navigate('/create/' + encodeURIComponent(draft.id));
  }

  const guest = store.data.demoProfile ?? defaultDemoProfile(demo.user);
  const demoScope = {
    ...demo, user: profile ?? guest,
    memberSkills: profile || store.data.demoProfile ? profileSkillNames(profile ?? store.data.demoProfile) : undefined,
    tasks: profile ? demo.tasks.map(task => ({ ...task, assigneeId: profile.id })) : demo.tasks
  };
  const editableProfile = allowedProfile ? profile : showingDemo ? guest : undefined;
  const memory = usePersonalMemory(editableProfile?.id, !profile);
  const profileActions = {
    onEdit: () => setEditingProfile(editableProfile?.id),
    onContribution: () => setContributionOwner(editableProfile?.id),
    onSettings: () => setSettingsOwner(editableProfile?.id),
    onMemory: () => setMemoryOwner(editableProfile?.id),
    onSwitch: () => navigate('/welcome/sign-in'),
    onProjects: leaveProject,
    onSignOut: welcome
  };
  const scope = active && profile ? localProjectWorkspace(active, profile, store.data.profiles) : showingDemo ? demoScope : undefined;
  const development: SkillDevelopmentActions = {
    offers: editableProfile ? proposalsForProfile(store.data.skillProposals ?? [], editableProfile.id, !profile).map(offer => ({
      ...offer, skillName: editableProfile.personal?.skills.find(skill => skill.id === offer.skillId)?.name ?? offer.skillName
    })) : [],
    decide: store.decideSkillProposal,
    sourceFor: source => {
      if (source.kind === 'memory') return memory.enabled && memory.entries.some(entry => entry.id === source.entryId) ? {} : undefined;
      if (scope?.project.id === source.projectId && scope.tasks.some(task => task.id === source.taskId)) {
        return { to: '/tasks/' + encodeURIComponent(source.taskId) };
      }
      return undefined;
    }
  };

  function isMemorySourceAvailable(source: MemorySource) {
    if (source.kind !== 'task' && source.kind !== 'dialogue') return true;
    if (!scope || scope.project.id !== source.projectId) return false;
    if (source.kind === 'task') return scope.tasks.some(task => task.id === source.id);
    try {
      const stored = JSON.parse(localStorage.getItem(chatStorageKey(scope.user.id, source.projectId)) ?? '[]');
      return Array.isArray(stored) && stored.some(dialogue => dialogue?.id === source.id);
    } catch { return false; }
  }

  function resetDemo() {
    if (!resetDemoState(demoScope)) return false;
    if (showingDemo) {
      navigate('/', { replace: true });
      setResetCount(count => count + 1);
    }
    return true;
  }

  const home = scope ? '/' : '/welcome';
  const options = [
    ...(!profile || profile.demoMembership ? [demo.project] : []),
    ...projects.filter(project => project.active).map(project => ({ id: project.id, name: project.details.name }))
  ];

  return <><Routes>
    <Route path="/server/*" element={<Suspense fallback={<p className="server-loading" role="status">Открываем серверный проект…</p>}>
      <ServerWorkspace leave={scope ? '/' : startPage} openDemo={() => enterDemo(false)} />
    </Suspense>} />
    <Route path="/welcome" element={<Welcome onDemo={() => enterDemo(false)} error={store.error} />} />
    <Route path="/welcome/new" element={<LocalProfileForm key="new" mode="new" store={store} onSuccess={() => navigate('/projects')} />} />
    <Route path="/welcome/sign-in" element={<LocalProfileForm key="sign-in" mode="sign-in" store={store} onSuccess={() => navigate('/projects')} />} />
    <Route path="/projects" element={allowedProfile ? <Projects key={profile.id} profile={profile} demo={demo}
      people={teamMembers(profile).length} drafts={projects}
      store={store} profileActions={profileActions} onNew={createProject} onOpenDemo={() => enterDemo(true)} onOpenProject={openProject} onWelcome={welcome} />
      : <Navigate to={home} replace />} />
    <Route path="/create/:draftId" element={allowedProfile ? <DraftRoute store={store} onEditProfile={profileActions.onEdit} />
      : <Navigate to={home} replace />} />
    <Route path="*" element={scope ? <App key={scope.project.id + ':' + scope.user.id + ':' + (showingDemo ? resetCount : 0)}
      data={scope} profileActions={profileActions} preferences={preferences} development={development}
      privateMemory={memory.enabled && memory.available && editableProfile?.id === scope.user.id ? memory.entries : undefined} onReset={showingDemo ? () => setConfirmReset(true) : undefined}
      onSettingsChange={active && active.ownerId === profile?.id
        ? settings => store.updateDraft({ ...active, setup: { ...setupFor(active), settings } }) : undefined}
      picker={{ options, onSelect: openProject, onProjects: leaveProject }}
      /> : <Navigate to={startPage} replace />} />
  </Routes>
    {scope && store.error && <p role="alert" className="onboarding-error">{store.error}</p>}
    {editableProfile && editingProfile === editableProfile.id && <PersonalProfile key={editableProfile.id}
      profile={editableProfile} development={development} onClose={() => setEditingProfile(undefined)}
      onSave={(name, details, avatar, original) => store.updateProfile(editableProfile, name, details, avatar, original)} />}
    {editableProfile && settingsOwner === editableProfile.id && <AppSettings key={editableProfile.id} preferences={preferences}
      guest={!profile} onClose={() => setSettingsOwner(undefined)} onChange={store.updatePreferences}
      onReset={profile ? profile.demoMembership ? resetDemo : undefined : resetDemo} />}
    {editableProfile && contributionOwner === editableProfile.id && <ContributionDialog key={(!profile ? 'demo:' : 'profile:') + editableProfile.id}
      ownerId={editableProfile.id} guest={!profile} onClose={() => setContributionOwner(undefined)}
      scopes={[
        ...(!profile || profile.demoMembership ? [demoScope] : []),
        ...(profile ? projects.filter(project => project.active).map(project => localProjectWorkspace(project, profile, store.data.profiles)) : [])
      ]} />}
    {editableProfile && memoryOwner === editableProfile.id && <PersonalMemoryDialog key={editableProfile.id} guest={!profile}
      memory={memory} isSourceAvailable={isMemorySourceAvailable} onClose={() => setMemoryOwner(undefined)} />}
    {confirmReset && showingDemo && <DemoResetDialog onReset={resetDemo} onClose={() => setConfirmReset(false)} />}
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
