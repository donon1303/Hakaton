import { useRef, useState } from 'react';
import { AnchoredPopover } from '../../components/AnchoredPopover';
import { AvatarPhoto } from '../../components/AvatarPhoto';
import { Icon } from '../../components/Icon';
import { initialAvatarCrop, prepareAvatar, type ProfileAvatar } from '../../data/avatar';
import { TaskDialog } from '../tasks/TaskDialogs';

export function ProfileAvatarEditor({ name, photo, onChange }: {
  name: string; photo?: ProfileAvatar; onChange: (photo?: ProfileAvatar) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<ProfileAvatar>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function upload(selected?: File) {
    if (!selected || busy) return;
    setError('');
    setBusy(true);
    try { setPending({ image: await prepareAvatar(selected), crop: initialAvatarCrop }); }
    catch (error) { setError(error instanceof Error ? error.message : 'Не удалось открыть фотографию.'); }
    finally { setBusy(false); }
  }
  function action(next: () => void) {
    button.current?.focus();
    setOpen(false);
    next();
  }

  return <div className="profile-avatar-control">
    <button ref={button} type="button" className="onboarding-avatar profile-avatar-edit" aria-label="Изменить аватар"
      title="Изменить аватар" aria-expanded={open} disabled={busy} onClick={() => setOpen(!open)}>
      <AvatarPhoto name={name} photo={photo} />
      <span className="profile-avatar-pencil" aria-hidden="true"><Icon name="pen" /></span>
    </button>
    <input hidden ref={file} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
      aria-label="Файл фотографии" onChange={event => {
        const selected = event.target.files?.[0];
        event.target.value = '';
        void upload(selected);
      }} />
    {open && button.current && <AnchoredPopover anchor={button.current} label="Действия с аватаром" onDismiss={() => setOpen(false)}>
      <div className="profile-skill-actions">
        <button type="button" onClick={() => action(() => file.current?.click())}>Загрузить изображение</button>
        {photo && <>
          <button type="button" onClick={() => action(() => setPending(photo))}>Изменить кадрирование</button>
          <button type="button" className="profile-sign-out" onClick={() => action(() => { onChange(); setError(''); })}>Удалить фотографию</button>
        </>}
      </div>
    </AnchoredPopover>}
    {error && <p className="onboarding-error profile-avatar-error" role="alert">{error}</p>}
    {pending && <TaskDialog className="profile-avatar-crop" title="Кадрирование аватара" onClose={() => setPending(undefined)}>
      <div className="profile-crop-preview onboarding-avatar"><AvatarPhoto name={name} photo={pending} /></div>
      {([
        ['zoom', 'Масштаб фотографии', 1, 3, .05], ['x', 'Положение по горизонтали', -100, 100, 1],
        ['y', 'Положение по вертикали', -100, 100, 1]
      ] as const).map(([key, label, min, max, step]) => <label className="task-field" key={key}>{label}
        <input type="range" min={min} max={max} step={step} value={pending.crop[key]}
          onChange={event => setPending({ ...pending, crop: { ...pending.crop, [key]: Number(event.target.value) } })} />
      </label>)}
      <div className="personal-profile-footer">
        <button type="button" className="task-button task-secondary" onClick={() => setPending(undefined)}>Отменить кадрирование</button>
        <button type="button" className="task-button task-primary" onClick={() => { onChange(pending); setPending(undefined); }}>Применить фото</button>
      </div>
    </TaskDialog>}
  </div>;
}
