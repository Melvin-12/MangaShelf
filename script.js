// Clé de stockage local
const STORAGE_KEY = 'mangashelf_library_v2';

// Données d'exemple initiales
// Aucune donnée par défaut : la bibliothèque est vide à la première ouverture
const DEFAULT_BOOKS = [];

// État de l'application
const TYPES = {
  manga: { label: 'Manga',       read: 'Tomes lus',    total: 'Collection' },
  ln:    { label: 'Light Novel', read: 'Tomes lus',    total: 'Collection' },
  anime: { label: 'Anime',       read: 'Épisodes vus', total: 'Total épisodes' }
};

// Stockage sûr : si le navigateur bloque localStorage, on garde les données en mémoire au lieu de planter
const store = (() => {
  try {
    localStorage.setItem('__t', '1'); localStorage.removeItem('__t');
    return localStorage;
  } catch (e) {
    const mem = {};
    return { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  }
})();

// Nettoie une œuvre (données chargées ou importées) pour éviter plantages et injections
function sanitizeBook(b, i) {
  if (!b || typeof b !== 'object' || typeof b.title !== 'string' || !b.title.trim()) return null;
  const total = Math.max(1, Math.floor(Number(b.total)) || 1);
  const read = Math.max(0, Math.min(total, Math.floor(Number(b.read)) || 0));
  return { ...b,
    id: String(b.id ?? Date.now() + '' + i).replace(/[^\w-]/g, ''),
    title: b.title.trim(),
    author: typeof b.author === 'string' ? b.author : '',
    type: ['manga', 'ln', 'anime'].includes(b.type) ? b.type : 'manga',
    total, read,
    color: /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '#6366f1',
    rating: Math.max(0, Math.min(5, Math.floor(Number(b.rating)) || 0)),
    image: typeof b.image === 'string' ? b.image : '',
    nextDate: /^\d{4}-\d{2}-\d{2}$/.test(b.nextDate || '') ? b.nextDate : '',
    nextNote: typeof b.nextNote === 'string' ? b.nextNote : '',
    aid: Number.isInteger(b.aid) ? b.aid : null,
    meta: b.meta && typeof b.meta === 'object' && Array.isArray(b.meta.sequels || []) ? b.meta : undefined,
    vc: b.vc && typeof b.vc === 'object' && (b.vc.u || b.vc.f) ? b.vc : undefined,
    vcm: b.vcm && typeof b.vcm === 'object' ? Object.fromEntries(Object.entries(b.vcm).filter(([k, v]) => /^\d+$/.test(k) && typeof v === 'string')) : undefined };
}
function sanitizeLibrary(list) {
  const seen = new Set();
  return list.map(sanitizeBook).filter(b => b && !seen.has(b.id) && seen.add(b.id));
}

function loadBooks() {
  try {
    const data = JSON.parse(store.getItem(STORAGE_KEY));
    return Array.isArray(data) ? sanitizeLibrary(data) : [];
  } catch (e) { return []; }
}
let books = loadBooks();
let currentImageData = ''; // Stocke l'URL ou le Base64 compressé dans la modale

// Sélecteurs DOM
const libraryGrid = document.getElementById('library-grid');
const searchInput = document.getElementById('search-input');
const filterType = document.getElementById('filter-type');
const filterStatus = document.getElementById('filter-status');
const sortBy = document.getElementById('sort-by');
const modal = document.getElementById('book-modal');
const bookForm = document.getElementById('book-form');

const imageUrlInput = document.getElementById('book-image-url');
const imageFileInput = document.getElementById('book-image-file');
const imagePreviewContainer = document.getElementById('image-preview-container');
const imagePreview = document.getElementById('image-preview');
const clearImageBtn = document.getElementById('clear-image-btn');

// Titre normalisé pour détecter les doublons (casse, accents et espaces ignorés)
function normalizeTitle(str) {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const titleInput = document.getElementById('book-title');
const titleError = document.getElementById('title-error');

function showTitleError(msg) {
  titleError.textContent = msg;
  titleError.classList.remove('hidden');
  titleInput.classList.add('input-error');
  titleInput.focus();
}

function hideTitleError() {
  titleError.classList.add('hidden');
  titleInput.classList.remove('input-error');
}

titleInput.addEventListener('input', hideTitleError);
document.getElementById('book-type').addEventListener('change', hideTitleError);

// Sauvegarde dans localStorage
function saveLibrary() {
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(books));
  } catch (e) {
    alert("Attention : l'espace de stockage local est plein. Essayez d'utiliser des liens URL pour vos images ou exportez vos données.");
  }
  render();
}

