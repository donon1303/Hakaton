import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import type { ChatContext } from '../../data/chatModel';
import type { WorkspaceData } from '../../data/model';
import { documentsFor } from '../../data/taskService';

export function ChatComposer({ data, context, onContext, draft, onDraft, onSend, busy }: {
  data: WorkspaceData; context: ChatContext; onContext: (context: ChatContext) => void;
  draft: string; onDraft: (value: string) => void; onSend: () => void; busy: boolean;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  useLayoutEffect(() => {
    const textarea = field.current!;
    textarea.style.height = 'auto';
    textarea.style.height = textarea.scrollHeight + 'px';
  }, [draft]);

  const task = data.tasks.find(item => item.id === context.taskId);
  const documentTask = data.tasks.find(item => item.id === context.document?.taskId);
  const document = documentTask && documentsFor(documentTask).find(item => item.id === context.document?.documentId);
  const documents = data.tasks.flatMap(item => documentsFor(item).map(document => ({ task: item, document })));
  const submit = () => { if (draft.trim() && !busy) onSend(); };
  function pick(value: ChatContext) {
    onContext(value);
    setMenuOpen(false);
    field.current?.focus();
  }

  return <form className="chat-composer" aria-label="Сообщение ИИ-тимлиду" onSubmit={event => { event.preventDefault(); submit(); }}>
    <div className="chat-composer-body">
      <div className="chat-attachment-menu" onKeyDown={event => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false);
          trigger.current?.focus();
        }
      }} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
      }}>
        <button ref={trigger} type="button" className="chat-attachment-toggle" aria-label="Добавить контекст"
          title="Добавить контекст" aria-expanded={menuOpen} aria-controls="chat-context-picker"
          onClick={() => setMenuOpen(open => !open)}>+</button>
        {menuOpen && <div id="chat-context-picker" className="chat-picker">
          <strong>Мои задачи</strong>
          {data.tasks.map(item => <button key={item.id} type="button" onClick={() => pick({ ...context, taskId: item.id })}>
            {item.id} · {item.title}
          </button>)}
          {documents.length > 0 && <><strong>Документы</strong>
            {documents.map(({ task: owner, document: doc }) => <button key={owner.id + ':' + doc.id} type="button"
              onClick={() => pick({ ...context, document: { taskId: owner.id, documentId: doc.id } })}>{doc.title}</button>)}
          </>}
        </div>}
      </div>
      <textarea ref={field} rows={1} aria-label="Сообщение" placeholder="Спроси ИИ-тимлида…" value={draft}
        onChange={event => onDraft(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            submit();
          }
        }} />
      <button type="submit" className="chat-send" aria-label="Отправить сообщение" disabled={!draft.trim() || busy}>
        <Icon name="arrow" />
      </button>
    </div>
    <div className="chat-context" aria-label="Контекст сообщения">
      <span>Контекст проекта</span>
      {task && <ContextChip label={'Убрать задачу ' + task.id} onRemove={() => onContext({ ...context, taskId: undefined })}>
        {task.id} · {task.title}
      </ContextChip>}
      {document && <ContextChip label={'Убрать документ ' + document.title} onRemove={() => onContext({ ...context, document: undefined })}>
        {document.title}
      </ContextChip>}
    </div>
  </form>;
}

function ContextChip({ children, label, onRemove }: { children: ReactNode; label: string; onRemove: () => void }) {
  return <span className="chat-chip">{children}<button type="button" aria-label={label} onClick={onRemove}>×</button></span>;
}
