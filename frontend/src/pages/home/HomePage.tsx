import { useRef, useState } from 'react';
import type { Task, WorkspaceData } from '../../data/model';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useTemporaryValue } from '../../components/useTemporaryValue';
import { DependencyGraph, type NodeKey } from './DependencyGraph';
import { SprintContext } from './SprintContext';
import { AssistantInput } from './AssistantInput';

function ProjectBriefing({ data }: { data: WorkspaceData }) {
  return <div className="intro">
    <time dateTime={data.briefing.date}>{data.briefing.dateLabel}</time>
    <h1 id="return-title">Пока тебя не было, {data.user.name}</h1>
    <p>{data.briefing.summary}<br />Твоя задача {data.task.id} теперь доступна.</p>
  </div>;
}
function NextTask({ task, onOpen, onPrepare }: { task: Task; onOpen: () => void; onPrepare: () => void }) {
  return <div className="next-step">
    <div className="next-copy"><span>Следующий шаг:</span><h2>{task.title}</h2></div>
    <Button className="primary-action" onClick={onOpen}>Открыть задачу <Icon name="arrow" /></Button>
    <Button className="secondary-action" onClick={onPrepare}><Icon name="sparks" /><span>Подготовить<br />задание агенту</span></Button>
  </div>;
}
export function HomePage({ data }: { data: WorkspaceData }) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [pulse, showPulse] = useTemporaryValue<NodeKey>(1100);
  const [status, announce] = useTemporaryValue<string>(1300);
  return <>
    <div className="overview">
      <section className="briefing" aria-labelledby="return-title">
        <ProjectBriefing data={data} />
        <DependencyGraph change={data.change} decision={data.decision} task={data.task} pulse={pulse} onPulse={showPulse} />
        <NextTask task={data.task} onOpen={() => {
          showPulse('result');
          announce(`Задача ${data.task.id}. ${data.task.title}.`);
        }} onPrepare={() => {
          setDraft(current => current.trim() ? current : data.task.agentDraft);
          input.current?.focus();
        }} />
      </section>
      <SprintContext sprint={data.sprint} decision={data.decision} onSource={() => showPulse('decision')} />
    </div>
    <AssistantInput input={input} draft={draft} onChange={setDraft} onSend={() => {
      showPulse('mind'); announce('Демонстрация отправки. Текст остаётся в поле.');
    }} />
    <span className="sr-only" role="status">{status}</span>
  </>;
}
