import { useEffect, useId, useRef, useState } from 'react';
import { Icon, type IconName } from '../../components/Icon';
import { memoryCategories, type MemoryCategory, type MemoryDraft, type MemoryEntry, type MemorySource } from '../../data/personalMemory';
import type { PersonalMemoryStore } from '../../data/usePersonalMemory';
import { SettingsSelect } from '../preferences/SettingsSelect';
import { TaskDialog } from '../tasks/TaskDialogs';
import './personalMemory.css';

const categories = Object.keys(memoryCategories) as MemoryCategory[];
const categoryOptions = categories.map(value => ({ value, label: memoryCategories[value] }));
const categoryIcons: Record<MemoryCategory, IconName> = { preferences: 'heart', skills: 'graduation-cap', workflow: 'layers' };
const sourceLabels: Record<MemorySource['kind'], string> = {
  manual: 'Добавлено пользователем',
  demo: 'Демонстрационная запись',
  feedback: 'Обратная связь',
  dialogue: 'Диалог с ИИ',
  task: 'Выполненная задача'
};
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const plural = new Intl.PluralRules('ru-RU');
function countLabel(count: number) {
  const form = plural.select(count);
  return count + (form === 'one' ? ' запись' : form === 'few' ? ' записи' : ' записей');
}

export function PersonalMemoryDialog({ memory, guest, isSourceAvailable, onClose }: {
  memory: PersonalMemoryStore;
  guest: boolean;
  isSourceAvailable: (source: MemorySource) => boolean;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<MemoryCategory | 'all'>('all');
  const [editor, setEditor] = useState<{ draft: MemoryDraft; original: MemoryDraft; id?: string }>();
  const [confirmation, setConfirmation] = useState<'clear' | 'discard' | 'close'>();
  const [validation, setValidation] = useState('');
  const scroll = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const modeId = useId();
  const categoryId = useId();
  const listId = useId();
  const shown = filter === 'all' ? memory.entries : memory.entries.filter(entry => entry.category === filter);
  const editorOpen = !!editor;
  const dirty = editor && (editor.draft.category !== editor.original.category || editor.draft.text !== editor.original.text);

  useEffect(() => { if (scroll.current) scroll.current.scrollTop = 0; }, [filter, editorOpen]);
  useEffect(() => { if (editorOpen) input.current?.focus({ preventScroll: true }); }, [editorOpen]);

  function start(entry?: MemoryEntry) {
    const draft = { text: entry?.text ?? '', category: entry?.category ?? (filter === 'all' ? 'preferences' : filter) };
    setEditor({ draft, original: draft, id: entry?.id });
    setValidation('');
  }
  function finishEditing() {
    setEditor(undefined);
    setValidation('');
    requestAnimationFrame(() => add.current?.focus({ preventScroll: true }));
  }
  function requestCloseEditor() {
    if (dirty) setConfirmation('discard');
    else if (editor) finishEditing();
    else onClose();
  }
  function requestCloseWindow() {
    if (dirty) setConfirmation('close');
    else onClose();
  }
  function submit() {
    if (!editor) return;
    const message = memory.save(editor.draft, editor.id);
    if (message) { setValidation(message); return; }
    if (filter !== 'all') setFilter(editor.draft.category);
    finishEditing();
  }

  return <TaskDialog title="Персональная память" titleIcon="brain" className="personal-memory-dialog" onClose={requestCloseWindow} onEscape={requestCloseEditor}>
    <p className="memory-intro">Сохраняй сведения, которые помогут ИИ-тимлиду учитывать твои предпочтения в работе и обучении.</p>
    <div className="memory-mode">
      <div><strong id={modeId}>Персональная память ИИ</strong>
        <p id={modeId + '-status'}>{memory.enabled ? 'ИИ-тимлид может использовать записи в личном диалоге.' : 'Использование памяти приостановлено. Записи сохранены.'}</p>
      </div>
      <input type="checkbox" className="preferences-toggle" role="switch" aria-labelledby={modeId} aria-describedby={modeId + '-status'}
        checked={memory.enabled} disabled={!memory.available} onChange={event => memory.setEnabled(event.target.checked)} />
    </div>

    <section className="memory-records" aria-labelledby={listId}>
      <div className="memory-toolbar">
        <h3 id={listId}>Что ИИ знает о тебе</h3>
        <span aria-live="polite">{countLabel(memory.entries.length)}</span>
        {guest && <span className="memory-demo">Деморежим</span>}
        <button ref={add} type="button" className="task-button task-primary memory-add" disabled={editorOpen || !memory.available}
          onClick={() => start()}><Icon name="plus" />Добавить</button>
      </div>
      <div className="memory-filters" role="group" aria-label="Категории памяти">
        {(['all', ...categories] as const).map(category =>
          <button type="button" key={category} aria-pressed={category === filter} disabled={editorOpen}
            onClick={() => setFilter(category)}>{category === 'all' ? 'Все' : memoryCategories[category]}</button>)}
      </div>
      <div ref={scroll} className="memory-scroll">
        {editor ? <form className="memory-editor" onSubmit={event => { event.preventDefault(); submit(); }}>
          <h4>{editor.id ? 'Редактирование записи' : 'Новая запись'}</h4>
          <label className="task-field">Содержание записи
            <textarea ref={input} rows={3} value={editor.draft.text} onChange={event => {
              setEditor({ ...editor, draft: { ...editor.draft, text: event.target.value } }); setValidation('');
            }} />
          </label>
          <div className="memory-editor-category"><span id={categoryId}>Категория</span>
            <SettingsSelect label={categoryId} options={categoryOptions} value={editor.draft.category}
              onChange={category => setEditor({ ...editor, draft: { ...editor.draft, category } })} />
          </div>
          {validation && <p className="memory-error" role="alert">{validation}</p>}
          <div className="memory-editor-actions">
            <button className="task-button task-secondary" type="button" onClick={requestCloseEditor}>Отмена</button>
            <button className="task-button task-primary" type="submit">Сохранить</button>
          </div>
        </form> : !memory.available ? null : shown.length ? <ul className="memory-list" aria-label="Записи персональной памяти">
          {shown.map(entry => <li key={entry.id} className="memory-row">
            <span className="memory-row-icon"><Icon name={categoryIcons[entry.category]} /></span>
            <div className="memory-row-copy">
              <p>{entry.text}</p>
              <div className="memory-meta">
                <span>{sourceLabels[entry.source.kind]}{entry.source.kind === 'task' && ' · ' + entry.source.id}</span>
                <time dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
                {entry.editedByUser && <span title={dateFormat.format(new Date(entry.updatedAt))}>Уточнено пользователем</span>}
                {!isSourceAvailable(entry.source) && <span>Источник недоступен</span>}
              </div>
            </div>
            <span className="memory-category">{memoryCategories[entry.category]}</span>
            <div className="memory-row-actions">
              <button type="button" aria-label={'Редактировать запись: ' + entry.text} title="Редактировать запись" onClick={() => start(entry)}>
                <Icon name="pen" />
              </button>
              <button type="button" aria-label={'Удалить запись: ' + entry.text} title="Удалить запись" onClick={event => {
                if (memory.remove(entry.id) && document.activeElement === event.currentTarget) add.current?.focus();
              }}><Icon name="trash" /></button>
            </div>
          </li>)}
        </ul> : <div className="memory-empty">
          <Icon name="brain" /><h4>{filter === 'all' ? 'Пока здесь пусто' : 'В этой категории пока пусто'}</h4>
          <p>{filter === 'all' ? 'Добавь то, что ИИ-тимлиду стоит учитывать в личных диалогах.' : 'Можно добавить запись в выбранную категорию.'}</p>
        </div>}
      </div>
    </section>

    {memory.error && <p role="alert" className="memory-error">{memory.error}</p>}
    <footer className="memory-footer">
      <p><Icon name="lock" />Память хранится локально в твоём профиле и используется в личных диалогах.</p>
      <button type="button" disabled={!memory.entries.length || editorOpen || !memory.available}
        onClick={() => setConfirmation('clear')}><Icon name="trash" />Очистить память</button>
    </footer>

    {confirmation && <TaskDialog title={confirmation === 'clear' ? 'Очистить персональную память?' : 'Отменить изменения?'}
      onClose={() => setConfirmation(undefined)}>
      <p className="task-dialog-summary">{confirmation === 'clear'
        ? 'Все записи персональной памяти этого профиля будут удалены. Профиль, проекты и настройки сохранятся.'
        : 'Несохранённый текст записи будет потерян.'}</p>
      <div className="task-dialog-actions">
        <button type="button" autoFocus className="task-button task-secondary" onClick={() => setConfirmation(undefined)}>
          {confirmation === 'clear' ? 'Отмена' : 'Продолжить редактирование'}
        </button>
        {confirmation === 'clear'
          ? <button className="task-button task-primary" type="button" onClick={() => {
            if (memory.clear()) { setFilter('all'); setConfirmation(undefined); add.current?.focus(); }
          }}>Очистить все записи</button>
          : <button className="task-button task-primary" type="button" onClick={() => {
            if (confirmation === 'close') onClose();
            else { setConfirmation(undefined); finishEditing(); }
          }}>Не сохранять</button>}
      </div>
      {confirmation === 'clear' && memory.error && <p className="memory-error" role="alert">{memory.error}</p>}
    </TaskDialog>}
  </TaskDialog>;
}
