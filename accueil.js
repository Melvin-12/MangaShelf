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

  /* ---------- Données de la bibliothèque (lues sur cet appareil) ---------- */
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let books = [];
  try {
    const d = JSON.parse(localStorage.getItem('mangashelf_library_v2'));
    if (Array.isArray(d)) books = d.filter((b) => b && typeof b.title === 'string' && b.title.trim())
      .map((b) => ({ ...b, id: String(b.id || '').replace(/[^\w-]/g, ''), total: Math.max(1, +b.total || 1), read: Math.max(0, +b.read || 0) }));
  } catch (e) {}

  const sumRead = books.reduce((n, b) => n + Math.min(b.read, b.total), 0);
  const sumTotal = books.reduce((n, b) => n + b.total, 0);
  const STATS = {
    series: books.length,
    read: sumRead,
    percent: sumTotal ? Math.round((sumRead / sumTotal) * 100) : 0,
    done: books.filter((b) => b.read >= b.total).length
  };
  document.getElementById('l-read-label').textContent = `Unités lues / vues (sur ${sumTotal})`;

  function countUp(el) {
    const to = STATS[el.dataset.k] || 0, suffix = el.dataset.suffix || '';
    if (reduce || !to) { el.textContent = to + suffix; return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 1000);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + suffix;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- Reprendre ---------- */
  const coverOf = (b) => {   // même logique que la bibliothèque : couverture du tome lu
    const map = b.vc && (b.vc.u || b.vc.f);
    if (b.vcOn !== false && map) {
      let n = Math.floor(b.read);
      while (n >= 1 && !map[n]) n--;
      if (n < 1 && !b.image && map[1]) n = 1;
      if (n >= 1) return b.vc.u ? map[n] : `https://uploads.mangadex.org/covers/${b.vc.id}/${map[n]}.512.jpg`;
    }
    return b.image || '';
  };
  const lastTouch = (b) => (b.log && b.log.length ? b.log[b.log.length - 1].t : b.startedAt || 0);
  const UNIT = { manga: 'tome', ln: 'tome', anime: 'épisode' };

  const box = document.getElementById('l-resume');
  if (!books.length) {
    document.getElementById('l-resume-kicker').textContent = 'Pour commencer';
    document.getElementById('l-resume-title').textContent = 'Ta bibliothèque est vide';
    box.innerHTML = '<div class="l-empty">Ajoute ta première œuvre : tape un titre, AniList remplit le reste.<br><a class="cta" href="bibliotheque.html">Ouvrir la bibliothèque</a></div>';
  } else {
    let list = books.filter((b) => b.read > 0 && b.read < b.total).sort((a, z) => lastTouch(z) - lastTouch(a));
    if (!list.length) {
      list = books.filter((b) => b.read === 0);
      document.getElementById('l-resume-kicker').textContent = 'À commencer';
      document.getElementById('l-resume-title').textContent = 'Prêt pour la prochaine lecture ?';
    }
    if (!list.length) {
      document.getElementById('l-resume-kicker').textContent = 'Bravo';
      document.getElementById('l-resume-title').textContent = 'Tout est terminé !';
      box.innerHTML = '<div class="l-empty">Tu as fini toutes tes séries. Ajoute-en une nouvelle depuis la bibliothèque.</div>';
    }
    box.insertAdjacentHTML('beforeend', list.slice(0, 4).map((b) => {
      const pct = Math.min(100, Math.round((b.read / b.total) * 100));
      const img = coverOf(b);
      const unit = UNIT[b.type] || 'tome';
      return `<a class="resume-card" href="bibliotheque.html#oeuvre-${b.id}">
        <span class="rc-cover" style="background-color:${/^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '#6366f1'}">${img ? `<img src="${esc(img)}" alt="" loading="lazy" onerror="this.remove()">` : esc(b.title.slice(0, 2).toUpperCase())}</span>
        <span class="rc-body"><strong>${esc(b.title)}</strong><small>${unit} ${b.read} sur ${b.total} (${pct}%)</small><span class="rc-bar"><i style="width:${pct}%"></i></span></span>
      </a>`;
    }).join(''));
  }

  /* ---------- Apparition au défilement ---------- */
  const targets = document.querySelectorAll('.l-section');
  const counters = document.querySelectorAll('.l-num');
  if (reduce || !('IntersectionObserver' in window)) {
    counters.forEach(countUp);
  } else {
    targets.forEach((t) => t.classList.add('reveal'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        en.target.querySelectorAll('.l-num').forEach(countUp);
        io.unobserve(en.target);
      });
    }, { threshold: 0.15 });
    targets.forEach((t) => io.observe(t));
  }
})();
