// Page « Jeux » : choix du jeu, accès à la bibliothèque, Quiz et Plus ou moins.
// Le pendu est dans pendu.js (chargé après ce fichier).
(() => {
  const LIBRARY_KEY = 'mangashelf_library_v2';   // même clé que script.js
  const GAMES_KEY = 'mangashelf_games_v1';
  const HANGMAN_KEY = 'mangashelf_hangman_v1';
  const THEME_KEY = 'mangashelf_theme';
  const QUIZ_LEN = 5;
  const TYPE_LABELS = { manga: 'Manga', ln: 'Light Novel', anime: 'Anime' };

  const $ = (id) => document.getElementById(id);
  const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  function readJSON(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v && typeof v === 'object' ? v : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignoré */ }
  }

  // ---------- Bibliothèque (partagée avec le pendu) ----------
  // Lit la clé de la bibliothèque ; si elle change un jour, cherche une clé voisine.
  function loadLibrary() {
    let best = [];
    try {
      for (let i = -1; i < localStorage.length; i++) {
        const key = i === -1 ? LIBRARY_KEY : localStorage.key(i);
        if (i >= 0 && !/librar|biblio|books/i.test(key)) continue;
        let data = JSON.parse(localStorage.getItem(key));
        if (data && !Array.isArray(data)) data = data.books || data.library || data.items;
        if (Array.isArray(data)) {
          const valid = data.filter(b => b && typeof b.title === 'string' && b.title.trim());
          if (valid.length > best.length) best = valid;
        }
      }
    } catch (e) { /* stockage illisible */ }
    return best;
  }
  window.GamesLib = { loadLibrary };

  // ---------- Effets ----------
  const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CONFETTI_COLORS = ['#4b3fe0', '#8a4ae8', '#e0399f', '#2f6df6', '#12a676', '#ffb703'];

  // Gerbe de confettis qui part du centre de l'élément
  function burst(el) {
    if (!el || reduced()) return;
    const r = el.getBoundingClientRect();
    const layer = document.createElement('div');
    layer.className = 'confetti';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = r.left + r.width / 2 + 'px';
    layer.style.top = r.top + r.height / 2 + 'px';
    for (let i = 0; i < 42; i++) {
      const p = document.createElement('i');
      const dx = (Math.random() - 0.5) * 2 * (130 + Math.random() * 230);
      const peak = 110 + Math.random() * 170;
      p.style.cssText = `--c:${pickOne(CONFETTI_COLORS)};--px:${dx * 0.7}px;--py:${-peak}px;` +
        `--dx:${dx}px;--dy:${170 + Math.random() * 220}px;--rot:${(Math.random() - 0.5) * 900}deg;--d:${Math.random() * 0.12}s`;
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 1800);
  }
  window.GamesFX = { burst, reduced };

  // Compte de 0 à `to` avec un ralenti à la fin
  function countUp(el, to, suffix) {
    if (reduced() || typeof requestAnimationFrame !== 'function') { el.textContent = to + suffix; return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 800);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + suffix;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Lueur qui suit la souris sur les cartes du menu
  document.querySelectorAll('.game-tile').forEach(t => t.addEventListener('pointermove', (e) => {
    const r = t.getBoundingClientRect();
    t.style.setProperty('--mx', e.clientX - r.left + 'px');
    t.style.setProperty('--my', e.clientY - r.top + 'px');
  }));

  let gstats = { quizBest: 0, pomBest: 0, ...readJSON(GAMES_KEY, {}) };
  const saveGStats = () => writeJSON(GAMES_KEY, gstats);

  // ---------- Thème ----------
  const themeBtn = $('theme-toggle');
  function paintTheme() {
    const dark = document.body.classList.contains('dark-mode');
    themeBtn.innerHTML = `<span>${dark ? '☀️' : '🌙'}</span> Thème`;
    themeBtn.title = dark ? 'Passer en thème clair' : 'Passer en thème sombre';
  }
  paintTheme();
  themeBtn.addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
    try { localStorage.setItem(THEME_KEY, document.body.classList.contains('dark-mode') ? 'dark' : 'light'); } catch (e) { /* ignoré */ }
    paintTheme();
  });

  // ---------- Navigation entre les jeux ----------
  const VIEWS = ['hub', 'pendu', 'quiz', 'pom', 'ninja'];
  const NINJA_KEY = 'mangashelf_ninja_v1';
  let pomTimer = 0;

  function refreshHub() {
    const h = readJSON(HANGMAN_KEY, {});
    $('stat-pendu').textContent = h.wins
      ? `${h.wins} victoire${h.wins > 1 ? 's' : ''}, meilleure série : ${h.best || 0}`
      : 'Pas encore joué';
    $('stat-quiz').textContent = gstats.quizBest ? `Record : ${gstats.quizBest} / ${QUIZ_LEN}` : 'Pas encore joué';
    $('stat-pom').textContent = gstats.pomBest ? `Record : ${gstats.pomBest} d'affilée` : 'Pas encore joué';
    const n = readJSON(NINJA_KEY, {});
    $('stat-ninja').textContent = n.hi ? `Record : ${n.hi}` : 'Pas encore joué';
  }

  function show(name) {
    if (!VIEWS.includes(name)) name = 'hub';
    VIEWS.forEach(v => { $('view-' + v).hidden = v !== name; });
    clearTimeout(pomTimer);
    if (name !== 'ninja' && window.ninjaClose) window.ninjaClose();   // met le runner en pause quand on le quitte
    if (name === 'hub') refreshHub();
    if (name === 'pendu' && window.hangmanOpen) window.hangmanOpen();
    if (name === 'quiz') startQuiz();
    if (name === 'pom') startPom();
    if (name === 'ninja' && window.ninjaOpen) window.ninjaOpen();
    window.scrollTo(0, 0);
  }

  const route = () => show(location.hash.replace('#', ''));

  document.querySelectorAll('[data-game]').forEach(b =>
    b.addEventListener('click', () => { location.hash = b.dataset.game; }));
  document.querySelectorAll('[data-back]').forEach(b =>
    b.addEventListener('click', () => { location.hash = ''; }));
  addEventListener('hashchange', route);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('view-hub').hidden && $('view-ninja').hidden) location.hash = '';
  });

  // ---------- Quiz ----------
  // Quelques classiques pour compléter une petite bibliothèque
  const BUILTIN = [
    { title: 'One Piece', author: 'Eiichiro Oda', type: 'manga' },
    { title: 'Fullmetal Alchemist', author: 'Hiromu Arakawa', type: 'manga' },
    { title: 'Sword Art Online', author: 'Reki Kawahara', type: 'ln' },
    { title: 'Vinland Saga', author: 'Makoto Yukimura', type: 'manga' },
    { title: 'Naruto', author: 'Masashi Kishimoto', type: 'manga' },
    { title: 'L’Attaque des Titans', author: 'Hajime Isayama', type: 'manga' },
    { title: 'Spice and Wolf', author: 'Isuna Hasekura', type: 'ln' },
    { title: 'Monster', author: 'Naoki Urasawa', type: 'manga' }
  ];
  // Noms supplémentaires pour fabriquer de mauvaises réponses plausibles
  const EXTRA_AUTHORS = ['Tite Kubo', 'Yoshihiro Togashi', 'Akira Toriyama', 'Rumiko Takahashi',
    'Kohei Horikoshi', 'Gege Akutami', 'Chika Umino', 'Takehiko Inoue'];

  function makeQuestion(w, authorPool, dupes) {
    // Même titre dans deux formats (ex. Frieren manga et anime) : on précise le format
    const dupe = dupes.has(w.title.toLowerCase());
    const label = dupe ? `${w.title} (${TYPE_LABELS[w.type]})` : w.title;
    const kinds = [];
    if (!dupe) kinds.push('type');   // la question « quel format ? » serait ambiguë
    if (w.author) kinds.push('author');
    if (w.own && w.total >= 1) kinds.push('total');
    if (!kinds.length) kinds.push('type');
    const kind = pickOne(kinds);

    if (kind === 'author') {
      const wrong = shuffle(authorPool.filter(a => a.toLowerCase() !== w.author.toLowerCase())).slice(0, 3);
      return {
        text: w.type === 'anime' ? `Quel studio ou créateur est lié à « ${label} » ?` : `Qui a écrit « ${label} » ?`,
        options: shuffle([w.author, ...wrong]),
        answer: w.author,
        explain: `C'est ${w.author}.`
      };
    }
    if (kind === 'total') {
      const unit = w.type === 'anime' ? "d'épisodes" : 'de tomes';
      const values = new Set([w.total]);
      shuffle([-5, -3, -2, -1, 1, 2, 3, 5, 8]).forEach(o => {
        if (values.size < 4 && w.total + o >= 1) values.add(w.total + o);
      });
      return {
        text: `Combien ${unit} comptes-tu pour « ${label} » dans ta bibliothèque ?`,
        options: shuffle([...values].map(String)),
        answer: String(w.total),
        explain: `Tu en comptes ${w.total}.`
      };
    }
    return {
      text: `« ${w.title} » est un…`,
      options: ['Manga', 'Light Novel', 'Anime'],
      answer: TYPE_LABELS[w.type],
      explain: `C'est un ${TYPE_LABELS[w.type]}.`
    };
  }

  function buildQuiz() {
    let works = loadLibrary().map(b => ({
      title: b.title.trim(),
      author: typeof b.author === 'string' ? b.author.trim() : '',
      type: TYPE_LABELS[b.type] ? b.type : 'manga',
      total: Math.floor(Number(b.total)) || 0,
      own: true
    }));
    if (works.length < 4) {
      const have = new Set(works.map(w => w.title.toLowerCase()));
      BUILTIN.filter(w => !have.has(w.title.toLowerCase())).forEach(w => works.push({ ...w, total: 0, own: false }));
    }
    const seen = new Set(), dupes = new Set();
    works.forEach(w => {
      const k = w.title.toLowerCase();
      if (seen.has(k)) dupes.add(k);
      seen.add(k);
    });
    const authorPool = [...new Set([...works.map(w => w.author).filter(Boolean), ...EXTRA_AUTHORS])];
    const order = shuffle(works);
    const questions = [];
    for (let i = 0, guard = 0; questions.length < QUIZ_LEN && guard < 80; i++, guard++) {
      const q = makeQuestion(order[i % order.length], authorPool, dupes);
      if (!questions.some(x => x.text === q.text)) questions.push(q);
    }
    return questions;
  }

  let quiz = null;
  const LETTERS = ['A', 'B', 'C', 'D', 'E'];

  function startQuiz() {
    quiz = { questions: buildQuiz(), index: 0, score: 0, answered: false, results: [] };
    renderQuestion();
  }

  function renderQuestion() {
    const q = quiz.questions[quiz.index];
    const total = quiz.questions.length;
    $('quiz-num').textContent = `${quiz.index + 1} / ${total}`;
    $('quiz-score').textContent = quiz.score;
    $('quiz-best').textContent = gstats.quizBest;
    quiz.answered = false;

    const body = $('quiz-body');
    body.innerHTML = '';

    // Barre de progression : une case par question (verte, rouge ou en cours)
    const progress = document.createElement('div');
    progress.className = 'quiz-progress';
    const steps = quiz.questions.map((_, i) => {
      const st = document.createElement('span');
      st.className = 'quiz-step' + (i < quiz.index ? (quiz.results[i] ? ' ok' : ' ko') : i === quiz.index ? ' current' : '');
      progress.appendChild(st);
      return st;
    });

    const title = document.createElement('p');
    title.className = 'quiz-question';
    title.textContent = q.text;

    const opts = document.createElement('div');
    opts.className = 'quiz-options';

    const feedback = document.createElement('p');
    feedback.className = 'quiz-feedback';
    feedback.setAttribute('role', 'status');

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'btn-primary';
    next.hidden = true;
    next.addEventListener('click', () => {
      quiz.index++;
      if (quiz.index >= total) renderQuizEnd();
      else renderQuestion();
    });

    q.options.forEach((option, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'quiz-option';
      b.dataset.value = option;
      const key = document.createElement('span');
      key.className = 'quiz-key';
      key.textContent = LETTERS[i];
      const label = document.createElement('span');
      label.className = 'quiz-label';
      label.textContent = option;
      b.append(key, label);

      b.addEventListener('click', () => {
        if (quiz.answered) return;
        quiz.answered = true;
        const right = option === q.answer;
        if (right) quiz.score++;
        quiz.results[quiz.index] = right;
        steps[quiz.index].className = 'quiz-step ' + (right ? 'ok' : 'ko');

        opts.querySelectorAll('.quiz-option').forEach(o => {
          o.disabled = true;
          const mark = document.createElement('span');
          mark.className = 'quiz-mark';
          if (o.dataset.value === q.answer) { o.classList.add('correct'); mark.textContent = '✓'; o.appendChild(mark); }
          else if (o === b) { o.classList.add('wrong'); mark.textContent = '✗'; o.appendChild(mark); }
          else o.classList.add('dim');
        });
        feedback.textContent = right ? 'Bonne réponse !' : `Raté. ${q.explain}`;
        feedback.classList.add(right ? 'win' : 'lose');
        $('quiz-score').textContent = quiz.score;
        next.textContent = quiz.index === total - 1 ? 'Voir le score' : 'Question suivante';
        next.hidden = false;
        next.focus();
      });
      opts.appendChild(b);
    });

    body.append(progress, title, opts, feedback, next);
  }

  function renderQuizEnd() {
    const total = quiz.questions.length;
    if (quiz.score > gstats.quizBest) { gstats.quizBest = quiz.score; saveGStats(); }
    $('quiz-best').textContent = gstats.quizBest;

    const msg = quiz.score === total ? 'Sans faute, tu connais ta bibliothèque par cœur.'
      : quiz.score >= Math.ceil(total / 2) ? 'Pas mal, encore un essai pour le sans-faute ?'
      : 'Tu feras mieux au prochain tour.';

    const body = $('quiz-body');
    body.innerHTML = '';
    const end = document.createElement('div');
    end.className = 'quiz-end';

    const ring = document.createElement('div');
    ring.className = 'quiz-ring';
    ring.style.setProperty('--pct', (quiz.score / total) * 100);
    const inner = document.createElement('div');
    inner.className = 'quiz-ring-in';
    inner.textContent = `${quiz.score} / ${total}`;
    ring.appendChild(inner);

    const text = document.createElement('p');
    text.className = 'quiz-end-msg';
    text.textContent = msg;
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn-primary';
    again.textContent = 'Rejouer';
    again.addEventListener('click', startQuiz);
    end.append(ring, text, again);
    body.appendChild(end);
    again.focus();
    if (quiz.score === total) burst(ring);
  }

  // Raccourcis clavier : 1-4 ou A-D pour répondre
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    if ($('view-quiz').hidden || !quiz || quiz.answered) return;
    const k = e.key.toUpperCase();
    const idx = '12345'.includes(k) ? Number(k) - 1 : LETTERS.indexOf(k);
    const option = $('quiz-body').querySelectorAll('.quiz-option')[idx];
    if (option) option.click();
  });

  // ---------- Plus ou moins ----------
  let pom = null;

  function pomGroups() {
    const lib = loadLibrary().filter(b => Math.floor(Number(b.total)) >= 1);
    const groups = [
      { unit: 'tomes', phrase: 'de tomes', list: lib.filter(b => b.type !== 'anime') },
      { unit: 'épisodes', phrase: "d'épisodes", list: lib.filter(b => b.type === 'anime') }
    ];
    // Un groupe n'est jouable que s'il contient au moins deux totaux différents
    return groups.filter(g => new Set(g.list.map(b => Number(b.total))).size >= 2);
  }

  function startPom() {
    clearTimeout(pomTimer);
    pom = { groups: pomGroups(), streak: 0, locked: false, last: '' };
    $('pom-streak').textContent = 0;
    $('pom-streak').parentElement.classList.remove('hot');
    $('pom-best').textContent = gstats.pomBest;
    $('pom-restart').hidden = true;
    setPomMessage('', '');
    $('pom-arena').innerHTML = '';
    $('pom-empty').hidden = pom.groups.length > 0;
    if (pom.groups.length) nextPom();
  }

  function setPomMessage(text, cls) {
    const m = $('pom-message');
    m.textContent = text;
    m.className = 'game-message' + (cls ? ' ' + cls : '');
  }

  function coverEl(book) {
    const wrap = document.createElement('div');
    wrap.className = 'pom-cover';
    wrap.style.backgroundColor = /^#[0-9a-f]{6}$/i.test(book.color || '') ? book.color : '#6366f1';
    const initials = document.createElement('span');
    initials.textContent = book.title.slice(0, 2).toUpperCase();
    wrap.appendChild(initials);
    if (typeof book.image === 'string' && book.image) {
      const img = new Image();
      img.alt = '';
      img.onload = () => { initials.remove(); wrap.appendChild(img); };
      img.src = book.image;
    }
    return wrap;
  }

  function nextPom() {
    const group = pickOne(pom.groups);
    const pairs = [];
    group.list.forEach((x, i) => group.list.slice(i + 1).forEach(y => {
      if (Number(x.total) !== Number(y.total)) pairs.push([x, y]);
    }));
    const key = (p) => p.map(b => b.title).sort().join('|');
    let pool = pairs.filter(p => key(p) !== pom.last);
    if (!pool.length) pool = pairs;
    const pair = shuffle(pickOne(pool));
    pom.last = key(pair);
    pom.locked = false;

    $('pom-question').textContent = `Lequel compte le plus ${group.phrase} ?`;
    const arena = $('pom-arena');
    arena.innerHTML = '';
    const cards = pair.map(book => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'pom-card';

      const shade = document.createElement('span');
      shade.className = 'pom-shade';

      const info = document.createElement('span');
      info.className = 'pom-info';
      const name = document.createElement('span');
      name.className = 'pom-name';
      name.textContent = book.title;
      const author = document.createElement('span');
      author.className = 'pom-author';
      author.textContent = (typeof book.author === 'string' && book.author) || TYPE_LABELS[book.type] || '';
      const count = document.createElement('span');
      count.className = 'pom-count';
      count.textContent = '?';
      info.append(name, author, count);

      card.append(coverEl(book), shade, info);
      arena.appendChild(card);
      return { card, count, book };
    });

    const vs = document.createElement('span');
    vs.className = 'pom-vs';
    vs.setAttribute('aria-hidden', 'true');
    vs.textContent = 'VS';
    arena.appendChild(vs);

    cards.forEach((c, i) => c.card.addEventListener('click', () => choosePom(cards, i, group.unit)));
  }

  function choosePom(cards, index, unit) {
    if (pom.locked) return;
    pom.locked = true;
    const maxTotal = Math.max(...cards.map(c => Number(c.book.total)));
    cards.forEach((c, i) => {
      c.card.disabled = true;
      countUp(c.count, Number(c.book.total), ` ${unit}`);
      const isMax = Number(c.book.total) === maxTotal;
      c.card.classList.add(isMax ? 'correct' : 'wrong');
      if (i === index) c.card.classList.add('picked');
      if (isMax) {
        const tag = document.createElement('span');
        tag.className = 'pom-tag';
        tag.textContent = '✓ Le plus';
        c.card.appendChild(tag);
      }
    });

    const right = Number(cards[index].book.total) === maxTotal;
    if (right) {
      pom.streak++;
      $('pom-streak').textContent = pom.streak;
      $('pom-streak').parentElement.classList.toggle('hot', pom.streak >= 3);
      if (pom.streak > gstats.pomBest) {
        const beaten = gstats.pomBest;
        gstats.pomBest = pom.streak;
        saveGStats();
        $('pom-best').textContent = gstats.pomBest;
        if (pom.streak >= 3 && beaten > 0) burst($('pom-arena'));   // nouveau record
      }
      setPomMessage('Bonne réponse !', 'win');
      pomTimer = setTimeout(() => { setPomMessage('', ''); nextPom(); }, 1500);
    } else {
      setPomMessage(`Raté. Ta série s'arrête à ${pom.streak}.`, 'lose');
      const restart = $('pom-restart');
      restart.hidden = false;
      restart.focus();
    }
  }

  $('pom-restart').addEventListener('click', startPom);

  // ---------- Démarrage ----------
  route();
})();
