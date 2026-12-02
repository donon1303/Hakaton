import type { Decision, Sprint } from '../../data/model';
import { Icon } from '../../components/Icon';
import { Button } from '../../components/Button';

const stateLabels = { done: 'выполнено', current: 'в процессе', pending: 'ожидает выполнения' };
function ConfirmedDecision({ decision, onSource }: { decision: Decision; onSource: () => void }) {
  return <div className="record">
    <h3><span className="verified"><Icon name="check" /></span>Подтверждённое решение</h3>
    <p>{decision.description}</p>
    <p className="source">Источник: <Button onClick={onSource}>{decision.source.title} <Icon name="external" /></Button></p>
  </div>;
}
export function SprintContext({ sprint, decision, onSource }: { sprint: Sprint; decision: Decision; onSource: () => void }) {
  return <aside className="context" aria-labelledby="context-title">
    <h2 id="context-title">Контекст спринта</h2><p className="sprint-name">{sprint.title}</p>
    <ol className="milestones">{sprint.milestones.map(step =>
      <li key={step.title} aria-current={step.state === 'current' ? 'step' : undefined}>
        <span className={'state ' + step.state}>{step.state === 'done' && <Icon name="check" />}</span>
        {step.title}<span className="sr-only"> — {stateLabels[step.state]}</span>
      </li>
    )}</ol>
    <ConfirmedDecision decision={decision} onSource={onSource} />
  </aside>;
}