// Mise à jour des statistiques globales
function updateStats() {
  const totalSeries = books.length;
  const totalRead = books.reduce((sum, b) => sum + b.read, 0);
  const totalCollection = books.reduce((sum, b) => sum + b.total, 0);
  const completedSeries = books.filter(b => b.read >= b.total && b.total > 0).length;
  const percent = totalCollection > 0 ? Math.round((totalRead / totalCollection) * 100) : 0;

  document.getElementById('stat-series').textContent = totalSeries;
  document.getElementById('stat-volumes').textContent = `${totalRead} / ${totalCollection}`;
  document.getElementById('stat-percent').textContent = `${percent}%`;
  document.getElementById('stat-completed').textContent = completedSeries;
}

// Rendu de la grille des livres
function render() {
  updateStats();
  if (typeof renderReleases === 'function') renderReleases();
  if (typeof renderDetail === 'function') renderDetail();

  const query = normalizeTitle(searchInput.value);
  const typeVal = filterType.value;
  const statusVal = filterStatus.value;

  const filteredBooks = books.filter(book => {
    const matchesSearch = normalizeTitle(book.title).includes(query) ||
                          (book.author && normalizeTitle(book.author).includes(query));
    const matchesType = typeVal === 'all' || book.type === typeVal;
    
    let matchesStatus = true;
    if (statusVal === 'completed') matchesStatus = book.read >= book.total;
    if (statusVal === 'reading') matchesStatus = book.read > 0 && book.read < book.total;
    if (statusVal === 'planned') matchesStatus = book.read === 0;

    return matchesSearch && matchesType && matchesStatus;
  });

  const ratio = b => b.total ? b.read / b.total : 0;
  const sorters = {
    title: (a, b) => a.title.localeCompare(b.title, 'fr'),
    progress: (a, b) => ratio(b) - ratio(a),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0)
  };
  if (sorters[sortBy.value]) filteredBooks.sort(sorters[sortBy.value]);

  libraryGrid.innerHTML = '';

  if (filteredBooks.length === 0) {
    libraryGrid.innerHTML = `<div class="empty-state">Aucune œuvre trouvée. Cliquez sur "+ Ajouter une œuvre" pour commencer !</div>`;
    return;
  }

  filteredBooks.forEach(book => {
    const percent = Math.min(100, Math.round((book.read / book.total) * 100));
    const isCompleted = book.read >= book.total;
    const meta = TYPES[book.type] || TYPES.manga;
    const rating = book.rating || 0;
    const stars = [1,2,3,4,5].map(n =>
      `<button class="star ${n <= rating ? 'on' : ''}" onclick="setRating('${book.id}', ${n})" title="${n}/5" aria-label="Noter ${n} sur 5" aria-pressed="${n <= rating}">★</button>`).join('');
    const initials = book.title.slice(0, 2).toUpperCase();

    // Affichage de l'image ou d'une couverture colorée avec initiales
    const cover = coverFor(book);
    const coverVisual = cover.url
      ? `<img src="${escapeHTML(cover.url)}" alt="${escapeHTML(book.title)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
         <div class="card-cover-placeholder" style="display:none; background-color: ${escapeHTML(book.color)}">${escapeHTML(initials)}</div>`
      : `<div class="card-cover-placeholder" style="background-color: ${escapeHTML(book.color)}">${escapeHTML(initials)}</div>`;

    const card = document.createElement('article');
    card.className = 'book-card';
    card.dataset.id = book.id;
    card.innerHTML = `
      <div class="card-cover">
        ${coverVisual}
        <div class="card-overlay-top">
          <span class="badge ${book.type}">${meta.label}</span>
          <div class="card-actions-top">
            <button class="icon-btn" onclick="openEditModal('${book.id}')" title="Modifier" aria-label="Modifier ${escapeHTML(book.title)}">✏️</button>
            <button class="icon-btn delete" onclick="deleteBook('${book.id}')" title="Supprimer" aria-label="Supprimer ${escapeHTML(book.title)}">🗑️</button>
          </div>
        </div>
      </div>

      <div class="card-body">
        <div>
          <h3 class="book-title"><a class="title-link" href="#oeuvre-${book.id}">${escapeHTML(book.title)}</a></h3>
          <p class="book-author">${book.author ? escapeHTML(book.author) : 'Auteur inconnu'}</p>
          <div class="stars">${stars}</div>
          ${typeof releaseChip === 'function' ? releaseChip(book) : ''}
        </div>

        <div class="progress-section">
          <div class="progress-header">
            <span>${isCompleted ? 'Terminé 🎉' : 'Progression'}</span>
            <span>${percent}%</span>
          </div>
          <div class="progress-bar-bg">
            <div class="progress-bar-fill ${isCompleted ? 'completed' : ''}" style="width: ${percent}%"></div>
          </div>
        </div>

        <div class="volume-controls">
          <div class="control-box">
            <span class="control-label">${meta.read}</span>
            <div class="stepper">
              <button onclick="changeRead('${book.id}', -1)" aria-label="${meta.read} : moins">-</button>
              <span class="stepper-value">${book.read}</span>
              <button onclick="changeRead('${book.id}', 1)" aria-label="${meta.read} : plus">+</button>
            </div>
          </div>

          <div class="control-box">
            <span class="control-label">${meta.total}${book.locked ? ' 🔒' : ''}</span>
            <div class="stepper">
              <button onclick="changeTotal('${book.id}', -1)" ${book.locked ? 'disabled' : ''} aria-label="${meta.total} : moins">-</button>
              <span class="stepper-value">${book.total}</span>
              <button onclick="changeTotal('${book.id}', 1)" ${book.locked ? 'disabled' : ''} aria-label="${meta.total} : plus">+</button>
            </div>
          </div>
        </div>
      </div>
    `;
    // La boîte s'adapte au format de l'image (plage raisonnable)
    const coverImg = card.querySelector('.card-cover img');
    if (coverImg) {
      const fitRatio = () => {
        if (!coverImg.naturalWidth || !coverImg.naturalHeight) return;
        const r = Math.min(0.78, Math.max(0.64, coverImg.naturalWidth / coverImg.naturalHeight));
        card.querySelector('.card-cover').style.aspectRatio = String(r);
      };
      if (coverImg.complete) fitRatio(); else coverImg.addEventListener('load', fitRatio);
    }
    if (cover.vol) {
      const tag = document.createElement('span');
      tag.className = 'vol-tag';
      tag.textContent = 'Tome ' + cover.vol;
      card.querySelector('.card-cover').appendChild(tag);
    }
    libraryGrid.appendChild(card);
  });
}

