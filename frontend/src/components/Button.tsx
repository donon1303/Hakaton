import type { ComponentProps } from 'react';
import { useTemporaryValue } from './useTemporaryValue';

export function Button({ className = '', onClick, type = 'button', ...props }: ComponentProps<'button'>) {
  const [pressed, flash] = useTemporaryValue<boolean>(480);
  return <button {...props} type={type} className={className + (pressed ? ' flash' : '')}
    onClick={event => { flash(true); onClick?.(event); }} />;
}
