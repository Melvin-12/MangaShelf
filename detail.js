// Page de détail d'une œuvre : 3 zones (Infos / Paramètres / Carnet). Adresse : bibliotheque.html#oeuvre-<id>
(() => {
  const view = document.getElementById('view-detail');
  const mainTabs = document.querySelector('main nav.tabs');
  if (!view || !mainTabs) return;

  const DAY = 86400000;
  const COUNTRY = { JP: 'Japon', KR: 'Corée du Sud', CN: 'Chine', TW: 'Taïwan' };
  const findBook = (id) => books.find(b => b.id === id);
  const persist = () => { try { store.setItem(STORAGE_KEY, JSON.stringify(books)); } catch (e) {} };   // sans re-rendu (pour la saisie)
  const kind = (t) => (TYPES[t] || TYPES.manga).label;
  const when = (ts) => ts ? new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const aDate = (d) => !d || !d.year ? '' : (d.month && d.day ? when(new Date(d.year, d.month - 1, d.day).getTime()) : String(d.year));
  const loading = new Set();
  let currentId = null, currentTab = 'infos', diag = '';

  /* ---------- Infos depuis AniList (mises en cache dans l'œuvre) ---------- */
  const FIELDS = `id type siteUrl status format genres averageScore description(asHtml:false) startDate{year month day} endDate{year month day}
    episodes volumes chapters countryOfOrigin title{romaji english native} studios(isMain:true){nodes{name}}
    staff(sort:RELEVANCE,perPage:8){edges{role node{name{full}}}}`;

  function cleanDesc(s) {
    if (!s) return '';
    s = s.replace(/~!.*?!~/gs, '').replace(/<br\s*\/?>/gi, '\n');   // retire les spoilers et les <br>
    const text = new DOMParser().parseFromString(s, 'text/html').body.textContent || '';
    return text.replace(/\n{3,}/g, '\n\n').trim().slice(0, 2500);
  }

  async function fetchInfo(b) {
    let m = null;
    try {
      if (b.aid) {
        m = (await gql(`query($id:Int){Media(id:$id){${FIELDS}}}`, { id: b.aid })).Media;
      } else {
        const strict = b.type === 'ln' ? ['NOVEL'] : b.type === 'manga' ? ['MANGA', 'ONE_SHOT'] : null;
        m = (await gql(`query($s:String,$t:MediaType,$f:[MediaFormat]){Media(search:$s,type:$t,format_in:$f,sort:SEARCH_MATCH){${FIELDS}}}`,
          { s: b.title, t: b.type === 'anime' ? 'ANIME' : 'MANGA', f: strict })).Media;
      }
    } catch (e) {
      if (!/not found/i.test(e.message)) throw e;   // introuvable = résultat ; sinon : réseau, on réessaiera
    }
    if (!m) return { none: true, at: Date.now() };
    const studio = m.studios && m.studios.nodes && m.studios.nodes[0];
    return {
      at: Date.now(), id: m.id, url: m.siteUrl, status: m.status, format: m.format, genres: m.genres || [],
      score: m.averageScore, desc: cleanDesc(m.description), start: m.startDate, end: m.endDate,
      episodes: m.episodes, volumes: m.volumes, chapters: m.chapters, country: m.countryOfOrigin,
      native: m.title.native, romaji: m.title.romaji, studio: studio ? studio.name : '', author: mediaAuthor(m),
      alts: [m.title.english, m.title.romaji].filter(Boolean)
    };
  }

  async function ensureInfo(b) {
    if (!b || loading.has(b.id)) return;
    if (b.info && Date.now() - b.info.at < (b.info.none ? DAY : 7 * DAY)) return;
    loading.add(b.id);
    renderDetail(true);
    try {
      const info = await fetchInfo(b);
      const cur = findBook(b.id);
      if (cur) { cur.info = info; persist(); }
    } catch (e) { /* hors ligne : on garde l'ancienne fiche s'il y en a une */ }
    loading.delete(b.id);
    if (currentId === b.id) renderDetail(true);
  }

  /* ---------- Zone 1 : Infos ---------- */
  function tabInfos(b) {
    const i = b.info && !b.info.none ? b.info : null;
    const anime = b.type === 'anime';
    const facts = [];
    const add = (k, v) => { if (v) facts.push(`<div><dt>${k}</dt><dd>${escapeHTML(v)}</dd></div>`); };
    add('Format', kind(b.type));
    if (i) {
      add('Statut', STATUS_FR[i.status]);
      add('Début', aDate(i.start));
      add('Fin', i.end && i.end.year ? aDate(i.end) : '');
      if (!anime && i.volumes) add('Tomes (AniList)', String(i.volumes));
      if (!anime && i.chapters) add('Chapitres', String(i.chapters));
      if (anime && i.episodes) add('Épisodes (AniList)', String(i.episodes));
      add('Note AniList', i.score ? i.score + '/100' : '');
      add('Origine', COUNTRY[i.country] || i.country);
      add('Titre original', i.native);
      add('Titre romaji', i.romaji && i.romaji !== b.title ? i.romaji : '');
    }
    add(anime ? 'Studio' : 'Auteur', b.author || (i && (anime ? i.studio : i.author)));
    add(anime ? 'Épisodes (ma liste)' : 'Tomes (ma collection)', String(b.total));

    let synopsis;
    if (i && i.desc) synopsis = `<p class="d-synopsis">${escapeHTML(i.desc)}</p>`;
    else if (loading.has(b.id)) synopsis = '<p class="muted">Chargement des infos…</p>';
    else if (b.info && b.info.none) synopsis = '<p class="muted">Aucune fiche trouvée sur AniList pour ce titre.</p>';
    else synopsis = '<p class="muted">Infos indisponibles pour le moment (hors ligne ?). Réessaie plus tard.</p>';

    const percent = Math.min(100, Math.round((b.read / b.total) * 100));
    const links = [];
    if (i && i.url) links.push(`<a class="btn-secondary d-link" href="${escapeHTML(i.url)}" target="_blank" rel="noopener">Voir sur AniList</a>`);
    if (!b.aid && i && i.id) links.push('<button type="button" class="btn-secondary" data-act="link-al">🔗 Lier à AniList (suivre les sorties)</button>');

    return `<div class="d-grid">
      <div class="d-card wide">
        <h3>Résumé</h3>
        ${i && i.genres.length ? `<div class="d-chips">${i.genres.map(g => `<span class="chip">${escapeHTML(g)}</span>`).join('')}</div>` : ''}
        ${synopsis}
        ${i && i.desc ? '<p class="muted" style="margin-top:.6rem">Résumé fourni par AniList (en anglais).</p>' : ''}
        ${links.length ? `<div class="d-actions">${links.join('')}</div>` : ''}
      </div>
      <div class="d-card"><h3>Fiche</h3><dl class="d-facts">${facts.join('')}</dl></div>
      <div class="d-card">
        <h3>Ma progression</h3>
        <div class="progress-header"><span>${b.read} / ${b.total} ${anime ? 'épisodes vus' : 'tomes lus'}</span><span>${percent}%</span></div>
        <div class="progress-bar-bg"><div class="progress-bar-fill ${b.read >= b.total ? 'completed' : ''}" style="width:${percent}%"></div></div>
        <div class="stars" aria-label="Note : ${b.rating || 0} sur 5">${[1, 2, 3, 4, 5].map(n => `<span class="star ${n <= (b.rating || 0) ? 'on' : ''}">★</span>`).join('')}</div>
        ${typeof releaseChip === 'function' ? releaseChip(b) : ''}
      </div>
    </div>`;
  }

  /* ---------- Zone 2 : Paramètres ---------- */
  function tabParams(b) {
    const anime = b.type === 'anime';
    const n = latestVolume(b.vc);
    const nb = b.vc ? Object.keys(b.vc.u || b.vc.f).length : 0;
    const vcStatus = (b.vc ? `✅ ${nb} couvertures de tomes (via ${escapeHTML(b.vc.src)}), jusqu'au tome ${n}.`
                   : b.vcV ? 'Aucune couverture par tome trouvée pour ce titre.' : 'Pas encore cherché.') +
                   (diag ? `<br><small>${escapeHTML(diag)}</small>` : '');
    const covers = anime
      ? '<div class="d-card"><h3>Couvertures par tome</h3><p class="muted">Les animes n\'ont pas de tomes.</p></div>'
      : `<div class="d-card">
          <h3>Couvertures par tome</h3>
          <label class="d-opt"><input type="checkbox" id="opt-vc" ${b.vcOn !== false ? 'checked' : ''}><span>La couverture change selon le tome lu<small>Désactivé : la couverture principale reste affichée.</small></span></label>
          <p class="d-status" id="vc-status">${vcStatus}</p>
          <div class="d-actions">
            <button type="button" class="btn-secondary" data-act="search-vc">🔍 Chercher / réessayer</button>
            ${!b.locked && n > b.total ? `<button type="button" class="btn-secondary" data-act="use-latest">Utiliser ${n} comme nombre de tomes</button>` : ''}
          </div>
        </div>`;
    const man = b.vcm || {};
    const manual = anime ? '' : `<div class="d-card">
          <h3>Couverture d'un tome (à la main)</h3>
          <p class="d-status" style="margin:0 0 .7rem">Colle l'adresse d'une image, ou envoie un fichier. Elle s'affiche dès que tu as lu ce tome (jusqu'au suivant).</p>
          <div class="d-row"><input type="number" id="vcm-n" class="d-input" min="1" placeholder="Tome" style="width:90px"><input type="url" id="vcm-url" class="d-input" placeholder="https://… adresse de l'image" style="flex:1;min-width:180px"></div>
          <div class="d-actions"><button type="button" class="btn-secondary" data-act="vcm-add">Ajouter</button><label class="btn-secondary d-link" for="vcm-file" style="cursor:pointer">📁 Depuis l'appareil<input type="file" id="vcm-file" accept="image/*" hidden></label></div>
          ${Object.keys(man).length ? `<div class="d-chips" style="margin-top:.8rem">${Object.keys(man).sort((x, y) => x - y).map(k => `<span class="chip">Tome ${k} <button type="button" class="d-x" data-act="vcm-del" data-n="${k}" aria-label="Retirer la couverture du tome ${k}">✕</button></span>`).join('')}</div>` : ''}
        </div>`;
    const paused = Object.entries(cool).filter(([, t]) => t > Date.now()).map(([h, t]) => `${h} (${Math.ceil((t - Date.now()) / 60000)} min)`);
    const sources = anime ? '' : `<div class="d-card wide">
          <h3>Sources de couvertures (avancé)</h3>
          <p class="d-status" style="margin:0 0 .7rem">MangaDex interdit aux navigateurs de l'appeler directement : sans relais, il est ignoré. Le fichier <code>relais-mangadex.js</code> explique comment en créer un gratuitement. Une clé Google Books (gratuite) évite les erreurs « trop de requêtes ».</p>
          <div class="d-row"><label for="src-relay">Relais MangaDex</label><input type="url" id="src-relay" class="d-input" value="${escapeHTML(getCfg(RELAY_KEY))}" placeholder="https://xxx.workers.dev" style="flex:1;min-width:200px"></div>
          <div class="d-row" style="margin-top:.6rem"><label for="src-gb">Clé Google Books</label><input type="text" id="src-gb" class="d-input" value="${escapeHTML(getCfg(GB_KEY))}" placeholder="facultatif" style="flex:1;min-width:200px"></div>
          <p class="d-status">${paused.length ? '⏸️ Sources en pause : ' + escapeHTML(paused.join(', ')) : 'Aucune source en pause.'}</p>
          <div class="d-actions"><button type="button" class="btn-secondary" data-act="save-src">Enregistrer</button>${paused.length ? '<button type="button" class="btn-secondary" data-act="reset-cool">Lever les pauses</button>' : ''}</div>
        </div>`;
    return `<div class="d-grid">
      <div class="d-card">
        <h3>Nombre de ${anime ? 'épisodes' : 'tomes'}</h3>
        <label class="d-opt"><input type="checkbox" id="opt-lock" ${b.locked ? 'checked' : ''}><span>🔒 Série terminée : verrouiller le nombre<small>Les boutons − / + du total sont désactivés et la synchronisation ne le modifie plus. Décoche si une suite sort.</small></span></label>
        <p class="d-status">Actuellement : ${b.total} ${anime ? 'épisodes' : 'tomes'}.</p>
      </div>
      ${covers}
      ${manual}
      ${sources}
      <div class="d-card">
        <h3>Progression</h3>
        <div class="d-actions" style="margin-top:0">
          <button type="button" class="btn-secondary" data-act="complete">✅ Tout marquer comme ${anime ? 'vu' : 'lu'}</button>
          <button type="button" class="btn-secondary" data-act="reset">↩️ Remettre à zéro</button>
        </div>
      </div>
      <div class="d-card">
        <h3>Apparence et suivi</h3>
        <div class="d-row"><label for="opt-color">Couleur d'accentuation</label><input type="color" id="opt-color" value="${escapeHTML(b.color)}"></div>
        <p class="d-status">${b.aid ? '🔔 Lié à AniList : les sorties sont suivies.' : 'Non lié à AniList : pas de suivi automatique des sorties.'}</p>
        <div class="d-actions"><button type="button" class="btn-secondary" data-act="edit">✏️ Modifier toutes les infos</button></div>
      </div>
      <div class="d-card">
        <h3>Zone dangereuse</h3>
        <button type="button" class="btn-secondary btn-danger" data-act="delete">🗑️ Supprimer cette œuvre</button>
      </div>
    </div>`;
  }

  /* ---------- Zone 3 : Carnet (notes + historique). Idées pour la suite : citations favorites, personnages, où lire / acheter ---------- */
  function tabCarnet(b) {
    const log = (b.log || []).slice(-10).reverse();
    const unit = b.type === 'anime' ? 'épisode' : 'tome';
    return `<div class="d-grid">
      <div class="d-card wide">
        <h3>Mes notes personnelles</h3>
        <textarea class="d-notes" id="notes" placeholder="Ton avis, tes théories, où tu t'es arrêté…" aria-label="Notes personnelles">${escapeHTML(b.notes || '')}</textarea>
        <p class="d-status">Enregistré automatiquement sur cet appareil.</p>
      </div>
      <div class="d-card">
        <h3>Dates</h3>
        <dl class="d-facts">
          <div><dt>Commencé le</dt><dd>${when(b.startedAt) || '—'}</dd></div>
          <div><dt>Terminé le</dt><dd>${when(b.finishedAt) || '—'}</dd></div>
        </dl>
      </div>
      <div class="d-card">
        <h3>Historique</h3>
        ${log.length ? `<ul class="d-log">${log.map(e => `<li><span>${unit} ${e.r}</span><span class="muted">${when(e.t)}</span></li>`).join('')}</ul>`
                     : '<p class="muted">Rien pour l\'instant : l\'historique se remplit quand tu avances avec les boutons + / −.</p>'}
      </div>
    </div>`;
  }

  // Pour ajouter une zone plus tard : une ligne ici + une fonction qui renvoie du HTML (et un bloc dans onClick si besoin).
  const TABS = [
    { id: 'infos',  label: '📖 Infos',      render: tabInfos },
    { id: 'params', label: '⚙️ Paramètres', render: tabParams },
    { id: 'carnet', label: '📝 Carnet',     render: tabCarnet }
  ];

  /* ---------- Affichage ---------- */
  window.renderDetail = function (force) {
    if (!currentId) return;
    const b = findBook(currentId);
    if (!b) { hide(); return; }                       // œuvre supprimée
    const a = document.activeElement;
    if (!force && a && view.contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName)) return;   // ne pas couper une saisie
    const cover = coverFor(b).url;
    const initials = escapeHTML(b.title.slice(0, 2).toUpperCase());
    view.innerHTML = `
      <div class="detail-top">
        <button type="button" class="btn-secondary" data-act="back">← Retour à la bibliothèque</button>
        <button type="button" class="btn-secondary" data-act="edit">✏️ Modifier</button>
      </div>
      <div class="detail-head">
        <div class="detail-cover" style="background-color:${escapeHTML(b.color)}">${cover ? `<img src="${escapeHTML(cover)}" alt="" onerror="this.remove()">` : initials}</div>
        <div class="detail-title">
          <span class="badge ${b.type}">${kind(b.type)}</span>
          <h2>${escapeHTML(b.title)}</h2>
          <p class="muted">${b.author ? escapeHTML(b.author) : 'Auteur inconnu'}</p>
        </div>
      </div>
      <nav class="dtabs" role="tablist" aria-label="Catégories">
        ${TABS.map(t => `<button type="button" role="tab" class="tab ${t.id === currentTab ? 'active' : ''}" aria-selected="${t.id === currentTab}" data-tab="${t.id}">${t.label}</button>`).join('')}
      </nav>
      <div id="detail-panel" role="tabpanel">${(TABS.find(t => t.id === currentTab) || TABS[0]).render(b)}</div>`;
  };

  function show(id) {
    const changed = currentId !== id;
    currentId = id;
    if (changed) currentTab = 'infos';
    document.getElementById('view-library').classList.add('hidden');
    document.getElementById('view-releases').classList.add('hidden');
    mainTabs.classList.add('hidden');
    view.classList.remove('hidden');
    renderDetail(true);
    if (changed) scrollTo(0, 0);
    ensureInfo(findBook(id));
  }

  const _switchView = window.switchView;
  function hide() {
    if (!currentId && view.classList.contains('hidden')) return;
    currentId = null;
    view.classList.add('hidden');
    mainTabs.classList.remove('hidden');
    if (/^#oeuvre-/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    _switchView(document.querySelector('.tab.active') ? document.querySelector('.tab.active').dataset.view : 'library');
  }
  window.switchView = (name) => {   // un clic sur Bibliothèque / Sorties ferme la page de détail
    if (currentId) {
      currentId = null;
      view.classList.add('hidden');
      mainTabs.classList.remove('hidden');
      if (/^#oeuvre-/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    }
    _switchView(name);
  };

  function route() {
    const m = location.hash.match(/^#oeuvre-([\w-]+)$/);
    const b = m && findBook(m[1]);
    if (b) show(b.id); else hide();
  }

  /* ---------- Actions ---------- */
  view.addEventListener('click', async (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) { currentTab = tab.dataset.tab; renderDetail(true); return; }
    const btn = e.target.closest('[data-act]');
    const b = currentId && findBook(currentId);
    if (!btn || !b) return;
    const act = btn.dataset.act;

    if (act === 'back') { location.hash = ''; }
    else if (act === 'edit') { openEditModal(b.id); }
    else if (act === 'delete') { deleteBook(b.id); }
    else if (act === 'complete') { changeRead(b.id, b.total - b.read); }
    else if (act === 'reset') {
      if (confirm('Remettre la progression à zéro ?')) { b.read = 0; delete b.startedAt; delete b.finishedAt; b.log = []; saveLibrary(); }
    }
    else if (act === 'use-latest') { const n = latestVolume(b.vc); if (n > b.total) { b.total = n; saveLibrary(); } }
    else if (act === 'link-al') {
      b.aid = b.info.id; b.auto = true; saveLibrary();
      if (typeof refreshReleases === 'function') refreshReleases();
    }
    else if (act === 'vcm-add') {
      const n = parseInt(document.getElementById('vcm-n').value, 10), url = document.getElementById('vcm-url').value.trim();
      if (!(n >= 1)) { alert('Indique le numéro du tome.'); return; }
      if (!/^https?:\/\//i.test(url)) { alert("Colle une adresse d'image qui commence par http:// ou https://"); return; }
      b.vcm = { ...(b.vcm || {}), [n]: url }; saveLibrary();
    }
    else if (act === 'vcm-del') { if (b.vcm) { delete b.vcm[btn.dataset.n]; saveLibrary(); } }
    else if (act === 'save-src') {
      try { store.setItem(RELAY_KEY, document.getElementById('src-relay').value.trim()); store.setItem(GB_KEY, document.getElementById('src-gb').value.trim()); } catch (err) {}
      resetCool(); diag = ''; renderDetail(true);
    }
    else if (act === 'reset-cool') { resetCool(); renderDetail(true); }
    else if (act === 'search-vc') {
      const st = document.getElementById('vc-status');
      btn.disabled = true;
      st.textContent = 'Recherche en cours (quelques secondes)…';
      const vc = await fetchVolumeCovers(b.title, { aid: b.aid, alts: b.alts || (b.info && b.info.alts) || [] });
      btn.disabled = false;
      diag = volLog.join(' | ');
      if (vc === undefined) { st.innerHTML = '❌ Aucune source joignable.<br><small>' + escapeHTML(diag) + '</small>'; return; }
      const cur = findBook(b.id);
      if (cur) { cur.vc = vc || cur.vc || null; cur.vcTitle = cur.title; cur.vcV = VC_VERSION; cur.vcAt = Date.now(); saveLibrary(); }
    }
  });

  view.addEventListener('change', async (e) => {
    const b = currentId && findBook(currentId);
    if (!b) return;
    if (e.target.id === 'vcm-file') {   // couverture d'un tome envoyée depuis l'appareil
      const n = parseInt(document.getElementById('vcm-n').value, 10), file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      if (!(n >= 1)) { alert("Indique d'abord le numéro du tome."); return; }
      const data = await compressImage(file);
      if (!data) { alert('Image illisible.'); return; }
      b.vcm = { ...(b.vcm || {}), [n]: data }; saveLibrary();
      return;
    }
    if (e.target.id === 'opt-lock') { b.locked = e.target.checked; saveLibrary(); }
    else if (e.target.id === 'opt-vc') { b.vcOn = e.target.checked; saveLibrary(); }
    else if (e.target.id === 'opt-color') { b.color = e.target.value; saveLibrary(); }
  });

  let noteTimer;
  view.addEventListener('input', (e) => {
    if (e.target.id !== 'notes') return;
    const b = findBook(currentId);
    if (!b) return;
    b.notes = e.target.value;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(persist, 400);
  });

  addEventListener('hashchange', route);
  route();
})();
