// Page de détail d'une œuvre : 3 zones (Infos / Paramètres / Carnet). Adresse : bibliotheque.html#oeuvre-<id>
(() => {
  const view = document.getElementById('view-detail');
  const mainTabs = document.querySelector('main nav.tabs');
  if (!view || !mainTabs) return;

  const DAY = 86400000, HOUR = 3600000;
  const INFO_V = 3;   // à augmenter pour forcer le rechargement de toutes les fiches (efface d'anciens résumés faux)
  const COUNTRY = { JP: 'Japon', KR: 'Corée du Sud', CN: 'Chine', TW: 'Taïwan' };
  const STATUS = (typeof STATUS_FR !== 'undefined') ? STATUS_FR
    : { RELEASING: 'En cours', FINISHED: 'Terminé', NOT_YET_RELEASED: 'À venir', CANCELLED: 'Annulé', HIATUS: 'En pause' };
  const FORMATS_FR = { TV: 'Série TV', TV_SHORT: 'Série courte', MOVIE: 'Film', SPECIAL: 'Spécial', OVA: 'OVA', ONA: 'ONA', MUSIC: 'Clip' };
  const GENRES_FR = {
    Action: 'Action', Adventure: 'Aventure', Comedy: 'Comédie', Drama: 'Drame', Ecchi: 'Ecchi', Fantasy: 'Fantastique',
    Horror: 'Horreur', 'Mahou Shoujo': 'Mahō shōjo', Mecha: 'Mecha', Music: 'Musique', Mystery: 'Mystère',
    Psychological: 'Psychologique', Romance: 'Romance', 'Sci-Fi': 'Science-fiction', 'Slice of Life': 'Tranche de vie',
    Sports: 'Sport', Supernatural: 'Surnaturel', Thriller: 'Thriller'
  };
  const SRC_LABEL = { mal: 'MyAnimeList', al: 'AniList', wiki: 'Wikipédia' };
  const genreFr = (g) => GENRES_FR[g] || g;
  const findBook = (id) => books.find(b => b.id === id);
  const persist = () => { try { store.setItem(STORAGE_KEY, JSON.stringify(books)); } catch (e) {} };   // sans re-rendu (pour la saisie)
  const kind = (t) => (TYPES[t] || TYPES.manga).label;
  const when = (ts) => ts ? new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const aDate = (d) => !d || !d.year ? '' : (d.month && d.day ? when(new Date(d.year, d.month - 1, d.day).getTime()) : String(d.year));
  const safeUrl = (u) => /^https?:\/\//i.test(u || '') ? u : '';
  const loading = new Set();
  const translating = new Set();
  const trErrors = new Map();
  const pick = { open: false, q: '', results: null };   // panneau « ce n'est pas la bonne œuvre ? »
  let currentId = null, currentTab = 'infos';

  /* ====================================================================
     Réseau : une réponse « introuvable » (404) est un vrai résultat ;
     une panne ou un quota (429, 5xx, hors ligne) sera réessayé plus tard.
     ==================================================================== */
  async function getJSON(url, headers) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch(url, { headers, signal: ctrl.signal });
      if (res.status === 404) return { ok: true, data: null };
      if (!res.ok) return { ok: false };
      return { ok: true, data: await res.json() };
    } catch (e) {
      return { ok: false };
    } finally {
      clearTimeout(timer);
    }
  }

  /* ====================================================================
     Source 1 : AniList (identité de l'œuvre, fiche, œuvres liées, équipe)
     ==================================================================== */
  const CARD = 'id type format status episodes volumes startDate{year} title{romaji english} coverImage{medium} siteUrl averageScore';
  const FIELDS = `id idMal type siteUrl status format genres averageScore description(asHtml:false)
    startDate{year month day} endDate{year month day} episodes volumes chapters countryOfOrigin synonyms
    title{romaji english native} studios(isMain:true){nodes{id name}}
    staff(sort:RELEVANCE,perPage:10){edges{role node{id name{full}}}}
    tags{name rank isMediaSpoiler}
    characters(sort:ROLE,perPage:6){nodes{name{full} image{medium}}}
    relations{edges{relationType node{${CARD}}}}`;
  const BY_ID_Q = `query($id:Int){Media(id:$id){${FIELDS}}}`;
  const CAND_Q = `query($s:String,$t:MediaType,$f:[MediaFormat]){Page(perPage:10){media(search:$s,type:$t,format_in:$f,sort:SEARCH_MATCH){
    id popularity format startDate{year} synonyms title{romaji english native}}}}`;
  const PICK_Q = `query($s:String,$t:MediaType){Page(perPage:8){media(search:$s,type:$t,sort:SEARCH_MATCH){${CARD}}}}`;
  const WORKS_Q = `query($id:Int){Staff(id:$id){staffMedia(sort:POPULARITY_DESC,perPage:25){nodes{${CARD}}}}}`;
  const STUDIO_Q = `query($id:Int){Studio(id:$id){media(sort:POPULARITY_DESC,isMain:true,perPage:15){nodes{${CARD}}}}}`;

  const mType = (b) => b.type === 'anime' ? 'ANIME' : 'MANGA';
  const titleOf = (m) => m.title.english || m.title.romaji || m.title.native || '';

  function cleanDesc(s) {
    if (!s) return '';
    s = s.replace(/~!.*?!~/gs, '').replace(/<br\s*\/?>/gi, '\n');   // retire les spoilers et les <br>
    const text = new DOMParser().parseFromString(s, 'text/html').body.textContent || '';
    return text.replace(/\n{3,}/g, '\n\n').trim().slice(0, 2500);
  }

  // Version courte d'une œuvre, pour les listes (adaptations, autres œuvres)
  const compact = (n, relType) => ({
    t: relType || '', id: n.id, type: n.type, format: n.format, status: n.status, title: titleOf(n),
    year: n.startDate && n.startDate.year, ep: n.episodes, vol: n.volumes,
    cover: n.coverImage && n.coverImage.medium, score: n.averageScore, url: n.siteUrl
  });

  // 2 = titre identique, 1 = titre proche, 0 = rien à voir
  function nameScore(m, want) {
    const names = [m.title.english, m.title.romaji, m.title.native, ...(m.synonyms || [])].map(normalizeTitle).filter(Boolean);
    if (names.includes(want)) return 2;
    return names.some(n => Math.min(n.length, want.length) >= 4 && (n.includes(want) || want.includes(n))) ? 1 : 0;
  }

  // Cherche l'œuvre par son titre. Un résultat non vérifié n'est jamais présenté comme sûr.
  async function findByTitle(b) {
    const want = normalizeTitle(b.title);
    const formats = b.type === 'ln' ? ['NOVEL'] : b.type === 'manga' ? ['MANGA', 'ONE_SHOT'] : null;
    let list;
    try { list = (await gql(CAND_Q, { s: b.title, t: mType(b), f: formats })).Page.media; }
    catch (e) { if (/not found/i.test(e.message)) return null; throw e; }
    if (!list.length) return null;
    const scored = list.map(m => ({ m, s: nameScore(m, want) })).sort((x, y) => (y.s - x.s) || ((y.m.popularity || 0) - (x.m.popularity || 0)));
    return { id: scored[0].m.id, sure: scored[0].s > 0, cand: scored[0].m };
  }

  function creatorsOf(m) {
    const edges = (m.staff && m.staff.edges) || [];
    const find = (re) => edges.find(e => re.test(e.role || ''));
    const story = find(/story|original creator/i);
    const art = find(/\bart\b|illustration/i);
    const list = [];
    if (story) list.push({ id: story.node.id, name: story.node.name.full, role: /art/i.test(story.role) ? 'Scénario et dessin' : 'Scénario' });
    if (art && (!story || art.node.id !== story.node.id)) list.push({ id: art.node.id, name: art.node.name.full, role: 'Dessin' });
    if (!list.length && edges[0]) list.push({ id: edges[0].node.id, name: edges[0].node.name.full, role: '' });
    return list.slice(0, 2);
  }

  // Autres œuvres de l'auteur (manga / roman) ou du studio (anime)
  async function fetchWorks(m, anime, creators, studio) {
    const jobs = anime
      ? (studio ? [{ label: `Autres œuvres du studio ${studio.name}`, studio: true, id: studio.id }] : [])
      : creators.map(c => ({ label: `Autres œuvres de ${c.name}`, sub: c.role, id: c.id }));
    let ok = true;
    const out = await Promise.all(jobs.map(async (j) => {
      try {
        const d = await gql(j.studio ? STUDIO_Q : WORKS_Q, { id: j.id });
        const nodes = j.studio ? d.Studio.media.nodes : d.Staff.staffMedia.nodes;
        const seen = new Set([m.id]);
        const items = nodes.filter(n => {
          if (seen.has(n.id) || n.format === 'MUSIC') return false;
          if ((j.studio ? 'ANIME' : 'MANGA') !== n.type) return false;
          seen.add(n.id);
          return true;
        }).slice(0, 10).map(n => compact(n));
        return { label: j.label, sub: j.sub || '', items };
      } catch (e) { ok = false; return null; }
    }));
    return { ok, data: out.filter(w => w && w.items.length) };
  }

  /* ====================================================================
     Source 2 : MyAnimeList (via Jikan), le même titre grâce à l'identifiant MAL
     ==================================================================== */
  function cleanMal(s) {
    return (s || '').replace(/\r/g, '').replace(/\s*\[Written by [^\]]*\]\s*/gi, '\n').replace(/\s*\(Source:[^)]*\)\s*/gi, '\n')
      .replace(/\n{3,}/g, '\n\n').trim().slice(0, 2500);
  }

  async function fetchMal(malId, anime) {
    const r = await getJSON(`https://api.jikan.moe/v4/${anime ? 'anime' : 'manga'}/${malId}/full`);
    if (!r.ok) return { ok: false };
    const d = r.data && r.data.data;
    if (!d) return { ok: true, data: null };
    return {
      ok: true,
      data: {
        text: cleanMal(d.synopsis), url: d.url, score: d.score || null,
        mag: ((d.serializations || [])[0] || {}).name || '',
        stream: (d.streaming || []).slice(0, 4).map(s => ({ name: s.name, url: s.url }))
      }
    };
  }

  /* ====================================================================
     Source 3 : Wikipédia en français (via Wikidata, avec l'identifiant MAL)
     Un texte déjà en français, rédigé par des humains : pas de traduction nécessaire.
     ==================================================================== */
  async function fetchWiki(malId, anime) {
    const prop = anime ? 'P4086' : 'P4087';   // identifiant MyAnimeList (anime / manga) dans Wikidata
    const s = await getJSON(`https://www.wikidata.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent('haswbstatement:' + prop + '=' + malId)}&srlimit=1&format=json&origin=*`);
    if (!s.ok) return { ok: false };
    const hit = s.data && s.data.query && s.data.query.search && s.data.query.search[0];
    if (!hit) return { ok: true, data: null };
    const e = await getJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${hit.title}&props=sitelinks&sitefilter=frwiki&format=json&origin=*`);
    if (!e.ok) return { ok: false };
    const link = e.data && e.data.entities && e.data.entities[hit.title] && e.data.entities[hit.title].sitelinks;
    const title = link && link.frwiki && link.frwiki.title;
    if (!title) return { ok: true, data: null };
    const w = await getJSON(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`);
    if (!w.ok) return { ok: false };
    const d = w.data;
    if (!d || d.type !== 'standard' || !d.extract || d.extract.length < 100) return { ok: true, data: null };
    return { ok: true, data: { text: d.extract.slice(0, 2500), url: d.content_urls && d.content_urls.desktop && d.content_urls.desktop.page, title: d.title } };
  }

  // Plan B : l'œuvre n'est pas sur AniList → on cherche directement sur MyAnimeList
  async function infoFromMal(b) {
    const anime = b.type === 'anime';
    const r = await getJSON(`https://api.jikan.moe/v4/${anime ? 'anime' : 'manga'}?q=${encodeURIComponent(b.title)}&limit=6&sfw=true${b.type === 'ln' ? '&type=lightnovel' : ''}`);
    if (!r.ok) throw new Error('réseau');
    const want = normalizeTitle(b.title);
    const hit = ((r.data && r.data.data) || []).find(d =>
      [d.title, d.title_english, d.title_japanese, ...(d.titles || []).map(t => t.title)].map(normalizeTitle).includes(want));
    if (!hit) return null;
    const mal = await fetchMal(hit.mal_id, anime);
    if (!mal.ok) throw new Error('réseau');
    return {
      v: INFO_V, at: Date.now(), mal: hit.mal_id, malUrl: hit.url, genres: (hit.genres || []).map(g => g.name), malScore: mal.data && mal.data.score,
      matched: { title: hit.title_english || hit.title, format: hit.type, year: (hit.published || hit.aired || {}).prop && (hit.published || hit.aired).prop.from && (hit.published || hit.aired).prop.from.year, byLink: false },
      descs: mal.data && mal.data.text ? { mal: { text: mal.data.text, url: hit.url, lang: 'en' } } : {},
      rel: [], works: [], chars: [], tags: [], creators: [], stream: (mal.data && mal.data.stream) || [], mag: (mal.data && mal.data.mag) || ''
    };
  }

  /* ====================================================================
     Assemblage de la fiche
     ==================================================================== */
  async function fetchInfo(b) {
    const anime = b.type === 'anime';
    const fixedId = b.infoId || b.aid;
    let id = fixedId, byLink = !!fixedId, uncertain = null;

    if (!id) {
      const found = await findByTitle(b);
      if (found && found.sure) id = found.id;
      else if (found) uncertain = found.cand;
      else { const alt = await infoFromMal(b); return alt || { none: true, v: INFO_V, at: Date.now() }; }
    }
    // Titre sans correspondance sûre : on ne montre aucun résumé avant confirmation
    if (uncertain) {
      return { v: INFO_V, at: Date.now(), uncertain: { id: uncertain.id, title: titleOf(uncertain), format: uncertain.format, year: uncertain.startDate && uncertain.startDate.year } };
    }

    let m = null;
    try { m = (await gql(BY_ID_Q, { id })).Media; }
    catch (e) { if (!/not found/i.test(e.message)) throw e; }   // introuvable = résultat ; sinon : réseau, on réessaiera
    if (!m) return { none: true, v: INFO_V, at: Date.now() };

    const studioNode = m.studios && m.studios.nodes && m.studios.nodes[0];
    const creators = creatorsOf(m);
    const [mal, wiki, works] = await Promise.all([
      m.idMal ? fetchMal(m.idMal, anime) : { ok: true, data: null },
      m.idMal ? fetchWiki(m.idMal, anime) : { ok: true, data: null },
      fetchWorks(m, anime, creators, studioNode)
    ]);

    const descs = {};
    const al = cleanDesc(m.description);
    if (al) descs.al = { text: al, url: m.siteUrl, lang: 'en' };
    if (mal.data && mal.data.text) descs.mal = { text: mal.data.text, url: mal.data.url, lang: 'en' };
    if (wiki.data) descs.wiki = { text: wiki.data.text, url: wiki.data.url, lang: 'fr' };
    // garde les traductions déjà faites si le texte n'a pas changé
    const old = b.info && b.info.descs;
    if (old) Object.keys(descs).forEach(k => { if (old[k] && old[k].fr && old[k].text === descs[k].text) descs[k].fr = old[k].fr; });

    const RELS = ['ADAPTATION', 'SOURCE', 'PARENT', 'PREQUEL', 'SEQUEL', 'SIDE_STORY', 'SPIN_OFF', 'ALTERNATIVE'];
    const tags = (m.tags || []).filter(t => !t.isMediaSpoiler).sort((x, y) => y.rank - x.rank).slice(0, 8).map(t => t.name);

    return {
      v: INFO_V, at: Date.now(), partial: !mal.ok || !wiki.ok || !works.ok,
      id: m.id, mal: m.idMal || null, url: m.siteUrl, malUrl: mal.data && mal.data.url,
      status: m.status, format: m.format, genres: m.genres || [], tags, score: m.averageScore, malScore: mal.data && mal.data.score,
      descs, start: m.startDate, end: m.endDate, episodes: m.episodes, volumes: m.volumes, chapters: m.chapters, country: m.countryOfOrigin,
      native: m.title.native, romaji: m.title.romaji, studio: studioNode ? studioNode.name : '',
      author: typeof mediaAuthor === 'function' ? mediaAuthor(m) : (creators[0] ? creators[0].name : ''),
      alts: [m.title.english, m.title.romaji].filter(Boolean),
      matched: { title: titleOf(m), format: m.format, year: m.startDate && m.startDate.year, byLink },
      creators, mag: (mal.data && mal.data.mag) || '', stream: (mal.data && mal.data.stream) || [],
      rel: m.relations.edges.filter(e => RELS.includes(e.relationType)).slice(0, 16).map(e => compact(e.node, e.relationType)),
      works: works.data,
      chars: ((m.characters && m.characters.nodes) || []).map(c => ({ name: c.name.full, img: c.image && c.image.medium }))
    };
  }

  const isFresh = (i) => i && i.v === INFO_V && Date.now() - i.at < (i.none ? DAY : i.partial ? HOUR : 7 * DAY);

  async function ensureInfo(b) {
    if (!b || loading.has(b.id)) return;
    if (isFresh(b.info)) return;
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

  /* ====================================================================
     Traduction du résumé (anglais → français)
     1) traducteur intégré au navigateur (Chrome récent, rien n'est envoyé)  2) MyMemory  3) Google Traduction
     ==================================================================== */
  const decodeEntities = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };

  // Découpe en morceaux (phrases entières) pour respecter la taille limite des services
  function chunkText(text, max) {
    const out = [];
    text.split(/\n+/).map(p => p.trim()).filter(Boolean).forEach(par => {
      const sentences = par.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/g) || [par];
      let cur = '';
      sentences.forEach(s => {
        if (cur && (cur + s).length > max) { out.push({ t: cur.trim(), p: false }); cur = ''; }
        while (s.length > max) { out.push({ t: s.slice(0, max), p: false }); s = s.slice(max); }
        cur += s;
      });
      if (cur.trim()) out.push({ t: cur.trim(), p: true });   // p : dernier morceau du paragraphe
    });
    return out;
  }
  const joinChunks = (chunks, parts) => chunks.map((c, i) => parts[i] + (c.p ? '\n\n' : ' ')).join('').trim();

  async function trChrome(text) {
    if (typeof Translator === 'undefined') throw new Error('indisponible');
    const opts = { sourceLanguage: 'en', targetLanguage: 'fr' };
    // seulement si le modèle de langue est déjà installé : on ne déclenche pas un téléchargement lourd sans prévenir
    if ((await withTimeout(Translator.availability(opts), 2500)) !== 'available') throw new Error('indisponible');
    const t = await Translator.create(opts);
    return (await t.translate(text)).trim();
  }

  async function trMyMemory(text) {
    const chunks = chunkText(text, 420);
    const parts = [];
    for (const c of chunks) {
      const r = await getJSON(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(c.t)}&langpair=${encodeURIComponent('en|fr')}`);
      const d = r.ok && r.data;
      const out = d && d.responseData && d.responseData.translatedText;
      if (!out || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(out) || (d.responseStatus && Number(d.responseStatus) !== 200)) throw new Error('quota');
      parts.push(decodeEntities(out));
    }
    return joinChunks(chunks, parts);
  }

  async function trGoogle(text) {
    const chunks = chunkText(text, 1200);
    const parts = [];
    for (const c of chunks) {
      const r = await getJSON(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=fr&dt=t&q=${encodeURIComponent(c.t)}`);
      const out = r.ok && Array.isArray(r.data) && Array.isArray(r.data[0]) && r.data[0].map(x => x[0]).join('');
      if (!out) throw new Error('indisponible');
      parts.push(out);
    }
    return joinChunks(chunks, parts);
  }

  // chaque service a un temps limité : un service qui ne répond pas ne bloque pas les suivants
  const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('délai dépassé')), ms))]);

  async function translateText(text) {
    for (const [via, fn] of [['le navigateur', trChrome], ['MyMemory', trMyMemory], ['Google Traduction', trGoogle]]) {
      try {
        const out = await withTimeout(fn(text), 25000);
        if (out && out.length > 20) return { text: out, via };
      } catch (e) { /* on essaie le service suivant */ }
    }
    throw new Error('Traduction indisponible');
  }

  async function translateCurrent(b, src) {
    const key = b.id + ':' + src;
    const d = b.info && b.info.descs && b.info.descs[src];
    if (!d || translating.has(key)) return;
    translating.add(key);
    trErrors.delete(key);
    renderDetail(true);
    try {
      const r = await translateText(d.text);
      d.fr = { text: r.text, via: r.via };
      persist();
    } catch (e) { trErrors.set(key, true); }
    translating.delete(key);
    if (currentId === b.id) renderDetail(true);
  }

  function guessLang(t) {
    const en = (t.match(/\b(the|and|of|to|is|his|her|with|that|who)\b/gi) || []).length;
    const fr = (t.match(/\b(le|la|les|des|est|et|une|dans|qui|pour|que)\b/gi) || []).length;
    return fr > en ? 'fr' : 'en';
  }

  /* ====================================================================
     Zone 1 : Infos
     ==================================================================== */
  const mediaLine = (c) => {
    const p = [c.type === 'ANIME' ? 'Anime' : c.format === 'NOVEL' ? 'Light novel' : 'Manga'];
    if (c.type === 'ANIME' && FORMATS_FR[c.format]) p.push(FORMATS_FR[c.format]);
    if (c.type === 'ANIME' && c.ep) p.push(`${c.ep} ép.`);
    if (c.type !== 'ANIME' && c.vol) p.push(`${c.vol} tome${c.vol > 1 ? 's' : ''}`);
    if (c.year) p.push(String(c.year));
    if (STATUS[c.status]) p.push(STATUS[c.status]);
    return p.join(' · ');
  };
  const bookFor = (c) => books.find(x => x.aid === c.id || x.infoId === c.id);
  const allMedia = (i) => [...(i.rel || []), ...(i.works || []).flatMap(w => w.items)];

  function mediaAction(c) {
    const have = bookFor(c);
    return have
      ? `<button type="button" class="btn-secondary d-mini" data-act="open-book" data-id="${escapeHTML(have.id)}">Dans ma bibliothèque</button>`
      : `<button type="button" class="btn-secondary d-mini" data-act="add-media" data-id="${c.id}">+ Ajouter</button>`;
  }

  function relCard(c) {
    const url = safeUrl(c.url);
    return `<div class="d-rel">
      ${c.cover ? `<img src="${escapeHTML(c.cover)}" alt="" loading="lazy" onerror="this.remove()">` : '<span class="d-rel-noimg"></span>'}
      <div class="d-rel-main">
        ${url ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener">${escapeHTML(c.title)}</a>` : `<b>${escapeHTML(c.title)}</b>`}
        <span class="muted">${escapeHTML(mediaLine(c))}</span>
      </div>
      ${mediaAction(c)}
    </div>`;
  }

  function workCard(c) {
    const url = safeUrl(c.url);
    return `<div class="d-work">
      <div class="d-work-cover">${c.cover ? `<img src="${escapeHTML(c.cover)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>
      ${url ? `<a class="d-work-title" href="${escapeHTML(url)}" target="_blank" rel="noopener">${escapeHTML(c.title)}</a>` : `<b class="d-work-title">${escapeHTML(c.title)}</b>`}
      <span class="muted">${escapeHTML(mediaLine(c))}</span>
      ${mediaAction(c)}
    </div>`;
  }

  const REL_GROUPS = [
    ['Adaptation animée', r => r.t === 'ADAPTATION' && r.type === 'ANIME'],
    ['Autres adaptations', r => r.t === 'ADAPTATION' && r.type !== 'ANIME'],
    ['Œuvre originale', r => r.t === 'SOURCE'],
    ['Histoire principale', r => r.t === 'PARENT'],
    ['Avant', r => r.t === 'PREQUEL'],
    ['Suite', r => r.t === 'SEQUEL'],
    ['Histoires parallèles et spin-offs', r => r.t === 'SIDE_STORY' || r.t === 'SPIN_OFF'],
    ['Versions alternatives', r => r.t === 'ALTERNATIVE']
  ];

  function relatedCard(b, i) {
    const anime = b.type === 'anime';
    const rel = i.rel || [];
    const animeAd = rel.filter(r => r.t === 'ADAPTATION' && r.type === 'ANIME');
    let banner = '';
    if (!anime) {
      banner = animeAd.length
        ? `<p class="d-banner ok">🎬 <b>Une adaptation animée existe</b> : ${animeAd.length > 1 ? animeAd.length + ' séries ou films' : '1 série ou film'}.</p>`
        : '<p class="d-banner">🎬 Aucune adaptation animée connue (d\'après AniList).</p>';
    } else {
      const src = rel.find(r => r.t === 'SOURCE');
      if (src) banner = `<p class="d-banner ok">📚 <b>Adapté d'un ${src.format === 'NOVEL' ? 'roman' : 'manga'}</b> : ${escapeHTML(src.title)}.</p>`;
    }
    const groups = REL_GROUPS.map(([label, test]) => ({ label, items: rel.filter(test) })).filter(g => g.items.length);
    const body = groups.length
      ? groups.map(g => `<h4 class="d-sub">${g.label}</h4>${g.items.map(relCard).join('')}`).join('')
      : '<p class="muted">Aucune œuvre liée trouvée sur AniList.</p>';
    return `<div class="d-card wide"><h3>Adaptations et œuvres liées</h3>${banner}${body}</div>`;
  }

  function worksCards(i) {
    return (i.works || []).map(w => `<div class="d-card wide">
      <h3>${escapeHTML(w.label)}${w.sub ? ` <span class="muted d-role">(${escapeHTML(w.sub)})</span>` : ''}</h3>
      <div class="d-works">${w.items.map(workCard).join('')}</div>
    </div>`).join('');
  }

  function summaryCard(b, i) {
    const anime = b.type === 'anime';
    const descs = (i && i.descs) || {};
    const order = ['mal', 'al', 'wiki'].filter(k => descs[k] && descs[k].text);
    const chips = i && !i.uncertain ? [
      ...(i.genres || []).map(g => `<span class="chip">${escapeHTML(genreFr(g))}</span>`),
      ...(i.tags || []).map(t => `<span class="chip tag">${escapeHTML(t)}</span>`)
    ].join('') : '';

    let body;
    if (i && i.uncertain) {
      const u = i.uncertain;
      body = `<div class="d-warn"><b>Correspondance incertaine.</b> Je n'ai trouvé aucune fiche au titre identique à « ${escapeHTML(b.title)} ».
        La plus proche : <b>« ${escapeHTML(u.title)} »</b>${u.year ? ` (${u.year})` : ''}.
        <div class="d-actions"><button type="button" class="btn-secondary" data-act="confirm-match">✅ Oui, c'est cette œuvre</button></div></div>`;
    } else if (order.length) {
      const src = order.includes(b.descSrc) ? b.descSrc : order[0];
      const d = descs[src];
      const lang = d.lang || guessLang(d.text);
      const key = b.id + ':' + src;
      const wantFr = lang === 'en' && b.trOn;
      const isTr = translating.has(key);
      const showFr = wantFr && d.fr;
      const text = showFr ? d.fr.text : d.text;
      const srcBtns = order.length > 1
        ? `<div class="d-srcs" role="group" aria-label="Source du résumé">${order.map(k => `<button type="button" class="d-src ${k === src ? 'active' : ''}" data-act="src" data-src="${k}" aria-pressed="${k === src}">${SRC_LABEL[k]}${(descs[k].lang || 'en') === 'fr' ? ' · fr' : ''}</button>`).join('')}</div>` : '';
      let trUi = '';
      if (lang === 'en') {
        if (showFr) trUi = `<button type="button" class="btn-secondary" data-act="untranslate">Voir l'original (anglais)</button>`;
        else if (isTr || wantFr && !trErrors.has(key)) trUi = '<button type="button" class="btn-secondary" disabled>🌐 Traduction en cours…</button>';
        else trUi = `<button type="button" class="btn-secondary" data-act="translate">🌐 Traduire en français</button>`;
      }
      const srcUrl = safeUrl(d.url);
      const meta = `Source : ${SRC_LABEL[src]} (${lang === 'fr' ? 'en français' : 'en anglais'})${srcUrl ? ` · <a href="${escapeHTML(srcUrl)}" target="_blank" rel="noopener">voir la page</a>` : ''}`
        + (showFr ? `<br>Traduit automatiquement (via ${escapeHTML(d.fr.via)}) : la traduction peut contenir des erreurs.` : '');
      const trFail = trErrors.has(key) && !isTr
        ? `<p class="d-warn small">Traduction indisponible pour le moment (hors ligne ou limite atteinte). Réessaie plus tard, ou <a href="https://translate.google.com/?sl=en&tl=fr&op=translate&text=${encodeURIComponent(d.text.slice(0, 1500))}" target="_blank" rel="noopener">ouvre-la dans Google Traduction</a>.</p>` : '';
      body = `${srcBtns}<p class="d-synopsis">${escapeHTML(text)}</p>${trFail}<p class="muted d-sum-meta">${meta}</p>
        <div class="d-actions">${trUi}</div>`;
    } else if (loading.has(b.id)) {
      body = '<p class="muted">Chargement des infos…</p>';
    } else if (b.info && b.info.none) {
      body = '<p class="muted">Aucune fiche trouvée pour ce titre.</p>';
    } else if (i) {
      body = '<p class="muted">Aucun résumé disponible pour cette œuvre.</p>';
    } else {
      body = '<p class="muted">Infos indisponibles pour le moment (hors ligne ?). Réessaie plus tard.</p>';
    }

    const m = i && i.matched;
    const used = m ? `<p class="muted d-sum-meta">Fiche utilisée : <b>${escapeHTML(m.title)}</b>${m.format ? ` · ${escapeHTML(FORMATS_FR[m.format] || (m.format === 'NOVEL' ? 'Light novel' : m.format === 'MANGA' ? 'Manga' : m.format))}` : ''}${m.year ? ` · ${m.year}` : ''} (${m.byLink ? 'liée à ton œuvre' : 'trouvée par le titre'})</p>` : '';
    const links = [];
    if (i && safeUrl(i.url)) links.push(`<a class="btn-secondary d-link" href="${escapeHTML(i.url)}" target="_blank" rel="noopener">Voir sur AniList</a>`);
    if (i && safeUrl(i.malUrl)) links.push(`<a class="btn-secondary d-link" href="${escapeHTML(i.malUrl)}" target="_blank" rel="noopener">Voir sur MyAnimeList</a>`);
    if (!b.aid && i && i.id) links.push('<button type="button" class="btn-secondary" data-act="link-al">🔗 Lier à AniList (suivre les sorties)</button>');
    links.push('<button type="button" class="btn-secondary" data-act="pick-open">🔎 Ce n\'est pas la bonne œuvre ?</button>');

    const results = pick.results === null ? '' : pick.results.length
      ? pick.results.map(c => `<button type="button" class="d-pick-item" data-act="pick-use" data-id="${c.id}">
          ${c.cover ? `<img src="${escapeHTML(c.cover)}" alt="">` : '<span class="d-rel-noimg"></span>'}
          <span><b>${escapeHTML(c.title)}</b><small>${escapeHTML(mediaLine(c))}</small></span></button>`).join('')
      : '<p class="muted">Aucun résultat.</p>';
    const panel = `<div class="d-pick ${pick.open ? '' : 'hidden'}" id="pick-panel">
      <label for="pick-q">Chercher la bonne œuvre sur AniList</label>
      <input type="search" id="pick-q" value="${escapeHTML(pick.q || b.title)}" placeholder="Titre (romaji, anglais ou japonais)…" autocomplete="off">
      <div id="pick-results" class="d-pick-results">${results}</div>
    </div>`;

    return `<div class="d-card wide">
      <h3>Résumé</h3>
      ${chips ? `<div class="d-chips">${chips}</div>` : ''}
      ${body}
      ${used}
      <div class="d-actions">${links.join('')}</div>
      ${panel}
    </div>`;
  }

  function tabInfos(b) {
    const i = b.info && !b.info.none ? b.info : null;
    const anime = b.type === 'anime';
    // anciennes fiches (avant INFO_V) : on garde le résumé AniList en attendant le rechargement
    if (i && !i.v && i.desc) i.descs = { al: { text: i.desc, url: i.url, lang: 'en' } };
    const full = i && !i.uncertain;
    const fromAl = full && !!i.id;   // fiche complète d'AniList (sinon : simple résumé trouvé sur MyAnimeList)

    const facts = [];
    const add = (k, v) => { if (v) facts.push(`<div><dt>${k}</dt><dd>${escapeHTML(v)}</dd></div>`); };
    add('Format', kind(b.type));
    if (full) {
      add('Statut', STATUS[i.status]);
      add('Début', aDate(i.start));
      add('Fin', i.end && i.end.year ? aDate(i.end) : '');
      if (!anime && i.volumes) add('Tomes (AniList)', String(i.volumes));
      if (!anime && i.chapters) add('Chapitres', String(i.chapters));
      if (anime && i.episodes) add('Épisodes (AniList)', String(i.episodes));
      add('Note AniList', i.score ? i.score + '/100' : '');
      add('Note MyAnimeList', i.malScore ? i.malScore + '/10' : '');
      add('Origine', COUNTRY[i.country] || i.country);
      add('Magazine', i.mag);
      add('Titre original', i.native);
      add('Titre romaji', i.romaji && i.romaji !== b.title ? i.romaji : '');
      if ((i.creators || []).length > 1) i.creators.forEach(c => { if (c.role) add(c.role, c.name); });
    }
    add(anime ? 'Studio' : 'Auteur', b.author || (full && (anime ? i.studio : i.author)));
    add(anime ? 'Épisodes (ma liste)' : 'Tomes (ma collection)', String(b.total));
    const stream = full && (i.stream || []).filter(s => safeUrl(s.url));
    if (stream && stream.length) facts.push(`<div><dt>Où le regarder</dt><dd>${stream.map(s => `<a href="${escapeHTML(s.url)}" target="_blank" rel="noopener">${escapeHTML(s.name)}</a>`).join(', ')}</dd></div>`);

    const percent = Math.min(100, Math.round((b.read / b.total) * 100));
    const chars = fromAl && (i.chars || []).length
      ? `<div class="d-card wide"><h3>Personnages principaux</h3><div class="d-chars">${i.chars.map(c => `<div class="d-char">${c.img ? `<img src="${escapeHTML(c.img)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span>${escapeHTML(c.name)}</span></div>`).join('')}</div></div>` : '';

    return `<div class="d-grid">
      ${summaryCard(b, i)}
      ${fromAl ? relatedCard(b, i) : ''}
      <div class="d-card"><h3>Fiche</h3><dl class="d-facts">${facts.join('')}</dl></div>
      <div class="d-card">
        <h3>Ma progression</h3>
        <div class="progress-header"><span>${b.read} / ${b.total} ${anime ? 'épisodes vus' : 'tomes lus'}</span><span>${percent}%</span></div>
        <div class="progress-bar-bg"><div class="progress-bar-fill ${b.read >= b.total ? 'completed' : ''}" style="width:${percent}%"></div></div>
        <div class="stars" aria-label="Note : ${b.rating || 0} sur 5">${[1, 2, 3, 4, 5].map(n => `<span class="star ${n <= (b.rating || 0) ? 'on' : ''}">★</span>`).join('')}</div>
        ${typeof releaseChip === 'function' ? releaseChip(b) : ''}
      </div>
      ${fromAl ? worksCards(i) : ''}
      ${chars}
    </div>`;
  }

  /* ---------- Zone 2 : Paramètres ---------- */
  function tabParams(b) {
    const anime = b.type === 'anime';
    const n = latestVolume(b.vc);
    const nb = b.vc ? Object.keys(b.vc.u || b.vc.f).length : 0;
    const vcStatus = b.vc ? `✅ ${nb} couvertures de tomes (via ${escapeHTML(b.vc.src)}), jusqu'au tome ${n}.`
                   : b.vcV ? 'Aucune couverture par tome trouvée pour ce titre.' : 'Pas encore cherché.';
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
    return `<div class="d-grid">
      <div class="d-card">
        <h3>Nombre de ${anime ? 'épisodes' : 'tomes'}</h3>
        <label class="d-opt"><input type="checkbox" id="opt-lock" ${b.locked ? 'checked' : ''}><span>🔒 Série terminée : verrouiller le nombre<small>Les boutons − / + du total sont désactivés et la synchronisation ne le modifie plus. Décoche si une suite sort.</small></span></label>
        <p class="d-status">Actuellement : ${b.total} ${anime ? 'épisodes' : 'tomes'}.</p>
      </div>
      ${covers}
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
    autoTranslate(b);
  };

  // L'utilisateur a déjà choisi « traduire » pour cette œuvre : on traduit aussi la source affichée
  function autoTranslate(b) {
    if (currentTab !== 'infos' || !b.trOn || !b.info || !b.info.descs) return;
    const order = ['mal', 'al', 'wiki'].filter(k => b.info.descs[k] && b.info.descs[k].text);
    const src = order.includes(b.descSrc) ? b.descSrc : order[0];
    const d = src && b.info.descs[src];
    if (!d || (d.lang || guessLang(d.text)) !== 'en' || d.fr || trErrors.has(b.id + ':' + src) || translating.has(b.id + ':' + src)) return;
    translateCurrent(b, src);
  }

  function show(id) {
    const changed = currentId !== id;
    currentId = id;
    if (changed) { currentTab = 'infos'; pick.open = false; pick.results = null; pick.q = ''; }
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

  /* ---------- Ajouter une œuvre liée à la bibliothèque (réutilise le formulaire d'ajout du site) ---------- */
  function addMedia(id) {
    const b = findBook(currentId);
    const c = b && b.info && allMedia(b.info).find(x => x.id === id);
    if (!c) return;
    if (typeof addSequel === 'function' && typeof sequelCache !== 'undefined') {
      sequelCache[id] = { id, type: c.type, format: c.format, status: c.status, title: c.title, cover: c.cover, date: { year: c.year } };
      addSequel(id);
    } else if (safeUrl(c.url)) {
      window.open(c.url, '_blank', 'noopener');
    }
  }

  /* ---------- Recherche manuelle de la bonne fiche ---------- */
  let pickTimer, pickSeq = 0;
  function pickSearch(q) {
    clearTimeout(pickTimer);
    pick.q = q;
    const box = document.getElementById('pick-results');
    if (q.trim().length < 2) { pick.results = null; if (box) box.innerHTML = ''; return; }
    pickTimer = setTimeout(async () => {
      const seq = ++pickSeq;
      const b = findBook(currentId);
      if (!b) return;
      if (box) box.innerHTML = '<p class="muted">Recherche…</p>';
      let list = [];
      try { list = (await gql(PICK_Q, { s: q, t: mType(b) })).Page.media.map(n => compact(n)); }
      catch (e) { if (seq === pickSeq && box) box.innerHTML = '<p class="muted">Recherche impossible (réseau ?).</p>'; return; }
      if (seq !== pickSeq) return;
      pick.results = list;
      const target = document.getElementById('pick-results');
      if (!target) return;
      target.innerHTML = list.length
        ? list.map(c => `<button type="button" class="d-pick-item" data-act="pick-use" data-id="${c.id}">
            ${c.cover ? `<img src="${escapeHTML(c.cover)}" alt="">` : '<span class="d-rel-noimg"></span>'}
            <span><b>${escapeHTML(c.title)}</b><small>${escapeHTML(mediaLine(c))}</small></span></button>`).join('')
        : '<p class="muted">Aucun résultat.</p>';
    }, 350);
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
    else if (act === 'src') { b.descSrc = btn.dataset.src; persist(); renderDetail(true); }
    else if (act === 'translate') {
      b.trOn = true; persist();
      const descs = (b.info && b.info.descs) || {};
      const order = ['mal', 'al', 'wiki'].filter(k => descs[k] && descs[k].text);
      const src = order.includes(b.descSrc) ? b.descSrc : order[0];
      if (!src) return;
      trErrors.delete(b.id + ':' + src);
      translateCurrent(b, src);
    }
    else if (act === 'untranslate') { b.trOn = false; persist(); renderDetail(true); }
    else if (act === 'confirm-match') {
      if (b.info && b.info.uncertain) { b.infoId = b.info.uncertain.id; delete b.info; persist(); ensureInfo(b); }
    }
    else if (act === 'pick-open') {
      pick.open = !pick.open;
      const panel = document.getElementById('pick-panel');
      if (panel) panel.classList.toggle('hidden', !pick.open);
      if (pick.open) {
        const input = document.getElementById('pick-q');
        if (input) { input.focus(); input.select(); if (pick.results === null) pickSearch(input.value); }
      }
    }
    else if (act === 'pick-use') {
      b.infoId = Number(btn.dataset.id); delete b.info; delete b.descSrc;
      pick.open = false; pick.results = null; pick.q = '';
      persist(); ensureInfo(b);
    }
    else if (act === 'add-media') { addMedia(Number(btn.dataset.id)); }
    else if (act === 'open-book') { location.hash = '#oeuvre-' + btn.dataset.id; }
    else if (act === 'search-vc') {
      const st = document.getElementById('vc-status');
      btn.disabled = true;
      st.textContent = 'Recherche en cours (quelques secondes)…';
      const vc = await fetchVolumeCovers(b.title, { aid: b.aid, alts: b.alts || (b.info && b.info.alts) || [] });
      btn.disabled = false;
      if (vc === undefined) { st.textContent = '❌ Aucune source joignable (réseau, ou MangaDex bloque le navigateur). Réessaie plus tard.'; return; }
      const cur = findBook(b.id);
      if (cur) { cur.vc = vc || cur.vc || null; cur.vcTitle = cur.title; cur.vcV = VC_VERSION; cur.vcAt = Date.now(); saveLibrary(); }
    }
  });

  view.addEventListener('change', (e) => {
    const b = currentId && findBook(currentId);
    if (!b) return;
    if (e.target.id === 'opt-lock') { b.locked = e.target.checked; saveLibrary(); }
    else if (e.target.id === 'opt-vc') { b.vcOn = e.target.checked; saveLibrary(); }
    else if (e.target.id === 'opt-color') { b.color = e.target.value; saveLibrary(); }
  });

  let noteTimer;
  view.addEventListener('input', (e) => {
    if (e.target.id === 'pick-q') { pickSearch(e.target.value); return; }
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