// Clic sur une carte (hors boutons) : ouvre la page de détail
libraryGrid.addEventListener('click', (e) => {
  if (e.target.closest('button, a, input, select')) return;
  const card = e.target.closest('.book-card');
  if (card && card.dataset.id) location.hash = 'oeuvre-' + card.dataset.id;
});

// Compression automatique d'image locale pour économiser le localStorage
function compressImage(file, maxWidth = 600, quality = 0.8, maxHeight = 900) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        const minSide = 300;
        let ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        if (Math.max(width, height) < minSide) ratio = minSide / Math.max(width, height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve('');
      img.src = e.target.result;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

// Mise à jour de l'aperçu d'image dans la modale
function setImagePreview(src) {
  currentImageData = src || '';
  if (currentImageData) {
    imagePreview.src = currentImageData;
    imagePreviewContainer.classList.remove('hidden');
    clearImageBtn.classList.remove('hidden');
  } else {
    imagePreview.src = '';
    imagePreviewContainer.classList.add('hidden');
    clearImageBtn.classList.add('hidden');
  }
}

imageUrlInput.addEventListener('input', (e) => {
  const url = e.target.value.trim();
  imageFileInput.value = '';
  setImagePreview(url);
});

imageFileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  imageUrlInput.value = '';
  const compressedDataUrl = await compressImage(file);
  if (!compressedDataUrl) { showCoverStatus('Image illisible. Essaie un autre fichier.'); return; }
  setImagePreview(compressedDataUrl);
});

clearImageBtn.addEventListener('click', () => {
  imageUrlInput.value = '';
  imageFileInput.value = '';
  setImagePreview('');
});

// Modifier le nombre de tomes lus
window.changeRead = function(id, delta) {
  const book = books.find(b => b.id === id);
  if (!book) return;
  const prev = book.read;
  book.read = Math.max(0, Math.min(book.total, book.read + delta));
  if (book.read !== prev) {   // petit historique pour la page de détail
    const now = Date.now();
    if (!book.startedAt && book.read > 0) book.startedAt = now;
    if (book.read >= book.total) book.finishedAt = now; else delete book.finishedAt;
    book.log = [...(book.log || []).slice(-49), { t: now, r: book.read }];
  }
  saveLibrary();
};

// Modifier le nombre total de tomes dans la collection à tout moment
window.changeTotal = function(id, delta) {
  const book = books.find(b => b.id === id);
  if (!book) return;
  if (book.locked) return;
  const newTotal = Math.max(1, book.total + delta);
  book.total = newTotal;
  if (book.read > newTotal) {
    book.read = newTotal;
  }
  saveLibrary();
};

