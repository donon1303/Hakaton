import { useId, useRef, useState } from 'react';
import type { User } from '../data/model';

export function UserMenu({ user, avatarClass = 'avatar', onEdit, onSwitch, onReset, onLeave, leaveLabel }: {
  user: User;
  avatarClass?: string;
  onEdit: () => void;
  onSwitch: () => void;
  onReset?: () => void;
  onLeave?: () => void;
  leaveLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const avatar = useRef<HTMLButtonElement>(null);

  function choose(action: () => void) {
    avatar.current?.focus();
    setOpen(false);
    action();
  }

  return <div className="profile-control" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setOpen(false);
      avatar.current?.focus();
    }
  }}>
    <button type="button" ref={avatar} className={avatarClass} aria-label={user.profileLabel} title={user.name}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>{Array.from(user.name)[0]}</button>
    {open && <div id={id} className="profile-actions" aria-label="Действия профиля">
      <button type="button" onClick={() => choose(onEdit)}>Личный профиль</button>
      <button type="button" onClick={() => choose(onSwitch)}>Сменить профиль</button>
      {onReset && <button type="button" onClick={() => choose(onReset)}>Сбросить демоданные</button>}
      {onLeave && <button type="button" onClick={() => choose(onLeave)}>{leaveLabel}</button>}
    </div>}
  </div>;
}
