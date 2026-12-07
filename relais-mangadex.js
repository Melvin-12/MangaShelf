// RELAIS MANGADEX (facultatif) : à déployer une seule fois sur Cloudflare Workers (gratuit).
// MangaDex interdit aux navigateurs d'appeler son API directement (pas de CORS) : ce petit relais
// fait la requête à ta place, ajoute l'autorisation CORS et garde les réponses en cache 24 h (peu de requêtes).
//
// 1. Crée un compte gratuit sur https://dash.cloudflare.com puis : Workers & Pages > Create > Worker.
// 2. Remplace le code par celui de ce fichier, puis clique sur Deploy.
// 3. Copie l'adresse du Worker (https://quelquechose.workers.dev) dans Hondana :
//    ouvre une œuvre > Paramètres > « Sources de couvertures » > Relais MangaDex > Enregistrer.
export default {
  async fetch(request) {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': '*' };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    let target;
    try { target = new URL(new URL(request.url).searchParams.get('url')); }
    catch (e) { return new Response('paramètre url manquant', { status: 400, headers: cors }); }
    if (target.hostname !== 'api.mangadex.org') return new Response('hôte refusé', { status: 403, headers: cors });   // le relais ne sert que MangaDex

    const res = await fetch(target.toString(), {
      headers: { 'User-Agent': 'Hondana-perso/1.0', Accept: 'application/json' },
      cf: { cacheTtl: 86400, cacheEverything: true }
    });
    return new Response(res.body, {
      status: res.status,
      headers: { ...cors, 'Content-Type': res.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'public, max-age=86400' }
    });
  }
};
