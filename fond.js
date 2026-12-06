// Fond saisonnier partagé : Sakura (cerisiers, pétales) et Noël (neige, pins, guirlande).
// Bouton de bascule : n'importe quel élément #season-toggle. Choix mémorisé ; en décembre, Noël s'active par défaut.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const KEY = 'mangashelf_season';
  const body = document.body;
  let season;
  try { season = localStorage.getItem(KEY); } catch (e) {}
  if (season !== 'noel' && season !== 'sakura') season = new Date().getMonth() === 11 ? 'noel' : 'sakura';

  const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------- Décor (SVG) ---------- */
  function tree(cx, by, k, rand) {   // cerisier en fleurs : tronc + canopée de bouquets
    let g = `<path d="M${cx} ${by} C ${cx - 8 * k} ${by - 60 * k} ${cx + 12 * k} ${by - 100 * k} ${cx} ${by - 150 * k}" stroke="var(--sk-trunk)" stroke-width="${9 * k}" fill="none" stroke-linecap="round"/>`;
    g += `<path d="M${cx} ${by - 110 * k} q ${-50 * k} ${-24 * k} ${-78 * k} ${-26 * k} M${cx} ${by - 120 * k} q ${46 * k} ${-26 * k} ${80 * k} ${-24 * k}" stroke="var(--sk-trunk)" stroke-width="${4.5 * k}" fill="none" stroke-linecap="round"/>`;
    for (let i = 0; i < 26; i++) {
      const a = rand() * 6.283, r = Math.pow(rand(), 0.7) * 92 * k;
      g += `<circle cx="${(cx + Math.cos(a) * r * 1.35).toFixed(1)}" cy="${(by - 150 * k + Math.sin(a) * r * 0.78 - 14 * k).toFixed(1)}" r="${((16 + rand() * 24) * k).toFixed(1)}" fill="var(${rand() > 0.5 ? '--sk-tree' : '--sk-tree2'})" opacity="${(0.82 + rand() * 0.16).toFixed(2)}"/>`;
    }
    return g;
  }
  function pine(cx, by, h) {   // sapin enneigé
    let g = `<rect x="${cx - h * 0.03}" y="${by - h * 0.14}" width="${h * 0.06}" height="${h * 0.16}" fill="var(--nl-trunk)"/>`;
    for (let i = 0; i < 4; i++) {
      const yb = by - h * 0.1 - i * h * 0.2, yt = yb - h * 0.36, hw = h * 0.21 * (1 - i * 0.2);
      g += `<polygon points="${cx - hw},${yb} ${cx},${yt} ${cx + hw},${yb}" fill="var(${i % 2 ? '--nl-pine2' : '--nl-pine'})"/>`;
      const m = yt + (yb - yt) * 0.5;
      g += `<polygon points="${cx},${yt} ${cx - hw * 0.5},${m} ${cx - hw * 0.15},${m - 4} ${cx},${m + 5} ${cx + hw * 0.15},${m - 4} ${cx + hw * 0.5},${m}" fill="#fff" opacity="0.92"/>`;
    }
    return g;
  }
  const rand = rng(20261206);
  const HILLS = {
    far: 'M0 420 L0 318 C 120 300 230 306 340 288 S 560 262 660 252 L 692 241 Q 792 212 812 152 Q 830 124 848 152 Q 868 212 968 241 L 1000 252 C 1100 262 1240 292 1340 284 C 1390 280 1420 286 1440 290 L1440 420Z',
    cap: 'M 805 172 Q 812 152 818 140 Q 830 124 842 140 Q 848 152 855 172 Q 846 162 840 176 Q 830 160 822 176 Q 814 162 805 172 Z',
    mid: 'M0 420 L0 338 C 180 300 330 340 520 318 S 860 292 1040 326 S 1330 312 1440 332 L1440 420Z',
    near: 'M0 420 L0 372 C 200 346 380 384 600 364 S 980 342 1200 368 S 1380 360 1440 356 L1440 420Z'
  };
  const hills = `<svg class="fond-hills" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <g class="sk">
      <path d="${HILLS.far}" fill="var(--sk-h1)" opacity=".8"/><path d="${HILLS.cap}" fill="var(--sk-cap)" opacity=".9"/>
      <path d="${HILLS.mid}" fill="var(--sk-h2)" opacity=".85"/>
      ${tree(590, 336, 0.5, rand)}
      ${tree(230, 392, 1, rand)}${tree(1210, 388, 1.1, rand)}
      <path d="${HILLS.near}" fill="var(--sk-h3)" opacity=".9"/>
    </g>
    <g class="nl">
      <path d="${HILLS.far}" fill="var(--nl-h1)" opacity=".85"/>
      <path d="${HILLS.mid}" fill="var(--nl-h2)" opacity=".9"/>
      ${pine(430, 334, 70)}${pine(480, 338, 90)}${pine(990, 336, 80)}${pine(1045, 332, 62)}${pine(640, 330, 54)}
      ${pine(160, 396, 250)}${pine(270, 394, 190)}${pine(1220, 392, 270)}${pine(1330, 396, 200)}
      <path d="${HILLS.near}" fill="var(--nl-h3)" opacity=".95"/>
    </g>
  </svg>`;
  const stars = Array.from({ length: 70 }, () => {
    const s = (Math.random() * 2 + 1).toFixed(1);
    return `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;width:${s}px;height:${s}px;animation-delay:${(Math.random() * 3.4).toFixed(2)}s"></i>`;
  }).join('');

  const root = document.createElement('div');
  root.className = 'fond';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `<div class="fond-sky sk"></div><div class="fond-sky nl"></div><div class="fond-stars">${stars}</div><i class="fond-orb sk"></i><i class="fond-orb nl"></i>${hills}<canvas></canvas>`;
  body.prepend(root);

  /* ---------- Guirlande lumineuse ---------- */
  const garland = document.createElement('div');
  garland.className = 'garland';
  garland.setAttribute('aria-hidden', 'true');
  body.appendChild(garland);
  function buildGarland() {
    const W = innerWidth, step = Math.max(100, Math.min(170, W / 8)), n = Math.ceil(W / step);
    let wire = 'M0 3', bulbs = '';
    for (let i = 0; i < n; i++) {
      const x0 = i * step;
      wire += ` Q ${x0 + step / 2} 26 ${x0 + step} 3`;
      [0.18, 0.39, 0.61, 0.82].forEach((t, j) => {
        const x = x0 + step * t, y = 3 + 2 * (1 - t) * t * 23;
        bulbs += `<rect class="cap" x="${(x - 2).toFixed(1)}" y="${y.toFixed(1)}" width="4" height="4" rx="1"/>` +
                 `<ellipse class="bulb c${(i * 4 + j) % 4}" cx="${x.toFixed(1)}" cy="${(y + 9).toFixed(1)}" rx="3.7" ry="5.4" style="animation-delay:${(((i * 4 + j) * 0.37) % 1.9).toFixed(2)}s"/>`;
      });
    }
    garland.innerHTML = `<svg width="${W}" height="40" viewBox="0 0 ${W} 40"><path class="wire" d="${wire}"/>${bulbs}</svg>`;
  }

  /* ---------- Particules : pétales ou neige, en sprites pré-dessinés ---------- */
  const cv = root.querySelector('canvas');
  const ctx = cv.getContext('2d');
  const cache = {};
  const TONES = {
    light: [['#f58fb3', '#ffe3ee'], ['#ff9fc2', '#fff0f6'], ['#ee7ba5', '#ffd5e5']],
    dark: [['#ff9cc3', '#ffeaf2'], ['#ffb3d1', '#fff3f8'], ['#f78fb8', '#ffd9e8']]
  };
  function sprite(key, size, draw, blur) {
    const k = key + blur;
    if (cache[k]) return cache[k];
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    if (blur && 'filter' in x) x.filter = `blur(${blur}px)`;
    draw(x, size / 2);
    return (cache[k] = c);
  }
  function petalPath(x, s) {   // pétale de cerisier : cœur allongé, petite encoche au sommet
    x.beginPath();
    x.moveTo(0, s);
    x.bezierCurveTo(s * 1.1, s * 0.5, s * 0.9, -s * 0.9, s * 0.18, -s);
    x.lineTo(0, -s * 0.76);
    x.lineTo(-s * 0.18, -s);
    x.bezierCurveTo(-s * 0.9, -s * 0.9, -s * 1.1, s * 0.5, 0, s);
    x.closePath();
  }
  const petalSprite = (dark, tone, blur) => sprite(`p${dark ? 1 : 0}${tone}`, 96, (x, h) => {
    const [a, b] = TONES[dark ? 'dark' : 'light'][tone], s = 34;
    x.translate(h, h);
    const g = x.createLinearGradient(0, s, 0, -s);
    g.addColorStop(0, a); g.addColorStop(1, b);
    x.fillStyle = g; petalPath(x, s); x.fill();
    x.strokeStyle = 'rgba(190,60,110,.28)'; x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(0, s * 0.9); x.lineTo(0, -s * 0.35); x.stroke();
  }, blur);
  const snowSprite = (dark, blur) => sprite(`s${dark ? 1 : 0}`, 48, (x, h) => {
    const g = x.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.95)');
    if (!dark) g.addColorStop(0.72, 'rgba(140,178,228,.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 48, 48);
  }, blur);

  let w = 0, h = 0, parts = [], raf = 0, t = 0, mx = -999, my = -999;
  const make = (anywhere) => {
    const z = 0.35 + Math.random() * 0.65, snow = season === 'noel';
    return {
      z, x: Math.random() * w, y: anywhere ? Math.random() * h : -30 - Math.random() * 80,
      vy: (0.35 + Math.random() * 0.6) * (snow ? 0.4 + z : 0.5 + z * 0.8),
      vx: snow ? (Math.random() - 0.5) * 0.3 : 0.15 + Math.random() * 0.5,
      sw: Math.random() * 6.28, sp: 0.008 + Math.random() * 0.015, amp: snow ? 8 + Math.random() * 18 : 10 + Math.random() * 26,
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.03, fl: Math.random() * 6.28, vf: 0.02 + Math.random() * 0.04,
      tone: (Math.random() * 3) | 0
    };
  };

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const dark = body.classList.contains('dark-mode'), snow = season === 'noel';
    for (const p of parts) {
      const blur = p.z < 0.5 ? 1.2 : p.z > 0.93 ? 3 : 0, X = p.x + Math.sin(p.sw) * p.amp;
      if (snow) {
        const R = (1.6 + 4.4 * p.z) * (p.z > 0.93 ? 1.7 : 1), d = R * 3.7;
        ctx.globalAlpha = (0.3 + 0.7 * p.z) * (p.z > 0.93 ? 0.55 : 1);
        ctx.drawImage(snowSprite(dark, blur), X - d / 2, p.y - d / 2, d, d);
      } else {
        const d = (96 * (6 + 10 * p.z)) / 34;
        ctx.globalAlpha = 0.4 + 0.6 * p.z;
        ctx.save();
        ctx.translate(X, p.y); ctx.rotate(p.r); ctx.scale(Math.cos(p.fl), 1);   // le pétale se retourne en tombant
        ctx.drawImage(petalSprite(dark, p.tone, blur), -d / 2, -d / 2, d, d);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  function frame() {
    t++;
    const wind = Math.sin(t * 0.003) * 0.5 + 0.5, snow = season === 'noel';   // rafales douces
    for (const p of parts) {
      p.y += p.vy; p.sw += p.sp;
      if (snow) p.x += p.vx + (wind - 0.4) * 0.35 * p.z;
      else { p.x += p.vx * (0.4 + wind); p.r += p.vr; p.fl += p.vf; }
      const dx = p.x - mx, dy = p.y - my, dist = Math.hypot(dx, dy);
      if (dist < 100 && dist > 0) { p.x += (dx / dist) * 1.6; p.y += (dy / dist) * 1.2; }   // la souris écarte les particules
      if (p.y > h + 30 || p.x > w + 50 || p.x < -60) Object.assign(p, make(false), { x: Math.random() * w });
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(season === 'noel' ? Math.min(110, (w * h) / 14000) : Math.min(46, (w * h) / 32000));
    while (parts.length < n) parts.push(make(true));
    parts.length = n;
    if (reduce) draw();
  }

  /* ---------- Saison ---------- */
  const KJ = { noel: ['メリークリスマス', '冬の贈り物'] };
  function applySeason() {
    body.classList.toggle('noel', season === 'noel');
    document.querySelectorAll('#season-toggle').forEach((b) => {
      b.innerHTML = season === 'noel' ? '🌸 Sakura' : '🎄 Noël';
      b.title = season === 'noel' ? 'Revenir à l\'ambiance Sakura' : 'Activer l\'ambiance de Noël';
      b.setAttribute('aria-pressed', season === 'noel');
    });
    document.querySelectorAll('.kj, .side-kanji').forEach((el) => {   // kanji décoratifs des côtés
      if (!el.dataset.orig) el.dataset.orig = el.textContent;
      el.textContent = season === 'noel' ? KJ.noel[el.classList.contains('r') || el.classList.contains('right') ? 1 : 0] : el.dataset.orig;
    });
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#season-toggle')) return;
    season = season === 'noel' ? 'sakura' : 'noel';
    try { localStorage.setItem(KEY, season); } catch (err) {}
    applySeason(); parts = []; resize();
  });

  let rt;
  addEventListener('resize', () => { resize(); clearTimeout(rt); rt = setTimeout(buildGarland, 150); });
  addEventListener('load', applySeason);   // les éléments ajoutés par d'autres scripts (kanji) existent alors
  applySeason(); buildGarland(); resize();
  if (!reduce) {
    addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
    raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', () => {   // économise la batterie en arrière-plan
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    });
  }
})();
