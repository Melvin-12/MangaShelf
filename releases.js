// Recherche AniList + suivi des sorties (nouvel épisode, nouvelle saison, nouveau tome)
const ANILIST_URL = 'https://graphql.anilist.co';
const SYNC_KEY = 'mangashelf_last_sync';
const SYNC_EVERY_MS = 6 * 3600 * 1000;
const sequelCache = {};

async function gql(query, variables) {
  const res = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables })
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.errors) throw new Error(json.errors[0].message);
  return json.data;
}

const MEDIA_FIELDS = `id type format status episodes volumes chapters genres averageScore
  startDate{year} title{romaji english} coverImage{extraLarge large color} nextAiringEpisode{episode}
  staff(sort:RELEVANCE,perPage:8){edges{role node{name{full}}}} studios(isMain:true){nodes{name}}`;
const SEARCH_Q = `query($s:String){Page(perPage:6){media(search:$s,sort:SEARCH_MATCH){${MEDIA_FIELDS}}}}`;
const DETAIL_Q = `query($id:Int){Media(id:$id){${MEDIA_FIELDS}}}`;

const INFO_Q = `query($ids:[Int]){Page(perPage:50){media(id_in:$ids){
  id status episodes volumes nextAiringEpisode{episode airingAt}
  relations{edges{relationType node{id type format status title{romaji english}
    startDate{year month day} coverImage{large}}}}}}}`;

const mediaTitle = m => m.title.english || m.title.romaji;
const STATUS_FR = { RELEASING: 'En cours', FINISHED: 'Terminé', NOT_YET_RELEASED: 'À venir', CANCELLED: 'Annulé', HIATUS: 'En pause' };
function mediaAuthor(m) {
  const edges = (m.staff && m.staff.edges) || [];
  const creator = edges.find(e => /story|original creator/i.test(e.role || ''));
  if (creator) return creator.node.name.full;
  if (m.type === 'ANIME') {
    const studio = m.studios && m.studios.nodes && m.studios.nodes[0];
    return studio ? studio.name : '';
  }
  return edges[0] ? edges[0].node.name.full : '';
}
const mediaType = m => m.type === 'ANIME' ? 'anime' : (m.format === 'NOVEL' ? 'ln' : 'manga');

// ---------- Recherche dans la modale ----------
const aidSearch = document.getElementById('aid-search');
const aidResults = document.getElementById('aid-results');
let searchTimer, searchSeq = 0;

aidSearch.addEventListener('input', () => {
  clearTimeout(searchTimer);
  const q = aidSearch.value.trim();
  if (q.length < 2) { searchSeq++; aidResults.innerHTML = ''; return; }
  searchTimer = setTimeout(async () => {
    const seq = ++searchSeq;   // ignore les réponses d'une ancienne saisie
    aidResults.innerHTML = '<p class="muted">Recherche…</p>';
    try {
      const data = await gql(SEARCH_Q, { s: q });
      if (seq !== searchSeq) return;
      const list = data.Page.media;
      aidResults.innerHTML = '';
      if (!list.length) { await showFallbackResults(q, 'Aucun résultat sur AniList.'); return; }
      list.forEach(m => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'aid-item';
        b.innerHTML = `<img src="${escapeHTML(m.coverImage.large)}" alt="">
          <span><strong>${escapeHTML(mediaTitle(m))}</strong><br>
          <small>${mediaType(m) === 'anime' ? 'Anime' : mediaType(m) === 'ln' ? 'Light Novel' : 'Manga'}${m.startDate && m.startDate.year ? ' · ' + m.startDate.year : ''}${STATUS_FR[m.status] ? ' · ' + STATUS_FR[m.status] : ''}${m.genres && m.genres.length ? ' · ' + escapeHTML(m.genres.slice(0, 3).join(', ')) : ''}</small></span>`;
        b.addEventListener('click', () => fillFromMedia(m));
        aidResults.appendChild(b);
      });
    } catch (e) {
      if (seq !== searchSeq) return;
      await showFallbackResults(q, 'AniList indisponible.');
    }
  }, 400);
});

