import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import type { WorkspaceData } from '../../data/model';
import type { ProjectMaterial } from '../../data/projectPlan';
import type { CouncilPosition, CouncilProposal } from '../../data/teamModel';
import type { TeamStore } from '../../data/useTeam';

const decisionsText = { pending: 'На обсуждении', accepted: 'Подтверждено в демо', rejected: 'Отклонено' };
const positionText = { support: 'Поддерживает', amend: 'Предлагает изменения', oppose: 'Отклоняет' };
const materialRoute = (id: string) => '/project?tab=memory&material=' + encodeURIComponent(id);

interface CouncilItem {
  id: string;
  title: string;
  author?: string;
  description?: string;
  status: string;
}
export function Council({ selected, onSelect, data, team, proposals, documents, planError }: {
  selected: string | null; onSelect: (id: string) => void; data: WorkspaceData; team: TeamStore;
  proposals: CouncilProposal[]; documents: ProjectMaterial[]; planError: boolean;
}) {
  const decision = data.decision;
  const confirmed: CouncilItem | undefined = decision && {
    id: decision.id, title: decision.title ?? decision.label, author: decision.author, status: decision.summary
  };
  const items = (status: CouncilProposal['status']): CouncilItem[] => proposals.filter(item => item.status === status)
    .map(item => ({ id: item.id, title: item.title, author: item.author, description: status === 'pending' ? item.reason : undefined,
      status: decisionsText[status] }));
  const rejected = items('rejected');
  const proposal = proposals.find(item => item.id === selected);
  const councilDecision = selected === decision?.id;
  const creating = selected === 'new';
  const open = creating || !!proposal || councilDecision;

  return <>
    {team.error && <p role="alert" className="team-error">{team.error}</p>}
    <div className={'team-columns team-council' + (open ? ' team-council-open' : '')}>
      <div className="team-list team-scroll" role="region" aria-label="Предложения и решения" tabIndex={0}>
        <CouncilGroup title="На обсуждении" items={items('pending')} selected={selected} onSelect={onSelect} />
        <CouncilGroup title="Принятые решения" items={[...(confirmed ? [confirmed] : []), ...items('accepted')]} selected={selected} onSelect={onSelect} confirmed />
        {rejected.length > 0 && <CouncilGroup title="Отклонённые предложения" items={rejected} selected={selected} onSelect={onSelect} />}
        {selected && !open && <p role="status" className="team-muted">Предложение недоступно в этом профиле.</p>}
      </div>
      {open && <div className="team-profile team-scroll" role="region" aria-label={creating ? 'Создание предложения' : 'Подробности совета'} tabIndex={0} key={selected}>
        {creating ? <ProposalForm data={data} documents={documents} planError={planError} onCancel={() => onSelect('')}
          onCreate={draft => { const id = team.createProposal(draft); if (id) onSelect(id); }} />
          : <>
            <button type="button" className="task-back team-council-back" onClick={() => onSelect('')}><Icon name="arrow" />Все предложения и решения</button>
            {proposal && <ProposalDetail proposal={proposal} documents={documents} data={data} team={team} />}
            {councilDecision && confirmed && decision && <>
              <h2>{confirmed.title}</h2>
              <p className="team-muted team-council-meta">{confirmed.author && confirmed.author + ' · '}<span className="task-status--done">{confirmed.status}</span></p>
              <div className="team-profile-block team-ruled"><h3>Содержание решения</h3><p>{decision.description}</p></div>
              <div className="team-references">
                <Link className="task-source" to={materialRoute(decision.id)}>Открыть в коллективной памяти <Icon name="external" /></Link>
                {documents.some(item => item.id === 'document-' + decision.source.id) && <Link className="task-source"
                  to={materialRoute('document-' + decision.source.id)}>{decision.source.title} <Icon name="external" /></Link>}
              </div>
            </>}
          </>}
      </div>}
    </div>
  </>;
}

