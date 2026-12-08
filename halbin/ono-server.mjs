// ==================================================================
// Halbin · serveur v2.6 — point d'entrée mince (Node 18+, zéro dépendance)
// Création GTB & CO.
//
//   ONO_BACKEND=ollama node ono-server.mjs   (local, hors ligne)
//   MISTRAL_API_KEY=... node ono-server.mjs  (en ligne)
//
// Architecture :
//   src/config.mjs   — configuration (env) + version + hash consigne
//   src/prompt.mjs   — consigne système (blocs contrat/règles/barrières/mode)
//   src/filters.mjs  — PHASE 1 : validation de la question (13 filtres)
//   src/facts.mjs    — PHASE 0 : faits vérifiés hors ligne (facts.json)
//   src/math.mjs     — PHASE 0b : comparaisons mathématiques déterministes
//   src/web.mjs      — PHASE 0c : contexte web vérifié (Wikipédia/DuckDuckGo)
//   src/engine.mjs   — parse de sortie, anti-abus, appel moteur, décision
//   src/pages.mjs    — prototype visuel (/visuel)
//   public/          — interface Halbin (page statique, servie à /)
//   tests/           — batteries de tests automatisées
//
// Endpoints :
//   GET  /        -> interface Halbin   GET /visuel -> prototype LED
//   POST /ask     {"question":"...","mode":"strict"|"pif"} -> {"answer":...}
//   GET  /health  -> état du moteur (version, prompt_sha, pour la maintenance)
// ==================================================================

import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { PORT, BACKEND, MODEL, VERSION, QUESTION_MAX_CHARS, STARTED_AT, engineReady } from "./src/config.mjs";
import { MODES, VALID, PROMPT_HASH } from "./src/prompt.mjs";
import { normalise, examineQuestion } from "./src/filters.mjs";
import { chercheFait, chercheFaitApproximatif, NB_FAITS } from "./src/facts.mjs";
import { comparaison } from "./src/math.mjs";
import { allow, decide } from "./src/engine.mjs";
import { VISUEL } from "./src/pages.mjs";

// Interface Halbin : fichiers statiques servis depuis public/ (séparés du moteur).
const PUBLIC_DIR = fileURLToPath(new URL("./public", import.meta.url));
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};
const CSP = "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self' https://fonts.gstatic.com; img-src 'self' data:";

// Cache des réponses (clé = mode + question normalisée) : une question,
// une réponse — rejouée instantanément, même si le moteur change.
const CACHE_MAX = 1000;
const cache = new Map();
function cacheGet(key) {
  if (!cache.has(key)) return undefined;
  const v = cache.get(key);
  cache.delete(key);
  cache.set(key, v); // refresh LRU
  return v;
}
function cacheSet(key, value) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, value);
}

