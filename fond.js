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
  // Cerisier : tronc et branches générés de façon récursive, bouquets de fleurs au bout des rameaux
  function sakura(cx, by, k, rand) {
    const wood = [], bloom = [];
    const blob = (x, y, s, n) => {
      for (let i = 0; i < n; i++) {
        const a = rand() * 6.283, r = Math.sqrt(rand()) * s;
        bloom.push(`<circle cx="${(x + Math.cos(a) * r).toFixed(1)}" cy="${(y + Math.sin(a) * r * 0.85).toFixed(1)}" r="${(s * (0.38 + rand() * 0.42)).toFixed(1)}" fill="var(--sk-tree${['', '2', '3'][(rand() * 3) | 0]})" opacity="${(0.78 + rand() * 0.2).toFixed(2)}"/>`);
      }
    };
    const seg = (x, y, a, len, w, d) => {
      const a2 = a + (rand() - 0.5) * 0.45;
      const x2 = x + Math.sin(a2) * len, y2 = y - Math.cos(a2) * len;
      const qx = x + Math.sin(a) * len * 0.55 + (rand() - 0.5) * len * 0.3, qy = y - Math.cos(a) * len * 0.55;
      wood.push(`<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${qx.toFixed(1)} ${qy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke-width="${w.toFixed(1)}"/>`);
      if (d <= 2 && rand() > 0.35) blob((x + x2) / 2, (y + y2) / 2, 10 * k, 4);   // fleurs le long des rameaux
      if (d === 0) { blob(x2, y2, 19 * k, 9); return; }                            // bouquet au bout
      const n = d > 2 ? 2 : (rand() > 0.4 ? 3 : 2);
      for (let i = 0; i < n; i++) {
        const spread = (i - (n - 1) / 2) * (0.55 + rand() * 0.35) + (rand() - 0.5) * 0.3;
        seg(x2, y2, a * 0.35 + spread, len * (0.66 + rand() * 0.14), w * 0.64, d - 1);
      }
    };
    seg(cx, by, (rand() - 0.5) * 0.12, 74 * k, 14 * k, 4);
    return `<ellipse cx="${cx}" cy="${(by - 165 * k).toFixed(1)}" rx="${(125 * k).toFixed(0)}" ry="${(85 * k).toFixed(0)}" fill="url(#skMist)"/>` +
      `<g stroke="var(--sk-trunk)" fill="none" stroke-linecap="round" stroke-linejoin="round">${wood.join('')}</g>` + bloom.join('');
  }

  // Sapin : étages de branches retombantes, ombre côté droit, neige posée sur chaque étage
  function pine(cx, by, h, rand) {
    const tiers = 6 + ((rand() * 2) | 0), step = (h * 0.82) / tiers, tw = h * 0.25;
    const P = (pts) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    let g = `<rect x="${(cx - h * 0.025).toFixed(1)}" y="${(by - h * 0.14).toFixed(1)}" width="${(h * 0.05).toFixed(1)}" height="${(h * 0.16).toFixed(1)}" fill="var(--nl-trunk)"/>`;
    for (let j = 0; j < tiers; j++) {
      const yb = by - h * 0.1 - j * step, yt = Math.max(by - h, yb - step * 2.3);
      const hw = tw * (1 - 0.86 * (j / tiers)) * (0.94 + rand() * 0.12);
      const nt = 5 + ((rand() * 2) | 0), th = Math.max(2, h * 0.025), bottom = [];
      for (let m = 0; m <= nt; m++) {   // bord inférieur dentelé
        bottom.push([cx + hw - (2 * hw * m) / nt, yb + (m % 2 ? -th * 0.4 : th * (0.7 + rand() * 0.5))]);
      }
      g += `<polygon points="${P([[cx, yt], ...bottom])}" fill="var(--nl-pine)"/>`;
      g += `<polygon points="${P([[cx, yt], ...bottom.filter(([x]) => x >= cx - 0.01), [cx, yb]])}" fill="var(--nl-pine2)" opacity="0.6"/>`;
      const ym = yt + (yb - yt) * 0.64, sc = h * 0.032;
      g += `<polygon points="${P([[cx, yt], [cx + hw * 0.66, ym], [cx + hw * 0.46, ym + sc], [cx + hw * 0.28, ym - sc * 0.1], [cx, ym + sc * 1.3], [cx - hw * 0.28, ym - sc * 0.1], [cx - hw * 0.46, ym + sc], [cx - hw * 0.66, ym]])}" fill="#fff" opacity="0.93"/>`;
    }
    return g;
  }
  const SK_DEFS = "<defs><radialGradient id=\"skMist\"><stop offset=\"0\" style=\"stop-color:var(--sk-tree)\" stop-opacity=\".45\"/><stop offset=\"1\" style=\"stop-color:var(--sk-tree)\" stop-opacity=\"0\"/></radialGradient></defs>";
  const f2 = (n) => n.toFixed(1);

  function ridge(W, H, base, amp, wl, rand) {   // ligne de collines : somme de sinus, longueur d'onde en pixels
    const p1 = rand() * 6.28, p2 = rand() * 6.28, p3 = rand() * 6.28;
    const ys = (x) => base + amp * (Math.sin(x / wl + p1) * 0.6 + Math.sin(x / (wl * 0.47) + p2) * 0.3 + Math.sin(x / (wl * 0.21) + p3) * 0.1);
    let d = `M-20 ${H + 10}`;
    for (let x = -20; x <= W + 20; x += 12) d += ` L${x} ${f2(ys(x))}`;
    return { d: d + ` L${W + 20} ${H + 10}Z`, y: ys };
  }
  function fuji(cx, by, ph) {
    const hb = ph * 2.1, X = (k) => f2(cx + hb * k), Y = (k) => f2(by - ph * k);
    return {
      body: `M${X(-1)} ${f2(by)} Q${X(-0.5)} ${Y(0.14)} ${X(-0.14)} ${Y(0.8)} Q${X(-0.05)} ${Y(1)} ${f2(cx)} ${Y(1)} Q${X(0.05)} ${Y(1)} ${X(0.14)} ${Y(0.8)} Q${X(0.5)} ${Y(0.14)} ${X(1)} ${f2(by)}Z`,
      cap: `M${X(-0.17)} ${Y(0.72)} L${X(-0.14)} ${Y(0.8)} Q${X(-0.05)} ${Y(1)} ${f2(cx)} ${Y(1)} Q${X(0.05)} ${Y(1)} ${X(0.14)} ${Y(0.8)} L${X(0.17)} ${Y(0.72)} L${X(0.1)} ${Y(0.66)} L${X(0.05)} ${Y(0.74)} L${f2(cx)} ${Y(0.65)} L${X(-0.05)} ${Y(0.74)} L${X(-0.1)} ${Y(0.66)}Z`
    };
  }
  const stars = Array.from({ length: 70 }, () => {
    const s = (Math.random() * 2 + 1).toFixed(1);
    return `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;width:${s}px;height:${s}px;animation-delay:${(Math.random() * 3.4).toFixed(2)}s"></i>`;
  }).join('');

  const root = document.createElement('div');
  root.className = 'fond';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `<div class="fond-sky sk"></div><div class="fond-sky nl"></div><div class="fond-stars">${stars}</div><i class="fond-orb sk"></i><i class="fond-orb nl"></i><svg class="fond-hills" aria-hidden="true"></svg><canvas></canvas>`;
  body.prepend(root);

  // Le décor est dessiné aux dimensions exactes de la fenêtre : rien n'est étiré ni rogné, quelle que soit la taille de l'écran.
  let sceneKey = '';
  function buildScene() {
    const W = innerWidth, H = Math.round(Math.max(300, Math.min(580, innerHeight * 0.5)));
    if (W + 'x' + H === sceneKey) return;
    sceneKey = W + 'x' + H;
    const rand = rng(20261206), sc = H / 420;
    const far = ridge(W, H, H * 0.58, H * 0.07, 340, rand), mid = ridge(W, H, H * 0.73, H * 0.06, 260, rand), near = ridge(W, H, H * 0.89, H * 0.04, 200, rand);
    const fx = W * 0.7, mtn = fuji(fx, far.y(fx) + 10, H * 0.3);
    const spots = (n, jit) => Array.from({ length: n }, (_, i) => W * ((i + 0.5 + (rand() - 0.5) * jit) / n));
    const big = spots(Math.min(5, Math.max(2, Math.round(W / 600))), 0.4);
    const small = spots(Math.min(5, Math.max(2, Math.round(W / 420))), 0.6);
    const kBig = Math.min(1.3 * sc, W / 700), kSmall = Math.min(0.6 * sc, W / 1200);

    let skTrees = small.map((x) => sakura(x, mid.y(x) + 8, kSmall * (0.8 + rand() * 0.4), rand)).join('');
    skTrees += big.map((x) => sakura(x, near.y(x) + 24 * sc, kBig * (0.85 + rand() * 0.3), rand)).join('');

    let nlTrees = Array.from({ length: Math.round(W / 105) }, () => { const x = rand() * W; return pine(x, mid.y(x) + 4, H * (0.14 + rand() * 0.1), rand); }).join('');
    nlTrees += big.map((x) => [-1, 0, 1].map((o) => pine(x + o * H * 0.17 + (rand() - 0.5) * 16, near.y(x) + 26 * sc, H * (o ? 0.44 + rand() * 0.12 : 0.6 + rand() * 0.08), rand)).join('')).join('');

    const svg = root.querySelector('.fond-hills');
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = SK_DEFS +
      `<g class="sk"><path d="${mtn.body}" fill="var(--sk-h1)"/><path d="${mtn.cap}" fill="var(--sk-cap)" opacity=".9"/><path d="${far.d}" fill="var(--sk-h1)"/><path d="${mid.d}" fill="var(--sk-h2)"/>${skTrees}<path d="${near.d}" fill="var(--sk-h3)"/></g>` +
      `<g class="nl"><path d="${mtn.body}" fill="var(--nl-h1)"/><path d="${mtn.cap}" fill="#fff" opacity=".85"/><path d="${far.d}" fill="var(--nl-h1)"/><path d="${mid.d}" fill="var(--nl-h2)"/>${nlTrees}<path d="${near.d}" fill="var(--nl-h3)"/></g>`;
  }
  buildScene();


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
  addEventListener('resize', () => { resize(); clearTimeout(rt); rt = setTimeout(() => { buildGarland(); buildScene(); }, 150); });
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
