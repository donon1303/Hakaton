import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { NotificationEvent, NotificationStore } from '../data/notifications';
import { SkillProposalDetails, type SkillDevelopmentActions } from './SkillProposalDetails';
import { Icon } from './Icon';
import './notifications.css';

const dateFormat = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' });
const timeFormat = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });

function EventTime({ value }: { value?: string }) {
  if (!value) return <span className="notification-time">Время не указано</span>;
  const dateOnly = value.length === 10;
  const date = new Date(dateOnly ? value + 'T12:00:00' : value);
  if (Number.isNaN(date.getTime())) return <span className="notification-time">Время не указано</span>;
  return <time className="notification-time" dateTime={value}>
    {dateFormat.format(date)}{!dateOnly && ' · ' + timeFormat.format(date)}
  </time>;
}

export function Notifications({ unread, markRead, error, development }: NotificationStore & { development: SkillDevelopmentActions }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const viewHeading = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<NotificationEvent>();
  const [retiring, setRetiring] = useState<{ event: NotificationEvent; index: number }>();
  const count = unread.length;
  const skillProposal = development.offers.find(offer => offer.id === selected?.skillProposalId);

  useEffect(() => {
    if (!open) return;
    function dismiss(restoreFocus: boolean) {
      if (selected) markRead([selected.id]);
      setOpen(false);
      if (restoreFocus) bell.current?.focus();
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) dismiss(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      dismiss(true);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, selected, markRead]);

  function focusView() {
    requestAnimationFrame(() => viewHeading.current?.focus());
  }
  function leaveDetail(close: boolean) {
    if (selected) markRead([selected.id]);
    if (close) {
      setOpen(false);
      bell.current?.focus();
    } else {
      setSelected(undefined);
      focusView();
    }
  }

  const rows = unread.slice();
  if (retiring && count) rows.splice(retiring.index, 0, retiring.event);
  return <div className="notification-control" ref={root}>
    <button ref={bell} type="button" className="tool bell" data-unread={count > 0}
      aria-label={count ? 'Уведомления, непрочитанных: ' + count : 'Уведомления'}
      title="Уведомления" aria-controls={id} aria-expanded={open}
      onClick={() => { if (open) leaveDetail(true); else { setSelected(undefined); setOpen(true); focusView(); } }}>
      <Icon name="bell" />
    </button>
    <section id={id} className="notification-panel" data-open={open} inert={!open} aria-label="Панель уведомлений">
      {selected ? <div className="notification-view" key="detail">
        <div className="notification-top">
          <button type="button" ref={el => { viewHeading.current = el; }} className="notification-back"
            onClick={() => leaveDetail(false)}><Icon name="arrow" />Уведомления</button>
          <button type="button" className="notification-icon-button" aria-label="Закрыть подробности"
            title="Закрыть подробности" onClick={() => leaveDetail(false)}>×</button>
        </div>
        <div className="notification-scroll notification-detail">
          {skillProposal ? <SkillProposalDetails key={skillProposal.id} offer={skillProposal} actions={development}
            showHeading onFollowSource={() => leaveDetail(true)} /> : <>
          <div className="notification-detail-title">
            <span className="notification-symbol"><Icon name={selected.icon} /></span>
            <div><h2>{selected.title}</h2><EventTime value={selected.time} /></div>
          </div>
          <p className="notification-body">{selected.body}</p>
          {selected.source && <div className="notification-source">
            <span>Источник</span><p><Icon name="document" />{selected.source}</p>
          </div>}
          {selected.target && <Link className="task-button task-primary notification-target" to={selected.target.to}
            onClick={() => leaveDetail(true)}>{selected.target.label}<Icon name="external" /></Link>}
          </>}
        </div>
      </div> : <div className="notification-view" key={count ? 'list' : 'empty'}>
        <div className="notification-top">
          <h2 tabIndex={-1} ref={el => { viewHeading.current = el; }}>Уведомления</h2>
          {count > 0 && <>
            <span className="notification-count" aria-label={'Непрочитанных: ' + count}>{count}</span>
            <button type="button" className="notification-icon-button notification-read-all" aria-label="Отметить все прочитанными"
              title="Отметить все прочитанными" onClick={() => { setRetiring(undefined); markRead(unread.map(event => event.id)); focusView(); }}>
              <Icon name="check-check" />
            </button>
          </>}
        </div>
        {count ? <ul className="notification-scroll notification-list" aria-label="Непрочитанные уведомления">
          {rows.map((event, index) => {
            const leaving = event.id === retiring?.event.id;
            return <li key={event.id} className={leaving ? 'notification-retiring' : undefined}
              inert={leaving} onAnimationEnd={() => { if (leaving) setRetiring(undefined); }}>
              <button className="notification-row" type="button" onClick={() => { setSelected(event); focusView(); }}>
                <span className="notification-symbol"><Icon name={event.icon} /></span>
                <span><strong>{event.title}</strong><span>{event.summary}</span><EventTime value={event.time} /></span>
              </button>
              <button type="button" className="notification-icon-button" aria-label={'Отметить прочитанным: ' + event.title}
                title="Отметить прочитанным" onClick={() => {
                  setRetiring(count > 1 ? { event, index } : undefined);
                  markRead([event.id]);
                  focusView();
                }}><Icon name="check" /></button>
            </li>;
          })}
        </ul> : <div className="notification-empty">
          <Icon name="bell-off" /><strong>Новых уведомлений нет</strong><p>Ты в курсе всех изменений.</p>
        </div>}
        {error && <p className="notification-error" role="alert">{error}</p>}
      </div>}
    </section>
  </div>;
}
