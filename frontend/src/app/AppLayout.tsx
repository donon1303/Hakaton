import { Outlet, useMatch } from 'react-router-dom';
import { Header } from '../components/Header';
import { OrbitalNavigation } from '../components/OrbitalNavigation';
import type { WorkspaceData } from '../data/model';

export function AppLayout({ data, onReset }: { data: WorkspaceData; onReset?: () => boolean }) {
  const isHome = Boolean(useMatch({ path: '/', end: true }));
  const isTasks = Boolean(useMatch('/tasks/*'));
  const isAssistant = Boolean(useMatch('/assistant'));
  const isProject = Boolean(useMatch('/project'));
  const isTeam = Boolean(useMatch('/team'));
  const sectionClass = isHome ? ' home-screen compact-screen'
    : isTasks ? ' tasks-screen compact-screen' : isAssistant ? ' assistant-screen compact-screen'
      : isProject ? ' project-screen compact-screen' : isTeam ? ' team-screen compact-screen' : '';
  return <div className={'screen' + sectionClass}>
    <Header onReset={onReset} user={data.user} project={data.project} sprint={data.sprint} compact={isHome || isTasks || isAssistant || isProject || isTeam} />
    <OrbitalNavigation />
    <img className="foreground" src="./assets/foreground.svg" alt="" />
    <main className="workspace"><Outlet /></main>
  </div>;
}
