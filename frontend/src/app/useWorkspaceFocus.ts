import { useEffect, useRef } from 'react';

export function useWorkspaceFocus(path: string, search: string, ready = true) {
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ready) return;
    const query = new URLSearchParams(search);
    const frame = window.requestAnimationFrame(() => {
      const root = main.current;
      if (!root || document.querySelector('dialog[open]') || query.has('focus')) return;
      const heading = root.querySelector<HTMLElement>('h1');
      if (!heading) return;
      heading.tabIndex = -1;
      document.title = heading.textContent?.trim() + ' · AI TeamLead';
      window.scrollTo(0, 0);
      root.scrollTop = 0;
      heading.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
    // Search-only changes open a dialog or filter the existing screen; do not steal its focus.
  }, [path, ready]);
  return main;
}
