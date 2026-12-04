// Clé de stockage local
const STORAGE_KEY = 'mangashelf_library_v2';

// Données d'exemple initiales
const DEFAULT_BOOKS = [
  { id: '1', title: 'Berserk', author: 'Kentaro Miura', type: 'manga', read: 34, total: 42, color: '#dc2626', image: '' },
  { id: '2', title: 'Mushoku Tensei', author: 'Rifujin na Magonote', type: 'ln', read: 18, total: 26, color: '#7c3aed', image: '' },
  { id: '3', title: 'Frieren', author: 'Kanehito Yamada', type: 'manga', read: 13, total: 13, color: '#059669', image: '', rating: 5 },
  { id: '4', title: 'Dandadan', author: 'Yukinobu Tatsu', type: 'anime', read: 6, total: 12, color: '#f59e0b', image: '', rating: 4 }
];

// État de l'application
const TYPES = {
  manga: { label: 'Manga',       read: 'Tomes lus',    total: 'Collection' },
  ln:    { label: 'Light Novel', read: 'Tomes lus',    total: 'Collection' },
  anime: { label: 'Anime',       read: 'Épisodes vus', total: 'Total épisodes' }
};

function loadBooks() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(data) ? data : DEFAULT_BOOKS;
  } catch (e) { return DEFAULT_BOOKS; }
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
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

  const query = searchInput.value.toLowerCase();
  const typeVal = filterType.value;
  const statusVal = filterStatus.value;

  const filteredBooks = books.filter(book => {
    const matchesSearch = book.title.toLowerCase().includes(query) || 
                          (book.author && book.author.toLowerCase().includes(query));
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
      `<button class="star ${n <= rating ? 'on' : ''}" onclick="setRating('${book.id}', ${n})" title="${n}/5">★</button>`).join('');
    const initials = book.title.slice(0, 2).toUpperCase();

    // Affichage de l'image ou d'une couverture colorée avec initiales
    const coverVisual = book.image
      ? `<img src="${escapeHTML(book.image)}" alt="${escapeHTML(book.title)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
         <div class="card-cover-placeholder" style="display:none; background-color: ${book.color}">${escapeHTML(initials)}</div>`
      : `<div class="card-cover-placeholder" style="background-color: ${book.color}">${escapeHTML(initials)}</div>`;

    const card = document.createElement('article');
    card.className = 'book-card';
    card.innerHTML = `
      <div class="card-cover">
        ${coverVisual}
        <div class="card-overlay-top">
          <span class="badge ${book.type}">${meta.label}</span>
          <div class="card-actions-top">
            <button class="icon-btn" onclick="openEditModal('${book.id}')" title="Modifier">✏️</button>
            <button class="icon-btn delete" onclick="deleteBook('${book.id}')" title="Supprimer">🗑️</button>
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
              <button onclick="changeRead('${book.id}', -1)">-</button>
              <span class="stepper-value">${book.read}</span>
              <button onclick="changeRead('${book.id}', 1)">+</button>
            </div>
          </div>

          <div class="control-box">
            <span class="control-label">${meta.total}</span>
            <div class="stepper">
              <button onclick="changeTotal('${book.id}', -1)">-</button>
              <span class="stepper-value">${book.total}</span>
              <button onclick="changeTotal('${book.id}', 1)">+</button>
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
      img.src = e.target.result;
    };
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
      books[index] = { ...books[index], title, author, type, read, total, color, image, rating, aid, nextDate, nextNote, auto: !!aid };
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
      auto: !!aid
    });
  }

  saveLibrary();
  closeModal();
  if (aid && typeof refreshReleases === 'function') refreshReleases();
});

// Filtres et recherche en temps réel
searchInput.addEventListener('input', render);
filterType.addEventListener('change', render);
filterStatus.addEventListener('change', render);
sortBy.addEventListener('change', render);

// Thème sombre / clair
if (localStorage.getItem('mangashelf_theme') === 'dark') document.body.classList.add('dark-mode');
// Le bouton thème est géré par header-fx.js (transition circulaire + mémorisation)

// Export JSON
document.getElementById('export-btn').addEventListener('click', () => {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(books, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", "mangashelf_backup.json");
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
      if (Array.isArray(imported)) {
        books = imported;
        saveLibrary();
        alert('Bibliothèque importée avec succès !');
      }
    } catch (err) {
      alert('Fichier JSON invalide.');
    }
  };
  reader.readAsText(file);
});

// Sécurité XSS pour l'affichage texte
function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, tag => ({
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
  return (await ask(strict)) || (strict ? await ask(null) : '');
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

// Compléter toutes les œuvres qui n'ont pas encore d'image
document.getElementById('bulk-cover-btn').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const missing = books.filter(b => !b.image);
  if (missing.length === 0) { alert('Toutes tes œuvres ont déjà une couverture.'); return; }
  const original = btn.innerHTML;
  btn.disabled = true;
  let found = 0;
  for (let i = 0; i < missing.length; i++) {
    btn.textContent = `🖼️ ${i + 1}/${missing.length}…`;
    const url = await fetchCover(missing[i].title, missing[i].type);
    if (url) { missing[i].image = url; found++; }
  }
  btn.innerHTML = original;
  btn.disabled = false;
  saveLibrary();
  alert(`${found} couverture(s) trouvée(s) sur ${missing.length}.`);
});

// Lancement initial
render();
