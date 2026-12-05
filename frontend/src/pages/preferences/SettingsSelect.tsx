import { useId, useRef, useState } from 'react';
import { AnchoredPopover } from '../../components/AnchoredPopover';
import { Icon } from '../../components/Icon';

export function SettingsSelect<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const id = useId();
  function show() {
    setOpen(true);
    requestAnimationFrame(() => choices.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  }
  return <div className="preferences-select">
    <button type="button" ref={button} aria-labelledby={label + ' ' + id} aria-haspopup="listbox" aria-expanded={open}
      aria-controls={open ? id + '-options' : undefined} onClick={() => open ? setOpen(false) : show()}
      onKeyDown={event => {
        if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); show(); }
      }}>
      <span id={id}>{options.find(option => option.value === value)?.label}</span><Icon name="down" />
    </button>
    {open && button.current && <AnchoredPopover anchor={button.current} role="listbox" label="Варианты настройки"
      className="preferences-options" id={id + '-options'} matchAnchorWidth onDismiss={() => setOpen(false)}>
      <div ref={choices} onKeyDown={event => {
        if (event.key === 'Tab') { setOpen(false); button.current?.focus(); return; }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
      }}>
        {options.map(option => <button type="button" role="option" tabIndex={-1} key={option.value}
          aria-selected={option.value === value} onClick={() => {
            setOpen(false);
            button.current?.focus();
            onChange(option.value);
          }}>{option.label}</button>)}
      </div>
    </AnchoredPopover>}
  </div>;
}