function CouncilGroup({ title, items, selected, onSelect, confirmed = false }: {
  title: string; items: CouncilItem[]; selected: string | null; onSelect: (id: string) => void; confirmed?: boolean;
}) {
  return <section className="team-council-group">
    <h2>{title}</h2>
    {items.length ? <ul className="team-plain-list team-council-items">{items.map(item => <li key={item.id}>
      <button type="button" className="team-council-row" aria-current={item.id === selected ? true : undefined}
        onClick={() => onSelect(item.id)}>
        <Icon name={confirmed ? 'square-check' : 'document'} />
        <span>
          <strong>{item.title}</strong>
          <small>{item.author && item.author + ' · '}{item.status}</small>
          {item.description && <span className="team-council-excerpt">{item.description}</span>}
        </span>
        <Icon name="arrow" />
      </button>
    </li>)}</ul> : <p className="team-muted">{confirmed ? 'Пока нет принятых решений.' : 'Пока нет предложений на обсуждении.'}</p>}
  </section>;
}

function ProposalDetail({ proposal, documents, data, team }: {
  proposal: CouncilProposal; documents: ProjectMaterial[]; data: WorkspaceData; team: TeamStore;
}) {
  const position = team.positions[proposal.id];
  const [editing, setEditing] = useState(false);
  const [argument, setArgument] = useState(position?.kind === 'amend' ? position.reason ?? '' : '');
  const selectedTasks = data.tasks.filter(task => proposal.taskIds.includes(task.id));
  const selectedDocuments = documents.filter(doc => proposal.materialIds.includes(doc.id));
  const pending = proposal.status === 'pending';
  function choose(kind: CouncilPosition['kind']) {
    if (team.setPosition(proposal.id, { kind, ...(kind === 'amend' ? { reason: argument.trim() } : {}) })) setEditing(false);
  }

  return <>
    <h2>{proposal.title}</h2>
    <p className="team-muted team-council-meta">{proposal.author} · <span className={
      proposal.status === 'rejected' ? 'task-status--blocked' : 'task-status--available'
    }>{decisionsText[proposal.status]}</span></p>
    <div className="team-profile-block team-ruled"><h3>Предлагаемое изменение</h3>
      <p>{proposal.proposed}</p>
      {proposal.current && <p className="team-muted">Текущее значение · {proposal.current}</p>}
    </div>
    <div className="team-profile-block"><h3>Обоснование</h3><p>{proposal.reason}</p></div>
    {(selectedTasks.length > 0 || selectedDocuments.length > 0) && <div className="team-profile-block team-references">
      <h3>Связанные задачи и материалы</h3>
      {selectedTasks.map(task => <Link key={task.id} className="task-source" to={'/tasks/' + encodeURIComponent(task.id)}>{task.id} · {task.title} <Icon name="external" /></Link>)}
      {selectedDocuments.map(doc => <Link key={doc.id} className="task-source" to={materialRoute(doc.id)}>{doc.title} <Icon name="external" /></Link>)}
    </div>}
    <div className="team-profile-block team-ruled"><h3>Позиции участников</h3>
      {position ? <p role="status"><strong>{data.user.name} · Ты</strong> — {positionText[position.kind]}{position.reason && <span className="team-argument">{position.reason}</span>}</p>
        : <p className="team-muted">Позиций пока нет.</p>}
      {pending && <>
        <div className="team-actions">
          <button type="button" className="task-button task-primary" aria-pressed={position?.kind === 'support'} onClick={() => choose('support')}>Поддержать</button>
          <button type="button" className="task-button task-secondary" aria-pressed={position?.kind === 'amend'}
            aria-expanded={editing} onClick={() => { setArgument(position?.reason ?? ''); setEditing(!editing); }}>Предложить изменения</button>
          <button type="button" className="task-button task-secondary" aria-pressed={position?.kind === 'oppose'} onClick={() => choose('oppose')}>Отклонить</button>
        </div>
        {editing && <form className="team-argument-form" onSubmit={event => { event.preventDefault(); if (argument.trim()) choose('amend'); }}>
          <label className="task-field">Аргумент или альтернативный вариант
            <textarea rows={3} required maxLength={2000} value={argument} onChange={event => setArgument(event.target.value)} />
          </label>
          <button type="submit" className="task-button task-primary" disabled={!argument.trim()}>Сохранить позицию</button>
        </form>}
        <p className="team-muted team-note">Позиция сохраняется локально. Предложение остаётся на обсуждении.</p>
      </>}
    </div>
    <div className="team-references">
      <Link className="task-source" to={materialRoute(proposal.id)}>Открыть в коллективной памяти <Icon name="external" /></Link>
      {proposal.dialogueId && pending && <Link className="task-source"
        to={'/assistant?dialog=' + encodeURIComponent(proposal.dialogueId)}>Открыть согласование в ИИ-тимлиде <Icon name="external" /></Link>}
    </div>
  </>;
}