// Noter une œuvre (re-cliquer sur la même note la remet à 0)
window.setRating = function(id, n) {
  const book = books.find(b => b.id === id);
  if (!book) return;
  book.rating = book.rating === n ? 0 : n;
  saveLibrary();
};

// Libellés du formulaire selon le format choisi
function updateFormLabels() {
  const meta = TYPES[document.getElementById('book-type').value];
  document.getElementById('label-read').textContent = meta.read;
  document.getElementById('label-total').textContent = meta.total + ' *';
}
document.getElementById('book-type').addEventListener('change', updateFormLabels);

// Supprimer une œuvre
window.deleteBook = function(id) {
  if (confirm('Supprimer cette œuvre de ta bibliothèque ?')) {
    books = books.filter(b => b.id !== id);
    saveLibrary();
  }
};

// Gestion de la modale (Ajout & Édition)
function openModal() {
  modal.classList.remove('hidden');
}

function closeModal() {
  modal.classList.add('hidden');
  pendingVc = undefined;
  hideTitleError();
  showCoverStatus('');
  bookForm.reset();
  updateFormLabels();
  document.getElementById('book-id').value = '';
  document.getElementById('book-aid').value = '';
  delete document.getElementById('book-aid').dataset.alts;
  document.getElementById('book-total').readOnly = false;
  document.getElementById('aid-results').innerHTML = '';
  setImagePreview('');
}

window.openEditModal = function(id) {
  const book = books.find(b => b.id === id);
  if (!book) return;

  document.getElementById('modal-title').textContent = 'Modifier l’œuvre';
  document.getElementById('book-id').value = book.id;
  document.getElementById('book-title').value = book.title;
  document.getElementById('book-author').value = book.author || '';
  document.getElementById('book-type').value = book.type;
  document.getElementById('book-read').value = book.read;
  document.getElementById('book-total').value = book.total;
  document.getElementById('book-total').readOnly = !!book.locked;   // série verrouillée
  document.getElementById('book-color').value = book.color;
  document.getElementById('book-volcovers').checked = book.vcOn !== false;
  document.getElementById('book-rating').value = book.rating || 0;
  document.getElementById('book-aid').value = book.aid || '';
  document.getElementById('book-next-date').value = book.nextDate || '';
  document.getElementById('book-next-note').value = book.nextNote || '';
  updateFormLabels();

  if (book.image && !book.image.startsWith('data:')) {
    imageUrlInput.value = book.image;
  } else {
    imageUrlInput.value = '';
  }
  setImagePreview(book.image || '');
  openModal();
};

document.getElementById('open-modal-btn').addEventListener('click', () => {
  document.getElementById('modal-title').textContent = 'Ajouter une œuvre';
  setImagePreview('');
  openModal();
});

document.getElementById('close-modal-btn').addEventListener('click', closeModal);
document.getElementById('cancel-modal-btn').addEventListener('click', closeModal);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal(); });

// Soumission du formulaire
bookForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const id = document.getElementById('book-id').value;
  const title = document.getElementById('book-title').value.trim();
  const author = document.getElementById('book-author').value.trim();
  const type = document.getElementById('book-type').value;
  const total = Math.max(1, parseInt(document.getElementById('book-total').value, 10));
  const read = Math.max(0, Math.min(total, parseInt(document.getElementById('book-read').value, 10)));
  const color = document.getElementById('book-color').value;
  const rating = Math.max(0, Math.min(5, parseInt(document.getElementById('book-rating').value, 10) || 0));
  const aid = parseInt(document.getElementById('book-aid').value, 10) || null;
  const nextDate = document.getElementById('book-next-date').value;
  const nextNote = document.getElementById('book-next-note').value.trim();
  const vcOn = document.getElementById('book-volcovers').checked;
  // Doublon : même titre ET même format (un manga et un light novel du même nom restent autorisés)
  const duplicate = books.some(b => b.id !== id && b.type === type && normalizeTitle(b.title) === normalizeTitle(title));
  if (duplicate) {
    showTitleError(`« ${title} » existe déjà en ${(TYPES[type] || TYPES.manga).label}. Change le titre ou le format.`);
    return;
  }

  let image = currentImageData;
  if (!image) {
    const submitBtn = bookForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Recherche de la couverture…';
    image = (await fetchCover(title, type)) || '';
    submitBtn.disabled = false;
    submitBtn.textContent = 'Enregistrer';
  }

  if (id) {
    const index = books.findIndex(b => b.id === id);
    if (index !== -1) {
      books[index] = { ...books[index], title, author, type, read, total, color, image, rating, aid, nextDate, nextNote, auto: !!aid, vcOn, alts: formAlts().length ? formAlts() : books[index].alts };
    }
  } else {
    books.unshift({
      id: Date.now().toString(),
      title,
      author,
      type,
      read,
      total,
      color,
      image,
      rating,
      aid,
      nextDate,
      nextNote,
      auto: !!aid,
      vcOn,
      alts: formAlts()
    });
  }

  const savedBook = id ? books.find(b => b.id === id) : books[0];
  if (savedBook && pendingVc !== undefined) {
    savedBook.vc = pendingVc || savedBook.vc || null;
    savedBook.vcTitle = title;
    savedBook.vcV = VC_VERSION;
  }
  saveLibrary();
  closeModal();
  ensureVolumeCovers(id ? books.find(b => b.id === id) : books[0]);
  if (aid && typeof refreshReleases === 'function') refreshReleases();
});

