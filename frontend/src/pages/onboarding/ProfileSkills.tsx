import { useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { AnchoredPopover } from '../../components/AnchoredPopover';
import { Icon } from '../../components/Icon';
import { SkillBars } from '../../components/SkillBars';
import { skillLevels, type ProfileSkill, type SkillLevel } from '../../data/onboarding';
import { skillCatalog, skillKey } from '../../data/skillCatalog';

export function ProfileSkills({ skills, onChange, proposals }: { proposals?: ReactNode; skills: ProfileSkill[]; onChange: (skills: ProfileSkill[]) => void }) {
  const [editor, setEditor] = useState<{ anchor: HTMLButtonElement; id?: string }>();
  const [name, setName] = useState('');
  const [candidate, setCandidate] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const fieldset = useRef<HTMLFieldSetElement>(null);
  const firstLevel = useRef<HTMLButtonElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const editing = skills.find(skill => skill.id === editor?.id);
  const used = (value: string) => skills.some(skill => skill.id !== editing?.id && skillKey(skill.name) === skillKey(value));
  const options = skillCatalog.filter(skill => !used(skill) && skillKey(skill).includes(skillKey(name)));
  const canAddCustom = name.trim() && !used(name) && !options.some(skill => skillKey(skill) === skillKey(name));

  function close(restore = true) {
    if (restore && editor && document.activeElement instanceof HTMLElement &&
      (document.activeElement === editor.anchor || document.activeElement.closest('.profile-skill-popover'))) editor.anchor.focus();
    setEditor(undefined);
  }
  function toggle(event: MouseEvent<HTMLButtonElement>, skill?: ProfileSkill) {
    if (event.currentTarget === editor?.anchor) { close(); return; }
    setName(skill?.name ?? '');
    setCandidate('');
    setRenaming(false);
    setError('');
    setEditor({ anchor: event.currentTarget, id: skill?.id });
    if (!skill) requestAnimationFrame(() => input.current?.focus());
    else if (event.detail === 0) requestAnimationFrame(() => {
      const level = fieldset.current?.querySelector<HTMLInputElement>('input:checked') ??
        fieldset.current?.querySelector<HTMLInputElement>('input');
      level?.focus();
    });
  }
  function validate(value: string) {
    if (!value.trim()) { setError('Введи название навыка.'); return false; }
    if (used(value)) { setError('Такой навык уже есть.'); return false; }
    return true;
  }
  function propose(value: string) {
    if (!validate(value)) return;
    setCandidate(value.trim());
    setError('');
    requestAnimationFrame(() => firstLevel.current?.focus());
  }
  function rename() {
    if (!editing || !validate(name)) return;
    onChange(skills.map(skill => skill.id === editing.id ? { ...skill, name: name.trim() } : skill));
    finishRename();
  }
  function finishRename() {
    setRenaming(false);
    setError('');
    requestAnimationFrame(() => renameButton.current?.focus());
  }
  function add(level: ProfileSkill['level']) {
    if (!validate(candidate)) return;
    onChange([...skills, { id: crypto.randomUUID(), name: candidate, level }]);
    close();
  }

  return <section className="profile-skills" aria-labelledby={heading}>
    <div className="profile-skills-heading">
      <h3 id={heading}>Навыки</h3>{proposals}<span title="Навыки видны участникам твоих проектов">Всего: {skills.length}</span>
    </div>
    <div className="profile-skill-tags">
      {skills.map(skill => {
        const level = skill.level === null ? 'Уровень не указан' : skillLevels[skill.level - 1];
        return <button className="profile-skill-tag" type="button" key={skill.id} title={level}
          aria-label={skill.name + ' · ' + level} aria-expanded={editing?.id === skill.id} onClick={event => toggle(event, skill)}>
          <span>{skill.name}</span><SkillBars level={skill.level} />
        </button>;
      })}
      <button ref={addButton} className="profile-skill-tag profile-add-skill" type="button" aria-expanded={!!editor && !editing}
        onClick={event => toggle(event)}>+ Добавить навык</button>
    </div>
    {editor && <AnchoredPopover anchor={editor.anchor} onDismiss={() => close(false)}
      label={editing ? 'Уровень навыка ' + editing.name : 'Добавление навыка'}>
      {editing ? <>
        <fieldset ref={fieldset}>
          <legend>Уровень владения · {editing.name}</legend>
          {skillLevels.map((label, index) => {
            const level = (index + 1) as SkillLevel;
            return <label key={label}>
              <input type="radio" name="profile-skill-level" checked={editing.level === level} onChange={() =>
                onChange(skills.map(skill => skill.id === editing.id ? { ...skill, level } : skill))} />
              <SkillBars level={level} />{label}
            </label>;
          })}
          {editing.level === null && <small>Текущий уровень не указан.</small>}
        </fieldset>
        {renaming ? <>
          <label className="task-field">Название навыка
            <input ref={input} maxLength={120} value={name} onChange={event => { setName(event.target.value); setError(''); }}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); rename(); } }} />
          </label>
          <div className="profile-skill-actions">
            <button type="button" onClick={rename}>Подтвердить</button>
            <button type="button" onClick={finishRename}>Отменить переименование</button>
          </div>
        </> : <div className="profile-skill-actions">
          <button ref={renameButton} type="button" onClick={() => {
            setName(editing.name); setRenaming(true);
            requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); });
          }}><Icon name="pen" />Переименовать навык</button>
          <button className="profile-sign-out" type="button" onClick={() => {
            onChange(skills.filter(skill => skill.id !== editing.id));
            close(false); addButton.current?.focus();
          }}><Icon name="trash" />Удалить навык</button>
        </div>}
      </> : candidate ? <>
        <strong>Уровень владения · {candidate}</strong>
        <div className="profile-skill-actions" aria-label="Выбор уровня">
          {skillLevels.map((label, index) => <button key={label} ref={index === 0 ? firstLevel : undefined} type="button" onClick={() => add((index + 1) as SkillLevel)}>
            <SkillBars level={(index + 1) as SkillLevel} />{label}
          </button>)}
          <button type="button" onClick={() => add(null)}>Указать позже</button>
          <button type="button" onClick={() => { setCandidate(''); requestAnimationFrame(() => input.current?.focus()); }}>Назад к поиску</button>
        </div>
      </> : <>
        <label className="task-field">Поиск навыков
          <input ref={input} maxLength={120} value={name} onChange={event => { setName(event.target.value); setError(''); }}
            placeholder="Найди или введи свой навык"
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                propose(options.find(skill => skillKey(skill) === skillKey(name)) ?? name);
              }
            }} />
        </label>
        <div className="profile-catalog-options profile-skill-actions" aria-label="Каталог навыков">
          {options.map(skill => <button type="button" key={skill} onClick={() => propose(skill)}>{skill}</button>)}
          {!options.length && <small className="onboarding-muted">{used(name) ? 'Такой навык уже есть.' : 'Совпадений нет.'}</small>}
        </div>
        {canAddCustom && <div className="profile-skill-actions">
          <button type="button" onClick={() => propose(name)}>Добавить «{name.trim()}»</button>
        </div>}
      </>}
      {error && <p className="onboarding-error" role="alert">{error}</p>}
    </AnchoredPopover>}
  </section>;
}
