import { Link } from 'react-router-dom';
import type { ChatAnswer, ChatBlock, ChatMessage, ChatProposal, ChatReference } from '../../data/chatModel';
import { Icon } from '../../components/Icon';

function routeFor(item: ChatReference) {
  if (item.type === 'project-material') return '/project?tab=memory&material=' + encodeURIComponent(item.materialId);
  const task = '/tasks/' + encodeURIComponent(item.taskId);
  switch (item.type) {
    case 'task': return task;
    case 'criteria': return task + '?focus=criteria';
    case 'agent': return task + '?panel=agent';
    case 'decision': return task + '?panel=decision';
    case 'document': return task + '?panel=document&doc=' + encodeURIComponent(item.documentId);
  }
}

function AnswerBlock({ block }: { block: ChatBlock }) {
  switch (block.kind) {
    case 'heading': return <h3>{block.text}</h3>;
    case 'strong': return <p><strong>{block.text}</strong></p>;
    case 'code': return <pre><code>{block.text}</code></pre>;
    case 'list': return <ul>{block.items.map((item, index) => <li key={index}>{item}</li>)}</ul>;
    default: return <p>{block.text}</p>;
  }
}

function Proposal({ proposal, onResolve, onShare }: {
  proposal: ChatProposal; onResolve: (status: 'accepted' | 'rejected') => void; onShare: () => void;
}) {
  const status = { pending: 'Ожидает решения', accepted: 'Подтверждено в демо', rejected: 'Отклонено' };
  return <section className="chat-proposal" aria-label="Предложение ИИ">
    <p className="chat-caption"><Icon name="sparks" />Демонстрационное предложение</p>
    <h3>{proposal.title}</h3><p>{proposal.reason}</p>
    <dl><div><dt>Текущее значение</dt><dd>{proposal.current}</dd></div>
      <div><dt>Предлагаемое значение</dt><dd>{proposal.proposed}</dd></div></dl>
    <p role="status">{status[proposal.status]}</p>
    {proposal.status === 'pending' && <div className="chat-actions">
      <button className="task-button task-primary" type="button" onClick={() => onResolve('accepted')}>Подтвердить</button>
      <button className="task-button task-secondary" type="button" onClick={() => onResolve('rejected')}>Отклонить</button>
    </div>}
    {!proposal.shared && <div className="chat-actions"><button className="task-button task-secondary" type="button" onClick={onShare}>Вынести на совет</button></div>}
    {proposal.shared && <p><Link className="task-source" to="/team?tab=council">Открыть совет команды</Link></p>}
  </section>;
}

function Answer({ answer, onResolve, onShare, readMemoryReply }: {
  answer: ChatAnswer; onResolve: (status: 'accepted' | 'rejected') => void; onShare: () => void;
  readMemoryReply: (ids: string[]) => string[];
}) {
  const personal = answer.privateMemoryIds && readMemoryReply(answer.privateMemoryIds);
  return <>
    {answer.blocks.map((block, index) => <AnswerBlock key={index} block={block} />)}
    {personal && (personal.length ? <ul aria-label="Записи из персональной памяти">
      {personal.map(item => <li key={item}>{item}</li>)}
    </ul> : <p>Эти записи сейчас недоступны.</p>)}
    {answer.sources?.length ? <div className="chat-sources" aria-label="Источники">
      <span>Источники</span>
      {answer.sources.map(item => <Link key={routeFor(item)} to={routeFor(item)}>
        {item.label}<Icon name="external" />
      </Link>)}
    </div> : null}
    {answer.actions?.length ? <div className="chat-actions">
      {answer.actions.map(item => <Link key={routeFor(item)} className="task-button task-secondary" to={routeFor(item)}>{item.label}</Link>)}
    </div> : null}
    {answer.proposal && <Proposal proposal={answer.proposal} onResolve={onResolve} onShare={onShare} />}
  </>;
}

export function ChatTurn({ message, onRetry, onResolve, onShare, readMemoryReply, busy }: {
  message: ChatMessage; onRetry: () => void; onResolve: (status: 'accepted' | 'rejected') => void; onShare: () => void; busy: boolean;
  readMemoryReply: (ids: string[]) => string[];
}) {
  return <article className="chat-turn">
    <p className="chat-user"><span className="sr-only">Ты: </span>{message.text}</p>
    <div className="chat-reply">
      <div className="chat-answer">
        <span className="sr-only">Ответ ИИ-тимлида</span>
        {message.reply.state === 'pending' && <p role="status">Готовлю ответ…</p>}
        {message.reply.state === 'error' && <>
          <p role="alert">Ответ не удалось получить.</p>
          <button className="task-button task-secondary" type="button" disabled={busy} onClick={onRetry}>Повторить запрос</button>
        </>}
        {message.reply.state === 'ready' && <Answer answer={message.reply.answer} onResolve={onResolve} onShare={onShare} readMemoryReply={readMemoryReply} />}
      </div>
    </div>
  </article>;
}
