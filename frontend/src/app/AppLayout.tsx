import { Outlet } from 'react-router-dom';
import { Header } from '../components/Header';
import { OrbitalNavigation } from '../components/OrbitalNavigation';
import type { WorkspaceData } from '../data/model';

export function AppLayout({ data }: { data: WorkspaceData }) {
  return <div className="screen">
    <Header user={data.user} project={data.project} sprint={data.sprint} />
    <OrbitalNavigation />
    <img className="foreground" src="./assets/foreground.svg" alt="" />
    <main className="workspace"><Outlet /></main>
  </div>;
}