// Filtres et recherche en temps réel
searchInput.addEventListener('input', render);
filterType.addEventListener('change', render);
filterStatus.addEventListener('change', render);
sortBy.addEventListener('change', render);

// Thème sombre / clair
if (store.getItem('mangashelf_theme') === 'dark') document.body.classList.add('dark-mode');
// Le bouton thème est géré par header-fx.js (transition circulaire + mémorisation)

// Export JSON
document.getElementById('export-btn').addEventListener('click', () => {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(books, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", "hondana_backup.json");
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
});

// Import JSON
document.getElementById('import-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const imported = JSON.parse(event.target.result);
      if (!Array.isArray(imported)) throw new Error('format');
      const clean = sanitizeLibrary(imported);
      if (!clean.length && imported.length) throw new Error('vide');
      if (!confirm(`Remplacer ta bibliothèque actuelle (${books.length} œuvre(s)) par ${clean.length} œuvre(s) importée(s) ?`)) return;
      books = clean;
      saveLibrary();
      alert('Bibliothèque importée avec succès !');
    } catch (err) {
      alert('Fichier JSON invalide.');
    }
  };
  reader.onloadend = () => { e.target.value = ''; };   // permet de réimporter le même fichier
  reader.readAsText(file);
});

// Sécurité XSS pour l'affichage texte
function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>'"]/g, tag => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[tag]));
}

// Recherche automatique de couverture (API publique AniList, sans clé)
async function fetchCover(title, type) {
  if (!title) return '';
  const query = `query($s:String,$t:MediaType,$f:[MediaFormat]){Media(search:$s,type:$t,format_in:$f,sort:SEARCH_MATCH){coverImage{extraLarge large}}}`;
  const mediaType = type === 'anime' ? 'ANIME' : 'MANGA';
  const strict = type === 'ln' ? ['NOVEL'] : type === 'manga' ? ['MANGA', 'ONE_SHOT'] : null;

  async function ask(f) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { s: title, t: mediaType, f } }),
        signal: ctrl.signal
      });
      const json = await res.json();
      const cover = json && json.data && json.data.Media && json.data.Media.coverImage;
      return cover ? (cover.extraLarge || cover.large || '') : '';
    } catch (err) {
      return '';
    } finally {
      clearTimeout(timer);
    }
  }
  const fromAnilist = (await ask(strict)) || (strict ? await ask(null) : '');
  if (fromAnilist) return fromAnilist;
  // Sources de secours (sources.js) : Jikan puis Kitsu
  return typeof fallbackCover === 'function' ? await fallbackCover(title, type) : '';
}

const coverStatus = document.getElementById('cover-status');
function showCoverStatus(msg) {
  coverStatus.textContent = msg;
  coverStatus.classList.toggle('hidden', !msg);
}

document.getElementById('auto-cover-btn').addEventListener('click', async () => {
  const title = document.getElementById('book-title').value.trim();
  if (!title) { showCoverStatus('Saisis d’abord un titre.'); return; }
  showCoverStatus('Recherche en cours…');
  const url = await fetchCover(title, document.getElementById('book-type').value);
  if (url) {
    imageUrlInput.value = url;
    imageFileInput.value = '';
    setImagePreview(url);
    showCoverStatus('Couverture trouvée. Tu peux la retirer ou en choisir une autre.');
  } else {
    showCoverStatus('Aucune couverture trouvée (titre, connexion ?). Essaie un autre titre ou importe une image.');
  }
});

// ---------- Couvertures par tome (MangaDex : une image par volume) ----------
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function volUrl(vc, n) {
  return vc.u ? vc.u[n] : `https://uploads.mangadex.org/covers/${vc.id}/${vc.f[n]}.512.jpg`;
}

