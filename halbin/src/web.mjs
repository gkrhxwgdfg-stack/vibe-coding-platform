// Halbin · PHASE 0c — contexte web vérifié (hors ligne : renvoie null).
// Zéro dépendance : fetch global (Node 18+). Wikipédia FR (opensearch +
// extrait) puis DuckDuckGo Instant Answer. Le résultat n'est qu'un CONTEXTE
// pour fonder le verdict du modèle : jamais une réponse directe, et les
// barrières de filters.mjs / prompt.mjs restent prioritaires.
import { WEB_ENABLED, WEB_TIMEOUT_MS } from "./config.mjs";

const UA = { "User-Agent": "Halbin/2.6 (oracle oui/non local, contexte factuel)" };

// Transforme une question fermée en requête de recherche compacte.
function requete(q) {
  return q
    .replace(/[?¿¡!.]/g, " ")
    .replace(/\b(est-ce qu['’]?e?|est-ce que|est-ce|est-il|est-elle|a-t-il|y a-t-il|les|le|la|l['’]|un|une|des|du|de la|de|d['’]|il|elle|ils|elles|ce|cet|cette|est|sont|a|ont|mesure|font|fait|plus que|moins que|plus de|moins de|plus haut|plus grande?|plus petit|supérieur à|inférieur à)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

async function avecTimeout(promise, ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    return await promise(c.signal);
  } finally {
    clearTimeout(t);
  }
}

async function extraitWikipedia(recherche, signal) {
  if (!recherche) return null;
  // Recherche plein texte (list=search) : bien meilleure sur les requêtes
  // longues que l'opensearch sur les titres.
  const sr = await fetch(
    `https://fr.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(recherche)}&srlimit=3&srnamespace=0&format=json`,
    { headers: UA, signal }
  );
  if (!sr.ok) return null;
  const titres = ((await sr.json())?.query?.search || []).map((r) => r.title).filter(Boolean);
  for (const titre of titres) {
    const ex = await fetch(
      `https://fr.wikipedia.org/w/api.php?action=query&prop=extracts&exintro&explaintext&redirects=1&format=json&titles=${encodeURIComponent(titre)}`,
      { headers: UA, signal }
    );
    if (!ex.ok) continue;
    const pages = (await ex.json())?.query?.pages;
    const extrait = pages && Object.values(pages)[0]?.extract;
    if (!extrait) continue;
    const propre = extrait.replace(/\s+/g, " ").trim();
    // Rejette les pages d'homonymie et les extraits trop pauvres.
    if (propre.length < 120 || /peut désigner|est une page d'homonymie|may refer to/i.test(propre)) continue;
    return `Wikipédia « ${titre} » : ${propre.slice(0, 700)}`;
  }
  return null;
}

// Requêtes candidates : la question nettoyée, les noms propres (l'entité
// visée), les mots les plus longs, puis la question brute. Wikipédia
// répond mal aux longues requêtes : on essaie du plus précis au plus large.
function candidats(q) {
  const nettoyee = requete(q);
  const mots = nettoyee.split(" ").filter(Boolean);
  const liste = [];
  if (mots.length) liste.push(mots.join(" "));
  // Séquences de mots capitalisés consécutifs = noms propres probables
  // (« Tour Eiffel », « Emmanuel Macron »), sans le marqueur initial.
  const brut = q.replace(/[?¿¡!.]/g, " ")
    .replace(/^\s*(est-ce qu['’]?e?|est-ce que|est-ce|est-il|est-elle|a-t-il|y a-t-il)\s+/i, "")
    .trim();
  const seq = [];
  for (const w of brut.split(/\s+/)) {
    if (w.length > 2 && /^[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ]/.test(w)) seq.push(w);
    else { if (seq.length > 1 || (seq.length === 1 && !/^(Est|Le|La|Un|Une)$/i.test(seq[0]))) liste.push(seq.join(" ")); seq.length = 0; }
  }
  if (seq.length > 1) liste.push(seq.join(" "));
  const longs = [...mots].sort((a, b) => b.length - a.length).slice(0, 3).join(" ");
  if (longs && longs !== mots.join(" ")) liste.push(longs);
  liste.push(brut);
  return [...new Set(liste)].filter(Boolean).slice(0, 5);
}

async function wikipedia(q, signal) {
  for (const c of candidats(q)) {
    const r = await extraitWikipedia(c, signal).catch(() => null);
    if (r) return r;
  }
  return null;
}

async function duckduckgo(q, signal) {
  const r = await fetch(
    `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
    { headers: UA, signal }
  );
  if (!r.ok) return null;
  const d = await r.json();
  const morceaux = [d.AbstractText, d.Definition, d.Answer].filter(Boolean);
  for (const t of (d.RelatedTopics || [])) {
    if (t.Text) morceaux.push(t.Text);
    if (morceaux.join(" ").length > 500) break;
  }
  const txt = morceaux.join(" ").replace(/\s+/g, " ").trim();
  return txt ? txt.slice(0, 700) : null;
}

// Contexte web compact pour une question fermée, ou null (hors ligne,
// désactivé, ou rien de concluant). Ne lève jamais d'exception.
export async function chercheContexteWeb(question) {
  if (!WEB_ENABLED) return null;
  try {
    return await avecTimeout(async (signal) => {
      const w = await wikipedia(question, signal);
      if (w) return w;
      return await duckduckgo(question, signal).catch(() => null);
    }, WEB_TIMEOUT_MS);
  } catch {
    return null;
  }
}
