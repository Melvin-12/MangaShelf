(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const KEY = 'mangashelf_theme';

  // Thème (même clé que la bibliothèque)
  const btn = document.getElementById('theme-toggle');
  const paint = () => {
    const dark = document.body.classList.contains('dark-mode');
    btn.innerHTML = `<span>${dark ? '☀️' : '🌙'}</span> Thème`;
    btn.title = dark ? 'Passer en thème clair' : 'Passer en thème sombre';
  };
  paint();
  btn.addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
    try { localStorage.setItem(KEY, document.body.classList.contains('dark-mode') ? 'dark' : 'light'); } catch (e) {}
    paint();
  });

  // Le titre apparaît lettre par lettre
  const title = document.querySelector('.hero-title');
  const text = title.textContent;
  title.setAttribute('aria-label', text);
  title.textContent = '';
  [...text].forEach((ch, i) => {
    const s = document.createElement('span');
    s.textContent = ch;
    s.setAttribute('aria-hidden', 'true');
    s.style.setProperty('--i', i);
    title.appendChild(s);
  });

  // Lueur qui suit la souris sur les boutons
  document.querySelectorAll('.cta').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', e.clientX - r.left + 'px');
      el.style.setProperty('--my', e.clientY - r.top + 'px');
    });
  });

  // Fondu à la sortie vers la bibliothèque
  const enter = document.getElementById('enter');
  enter.addEventListener('click', (e) => {
    if (reduce || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    document.body.classList.add('leaving');
    setTimeout(() => { location.href = enter.href; }, 380);
  });
  addEventListener('pageshow', (e) => { if (e.persisted) document.body.classList.remove('leaving'); });
})();
