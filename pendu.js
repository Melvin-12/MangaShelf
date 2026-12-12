// Jeu du pendu — page « Jeux ». Les titres viennent de la bibliothèque (voir jeux.js).
(() => {
  const STORAGE_KEY_HM = 'mangashelf_hangman_v1';
  const MAX_LIVES = 7;
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const TYPE_LABELS = { manga: 'Manga', ln: 'Light Novel', anime: 'Anime' };

  // Titres de secours si la bibliothèque est vide
  const FALLBACK = [
    { title: 'One Piece', author: 'Eiichiro Oda', type: 'manga' },
    { title: 'Fullmetal Alchemist', author: 'Hiromu Arakawa', type: 'manga' },
    { title: 'Sword Art Online', author: 'Reki Kawahara', type: 'ln' },
    { title: 'Vinland Saga', author: 'Makoto Yukimura', type: 'manga' }
  ];

  // Éléments du DOM
  const panel = document.getElementById('hangman');
  const wordEl = document.getElementById('hm-word');
  const keyboardEl = document.getElementById('hm-keyboard');
  const messageEl = document.getElementById('hm-message');
  const metaEl = document.getElementById('hm-meta');
  const livesTextEl = document.getElementById('hm-lives-text');
  const heartsEl = document.getElementById('hm-hearts');
  const visualEl = document.querySelector('#hangman .hangman-visual');
  const hintBtn = document.getElementById('hm-hint-btn');
  const newBtn = document.getElementById('hm-new-btn');
  const parts = document.querySelectorAll('#hangman .hm-part');

  if (!panel || !wordEl || !keyboardEl) return; // le jeu n'est pas dans la page

  // Scores sauvegardés
  let stats = { wins: 0, losses: 0, streak: 0, best: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_HM));
    if (saved) stats = { ...stats, ...saved };
  } catch (e) { /* stockage indisponible : valeurs par défaut */ }

  function saveStats() {
    try {
      localStorage.setItem(STORAGE_KEY_HM, JSON.stringify(stats));
    } catch (e) { /* ignoré */ }
  }

  // État de la partie
  let current = null;   // { title, author, type, chars: [{ch, letter}] }
  let guessed = new Set();
  let errors = 0;
  let hintUsed = false;
  let finished = false;
  let lastTitle = '';

  // "é" -> "E", et '' si ce n'est pas une lettre A-Z
  function toLetter(ch) {
    const n = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    return /^[A-Z]$/.test(n) ? n : '';
  }

  function pickWork() {
    const lib = (window.GamesLib && window.GamesLib.loadLibrary()) || [];
    let pool = lib.filter(b => [...b.title].some(c => toLetter(c)));
    if (pool.length === 0) pool = FALLBACK;
    // Évite de retomber sur le même titre quand il y a le choix
    const others = pool.filter(b => b.title !== lastTitle);
    const list = others.length ? others : pool;
    return list[Math.floor(Math.random() * list.length)];
  }

  function startGame() {
    const work = pickWork();
    lastTitle = work.title;
    current = {
      title: work.title,
      author: work.author || '',
      type: work.type,
      chars: [...work.title].map(ch => ({ ch, letter: toLetter(ch) }))
    };
    guessed = new Set();
    errors = 0;
    hintUsed = false;
    finished = false;
    messageEl.textContent = '';
    messageEl.className = 'hm-message';
    wordEl.classList.remove('won');
    metaEl.innerHTML = '';
    hintBtn.disabled = false;
    buildKeyboard();
    update();
  }

  function buildKeyboard() {
    keyboardEl.innerHTML = '';
    ALPHABET.forEach(letter => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hm-key';
      btn.textContent = letter;
      btn.dataset.letter = letter;
      btn.setAttribute('aria-label', `Lettre ${letter}`);
      btn.addEventListener('click', () => guess(letter));
      keyboardEl.appendChild(btn);
    });
  }

  function isWon() {
    return current.chars.every(c => !c.letter || guessed.has(c.letter));
  }

  function guess(letter) {
    if (finished || guessed.has(letter)) return;
    guessed.add(letter);

    const hit = current.chars.some(c => c.letter === letter);
    if (!hit) { errors++; shake(); }

    const key = keyboardEl.querySelector(`[data-letter="${letter}"]`);
    if (key) {
      key.disabled = true;
      key.classList.add(hit ? 'correct' : 'wrong');
    }

    checkEnd();
    update(hit ? letter : null);
  }

  // Petite secousse de la potence à chaque erreur
  function shake() {
    if (!visualEl) return;
    visualEl.classList.remove('shake');
    void visualEl.offsetWidth; // relance l'animation
    visualEl.classList.add('shake');
  }

  function checkEnd() {
    if (isWon()) endGame(true);
    else if (errors >= MAX_LIVES) endGame(false);
  }

  function endGame(won) {
    finished = true;
    keyboardEl.querySelectorAll('.hm-key').forEach(k => (k.disabled = true));
    hintBtn.disabled = true;

    if (won) {
      stats.wins++;
      stats.streak++;
      stats.best = Math.max(stats.best, stats.streak);
      messageEl.textContent = 'Bravo, tu as trouvé le titre !';
      messageEl.className = 'hm-message win';
      wordEl.classList.add('won');
      if (window.GamesFX) window.GamesFX.burst(wordEl);
    } else {
      stats.losses++;
      stats.streak = 0;
      messageEl.textContent = `Perdu. Le titre était « ${current.title} ».`;
      messageEl.className = 'hm-message lose';
    }
    saveStats();
  }

  function useHint() {
    if (finished || hintUsed) return;
    hintUsed = true;
    errors++; // l'indice coûte une vie
    shake();
    hintBtn.disabled = true;

    metaEl.innerHTML = '';
    const badge = document.createElement('span');
    badge.className = `hm-badge ${TYPE_LABELS[current.type] ? current.type : 'manga'}`;
    badge.textContent = TYPE_LABELS[current.type] || 'Œuvre';
    const hint = document.createElement('span');
    hint.className = 'hm-hint';
    hint.textContent = current.author ? `Auteur : ${current.author}` : 'Pas d’auteur renseigné';
    metaEl.append(badge, hint);

    checkEnd();
    update();
  }

  // Mise à jour de l'affichage (mot, potence, vies, scores)
  function update(justFound) {
    wordEl.innerHTML = '';
    let group = document.createElement('div');
    group.className = 'hm-word-group';
    wordEl.appendChild(group);

    let k = 0;
    current.chars.forEach(({ ch, letter }) => {
      if (ch === ' ') {
        group = document.createElement('div');
        group.className = 'hm-word-group';
        wordEl.appendChild(group);
        return;
      }
      const cell = document.createElement('span');
      cell.className = 'hm-letter';
      cell.textContent = ch;
      cell.style.setProperty('--k', k++);
      if (!letter) {
        cell.classList.add('fixed'); // chiffres, tirets, symboles : toujours visibles
      } else if (guessed.has(letter)) {
        if (letter === justFound) cell.classList.add('found');
      } else if (finished) {
        cell.classList.add('missed');
      } else {
        cell.classList.add('hidden-letter');
      }
      group.appendChild(cell);
    });

    // Potence : une partie du bonhomme par erreur
    parts.forEach((p, i) => p.classList.toggle('visible', i < errors));

    // Vies
    const lives = Math.max(0, MAX_LIVES - errors);
    livesTextEl.textContent = `${lives} / ${MAX_LIVES}`;
    if (heartsEl) {
      if (heartsEl.children.length !== MAX_LIVES) {
        heartsEl.innerHTML = '';
        for (let i = 0; i < MAX_LIVES; i++) {
          const heart = document.createElement('span');
          heart.className = 'hm-heart';
          heart.textContent = '♥';
          heartsEl.appendChild(heart);
        }
      }
      [...heartsEl.children].forEach((heart, i) => heart.classList.toggle('lost', i >= lives));
    }

    // Scores
    document.getElementById('hm-wins').textContent = stats.wins;
    document.getElementById('hm-streak').textContent = stats.streak;
    document.getElementById('hm-best').textContent = stats.best;
  }

  // Clavier physique (seulement quand le pendu est affiché)
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    if (panel.offsetParent === null) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const letter = toLetter(e.key);
    if (letter) guess(letter);
  });

  hintBtn.addEventListener('click', useHint);
  newBtn.addEventListener('click', startGame);

  // Appelé par jeux.js quand on ouvre le pendu : nouvelle partie si la précédente est finie ou pas commencée
  window.hangmanOpen = () => {
    if (finished || (guessed.size === 0 && !hintUsed)) startGame();
  };

  startGame();
})();
