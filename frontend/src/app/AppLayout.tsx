import { Outlet, useMatch } from 'react-router-dom';
import { Header } from '../components/Header';
import { OrbitalNavigation } from '../components/OrbitalNavigation';
import type { WorkspaceData } from '../data/model';

export function AppLayout({ data }: { data: WorkspaceData }) {
  const isHome = Boolean(useMatch({ path: '/', end: true }));
  return <div className={isHome ? 'screen home-screen' : 'screen'}>
    <Header user={data.user} project={data.project} sprint={data.sprint} compact={isHome} />
    <OrbitalNavigation />
    <img className="foreground" src="./assets/foreground.svg" alt="" />
    <main className="workspace"><Outlet /></main>
  </div>;
}
