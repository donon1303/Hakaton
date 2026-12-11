import { useEffect, useId, useRef, useState } from 'react';
import type { User } from '../data/model';
import { Icon } from './Icon';
import { AvatarPhoto } from './AvatarPhoto';

export function UserMenu({ user, avatarClass = 'avatar', onEdit, onContribution, onSettings, onMemory, onSwitch, onProjects, onSignOut, onReset }: {
  user: User;
  avatarClass?: string;
  onEdit: () => void;
  onContribution: () => void;
  onSettings: () => void;
  onMemory: () => void;
  onSwitch: () => void;
  onProjects: () => void;
  onSignOut: () => void;
  onReset?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const avatar = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  function choose(action: () => void) {
    avatar.current?.focus();
    setOpen(false);
    action();
  }

  return <div ref={root} className="profile-control" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setOpen(false);
      avatar.current?.focus();
    }
  }}>
    <button type="button" ref={avatar} className={avatarClass} aria-label={user.profileLabel} title={user.name}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}><AvatarPhoto name={user.name} photo={user.avatar} /></button>
    {open && <div id={id} className="profile-actions" aria-label="Действия профиля">
      <div className="profile-actions-identity">
        <span aria-hidden="true"><AvatarPhoto name={user.name} photo={user.avatar} /></span><strong>{user.name}</strong>
      </div>
      <button type="button" onClick={() => choose(onEdit)}><Icon name="user-round" />Мой профиль</button>
      <button type="button" onClick={() => choose(onContribution)}><Icon name="layers" />Мой вклад</button>
      <button type="button" onClick={() => choose(onMemory)}><Icon name="brain" />Персональная память ИИ</button>
      <button type="button" onClick={() => choose(onSettings)}><Icon name="settings" />Настройки</button>
      <div className="profile-actions-secondary">
        <button type="button" onClick={() => choose(onProjects)}><Icon name="folder" />Мои проекты</button>
        <button type="button" onClick={() => choose(onSwitch)}><Icon name="people" />Сменить профиль</button>
        {onReset && <button type="button" onClick={() => choose(onReset)}><Icon name="check-check" />Сбросить демоданные</button>}
        <button type="button" className="profile-sign-out" onClick={() => choose(onSignOut)}><Icon name="log-out" />Выйти</button>
      </div>
    </div>}
  </div>;
}
