import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { WorkspaceData } from '../../data/model';
import { loadProjectPlan, type ProjectPlan } from '../../data/projectPlan';
import { projectMaterials } from '../../data/projectService';
import { teamMembers, type CouncilProposal } from '../../data/teamModel';
import type { TeamStore } from '../../data/useTeam';
import type { TaskProgressStore } from '../../data/useTaskProgress';
import { Members } from './TeamProfiles';
import { Council } from './Council';
import './team.css';

const tabs = [{ id: 'members', label: 'Участники' }, { id: 'council', label: 'Совет команды' }] as const;
type Tab = (typeof tabs)[number]['id'];

export function TeamPage({ data, team, tasks, proposals }: {
  data: WorkspaceData; team: TeamStore; tasks: TaskProgressStore; proposals: CouncilProposal[];
}) {
  const [query, setQuery] = useSearchParams();
  const [plan, setPlan] = useState<ProjectPlan>();
  const [planError, setPlanError] = useState(false);
  const active: Tab = query.get('tab') === 'council' ? 'council' : 'members';
  const members = data.onboarding?.members ?? teamMembers(data.user, data.memberSkills);
  const documents = plan ? projectMaterials(data, plan, proposals, tasks.get) : [];

  useEffect(() => {
    let active = true;
    void loadProjectPlan(data.onboarding).then(plan => { if (active) setPlan(plan); }, () => { if (active) setPlanError(true); });
    return () => { active = false; };
  }, [data.onboarding]);

  function setParameter(key: string, value: string) {
    const next = new URLSearchParams(query);
    if (value) next.set(key, value);
    else next.delete(key);
    setQuery(next, { preventScrollReset: true });
  }
  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'members' : event.key === 'End' ? 'council' : active === 'members' ? 'council' : 'members';
    setParameter('tab', next);
    document.getElementById('team-tab-' + next)?.focus();
  }

  return <section className="team-view" aria-labelledby="team-title">
    <h1 id="team-title">Команда</h1>
    <div className="team-tabbar">
      <div className="task-filters team-tabs" role="tablist" aria-label="Разделы команды">
        {tabs.map(tab => <button type="button" key={tab.id} role="tab" id={'team-tab-' + tab.id} tabIndex={active === tab.id ? 0 : -1}
          aria-controls={'team-panel-' + tab.id} aria-selected={active === tab.id} onKeyDown={navigateTabs}
          onClick={() => setParameter('tab', tab.id)}>{tab.label}</button>)}
      </div>
      {active === 'council' && <button type="button" className="task-button task-primary team-create"
        onClick={() => setParameter('item', 'new')}>+ Новое предложение</button>}
    </div>
    {tabs.map(tab => <div key={tab.id} className="team-panel" role="tabpanel" id={'team-panel-' + tab.id}
      aria-labelledby={'team-tab-' + tab.id} hidden={active !== tab.id}>
      {active === tab.id && (active === 'members'
        ? <Members selected={query.get('member') ?? data.user.id} onSelect={id => setParameter('member', id)}
          data={data} team={team} store={tasks} members={members} />
        : <Council selected={query.get('item')} onSelect={id => setParameter('item', id)} data={data}
          team={team} proposals={proposals} documents={documents} planError={planError} />)}
    </div>)}
  </section>;
}