function coverFor(book) {
  const map = book.vc && (book.vc.u || book.vc.f), man = book.vcm || {};
  if (book.vcOn !== false && (map || Object.keys(man).length)) {
    let n = Math.floor(book.read || 0);
    while (n >= 1 && !man[n] && !(map && map[n])) n--;
    if (n < 1 && !book.image && (man[1] || (map && map[1]))) n = 1;
    if (n >= 1) return { url: man[n] || volUrl(book.vc, n), vol: n };
  }
  return { url: book.image, vol: null };
}

// ---------- Réseau prudent ----------
// MangaDex n'autorise pas les navigateurs (pas de CORS) et bloque l'adresse IP de ceux qui insistent après une erreur 429.
// Sans relais personnel (voir relais-mangadex.js), MangaDex est donc ignoré : aucune requête n'est envoyée.
// Les autres sources sont espacées, et une erreur 429 / 403 met la source en pause automatiquement.
const COOL_KEY = 'mangashelf_cool', RELAY_KEY = 'mangashelf_relay', GB_KEY = 'mangashelf_gbkey';
const getCfg = (k) => { try { return (store.getItem(k) || '').trim(); } catch (e) { return ''; } };
const cool = (() => { try { return JSON.parse(store.getItem(COOL_KEY)) || {}; } catch (e) { return {}; } })();
const isCool = (host) => (cool[host] || 0) > Date.now();
function setCool(host, ms) { cool[host] = Date.now() + ms; try { store.setItem(COOL_KEY, JSON.stringify(cool)); } catch (e) {} }
function resetCool() { Object.keys(cool).forEach(k => delete cool[k]); try { store.setItem(COOL_KEY, '{}'); } catch (e) {} }
const lastHit = {};
let volLog = [];   // explications affichées à l'écran : quelle source a répondu quoi

async function net(host, url, gap) {   // ne lève jamais d'exception : { json } ou { err }
  if (isCool(host)) return { err: `${host} en pause (encore ${Math.ceil((cool[host] - Date.now()) / 60000)} min)` };
  const wait = Math.max(0, (lastHit[host] || 0) + gap - Date.now());
  lastHit[host] = Date.now() + wait;
  if (wait) await sleep(wait);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (res.status === 429 || res.status === 403) {
      setCool(host, res.status === 429 ? 30 * 60000 : 6 * 3600000);
      return { err: `${host} : erreur ${res.status} (trop de requêtes ou accès refusé), pause automatique` };
    }
    if (!res.ok) return { err: `${host} : erreur ${res.status}` };
    return { json: await res.json() };
  } catch (e) {
    return { err: `${host} injoignable (réseau ou blocage du navigateur)` };
  } finally { clearTimeout(timer); }
}