function fillFromMedia(m) {
  const type = mediaType(m);
  const aired = m.nextAiringEpisode ? m.nextAiringEpisode.episode - 1 : null;
  const known = type === 'anime' ? (m.episodes || aired) : m.volumes;
  const total = Math.max(1, known || (type === 'anime' ? 12 : 1));
  const author = mediaAuthor(m);
  const cover = (m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || '';
  const color = m.coverImage && m.coverImage.color;

  document.getElementById('book-title').value = mediaTitle(m);
  document.getElementById('book-type').value = type;
  document.getElementById('book-total').value = total;
  document.getElementById('book-aid').value = m.id;
  document.getElementById('book-aid').dataset.alts = JSON.stringify([m.title.english, m.title.romaji].filter(Boolean));
  if (author) document.getElementById('book-author').value = author;
  if (color) document.getElementById('book-color').value = color;
  if (cover) { imageUrlInput.value = cover; setImagePreview(cover); }
  updateFormLabels();

  const filled = ['titre', 'format'];
  if (author) filled.push(type === 'anime' ? 'studio / créateur' : 'auteur');
  if (known) filled.push(type === 'anime' ? `${known} épisodes` : `${known} tomes`);
  if (cover) filled.push('couverture');
  if (color) filled.push('couleur');
  const note = known ? '' : `<br><small>Total inconnu (série en cours) : mis à ${total}, à ajuster. Il se mettra à jour tout seul à la prochaine synchro.</small>`;
  aidResults.innerHTML = `<p class="muted">✅ Lié à AniList. Rempli : ${filled.join(', ')}. Les sorties seront suivies.${note}</p>`;
  if (!author || !known || !cover) fillGaps(m);
  if (type !== 'anime' && !known) fillVolumes(m);   // série en cours : on cherche le nombre de tomes sortis
}

// Nombre de tomes sortis, déduit des couvertures MangaDex / Google Books (ex : One Piece -> 114)
async function fillVolumes(m) {
  if (mediaType(m) === 'anime') return;
  const aidField = document.getElementById('book-aid');
  const stillHere = () => !modal.classList.contains('hidden') && aidField.value === String(m.id || '');
  aidResults.insertAdjacentHTML('beforeend', '<p class="muted vol-search">🔎 Recherche du nombre de tomes sortis…</p>');
  const vc = await fetchVolumeCovers(mediaTitle(m), { aid: m.id, alts: [m.title.romaji] });
  if (!stillHere()) return;
  const msg = aidResults.querySelector('.vol-search');
  const n = latestVolume(vc);
  const input = document.getElementById('book-total');
  if (vc) pendingVc = vc;   // les couvertures par tome seront enregistrées avec l'œuvre
  if (n > 0 && n >= (parseInt(input.value, 10) || 1)) {
    input.value = n;
    if (msg) msg.textContent = `✅ ${n} tomes sortis (via ${vc.src}), mis dans « tomes dans la collection ». Tu le mettras à jour à chaque nouveau tome.`;
  } else if (n > 0) {
    if (msg) msg.remove();
  } else if (msg) {
    msg.textContent = vc === undefined ? 'Nombre de tomes introuvable (réseau ?) : à renseigner à la main.' : 'Nombre de tomes introuvable : à renseigner à la main.';
  }
}

// ---------- Sources de secours (sources.js) ----------
async function showFallbackResults(q, why) {
  const alt = typeof searchFallback === 'function' ? await searchFallback(q) : [];
  if (aidSearch.value.trim() !== q) return;   // la saisie a changé entre-temps
  if (!alt.length) {
    aidResults.innerHTML = `<p class="muted">${why} Aucune source de secours n'a trouvé de résultat.</p>`;
    return;
  }
  aidResults.innerHTML = `<p class="muted">${why} Résultats de secours :</p>`;
  alt.forEach(item => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'aid-item';
    const label = item.type === 'anime' ? 'Anime' : item.type === 'ln' ? 'Light Novel' : 'Manga';
    b.innerHTML = `${item.cover ? `<img src="${escapeHTML(item.cover)}" alt="">` : '<span class="aid-noimg"></span>'}
      <span><strong>${escapeHTML(item.title)}</strong><br>
      <small>${label}${item.year ? ' · ' + item.year : ''} · via ${item.source}</small></span>`;
    b.addEventListener('click', () => fillFromAlt(item));
    aidResults.appendChild(b);
  });
}

