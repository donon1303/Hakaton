import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Task, TaskProgress, WorkspaceData } from '../../data/model';
import { documentsFor, statusLabels } from '../../data/taskService';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useTemporaryValue } from '../../components/useTemporaryValue';
import { DependencyGraph, type NodeKey } from './DependencyGraph';
import { SprintContext } from './SprintContext';
import { AssistantInput } from './AssistantInput';
import { TaskDialog } from '../tasks/TaskDialogs';

function ProjectBriefing({ data, recommendation, status }: { data: WorkspaceData; recommendation?: Task; status?: TaskProgress['status'] }) {
  return <div className="intro">
    <h1 id="return-title">{data.onboarding ? data.project.name : 'Пока тебя не было, ' + data.user.name}</h1>
    <p>{data.briefing?.summary ?? data.onboarding?.details.goal}<br />{recommendation ? (status === 'in-progress' ? `Продолжи работу над задачей ${recommendation.id}.`
      : recommendation.id === data.recommendedTaskId ? `Твоя задача ${recommendation.id} теперь доступна.`
        : `Следующая доступная задача — ${recommendation.id}.`) : 'Пока нет задачи, которую можно рекомендовать.'}</p>
  </div>;
}
function NextTask({ label, onOpen, onPrepare }: { label: string; onOpen: () => void; onPrepare: () => void }) {
  return <div className="next-step">
    <Button className="primary-action" onClick={onOpen}>{label}</Button>
    <Button className="secondary-action" onClick={onPrepare}><Icon name="sparks" /><span>Подготовить<br />{' '}задание агенту</span></Button>
  </div>;
}
export function HomePage({ data, recommendation, onQuestion, progressFor }: {
  data: WorkspaceData; recommendation?: Task; progressFor: (task: Task) => TaskProgress; onQuestion: (question: string) => boolean;
}) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [sourceOpen, setSourceOpen] = useState(false);
  const [explanation, setExplanation] = useState<'change' | 'decision'>();
  const source = data.tasks.flatMap(documentsFor).find(item => item.id === data.decision?.source.id);
  const graphTask = data.tasks.find(task => task.id === data.recommendedTaskId);
  const graphStatus = graphTask && progressFor(graphTask).status;
  const historic = graphStatus === 'done' && recommendation?.id !== graphTask?.id;
  const [pulse, showPulse] = useTemporaryValue<NodeKey>(1100);
  const [status, announce] = useTemporaryValue<string>(1300);
  return <>
    <div className="overview">
      <section className="briefing" aria-labelledby="return-title">
        <ProjectBriefing data={data} recommendation={recommendation} status={recommendation && progressFor(recommendation).status} />
        {data.change && data.decision && graphTask && graphStatus && <div className="recap-map">
          {historic && <p className="recap-history">История · {graphTask.id}</p>}
          <DependencyGraph change={data.change} decision={data.decision}
          description={historic ? 'Как была разблокирована завершённая задача ' + graphTask.id : undefined}
          task={{ id: graphTask.id, statusLabel: graphStatus === 'available' ? 'Разблокирована' : statusLabels[graphStatus] }}
          pulse={pulse} onPulse={key => {
            showPulse(key);
            if (key === 'result') navigate('/tasks/' + encodeURIComponent(graphTask.id));
            if (key === 'decision') setExplanation('decision');
            if (key === 'change') setExplanation('change');
          }} /></div>}
        {recommendation ? <>
          <NextTask label={recommendation.id === graphTask?.id || !graphTask ? 'Открыть задачу' :
              progressFor(recommendation).status === 'in-progress' ? 'Продолжить ' + recommendation.id : 'Открыть ' + recommendation.id}
            onOpen={() => navigate(`/tasks/${recommendation.id}`)}
            onPrepare={() => navigate(`/tasks/${recommendation.id}?panel=agent`)} />
        </> : <p><Link className="task-back" to="/tasks">Перейти к моим задачам</Link></p>}
      </section>
      {data.sprint && data.decision && <SprintContext sprint={data.sprint} decision={data.decision} onSource={() => {
        showPulse('decision');
        if (source) setSourceOpen(true);
      }} />}
      {data.onboarding && <aside className="context local-project-plan" aria-labelledby="local-plan-title">
        <p>{data.onboarding.details.stage}</p>
        <h2 id="local-plan-title">Первоначальный план</h2>
        {data.onboarding.plan.length > 0 && <ol>{data.onboarding.plan.map((step, index) => <li key={index}>{step}</li>)}</ol>}
        <Link className="task-source" to="/project">Открыть проект <Icon name="arrow" /></Link>
      </aside>}
    </div>
    <AssistantInput input={input} draft={draft} onChange={setDraft} onSend={() => {
      if (!onQuestion(draft)) announce('Не удалось открыть диалог. Попробуй ещё раз.');
    }} />
    <span className="sr-only" role="status">{status}</span>
    {explanation && data.decision && graphTask && <TaskDialog
      title={explanation === 'decision' ? 'Решение команды' : 'Что изменилось'}
      onClose={() => setExplanation(undefined)}>
      <p className="task-dialog-summary">{data.decision.author ? 'Подтвердил: ' + data.decision.author : 'Команда подтвердила решение'}</p>
      {explanation === 'decision' && <h3>{data.decision.title || data.decision.summary}</h3>}
      <p className="task-dialog-summary">{data.decision.description}</p>
      <p className="task-dialog-summary">{graphTask.id} · {graphTask.title}. Статус: {statusLabels[progressFor(graphTask).status]}.</p>
      <div className="task-dialog-actions">
        <Link className="task-button task-primary" to={'/tasks/' + encodeURIComponent(graphTask.id)}>К задаче</Link>
        {source && <button className="task-button task-secondary" onClick={() => { setExplanation(undefined); setSourceOpen(true); }}>{source.title}</button>}
      </div>
    </TaskDialog>}
    {sourceOpen && source && <TaskDialog title={source.title} onClose={() => setSourceOpen(false)}>
      <p className="task-dialog-summary">{source.body}</p>
    </TaskDialog>}
  </>;
}
