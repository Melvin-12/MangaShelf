// Effets de la barre du haut (indépendant de script.js)
(() => {
  const header = document.querySelector('header');
  const actions = document.querySelector('.header-actions');
  const themeBtn = document.getElementById('theme-toggle');
  if (!header || !actions) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const THEME_KEY = 'mangashelf_theme';

  /* ---------- Thème : mémorisé + transition circulaire ---------- */
  try {
    if ((typeof store !== 'undefined' ? store : localStorage).getItem(THEME_KEY) === 'dark') document.body.classList.add('dark-mode');
  } catch (e) {}

  function paintThemeBtn(animate) {
    const dark = document.body.classList.contains('dark-mode');
    themeBtn.innerHTML = `<span class="theme-icon">${dark ? '☀️' : '🌙'}</span> Thème`;
    themeBtn.title = dark ? 'Passer en thème clair' : 'Passer en thème sombre';
    if (animate && !reduce) {
      themeBtn.querySelector('.theme-icon').animate(
        [{ transform: 'rotate(-200deg) scale(0.2)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 550, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)' }
      );
    }
  }
  paintThemeBtn(false);

  // En phase de capture : on remplace le toggle simple de script.js
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#theme-toggle')) return;
    e.stopPropagation();

    const apply = () => {
      document.body.classList.toggle('dark-mode');
      try {
        (typeof store !== 'undefined' ? store : localStorage).setItem(THEME_KEY, document.body.classList.contains('dark-mode') ? 'dark' : 'light');
      } catch (err) {}
      paintThemeBtn(true);
    };

    if (!document.startViewTransition || reduce) { apply(); return; }

    const r = themeBtn.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    document.startViewTransition(apply).ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
  }, true);

  /* ---------- Défilement : barre compacte, masquée, progression ---------- */
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  header.appendChild(bar);

  let lastY = scrollY, ticking = false;
  function onScroll() {
    const y = scrollY;
    const max = document.documentElement.scrollHeight - innerHeight;
    header.classList.toggle('scrolled', y > 10);
    header.style.setProperty('--p', max > 0 ? Math.min(1, y / max) : 0);
    if (y > lastY + 4 && y > 160) header.classList.add('header-hidden');
    else if (y < lastY - 4) header.classList.remove('header-hidden');
    lastY = y;
    ticking = false;
  }
  addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  /* ---------- Boutons : aimant, lueur qui suit la souris, ondulation ---------- */
  actions.querySelectorAll('.btn-secondary, .btn-primary').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      el.style.setProperty('--mx', x + 'px');
      el.style.setProperty('--my', y + 'px');
      if (!reduce) {
        el.style.setProperty('--tx', ((x - r.width / 2) / r.width) * 12 + 'px');
        el.style.setProperty('--ty', ((y - r.height / 2) / r.height) * 8 + 'px');
      }
    });

    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--tx', '0px');
      el.style.setProperty('--ty', '0px');
    });

    el.addEventListener('pointerdown', (e) => {
      if (reduce) return;
      const r = el.getBoundingClientRect();
      const size = Math.max(r.width, r.height) * 2;
      const ripple = document.createElement('span');
      ripple.className = 'ripple';
      ripple.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
      el.appendChild(ripple);
      ripple.addEventListener('animationend', () => ripple.remove());
    });
  });
})();

/* ---------- Bouton « + » flottant (affiché seulement sur téléphone via le CSS) ---------- */
(() => {
  const addBtn = document.getElementById('open-modal-btn');
  if (!addBtn) return;
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'fab';
  fab.setAttribute('aria-label', 'Ajouter une œuvre');
  fab.textContent = '+';
  fab.addEventListener('click', () => addBtn.click());
  document.body.appendChild(fab);
})();
