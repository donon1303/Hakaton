import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { sections } from '../app/sections';
import type { Task } from '../data/model';
import { TaskDialog } from '../pages/tasks/TaskDialogs';
import { Icon } from './Icon';

export function QuickSwitch({ tasks }: { tasks: Task[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const filter = query.trim().toLocaleLowerCase('ru');
  const rows = [
    ...sections.map(s => ({ to: s.path, label: s.label, icon: s.icon, detail: 'Раздел' })),
    ...tasks.map(task => ({ to: '/tasks/' + encodeURIComponent(task.id), label: task.title,
      icon: 'square-check' as const, detail: task.id }))
  ].filter(row => (row.detail + ' ' + row.label).toLocaleLowerCase('ru').includes(filter));
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  function show() { setQuery(''); setActive(0); setOpen(true); }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || e.isComposing || (!e.metaKey && !e.ctrlKey)
        || e.code !== 'KeyK' || document.querySelector('dialog[open]')) return;
      e.preventDefault(); show();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  useLayoutEffect(() => {
    if (!open || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const dialog = input.current?.closest('dialog');
    if (!dialog) return;
    function resize() {
      // Some mobile keyboards resize only the visible viewport, not 100dvh.
      if (!dialog) return;
      if (viewport.scale === 1 && viewport.height < innerHeight - 48) {
        dialog.style.setProperty('--quick-visible-height', viewport.height + 'px');
        dialog.style.setProperty('--quick-visible-top', viewport.offsetTop + 'px');
      } else {
        dialog.style.removeProperty('--quick-visible-height');
        dialog.style.removeProperty('--quick-visible-top');
      }
    }
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
    };
  }, [open]);
  useEffect(() => {
    if (!open || !results.current) return;
    const scroller = results.current;
    const option = scroller.querySelector('[aria-selected="true"]');
    if (!option) { scroller.scrollTop = 0; return; }
    const list = scroller.getBoundingClientRect();
    const item = option.getBoundingClientRect();
    const scale = list.height / scroller.offsetHeight || 1;
    if (item.top < list.top) scroller.scrollTop -= (list.top - item.top) / scale;
    if (item.bottom > list.bottom) scroller.scrollTop += (item.bottom - list.bottom) / scale;
  }, [active, filter, open]);
  function go(path: string) { setOpen(false); navigate(path); }
  return <>
    <button type="button" className="quick-trigger" onClick={show} title="Быстрый переход"
      aria-label="Быстрый переход" aria-keyshortcuts="Meta+K Control+K">
      <Icon name="search" />
    </button>
    {open && <TaskDialog title="Быстрый переход" className="quick-dialog" initialFocus={input} onClose={() => setOpen(false)}>
      <label className="task-field"><span className="sr-only">Раздел или задача</span>
        <input role="combobox" aria-expanded="true" aria-controls="quick-options"
          aria-activedescendant={rows[active] ? 'quick-row-' + active : undefined} autoComplete="off"
          aria-autocomplete="list" ref={input} value={query} placeholder="Номер задачи или название раздела"
          onChange={e => { setQuery(e.target.value); setActive(0); }} onKeyDown={e => {
            if (!rows.length) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault(); setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length);
            }
            if (e.key === 'Enter' && rows[active]) { e.preventDefault(); go(rows[active].to); }
          }} /></label>
      <div className="quick-results" ref={results}>
        <div id="quick-options" role="listbox" aria-label="Результаты">
          {rows.map((row, i) => <button key={row.to} id={'quick-row-' + i} role="option" tabIndex={-1} aria-selected={i === active}
            onMouseMove={() => setActive(i)} onClick={() => go(row.to)}><Icon name={row.icon} />
            <span>{row.label}</span><small>{row.detail}</small></button>)}
        </div>
        <p className="quick-empty" role="status">{rows.length ? '' : 'Ничего не найдено. Попробуй номер задачи.'}</p>
      </div>
    </TaskDialog>}
  </>;
}
