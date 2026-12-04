// Fond animé : aurore (CSS) + pétales et lucioles (canvas). Partagé par l'accueil et la bibliothèque.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.createElement('div');
  root.className = 'fond';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = '<i class="fond-aurora a1"></i><i class="fond-aurora a2"></i><i class="fond-aurora a3"></i><i class="fond-screentone"></i><canvas></canvas>';
  document.body.prepend(root);

  const cv = root.querySelector('canvas');
  const ctx = cv.getContext('2d');
  const COLORS = ['75,63,224', '47,109,246', '138,74,232', '224,57,159'];
  let w = 0, h = 0, parts = [], raf = 0;

  const make = (anywhere) => {
    const s = 3 + Math.random() * 6;
    return {
      x: Math.random() * w, y: anywhere ? Math.random() * h : -20, s,
      vy: 0.25 + Math.random() * 0.5 + s * 0.03,
      sw: Math.random() * 6.28, sp: 0.004 + Math.random() * 0.01, amp: 10 + Math.random() * 30,
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.02,
      c: COLORS[(Math.random() * COLORS.length) | 0], a: 0.2 + Math.random() * 0.3,
      glow: Math.random() < 0.22
    };
  };

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(55, (w * h) / 28000));
    while (parts.length < n) parts.push(make(true));
    parts.length = n;
    if (reduce) draw();
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      ctx.save();
      ctx.translate(p.x + Math.sin(p.sw) * p.amp, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = `rgba(${p.c},${p.a})`;
      ctx.beginPath();
      if (p.glow) { ctx.shadowColor = `rgba(${p.c},0.9)`; ctx.shadowBlur = 12; ctx.arc(0, 0, p.s * 0.35, 0, 6.283); }
      else ctx.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, 6.283);
      ctx.fill();
      ctx.restore();
    }
  }

  function frame() {
    for (const p of parts) {
      p.y += p.vy; p.sw += p.sp; p.r += p.vr;
      if (p.y > h + 20) Object.assign(p, make(false));
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  addEventListener('resize', resize);
  resize();
  if (!reduce) {
    raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', () => {   // économise la batterie en arrière-plan
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    });
  }
})();