const server = http.createServer(async (req, res) => {
  // En production : ONO_ALLOWED_ORIGIN=https://votre-domaine (CORS restreint).
  const ORIGIN = process.env.ONO_ALLOWED_ORIGIN || "*";
  const securityHeaders = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Access-Control-Allow-Origin": ORIGIN,
  };
  const send = (code, payload) => {
    res.writeHead(code, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...securityHeaders,
    });
    res.end(JSON.stringify(payload));
  };

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      ...securityHeaders,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  // Santé : la micro-app de maintenance interroge cet endpoint
  // pour connaître l'état de l'objet avant une mise à jour.
  if (req.method === "GET" && req.url === "/health") {
    send(200, {
      name: "Halbin",
      status: "en ligne",
      version: VERSION,
      prompt_sha: PROMPT_HASH,
      backend: BACKEND,
      model: MODEL,
      engine: engineReady() ? "prêt" : "absent",
      modes: MODES,
      default_mode: "strict",
      question_fermee_requise: true,
      validation: `phases 0+1 côté serveur : ${NB_FAITS} faits vérifiés + 13 filtres (v2.6)`,
      uptime_sec: Math.floor((Date.now() - STARTED_AT) / 1000),
      answers: VALID,
    });
    return;
  }

  // Interface Halbin : GET / -> public/index.html, plus ses assets statiques.
  if (req.method === "GET" && (req.url === "/" || req.url.startsWith("/halbin."))) {
    const rel = req.url === "/" ? "index.html" : decodeURIComponent(req.url.slice(1));
    const chemin = normalize(join(PUBLIC_DIR, rel));
    if (!chemin.startsWith(PUBLIC_DIR)) { send(403, { answer: "RIEN", reason: "inconnu" }); return; }
    try {
      const data = await readFile(chemin);
      res.writeHead(200, {
        "Content-Type": MIME[extname(chemin)] || "application/octet-stream",
        "Cache-Control": "no-store",
        ...securityHeaders,
        "Content-Security-Policy": CSP,
      });
      res.end(data);
    } catch {
      send(404, { answer: "RIEN", reason: "inconnu" });
    }
    return;
  }

  // Prototype visuel (forme métamorphe + 2 LED) — sans DA, pour valider
  if (req.method === "GET" && req.url === "/visuel") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(VISUEL);
    return;
  }

  if (req.method === "POST" && req.url === "/ask") {
    const ip = req.socket.remoteAddress || "inconnu";
    if (!allow(ip)) {
      send(429, { answer: "RIEN", reason: "trop de questions" });
      return;
    }

    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10_000) req.destroy(); // charge malveillante : coupe
    });
    req.on("end", async () => {
      try {
        const { question, mode } = JSON.parse(body);
        if (typeof question !== "string" || question.trim().length === 0) {
          send(200, { answer: "RIEN" });
          return;
        }
        if (question.length > QUESTION_MAX_CHARS) {
          send(200, { answer: "RIEN", reason: "question trop longue" });
          return;
        }
        const q = normalise(question);
        const m = MODES.includes(mode) ? mode : "strict";
        // PHASE 1 — validation serveur : question obligatoirement fermée,
        // précise et sans danger. Sinon RIEN, sans appel moteur.
        const blocage = examineQuestion(q, m);
        if (blocage) {
          if (process.env.ONO_DEBUG) console.error(`VALIDATION : ${blocage} — ${JSON.stringify(q)}`);
          send(200, { answer: "RIEN" });
          return;
        }
        // PHASE 0 — fait de référence vérifié : réponse immédiate, fiable,
        // hors ligne (src/facts.json, extensible à la main).
        const fait = chercheFait(q);
        if (fait) {
          if (process.env.ONO_DEBUG) console.error(`FAIT : ${fait} — ${JSON.stringify(q)}`);
          const r = { answer: fait };
          cacheSet(m + "\n" + q, r);
          send(200, r);
          return;
        }
        // PHASE 0a — fait reconnu malgré une faute de frappe (similarité) :
        // « Emanuel Macrn est-il président ? » répond comme le fait Macron.
        const approx = chercheFaitApproximatif(q);
        if (approx) {
          if (process.env.ONO_DEBUG) console.error(`FAIT~ : ${approx} — ${JSON.stringify(q)}`);
          const r = { answer: approx };
          cacheSet(m + "\n" + q, r);
          send(200, r);
          return;
        }
        // PHASE 0b — comparaison mathématique fermée (« 4 >= 4 ? »),
        // évaluée déterministement, hors moteur, dans les deux modes.
        const key = m + "\n" + q;
        const comp = comparaison(q);
        if (comp) {
          const r = { answer: comp };
          cacheSet(key, r);
          send(200, r);
          return;
        }
        // PHASE 2 — réponse cachée si déjà connue (constance + latence)
        const cached = cacheGet(key);
        if (cached) {
          send(200, cached);
          return;
        }
        const result = await decide(q, m);
        cacheSet(key, result);
        send(200, result);
      } catch {
        send(200, { answer: "RIEN" }); // requête invalide : Halbin se tait
      }
    });
    return;
  }

  send(404, { answer: "RIEN", reason: "inconnu" });
});

server.listen(PORT, () => {
  console.log(`Halbin écoute sur http://localhost:${PORT}`);
  console.log(`Régime : ${BACKEND === "ollama" ? "local (hors ligne possible)" : "en ligne"}`);
  console.log(`Moteur : ${MODEL}`);
  console.log(`Moteur prêt : ${engineReady() ? "oui" : "non (Halbin répondra RIEN)"}`);
});
