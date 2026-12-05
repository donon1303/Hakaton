import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function AnchoredPopover({ anchor, onDismiss, className, id, label, role = 'dialog', matchAnchorWidth = false, children }: {
  anchor: HTMLElement;
  onDismiss: () => void;
  className?: string;
  id?: string;
  label: string;
  role?: 'dialog' | 'listbox';
  matchAnchorWidth?: boolean;
  children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  useLayoutEffect(() => { dismiss.current = onDismiss; }, [onDismiss]);

  useLayoutEffect(() => {
    const el = popup.current!;
    el.showPopover();
    const place = () => {
      const box = anchor.getBoundingClientRect();
      const zoom = Number(getComputedStyle(document.documentElement).zoom) || 1;
      const pad = 10;
      if (matchAnchorWidth) el.style.width = Math.min(box.width, innerWidth - 2 * pad) / zoom + 'px';
      const size = el.getBoundingClientRect();
      const below = box.bottom + 6;
      const above = box.top - size.height - 6;
      const down = below + size.height + pad <= innerHeight || (above < pad && innerHeight - below >= box.top);
      el.style.left = Math.max(pad, Math.min(box.left, innerWidth - size.width - pad)) / zoom + 'px';
      el.style.top = Math.max(pad, Math.min(down ? below : above, innerHeight - size.height - pad)) / zoom + 'px';
    };
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !el.contains(event.target) && !anchor.contains(event.target)) dismiss.current();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      anchor.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
      if (anchor instanceof HTMLButtonElement) anchor.focus({ preventScroll: true });
      dismiss.current();
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
      el.hidePopover();
    };
  }, [anchor, matchAnchorWidth]);

  return <div id={id} className={'profile-skill-popover ' + (className ?? '')} ref={popup}
    popover="manual" role={role} aria-label={label}>{children}</div>;
}