function fillFromAlt(item) {
  document.getElementById('book-title').value = item.title;
  document.getElementById('book-type').value = item.type;
  document.getElementById('book-total').value = Math.max(1, item.total || (item.type === 'anime' ? 12 : 1));
  document.getElementById('book-aid').value = '';
  if (item.author) document.getElementById('book-author').value = item.author;
  if (item.cover) { imageUrlInput.value = item.cover; setImagePreview(item.cover); }
  updateFormLabels();
  const _noTotal = !item.total && item.type !== 'anime';
  aidResults.innerHTML = `<p class="muted">✅ Rempli depuis ${item.source}. Cette œuvre n'est pas liée à AniList : pas de suivi automatique des sorties.${item.total ? '' : '<br><small>Total inconnu, à ajuster à la main.</small>'}</p>`;
  if (_noTotal) fillVolumes({ id: '', type: 'MANGA', format: item.type === 'ln' ? 'NOVEL' : 'MANGA', title: { romaji: item.title } });
}

// Complète les infos manquantes d'un résultat AniList avec les sources de secours
async function fillGaps(m) {
  if (typeof searchFallback !== 'function') return;
  const title = mediaTitle(m);
  const alt = (await searchFallback(title, mediaType(m))).find(r => closeEnough(r.title, title));
  if (!alt) return;
  const added = [];
  const authorInput = document.getElementById('book-author');
  if (!authorInput.value && alt.author) { authorInput.value = alt.author; added.push('auteur'); }
  if (!currentImageData && alt.cover) { imageUrlInput.value = alt.cover; setImagePreview(alt.cover); added.push('couverture'); }
  const known = mediaType(m) === 'anime' ? (m.episodes || (m.nextAiringEpisode && m.nextAiringEpisode.episode - 1)) : m.volumes;
  if (!known && alt.total) {
    document.getElementById('book-total').value = alt.total;
    added.push(mediaType(m) === 'anime' ? `${alt.total} épisodes` : `${alt.total} tomes`);
  }
  if (added.length) aidResults.insertAdjacentHTML('beforeend', `<p class="muted">➕ Complété via ${alt.source} : ${added.join(', ')}.</p>`);
}

// ---------- Synchronisation ----------
async function refreshReleases() {
  const ids = books.filter(b => b.aid).map(b => b.aid).slice(0, 50);
  if (!ids.length) return;
  const info = document.getElementById('sync-info');
  info.textContent = 'Synchronisation…';
  try {
    const data = await gql(INFO_Q, { ids });
    data.Page.media.forEach(m => {
      const book = books.find(b => b.aid === m.id);
      if (!book) return;
      book.meta = {
        status: m.status,
        ep: m.nextAiringEpisode?.episode || null,
        at: m.nextAiringEpisode?.airingAt || null,
        sequels: m.relations.edges
          .filter(e => e.relationType === 'SEQUEL' && ['NOT_YET_RELEASED', 'RELEASING'].includes(e.node.status))
          .map(e => ({ id: e.node.id, type: e.node.type, format: e.node.format, status: e.node.status,
                       title: mediaTitle(e.node), cover: e.node.coverImage.large, date: e.node.startDate }))
      };
      if (book.auto && !book.locked) {   // met à jour le total si la série est suivie automatiquement
        const t = book.type === 'anime' ? (m.episodes || (m.nextAiringEpisode ? m.nextAiringEpisode.episode - 1 : 0)) : (m.volumes || 0);
        if (t >= 1) { book.total = t; book.read = Math.min(book.read, t); }
      }
    });
    store.setItem(SYNC_KEY, Date.now().toString());
    saveLibrary();
  } catch (e) {
    info.textContent = 'Synchronisation impossible (réseau ?)';
  }
}

// ---------- Affichage ----------
const DAY = 86400000;
function relTime(ms) {
  const d = Math.ceil((ms - Date.now()) / DAY);
  if (d < 0) return 'disponible';
  if (d === 0) return "aujourd'hui";
  if (d === 1) return 'demain';
  return `dans ${d} j`;
}
const fmtDate = ms => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' });
const sd = d => d && d.year ? new Date(d.year, (d.month || 1) - 1, d.day || 1).getTime() : null;

