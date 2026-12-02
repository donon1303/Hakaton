import type { RefObject } from 'react';
import { Icon } from '../../components/Icon';
import { Button } from '../../components/Button';
import { useTemporaryValue } from '../../components/useTemporaryValue';

interface Props {
  input: RefObject<HTMLInputElement | null>; draft: string;
  onChange: (value: string) => void; onSend: () => void;
}
export function AssistantInput({ input, draft, onChange, onSend }: Props) {
  const [sent, showSent] = useTemporaryValue<boolean>(1300);
  return <form className="ask" aria-label="Обращение к ИИ-тимлиду" onSubmit={event => {
    event.preventDefault();
    if (!draft.trim()) { input.current?.focus(); return; }
    showSent(true);
    onSend();
  }}>
    <label htmlFor="question" aria-label="Спросить ИИ-тимлида"><Icon name="sparks" /></label>
    <input ref={input} id="question" name="question" autoComplete="off" aria-label="Спросить ИИ-тимлида"
      placeholder="Спросить ИИ-тимлида..." value={draft} onChange={e => onChange(e.target.value)} />
    <Button type="submit" aria-label="Отправить в деморежиме" title="Отправить в деморежиме"><Icon name={sent ? 'check' : 'arrow'} /></Button>
  </form>;
}
