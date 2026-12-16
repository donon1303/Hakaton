import { useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { api, problem, type Reply, type Source } from '../../data/projectApi';
import { SourceDialog } from './Resources';

type Exchange = { question: string; answer: Reply };

export function useProjectChat(project: string, busy: boolean) {
  const [messages, setMessages] = useState<Exchange[]>([]);
  const [pending, setPending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const textarea = useRef<HTMLTextAreaElement>(null);

  async function ask() {
    const question = draft.trim();
    if (busy || pending || !question) return;
    setPending(true); setError('');
    try {
      const answer = await api.ask(project, question, messages.at(-1)?.answer.conversationId);
      setMessages(items => [...items, { question, answer }]);
      setDraft('');
    } catch (err) { setError(problem(err)); }
    finally { setPending(false); requestAnimationFrame(() => textarea.current?.focus()); }
  }
  return { messages, pending, draft, error, textarea, ask, setDraft, busy };
}

export function ServerChat({ chat }: { chat: ReturnType<typeof useProjectChat> }) {
  const { messages, pending, draft, error, textarea, ask, setDraft, busy } = chat;
  const [source, setSource] = useState<Source>();
  return <>
    <h1>ИИ-тимлид</h1>
    <p className="server-lead">ИИ опирается на контекст проекта. Его советы не меняют решения команды.</p>
    <div className="server-log" role="log">
      {messages.map(({ question, answer: { message } }, i) => <article key={i}>
        <p>{question}</p><h2><Icon name="sparks" />Предложение ИИ</h2>
        <div className="server-copy">{message.text}</div>
        {!!message.evidence.confirmedDecisions.length && <p>Подтверждено: {message.evidence.confirmedDecisions.map(d => d.title).join(', ')}</p>}
        {!!message.evidence.unconfirmedDecisions.length && <p>Ждёт решения: {message.evidence.unconfirmedDecisions.map(d => d.title).join(', ')}</p>}
        {message.sources.map(item => <button className="task-source" key={item.id} onClick={() => setSource(item)}>
          <Icon name="document" />{item.title}</button>)}
      </article>)}
      {pending && <p role="status">Ждём ответ модели…</p>}
    </div>
    {!messages.length && <div className="server-actions">
      {['Что изменилось в проекте?', 'С чего мне начать?', 'Что тормозит спринт?'].map(question =>
        <button className="task-button task-secondary" onClick={() => { setDraft(question); textarea.current?.focus(); }}
          key={question} disabled={pending}>{question}</button>)}
    </div>}
    <form className="server-form" onSubmit={e => { e.preventDefault(); void ask(); }}>
      <label className="task-field">Вопрос по проекту
        <textarea ref={textarea} rows={3} maxLength={4000} value={draft} readOnly={pending}
          onChange={e => setDraft(e.target.value)} onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void ask(); }
          }} /></label>
      {error && <p role="alert">{error}</p>}
      <div className="server-actions">
        <button className="task-button task-primary" disabled={busy || pending || !draft.trim()}>Отправить <Icon name="arrow" /></button>
        <small>Сервер передаст вопрос и контекст проекта модели. Нужен ключ на сервере.</small>
      </div>
    </form>
    {source && <SourceDialog source={source} close={() => setSource(undefined)} />}
  </>;
}