function buildEvents() {
  const ev = [];
  books.forEach(b => {
    if (b.meta?.at) ev.push({ ms: b.meta.at * 1000, icon: '📺', book: b, text: `Épisode ${b.meta.ep}` });
    if (b.nextDate) {
      const ms = new Date(b.nextDate + 'T00:00:00').getTime();
      ev.push({ ms, icon: '📦', book: b, text: b.nextNote || 'Prochaine sortie' });
    }
    (b.meta?.sequels || []).filter(s => !books.some(x => x.aid === s.id)).forEach(s => {
      sequelCache[s.id] = s;
      ev.push({ ms: sd(s.date), icon: '🆕', book: b, sequel: s,
                text: `${s.type === 'ANIME' ? 'Nouvelle saison / suite' : 'Suite'} : ${s.title}` });
    });
  });
  return ev.sort((a, b) => (a.ms ?? Infinity) - (b.ms ?? Infinity));
}

function renderReleases() {
  const list = document.getElementById('releases-list');
  if (!list) return;
  const ev = buildEvents();
  const soon = ev.filter(e => e.ms && e.ms > Date.now() - DAY && e.ms < Date.now() + 7 * DAY).length;
  const badge = document.getElementById('releases-count');
  badge.textContent = soon;
  badge.classList.toggle('hidden', !soon);

  const last = +store.getItem(SYNC_KEY);
  document.getElementById('sync-info').textContent = last
    ? 'Dernière synchro : ' + new Date(last).toLocaleString('fr-FR') : 'Pas encore synchronisé';

  if (!ev.length) {
    list.innerHTML = `<div class="empty-state">Aucune sortie à suivre pour l'instant.<br>
      Ajoute une œuvre via la recherche AniList (anime : prochains épisodes et suites, manga : tomes),
      ou renseigne une « prochaine sortie » à la main (ex : tome VF).</div>`;
    return;
  }
  list.innerHTML = ev.map(e => `
    <div class="release-item ${e.ms && e.ms < Date.now() - DAY ? 'out' : ''}">
      <span class="release-icon">${e.icon}</span>
      <div class="release-main">
        <strong>${escapeHTML(e.book.title)}</strong>
        <span>${escapeHTML(e.text)}</span>
      </div>
      <div class="release-when">${e.ms ? `${fmtDate(e.ms)}<br><small>${relTime(e.ms)}</small>` : '<small>Date inconnue</small>'}</div>
      ${e.sequel ? `<button class="btn-secondary" onclick="addSequel(${e.sequel.id})">+ Ajouter</button>` : ''}
    </div>`).join('');
}

function releaseChip(b) {
  const ev = [];
  if (b.meta?.at) ev.push({ ms: b.meta.at * 1000, t: `Ép. ${b.meta.ep}` });
  if (b.nextDate) ev.push({ ms: new Date(b.nextDate + 'T00:00:00').getTime(), t: b.nextNote || 'Sortie' });
  const next = ev.filter(e => e.ms > Date.now() - DAY).sort((a, z) => a.ms - z.ms)[0];
  return next ? `<span class="chip">🔔 ${escapeHTML(next.t)} · ${relTime(next.ms)}</span>` : '';
}

window.addSequel = async function (id) {
  const s = sequelCache[id];
  if (!s) return;
  switchView('library');
  document.getElementById('open-modal-btn').click();
  aidResults.innerHTML = '<p class="muted">Chargement des infos…</p>';
  let media = null;
  try { media = (await gql(DETAIL_Q, { id: s.id })).Media; } catch (e) {}
  fillFromMedia(media || { id: s.id, type: s.type, format: s.format, title: { romaji: s.title }, coverImage: { large: s.cover }, episodes: null, volumes: null });
};

// ---------- Onglets ----------
function switchView(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === name));
  document.getElementById('view-library').classList.toggle('hidden', name !== 'library');
  document.getElementById('view-releases').classList.toggle('hidden', name !== 'releases');
}
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => switchView(t.dataset.view)));
document.getElementById('refresh-btn').addEventListener('click', refreshReleases);

renderReleases();
if (Date.now() - (+store.getItem(SYNC_KEY) || 0) > SYNC_EVERY_MS) refreshReleases();