// Clé de comparaison tolérante : sans accents, sans ponctuation
const looseKey = (str) => normalizeTitle(str).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const VOL_RE = /(?:tome|vol(?:ume)?\.?|t\.|#)\s*0*(\d+)/i;

// undefined = source indisponible, null = introuvable, objet = trouvé. hints : { aid, alts }
async function fetchMangadexCovers(title, hints = {}) {
  const relay = getCfg(RELAY_KEY);
  if (!relay) { volLog.push('MangaDex : ignoré (aucun relais configuré)'); return undefined; }
  const get = (u) => net('mangadex', relay + (relay.includes('?') ? '&' : '?') + 'url=' + encodeURIComponent(u), 400);
  const queries = [...new Set([title, ...(hints.alts || [])].filter(Boolean).map(t => t.trim()))].slice(0, 2);
  const rating = '&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic';
  const aid = hints.aid ? String(hints.aid) : '';
  let match = null, reachable = false;

  for (const q of queries) {
    const r = await get(`https://api.mangadex.org/manga?title=${encodeURIComponent(q)}&limit=10${rating}&order[relevance]=desc`);
    if (r.err) { volLog.push('MangaDex : ' + r.err); break; }
    reachable = true;
    const key = looseKey(q), list = r.json.data || [];
    const names = (m) => [m.attributes.title, ...(m.attributes.altTitles || [])].flatMap(o => Object.values(o)).map(looseKey);
    match = (aid && list.find(m => m.attributes.links && String(m.attributes.links.al) === aid)) ||   // correspondance exacte AniList
            list.find(m => names(m).includes(key)) ||
            list.find(m => names(m).some(n => n && Math.min(n.length, key.length) >= 4 && (n.includes(key) || key.includes(n))));
    if (match) break;
  }
  if (!match) { if (reachable) volLog.push('MangaDex : série introuvable'); return reachable ? null : undefined; }

  const all = [];
  let offset = 0, total = 1;
  while (offset < total && offset < 400) {
    const r = await get(`https://api.mangadex.org/cover?manga[]=${match.id}&limit=100&offset=${offset}&order[volume]=asc`);
    if (r.err) { volLog.push('MangaDex : ' + r.err); if (!all.length) return undefined; break; }
    total = r.json.total || 0;
    (r.json.data || []).forEach(c => {
      const v = c.attributes.volume;
      if (/^\d+$/.test(v || '')) all.push({ n: String(parseInt(v, 10)), loc: c.attributes.locale, file: c.attributes.fileName });
    });
    offset += 100;
  }
  if (!all.length) { volLog.push('MangaDex : aucune couverture de tome'); return null; }

  // une seule langue d'édition pour un style cohérent : la plus complète (fr > ja > en à égalité)
  const pref = { fr: 0, ja: 1, en: 2 }, count = {};
  all.forEach(c => { count[c.loc] = (count[c.loc] || 0) + 1; });
  const best = Object.keys(count).sort((x, y) => count[y] - count[x] || (pref[x] ?? 9) - (pref[y] ?? 9))[0];
  const f = {};
  all.filter(c => c.loc === best).concat(all).forEach(c => { if (!f[c.n]) f[c.n] = c.file; });
  volLog.push(`MangaDex : ${Object.keys(f).length} couvertures`);
  return { id: match.id, f, src: 'MangaDex', last: parseInt(match.attributes.lastVolume, 10) || 0 };
}

// Google Books : un résultat par tome (le numéro est lu dans le titre). Clé API facultative (Paramètres).
async function fetchGoogleCovers(title, hints = {}) {
  const key = getCfg(GB_KEY);
  const names = [...new Set([title, ...(hints.alts || [])].filter(Boolean))].slice(0, 2);
  const u = {};
  let reached = false;
  for (const name of names) {
    const lk = looseKey(name);
    for (const start of [0, 40, 80, 120]) {
      const r = await net('google', `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent('intitle:' + name)}&maxResults=40&startIndex=${start}&printType=books${key ? '&key=' + encodeURIComponent(key) : ''}`, 900);
      if (r.err) { volLog.push('Google Books : ' + r.err); break; }
      reached = true;
      const items = r.json.items || [];
      items.forEach(it => {
        const v = it.volumeInfo || {}, full = `${v.title || ''} ${v.subtitle || ''}`;
        if (!looseKey(full).includes(lk)) return;
        const m = full.match(VOL_RE) || full.match(/(?:^|\s)0*(\d+)\s*$/);
        const img = v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail);
        if (m && img && +m[1] <= 1500 && !u[m[1]]) u[m[1]] = img.replace('http://', 'https://').replace('&edge=curl', '');
      });
      if (items.length < 40) break;
    }
    if (Object.keys(u).length >= 2) break;
  }
  if (!reached) return undefined;
  const n = Object.keys(u).length;
  volLog.push(`Google Books : ${n ? n + ' couvertures' : 'rien trouvé'}`);
  return n >= 2 ? { u, src: 'Google Books' } : null;
}

// Open Library : sans clé, autorise les navigateurs
async function fetchOpenLibraryCovers(title, hints = {}) {
  const names = [...new Set([title, ...(hints.alts || [])].filter(Boolean))].slice(0, 2);
  const u = {};
  let reached = false;
  for (const name of names) {
    const r = await net('openlibrary', `https://openlibrary.org/search.json?q=${encodeURIComponent(name)}&limit=100&fields=title,cover_i`, 1000);
    if (r.err) { volLog.push('Open Library : ' + r.err); continue; }
    reached = true;
    const lk = looseKey(name);
    (r.json.docs || []).forEach(d => {
      if (!d.cover_i || !looseKey(d.title).includes(lk)) return;
      const m = String(d.title).match(VOL_RE);
      if (m && +m[1] <= 1500 && !u[m[1]]) u[m[1]] = `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`;
    });
    if (Object.keys(u).length >= 2) break;
  }
  if (!reached) return undefined;
  const n = Object.keys(u).length;
  volLog.push(`Open Library : ${n ? n + ' couvertures' : 'rien trouvé'}`);
  return n >= 2 ? { u, src: 'Open Library' } : null;
}

// Les sources sont essayées dans l'ordre ; la première qui trouve des tomes gagne. undefined = aucune joignable
async function fetchVolumeCovers(title, hints = {}) {
  volLog = [];
  let reachable = false;
  for (const src of [fetchMangadexCovers, fetchGoogleCovers, fetchOpenLibraryCovers]) {
    const r = await src(title, hints);
    if (r) return r;
    if (r === null) reachable = true;
  }
  return reachable ? null : undefined;
}

