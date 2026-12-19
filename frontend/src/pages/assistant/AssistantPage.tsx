import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import type { ChatContext, ChatDialogue, ChatIntent } from '../../data/chatModel';
import { quickActions } from '../../data/chatService';
import type { WorkspaceData } from '../../data/model';
import type { ChatStore } from '../../data/useChat';
import { TaskDialog } from '../tasks/TaskDialogs';
import { ChatComposer } from './ChatComposer';
import { ChatTurn } from './ChatMessages';
import './assistant.css';

const historyDate = new Intl.DateTimeFormat('ru', { dateStyle: 'long' });

export function AssistantPage({ data, chat }: { data: WorkspaceData; chat: ChatStore }) {
  const [query, setQuery] = useSearchParams();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [newChatVersion, setNewChatVersion] = useState(0);
  const id = query.get('dialog');
  const taskId = data.tasks.find(task => task.id === query.get('task'))?.id;
  const dialogue = chat.dialogues.find(item => item.id === id);
  function select(dialogueId: string, replace = false) {
    setQuery({ dialog: dialogueId }, { replace });
  }
  function newChat() {
    setNewChatVersion(version => version + 1);
    setQuery({});
  }

  return <section className="assistant-view" aria-labelledby="assistant-title">
    <header className="chat-header">
      <h1 id="assistant-title">{dialogue?.title ?? 'ИИ-тимлид'}</h1>
      <div className="chat-header-actions">
        {!historyOpen && <NewChatButton onClick={newChat} />}
        <button type="button" className="chat-icon-button" title="История диалогов" aria-label="История диалогов"
          aria-expanded={historyOpen} aria-controls="chat-history-sidebar" onClick={() => setHistoryOpen(open => !open)}>
          <Icon name="panel-right" />
        </button>
      </div>
    </header>
    {chat.error && <p className="chat-notice" role="alert">{chat.error}</p>}
    {id && !dialogue && <p className="chat-notice" role="status">Диалог отсутствует в локальной истории этого профиля.</p>}
    <div className="chat-layout" data-history-open={historyOpen}>
      <Conversation key={id ?? taskId ?? newChatVersion} data={data} chat={chat} dialogue={dialogue}
        initialTask={taskId} select={select} />
      <aside id="chat-history-sidebar" className="chat-sidebar" aria-label="История диалогов" inert={!historyOpen}>
        <div className="chat-sidebar-inner">
          {historyOpen && <NewChatButton withLabel onClick={newChat} />}
          <div className="chat-history-scroll">
            <DialogueHistory dialogues={chat.dialogues} selectedId={dialogue?.id} select={select} />
          </div>
        </div>
      </aside>
    </div>
  </section>;
}

function NewChatButton({ withLabel = false, onClick }: { withLabel?: boolean; onClick: () => void }) {
  return <button type="button" className={withLabel ? 'chat-new-in-sidebar' : 'chat-icon-button'} title="Новый чат"
    aria-label="Новый чат" onClick={onClick}><Icon name="square-pen" />{withLabel && 'Новый чат'}</button>;
}

function DialogueHistory({ dialogues, selectedId, select }: {
  dialogues: ChatDialogue[]; selectedId?: string; select: (id: string) => void;
}) {
  const groups = new Map<string, ChatDialogue[]>();
  for (const dialogue of [...dialogues].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const date = historyDate.format(new Date(dialogue.updatedAt));
    const group = groups.get(date);
    if (group) group.push(dialogue);
    else groups.set(date, [dialogue]);
  }
  if (!groups.size) return <p className="chat-history-empty">У тебя пока нет сохранённых диалогов.</p>;
  return [...groups].map(([date, items]) => <section key={date} className="chat-history-group">
    <h2>{date}</h2>
    <ul className="chat-history">
      {items.map(item => <li key={item.id}>
        <button type="button" title={item.title} aria-current={item.id === selectedId ? 'true' : undefined} onClick={() => select(item.id)}>
          {item.title}
        </button>
      </li>)}
    </ul>
  </section>);
}

function Conversation({ data, chat, dialogue, initialTask, select }: {
  data: WorkspaceData; chat: ChatStore; dialogue?: ChatDialogue;
  initialTask?: string; select: (id: string, replace?: boolean) => void;
}) {
  const [draft, setDraft] = useState('');
  const [context, setContext] = useState<ChatContext>(dialogue?.context ?? { taskId: initialTask });
  const [chooser, setChooser] = useState<(typeof quickActions)[number]>();
  const transcript = useRef<HTMLDivElement>(null);
  const latest = dialogue?.messages.at(-1);
  const busy = dialogue?.messages.some(message => message.reply.state === 'pending') ?? false;

  useLayoutEffect(() => {
    const pane = transcript.current;
    const turn = pane?.querySelector('.chat-turn:last-child');
    if (pane && turn) pane.scrollTop += turn.getBoundingClientRect().top - pane.getBoundingClientRect().top;
  }, [latest?.id, latest?.reply.state]);

  function send(text: string, usedContext = context, intent?: ChatIntent) {
    const id = chat.send(dialogue?.id, text, usedContext, intent);
    if (!id) return;
    setDraft('');
    if (!dialogue) select(id, true);
  }
  function start(action: (typeof quickActions)[number]) {
    if (action.intent === 'requirements' || action.intent === 'agent') setChooser(action);
    else send(action.label, context, action.intent);
  }

  const contextTask = data.tasks.find(task => task.id === context.taskId);
  return <div className={'chat-main' + (dialogue ? ' chat-active' : ' chat-new')}>
    {contextTask && <p className="chat-task-context">
      <span>Контекст</span>
      <Link to={'/tasks/' + encodeURIComponent(contextTask.id)}>{contextTask.id} · {contextTask.title}</Link>
    </p>}
    {dialogue ? <div ref={transcript} className="chat-transcript" role="log" aria-label="Переписка" tabIndex={0}>
      {dialogue.messages.map(message => <ChatTurn key={message.id} message={message} busy={busy} readMemoryReply={chat.readMemoryReply}
        onShare={() => chat.shareProposal(dialogue.id, message.id)}
        onRetry={() => chat.retry(dialogue.id, message.id)}
        onResolve={status => chat.resolveProposal(dialogue.id, message.id, status)} />)}
    </div> : <h2 className="chat-intro">Над чем поработаем?</h2>}

    <ChatComposer data={data} context={context} onContext={setContext} draft={draft} onDraft={setDraft} busy={busy} onSend={() => send(draft)} />
    {!dialogue && <ul className="chat-quick" aria-label="Быстрые действия">
      {quickActions.map(action => <li key={action.intent}>
        <button type="button" onClick={() => start(action)}>{action.label}</button>
      </li>)}
    </ul>}
    <p className="chat-mode-note">Деморежим · ответы из данных проекта</p>

    {chooser && <TaskDialog title="Выбери задачу" onClose={() => setChooser(undefined)}>
      <p className="task-dialog-summary">{chooser.label}</p>
      {data.tasks.length ? <ul className="chat-task-choices">{data.tasks.map(task => (
        <li key={task.id}><button type="button" onClick={() => {
          const usedContext = { ...context, taskId: task.id };
          setContext(usedContext); setChooser(undefined);
          send(chooser.label + ' · ' + task.id, usedContext, chooser.intent);
        }}>{task.id} · {task.title}</button></li>
      ))}</ul> : <p>В этом проекте пока нет личных задач.</p>}
    </TaskDialog>}
  </div>;
}
