// Cartes de statistiques animées + décor latéral (indépendant de script.js)
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const vals = { series: $('stat-series'), volumes: $('stat-volumes'), percent: $('stat-percent'), done: $('stat-completed') };
  const cards = [...document.querySelectorAll('.stat-card')];
  if (cards.length < 4) return;

  const nums = (el) => ((el.dataset.final || el.textContent).match(/\d+/g) || ['0']).map(Number);
  const pl = (n, w, p = w + 's') => `${n} ${n > 1 ? p : w}`;

  /* ---------- Structure ajoutée aux cartes ---------- */
  const ICONS = ['📚', '📖', null, '🏆'];
  const ex = cards.map((card, i) => {
    const o = {};
    if (ICONS[i]) {
      o.icon = Object.assign(document.createElement('span'), { className: 'stat-icon', textContent: ICONS[i] });
    } else {
      o.icon = Object.assign(document.createElement('span'), { className: 'stat-ring' });
    }
    o.sub = Object.assign(document.createElement('span'), { className: 'stat-sub' });
    card.append(o.icon, o.sub);
    if (i === 1 || i === 3) {
      const track = Object.assign(document.createElement('span'), { className: 'stat-bar' });
      o.fill = document.createElement('i');
      track.appendChild(o.fill);
      card.appendChild(track);
    }
    return o;
  });

  /* ---------- Infos secondaires ---------- */
  function refresh() {
    const s = nums(vals.series)[0];
    const [r, t] = nums(vals.volumes);
    const p = nums(vals.percent)[0];
    const d = nums(vals.done)[0];
    let manga = 0, ln = 0, anime = 0, reading = 0, planned = 0;
    if (typeof books !== 'undefined' && Array.isArray(books)) {
      books.forEach((b) => {
        if (b.type === 'manga') manga++; else if (b.type === 'anime') anime++; else ln++;
        if (b.read === 0) planned++; else if (b.read < b.total) reading++;
      });
    }
    ex[0].sub.textContent = [manga && `${manga} manga`, ln && pl(ln, 'light novel'), anime && `${anime} anime`].filter(Boolean).join(', ') || 'Aucune série';
    ex[1].sub.textContent = t - r > 0 ? `${t - r} restant${t - r > 1 ? 's' : ''}` : 'Tout est à jour';
    ex[1].fill.style.width = (t ? (r / t) * 100 : 0) + '%';
    ex[2].icon.style.setProperty('--pct', p);
    ex[2].sub.textContent = `${reading} en cours, ${planned} à lire`;
    ex[3].sub.textContent = `${d} sur ${pl(s, 'série')}`;
    ex[3].fill.style.width = (s ? (d / s) * 100 : 0) + '%';
  }

  /* ---------- Compteurs animés ---------- */
  function write(el, text, cur) {
    el._cur = cur;
    el.dataset.last = text;
    el.textContent = text;
  }

  function countTo(el, final) {
    const to = final.match(/\d+/g);
    cancelAnimationFrame(el._raf);
    el.dataset.final = final;
    if (!to) { write(el, final, []); refresh(); return; }
    const target = to.map(Number);
    const from = el._cur && el._cur.length === target.length ? el._cur : target.map(() => 0);
    if (reduce) { write(el, final, target); refresh(); return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 900);
      const e = 1 - Math.pow(1 - k, 3);
      const cur = target.map((n, i) => Math.round(from[i] + (n - from[i]) * e));
      let i = 0;
      write(el, final.replace(/\d+/g, () => cur[i++]), cur);
      if (k < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
    refresh();
  }

  Object.values(vals).forEach((el) => {
    new MutationObserver(() => {
      if (el.textContent !== el.dataset.last) countTo(el, el.textContent);
    }).observe(el, { childList: true, characterData: true, subtree: true });
    countTo(el, el.textContent); // animation d'introduction
  });
  refresh();

  /* ---------- Décor latéral ---------- */
  const amb = document.createElement('div');
  amb.className = 'ambient';
  amb.setAttribute('aria-hidden', 'true');
  amb.innerHTML = '<i class="blob b1"></i><i class="blob b2"></i><i class="blob b3"></i>' +
    '<span class="side-kanji left">漫画 ライトノベル</span><span class="side-kanji right">読書記録</span>';
  document.body.prepend(amb);

  let tick = false;
  addEventListener('scroll', () => {
    if (reduce || tick) return;
    tick = true;
    requestAnimationFrame(() => { amb.style.setProperty('--sy', scrollY); tick = false; });
  }, { passive: true });
})();