// Dernier tome connu d'après les couvertures (= nombre de tomes sortis)
function latestVolume(vc) {
  if (!vc) return 0;
  const nums = Object.keys(vc.u || vc.f || {}).map(Number).filter(n => n > 0 && n <= 1500);
  return Math.max(0, vc.last || 0, ...nums);
}

const VC_VERSION = 3;   // changer ce numéro force une nouvelle recherche pour toutes les œuvres
function needsVolumeCovers(b) {
  if (b.type === 'anime') return false;
  if (b.vcV !== VC_VERSION || b.vcTitle !== b.title) return true;
  return !b.vc && Date.now() - (b.vcAt || 0) > 3 * 86400000;   // nouvel essai tous les 3 jours si rien trouvé
}

async function ensureVolumeCovers(book) {
  if (!book || !needsVolumeCovers(book)) return true;
  const vc = await fetchVolumeCovers(book.title, { aid: book.aid, alts: book.alts || (book.info && book.info.alts) || [] });
  if (vc === undefined) return false;   // aucune source joignable : on s'arrête, sans insister
  book.vc = vc || book.vc || null;
  book.vcTitle = book.title;
  book.vcV = VC_VERSION;
  book.vcAt = Date.now();
  saveLibrary();
  return true;
}

function formAlts() {
  try { return JSON.parse(document.getElementById('book-aid').dataset.alts || '[]'); } catch (e) { return []; }
}

// Bouton de la fenêtre d'édition : recherche forcée avec un retour visible
let pendingVc;   // undefined = inchangé
document.getElementById('vol-cover-btn').addEventListener('click', async () => {
  const title = document.getElementById('book-title').value.trim();
  if (!title) { showCoverStatus('Saisis d’abord un titre.'); return; }
  if (document.getElementById('book-type').value === 'anime') { showCoverStatus('Les animes n’ont pas de tomes.'); return; }
  showCoverStatus('Recherche des couvertures par tome…');
  const vc = await fetchVolumeCovers(title, { aid: parseInt(document.getElementById('book-aid').value, 10) || null, alts: formAlts() });
  if (vc === undefined) {
    showCoverStatus('Aucune source joignable. ' + volLog.join(' | '));
    return;
  }
  pendingVc = vc;
  if (!vc) { showCoverStatus('Aucune couverture par tome trouvée pour ce titre.'); return; }
  const nums = Object.keys(vc.u || vc.f).map(Number).sort((x, y) => x - y);
  showCoverStatus(`✅ ${nums.length} couvertures de tomes trouvées via ${vc.src} (tomes ${nums[0]} à ${nums[nums.length - 1]}). Enregistre pour les appliquer.`);
});

// Compléter les images manquantes et les couvertures par tome
document.getElementById('bulk-cover-btn').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const noImage = books.filter(b => !b.image);
  const noVol = books.filter(needsVolumeCovers);
  if (!noImage.length && !noVol.length) { alert('Toutes tes œuvres ont déjà leurs couvertures.'); return; }
  const original = btn.innerHTML;
  btn.disabled = true;
  let foundImg = 0, foundVol = 0;
  for (let i = 0; i < noImage.length; i++) {
    btn.textContent = `🖼️ ${i + 1}/${noImage.length}…`;
    const url = await fetchCover(noImage[i].title, noImage[i].type);
    if (url) { noImage[i].image = url; foundImg++; }
  }
  for (let i = 0; i < noVol.length; i++) {
    btn.textContent = `📚 ${i + 1}/${noVol.length}…`;
    if ((await ensureVolumeCovers(noVol[i])) === false) { alert('Sources indisponibles pour le moment : ' + volLog.join(' | ')); break; }
    if (noVol[i].vc) foundVol++;
    await sleep(600);
  }
  btn.innerHTML = original;
  btn.disabled = false;
  saveLibrary();
  alert(`${foundImg} couverture(s) trouvée(s) sur ${noImage.length}. ${foundVol} œuvre(s) avec couvertures par tome.`);
});

// Lancement initial
render();

// Récupère en arrière-plan les couvertures par tome des œuvres qui n'en ont pas encore
(async () => {
  await sleep(4000);   // laisse la page se charger d'abord
  for (const b of books.filter(needsVolumeCovers).slice(0, 3)) {   // 3 séries au maximum par chargement, sans insister
    if ((await ensureVolumeCovers(b)) === false) break;
    await sleep(1500);
  }
})();
