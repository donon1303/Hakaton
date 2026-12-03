import { Outlet, useMatch } from 'react-router-dom';
import { Header } from '../components/Header';
import { OrbitalNavigation } from '../components/OrbitalNavigation';
import type { WorkspaceData } from '../data/model';

export function AppLayout({ data }: { data: WorkspaceData }) {
  const isHome = Boolean(useMatch({ path: '/', end: true }));
  const isTasks = Boolean(useMatch('/tasks/*'));
  const sectionClass = isHome ? ' home-screen compact-screen' : isTasks ? ' tasks-screen compact-screen' : '';
  return <div className={'screen' + sectionClass}>
    <Header user={data.user} project={data.project} sprint={data.sprint} compact={isHome || isTasks} />
    <OrbitalNavigation />
    <img className="foreground" src="./assets/foreground.svg" alt="" />
    <main className="workspace"><Outlet /></main>
  </div>;
}
