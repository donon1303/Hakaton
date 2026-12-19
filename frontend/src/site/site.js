/* The unenhanced page shows all navigation links. */
(() => {
  const toggle = document.querySelector('.menu');
  const nav = document.getElementById('navLinks');
  if (!toggle || !nav || !window.matchMedia) return;
  const mobile = matchMedia('(max-width: 690px)');
  const setOpen = open => {
    toggle.setAttribute('aria-expanded', String(open));
    nav.hidden = mobile.matches && !open;
  };
  const sync = () => {
    const navHadFocus = nav.contains(document.activeElement);
    toggle.hidden = !mobile.matches;
    setOpen(false);
    if (mobile.matches && navHadFocus) toggle.focus();
  };
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') === 'false'));
  nav.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || !mobile.matches) return;
    setOpen(false);
    document.getElementById(link.hash.slice(1))?.focus({preventScroll:true});
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mobile.matches && !nav.hidden) {
      setOpen(false);
      toggle.focus();
    }
  });
  if (mobile.addEventListener) mobile.addEventListener('change', sync);
  else mobile.addListener(sync);
  sync();
})();

/* One entrance accent per scene; content and SVG paths are already visible. */
(() => {
  if (!('IntersectionObserver' in window) || !window.matchMedia) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const seen = new WeakSet();
  let visible = new Set();
  const play = () => {
    if (reduce.matches || document.hidden) return;
    for (const scene of visible) {
      if (seen.has(scene)) continue;
      seen.add(scene);
      scene.classList.add('motion-play');
      scene.addEventListener('animationend', () => scene.classList.remove('motion-play'), {once:true});
    }
  };
  const observer = new IntersectionObserver(items => {
    for (const {target, isIntersecting} of items) {
      if (isIntersecting) visible.add(target);
      else {
        visible.delete(target);
        target.classList.remove('motion-play');
      }
    }
    play();
  }, {threshold:0.28});
  document.querySelectorAll('[data-motion-scene]').forEach(scene => observer.observe(scene));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) visible.forEach(scene => scene.classList.remove('motion-play'));
    else play();
  });
})();
