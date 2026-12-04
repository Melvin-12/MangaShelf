// Sources de secours en plus d'AniList : Jikan (MyAnimeList) puis Kitsu.
// Les deux sont des API publiques, sans clé, utilisables depuis un navigateur.

async function fetchJSON(url, headers) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal });
    return res.ok ? await res.json() : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// « Miura, Kentarou » -> « Kentarou Miura »
const flipName = (n) => (n && n.includes(',') ? n.split(',').reverse().map(x => x.trim()).join(' ') : (n || ''));

async function jikanSearch(q, kind) {   // kind : 'manga' | 'ln' | 'anime'
  const endpoint = kind === 'anime' ? 'anime' : 'manga';
  const filter = kind === 'ln' ? '&type=lightnovel' : '';
  const json = await fetchJSON(`https://api.jikan.moe/v4/${endpoint}?q=${encodeURIComponent(q)}&limit=6&sfw=true${filter}`);
  return ((json && json.data) || []).map(d => ({
    source: 'MyAnimeList',
    title: d.title_english || d.title,
    type: endpoint === 'anime' ? 'anime' : (/novel/i.test(d.type || '') ? 'ln' : 'manga'),
    author: endpoint === 'anime' ? ((d.studios && d.studios[0] && d.studios[0].name) || '') : flipName(d.authors && d.authors[0] && d.authors[0].name),
    total: (endpoint === 'anime' ? d.episodes : d.volumes) || null,
    cover: (d.images && d.images.jpg && (d.images.jpg.large_image_url || d.images.jpg.image_url)) || '',
    year: (d.published && d.published.prop && d.published.prop.from && d.published.prop.from.year) ||
          (d.aired && d.aired.prop && d.aired.prop.from && d.aired.prop.from.year) || null
  }));
}

async function kitsuSearch(q, kind) {
  const endpoint = kind === 'anime' ? 'anime' : 'manga';
  const filter = kind === 'ln' ? '&filter[subtype]=novel' : '';
  const json = await fetchJSON(
    `https://kitsu.io/api/edge/${endpoint}?filter[text]=${encodeURIComponent(q)}&page[limit]=6${filter}`,
    { Accept: 'application/vnd.api+json' }
  );
  return ((json && json.data) || []).map(d => {
    const a = d.attributes || {};
    return {
      source: 'Kitsu',
      title: (a.titles && a.titles.en) || a.canonicalTitle || '',
      type: endpoint === 'anime' ? 'anime' : (a.subtype === 'novel' ? 'ln' : 'manga'),
      author: '',
      total: (endpoint === 'anime' ? a.episodeCount : a.volumeCount) || null,
      cover: (a.posterImage && (a.posterImage.large || a.posterImage.original)) || '',
      year: a.startDate ? Number(a.startDate.slice(0, 4)) : null
    };
  });
}

// type facultatif : sans type, cherche manga ET anime
async function searchFallback(q, type) {
  const kinds = type ? [type] : ['manga', 'anime'];
  let out = (await Promise.all(kinds.map(k => jikanSearch(q, k)))).flat();
  if (!out.length) out = (await Promise.all(kinds.map(k => kitsuSearch(q, k)))).flat();
  return out.filter(r => r.title).slice(0, 6);
}

// Même titre (ou titre contenu dans l'autre) : évite de remplir avec une mauvaise série
function closeEnough(a, b) {
  const x = normalizeTitle(a), y = normalizeTitle(b);
  return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x))));
}

async function fallbackCover(title, type) {
  const list = await searchFallback(title, type);
  const hit = list.find(r => r.cover && closeEnough(r.title, title));
  return hit ? hit.cover : '';
}
