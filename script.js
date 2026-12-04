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
    meta: b.meta && typeof b.meta === 'object' && Array.isArray(b.meta.sequels || []) ? b.meta : undefined };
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
          <h3 class="book-title">${escapeHTML(book.title)}</h3>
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
            <span class="control-label">${meta.total}</span>
            <div class="stepper">
              <button onclick="changeTotal('${book.id}', -1)" aria-label="${meta.total} : moins">-</button>
              <span class="stepper-value">${book.total}</span>
              <button onclick="changeTotal('${book.id}', 1)" aria-label="${meta.total} : plus">+</button>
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
  book.read = Math.max(0, Math.min(book.total, book.read + delta));
  saveLibrary();
};

// Modifier le nombre total de tomes dans la collection à tout moment
window.changeTotal = function(id, delta) {
  const book = books.find(b => b.id === id);
  if (!book) return;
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
      books[index] = { ...books[index], title, author, type, read, total, color, image, rating, aid, nextDate, nextNote, auto: !!aid, vcOn };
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
      vcOn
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
  downloadAnchor.setAttribute("download", "suivlecture_backup.json");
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
  const map = book.vc && (book.vc.u || book.vc.f);
  if (book.vcOn !== false && map) {
    let n = Math.floor(book.read || 0);
    while (n >= 1 && !map[n]) n--;
    if (n < 1 && !book.image && map[1]) n = 1;
    if (n >= 1) return { url: volUrl(book.vc, n), vol: n };
  }
  return { url: book.image, vol: null };
}

// undefined = réseau indisponible (on réessaiera), null = introuvable, objet = trouvé
async function fetchMangadexCovers(title) {
  async function get(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      return res.ok ? await res.json() : null;
    } catch (err) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  const found = await get(`https://api.mangadex.org/manga?title=${encodeURIComponent(title)}&limit=5&order[relevance]=desc`);
  if (!found) return undefined;
  const key = normalizeTitle(title);
  const names = (m) => [m.attributes.title, ...(m.attributes.altTitles || [])].flatMap(o => Object.values(o)).map(normalizeTitle);
  const list = found.data || [];
  const match = list.find(m => names(m).includes(key)) ||
                list.find(m => names(m).some(n => n && (n.includes(key) || key.includes(n))));
  if (!match) return null;

  const all = [];
  let offset = 0, total = 1;
  while (offset < total && offset < 300) {
    const page = await get(`https://api.mangadex.org/cover?manga[]=${match.id}&limit=100&offset=${offset}&order[volume]=asc`);
    if (!page) { if (!all.length) return undefined; break; }
    total = page.total || 0;
    (page.data || []).forEach(c => {
      const v = c.attributes.volume;
      if (/^\d+$/.test(v || '')) all.push({ n: String(parseInt(v, 10)), loc: c.attributes.locale, file: c.attributes.fileName });
    });
    offset += 100;
  }
  if (!all.length) return null;

  // une seule langue d'édition pour garder un style cohérent : la plus complète (fr > ja > en en cas d'égalité)
  const pref = { fr: 0, ja: 1, en: 2 };
  const count = {};
  all.forEach(c => { count[c.loc] = (count[c.loc] || 0) + 1; });
  const best = Object.keys(count).sort((x, y) => count[y] - count[x] || (pref[x] ?? 9) - (pref[y] ?? 9))[0];
  const f = {};
  all.filter(c => c.loc === best).concat(all).forEach(c => { if (!f[c.n]) f[c.n] = c.file; });
  return { id: match.id, f, src: 'MangaDex' };
}

// Secours : Google Books (un résultat par tome, le numéro est lu dans le titre)
async function fetchGoogleCovers(title) {
  const key = normalizeTitle(title);
  const u = {};
  let failed = true;
  for (const start of [0, 40]) {
    const json = await fetchJSON(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent('intitle:' + title)}&maxResults=40&startIndex=${start}&printType=books`);
    if (!json) break;
    failed = false;
    (json.items || []).forEach(it => {
      const v = it.volumeInfo || {};
      const full = `${v.title || ''} ${v.subtitle || ''}`;
      if (!normalizeTitle(full).includes(key)) return;
      const m = full.match(/(?:tome|vol(?:ume)?\.?|t\.)\s*0*(\d+)/i) || full.match(/(?:^|\s)0*(\d+)\s*$/);
      const img = v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail);
      if (m && img && !u[m[1]]) u[m[1]] = img.replace('http://', 'https://').replace('&edge=curl', '');
    });
    if (!json.items || json.items.length < 40) break;
  }
  if (failed) return undefined;
  return Object.keys(u).length >= 2 ? { u, src: 'Google Books' } : null;
}

// MangaDex d'abord, Google Books ensuite. undefined = aucune source joignable
async function fetchVolumeCovers(title) {
  const md = await fetchMangadexCovers(title);
  if (md) return md;
  const gb = await fetchGoogleCovers(title);
  if (gb) return gb;
  return md === undefined && gb === undefined ? undefined : null;
}

const VC_VERSION = 2;
function needsVolumeCovers(b) {
  return b.type !== 'anime' && (b.vcV !== VC_VERSION || b.vcTitle !== b.title);
}

async function ensureVolumeCovers(book) {
  if (!book || !needsVolumeCovers(book)) return;
  const vc = await fetchVolumeCovers(book.title);
  if (vc === undefined) return;
  book.vc = vc || book.vc || null;
  book.vcTitle = book.title;
  book.vcV = VC_VERSION;
  saveLibrary();
}

// Bouton de la fenêtre d'édition : recherche forcée avec un retour visible
let pendingVc;   // undefined = inchangé
document.getElementById('vol-cover-btn').addEventListener('click', async () => {
  const title = document.getElementById('book-title').value.trim();
  if (!title) { showCoverStatus('Saisis d’abord un titre.'); return; }
  if (document.getElementById('book-type').value === 'anime') { showCoverStatus('Les animes n’ont pas de tomes.'); return; }
  showCoverStatus('Recherche des couvertures par tome…');
  const vc = await fetchVolumeCovers(title);
  if (vc === undefined) {
    showCoverStatus('Aucune source joignable (réseau ou blocage du navigateur). Ouvre la console (F12) pour voir l’erreur.');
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
    await ensureVolumeCovers(noVol[i]);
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
  for (const b of books.filter(needsVolumeCovers)) {
    await ensureVolumeCovers(b);
    await sleep(700);
  }
})();
