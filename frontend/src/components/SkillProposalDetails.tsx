import { useState } from 'react';
import { Link } from 'react-router-dom';
import { skillLevels } from '../data/onboarding';
import type { SkillEvidenceSource, SkillProposal, SkillProposalDecision } from '../data/skillProposals';
import { Icon } from './Icon';
import { SkillBars } from './SkillBars';
import './skillProposal.css';

export interface SkillDevelopmentActions {
  offers: SkillProposal[];
  decide: (id: string, decision: SkillProposalDecision) => string;
  sourceFor: (source: SkillEvidenceSource) => { to?: string } | undefined;
}

export function SkillProposalDetails({ offer, actions, showHeading, blocked, onFollowSource }: {
  offer: SkillProposal;
  actions: SkillDevelopmentActions;
  showHeading?: boolean;
  blocked?: boolean;
  onFollowSource?: () => void;
}) {
  const [error, setError] = useState('');
  const outcome = offer.status === 'accepted' ? 'Уровень обновлён в личном профиле.'
    : offer.status === 'declined' ? 'Сохранён прежний уровень.'
      : 'Предложение устарело. Уровень навыка изменился или навык удалён.';

  return <div className="skill-proposal-detail">
    {showHeading && <h2>Предложение ИИ-тимлида</h2>}
    <div className="skill-proposal-identity">
      <h3>{offer.skillName}</h3>
      {offer.demo && <span className="skill-proposal-demo">Демонстрационный пример</span>}
    </div>
    <div className="skill-comparison" aria-label="Сравнение уровней">
      <div><SkillBars level={offer.from} /><small>{offer.status === 'pending' ? 'Текущий' : 'Исходный'}</small><strong>{skillLevels[offer.from - 1]}</strong></div>
      <Icon name="arrow" />
      <div><SkillBars level={offer.to} /><small>Предлагаемый</small><strong>{skillLevels[offer.to - 1]}</strong></div>
    </div>
    <p>{offer.explanation}</p>
    <div className="skill-proposal-evidence">
      <h4>Основания</h4>
      <ul>{offer.evidence.map((item, index) => {
        const source = item.source && actions.sourceFor(item.source);
        return <li key={index}>{item.text}{item.source && <small>
          {source?.to && onFollowSource ? <Link className="task-source" to={source.to} onClick={onFollowSource}>{item.source.label}</Link>
            : source ? item.source.label : 'Источник недоступен'}
        </small>}</li>;
      })}</ul>
    </div>
    {offer.status === 'pending' ? <>
      {blocked && <p className="skill-proposal-hint">Сохрани правки навыков в профиле перед обновлением уровня.</p>}
      <div className="skill-proposal-buttons">
        <button type="button" className="task-button task-secondary" onClick={() => setError(actions.decide(offer.id, 'declined'))}>Оставить прежний</button>
        <button type="button" className="task-button task-primary" disabled={blocked}
          onClick={() => setError(actions.decide(offer.id, 'accepted'))}>Обновить уровень</button>
      </div>
    </> : <p role="status" className="skill-proposal-outcome" tabIndex={-1} ref={element => element?.focus()}>{outcome}</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