function ProposalForm({ data, documents, planError, onCreate, onCancel }: {
  data: WorkspaceData; documents: ProjectMaterial[]; planError: boolean;
  onCreate: (draft: Parameters<TeamStore['createProposal']>[0]) => void; onCancel: () => void;
}) {
  const messages = { title: 'Введи название предложения.', proposed: 'Опиши предлагаемое изменение.', reason: 'Укажи обоснование.' };
  type Field = keyof typeof messages;
  const [invalid, setInvalid] = useState<Field[]>([]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const missing = (Object.keys(messages) as Field[]).filter(key => !String(form.get(key) ?? '').trim());
    setInvalid(missing);
    if (missing.length) {
      (event.currentTarget.elements.namedItem(missing[0]) as HTMLElement)?.focus();
      return;
    }
    onCreate({ title: String(form.get('title')), proposed: String(form.get('proposed')), reason: String(form.get('reason')),
      taskIds: form.getAll('task').map(String), materialIds: form.getAll('material').map(String) });
  }

  return <>
    <h2>Новое предложение</h2>
    <p className="team-muted team-council-meta">Автор · {data.user.name}</p>
    <form className="team-proposal-form" noValidate onSubmit={submit} onInput={event => {
      const field = event.target as HTMLInputElement;
      if (field.value.trim()) setInvalid(current => current.filter(k => k !== field.name));
    }}>
      <label className="task-field">Название предложения<input name="title" required maxLength={160} aria-invalid={invalid.includes('title')} aria-describedby={invalid.includes('title') ? 'council-title-error' : undefined} />
        {invalid.includes('title') && <span id="council-title-error" role="alert">{messages.title}</span>}</label>
      <label className="task-field">Предлагаемое изменение<textarea name="proposed" rows={3} required maxLength={3000} aria-invalid={invalid.includes('proposed')} aria-describedby={invalid.includes('proposed') ? 'council-proposed-error' : undefined} />
        {invalid.includes('proposed') && <span id="council-proposed-error" role="alert">{messages.proposed}</span>}</label>
      <label className="task-field">Обоснование<textarea name="reason" rows={3} required maxLength={3000} aria-invalid={invalid.includes('reason')} aria-describedby={invalid.includes('reason') ? 'council-reason-error' : undefined} />
        {invalid.includes('reason') && <span id="council-reason-error" role="alert">{messages.reason}</span>}</label>
      <details className="team-link-options">
        <summary>Связанные задачи и материалы</summary>
        {data.tasks.length > 0 && <fieldset><legend>Задачи</legend>{data.tasks.map(task =>
          <label key={task.id}><input type="checkbox" name="task" value={task.id} />{task.id} · {task.title}</label>)}</fieldset>}
        {documents.length > 0 && <fieldset><legend>Материалы</legend>{documents.map(doc =>
          <label key={doc.id}><input type="checkbox" name="material" value={doc.id} />{doc.title}</label>)}</fieldset>}
        {planError && <p role="status">Материалы проекта недоступны.</p>}
      </details>
      <div className="team-actions">
        <button type="submit" className="task-button task-primary">Создать предложение</button>
        <button type="button" className="task-button task-secondary" onClick={onCancel}>Отмена</button>
      </div>
    </form>
  </>;
}
