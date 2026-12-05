import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { AnchoredPopover } from '../../components/AnchoredPopover';
import { Icon } from '../../components/Icon';
import { projectRoles } from '../../data/onboarding';

export function ProfileSpecialization({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [active, setActive] = useState(-1);
  const options = projectRoles.filter(role => role.toLocaleLowerCase('ru').includes(filter.toLocaleLowerCase('ru')));

  function choose(option: string) {
    onChange(option);
    setOpen(false);
    input.current?.focus();
  }
  function keydown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { setOpen(true); setFilter(''); }
      const length = open ? options.length : projectRoles.length;
      if (length) {
        const current = open ? active : -1;
        const next = event.key === 'ArrowDown' ? (current + 1) % length : current < 1 ? length - 1 : current - 1;
        setActive(next);
        requestAnimationFrame(() => document.getElementById(id + '-item-' + next)?.scrollIntoView({ block: 'nearest' }));
      }
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (active >= 0 && options[active]) choose(options[active]);
      else setOpen(false);
    } else if (event.key === 'Tab') setOpen(false);
  }

  return <div className="task-field profile-specialization" ref={anchor}>
    <label htmlFor={id}>Предпочтительная специализация</label>
    <div className="profile-specialization-input">
      <input id={id} ref={input} role="combobox" aria-autocomplete="list" aria-haspopup="listbox"
        aria-expanded={open} aria-controls={open ? id + '-options' : undefined}
        aria-activedescendant={open && active >= 0 ? id + '-item-' + active : undefined}
        maxLength={70} placeholder="Выбери или укажи свою" value={value}
        onChange={event => {
          onChange(event.target.value);
          setFilter(event.target.value);
          setActive(-1);
          setOpen(true);
        }} onKeyDown={keydown} />
      <button type="button" aria-label={open ? 'Закрыть список специализаций' : 'Показать специализации'} onClick={() => {
        setOpen(!open); setFilter(''); setActive(-1); input.current?.focus();
      }}><Icon name="down" /></button>
    </div>
    {open && anchor.current && <AnchoredPopover anchor={anchor.current} onDismiss={() => setOpen(false)}
      className="profile-specialization-list" matchAnchorWidth role="listbox" id={id + '-options'} label="Специализации">
      {options.map((option, index) => <div key={option} id={id + '-item-' + index} role="option"
        aria-selected={option === value} data-active={index === active} onPointerDown={event => event.preventDefault()}
        onClick={() => choose(option)}>{option}</div>)}
      {!options.length && <p className="onboarding-muted">Можно сохранить своё название.</p>}
    </AnchoredPopover>}
  </div>;
}
