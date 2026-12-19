import type { SkillDevelopmentActions } from '../components/SkillProposalDetails';
import type { NotificationStore } from '../data/notifications';
import { Outlet, useLocation, useMatch } from 'react-router-dom';
import { useWorkspaceFocus } from './useWorkspaceFocus';
import { Header, type ProjectPicker } from '../components/Header';
import { OrbitalNavigation } from '../components/OrbitalNavigation';
import type { WorkspaceData } from '../data/model';
import type { ProfileActions } from '../pages/onboarding/PersonalProfile';

export function AppLayout({ data, onReset, picker, profileActions, notifications, development }: {
  data: WorkspaceData; onReset?: () => void; picker?: ProjectPicker; profileActions: ProfileActions; notifications: NotificationStore; development: SkillDevelopmentActions;
}) {
  const { pathname, search } = useLocation();
  const workspace = useWorkspaceFocus(pathname, search);
  const isHome = Boolean(useMatch({ path: '/', end: true }));
  const isTasks = Boolean(useMatch('/tasks/*'));
  const isAssistant = Boolean(useMatch('/assistant'));
  const isProject = Boolean(useMatch('/project'));
  const isTeam = Boolean(useMatch('/team'));
  const sectionClass = isHome ? ' home-screen compact-screen'
    : isTasks ? ' tasks-screen compact-screen' : isAssistant ? ' assistant-screen compact-screen'
      : isProject ? ' project-screen compact-screen' : isTeam ? ' team-screen compact-screen' : '';
  return <div className={'screen' + sectionClass}>
    <Header tasks={data.tasks} development={development} notifications={notifications} profileActions={profileActions} picker={picker} onReset={onReset} user={data.user} project={data.project} sprint={data.sprint} compact={isHome || isTasks || isAssistant || isProject || isTeam} />
    <OrbitalNavigation />
    <img className="foreground" src="./assets/foreground.svg" alt="" />
    <main ref={workspace} className="workspace"><Outlet /></main>
  </div>;
}
