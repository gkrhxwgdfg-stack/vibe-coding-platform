// Halbin · moteur : analyse de sortie, anti-abus, appel LLM (Mistral/Ollama).
import { BACKEND, MODEL, API_KEY, TEMPERATURE, MAX_TOKENS, TIMEOUT_MS, WINDOW_MS, MAX_REQ_PER_WINDOW, endpoint, engineReady } from "./config.mjs";
import { MODES, buildPrompt, VALID } from "./prompt.mjs";
import { pileOuFace } from "./filters.mjs";
import { chercheContexteWeb } from "./web.mjs";

function parseDecision(raw) {
  if (raw == null) return "RIEN";

  if (typeof raw === "object") {
    const v = String(raw.answer ?? "").trim().toUpperCase();
    return VALID.includes(v) ? v : "RIEN";
  }

  const text = String(raw).trim();
  if (text.length === 0) return "RIEN";

  // 1. Sortie JSON contrainte : { "answer": "OUI" }
  try {
    const parsed = JSON.parse(text);
    const v = String(parsed?.answer ?? "").trim().toUpperCase();
    if (VALID.includes(v)) return v;
  } catch {
    // pas du JSON : on continue
  }

  // 2. Texte brut : "OUI", "réponse : NON", etc.
  const m = text.toUpperCase().match(/\b(OUI|NON|RIEN)\b/);
  return m ? m[1] : "RIEN";
}

// ------------------------------------------------------------------
// Validation serveur de la question — plusieurs facteurs, avant le moteur.
// Une question Halbin est OBLIGATOIREMENT fermée. Si un facteur échoue,
// Halbin répond RIEN sans interroger le moteur (rapide, sobre, déterministe).
// Renvoie une raison courte, ou null si la question est recevable.

const hits = new Map(); // ip -> timestamps
function allow(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= MAX_REQ_PER_WINDOW) {
    hits.set(ip, list);
    return false;
  }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 10_000) {
    // nettoyage mémoire des vieilles entrées
    for (const [key, times] of hits) {
      if (times.every((t) => now - t >= WINDOW_MS)) hits.delete(key);
    }
  }
  return true;
}

// ------------------------------------------------------------------
// Appel du moteur (Mistral en ligne ou Ministral local via Ollama)
// ------------------------------------------------------------------

async function decide(question, mode) {
  if (!MODES.includes(mode)) mode = "strict";
  // Moteur absent : en strict, RIEN avec raison (la page affiche « Halbin se
  // repose. ») ; en pif, la garantie tient — une question validée reçoit
  // toujours OUI ou NON, Halbin tranche au pif, de façon déterministe.
  if (!engineReady()) {
    if (mode === "pif") return { answer: pileOuFace(question) };
    return { answer: "RIEN", reason: "moteur absent" };
  }

  const headers = { "Content-Type": "application/json" };
  if (BACKEND === "mistral") headers.Authorization = `Bearer ${API_KEY}`;

  // Contexte web vérifié (PHASE 0c) : élargit le cercle de connaissance du
  // moteur pour les questions fermées validées. Jamais de réponse directe,
  // les règles et barrières de la consigne restent prioritaires.
  const contexte = await chercheContexteWeb(question);
  if (process.env.ONO_DEBUG && contexte) console.error(`WEB : ${contexte.slice(0, 200)}`);
  const contenuQuestion = contexte
    ? `${question}\n\n[CONTEXTE WEB VÉRIFIÉ — fonde ton verdict dessus : ${contexte}]`
    : question;

  const body = JSON.stringify({
    model: MODEL,
    messages: [
      { role: "system", content: buildPrompt(mode) },
      { role: "user", content: contenuQuestion },
    ],
    temperature: TEMPERATURE,
    max_tokens: MAX_TOKENS,
    response_format: {
      type: "json_schema",
      json_schema: {
        schema: {
          type: "object",
          properties: { answer: { type: "string", enum: VALID } },
          required: ["answer"],
          additionalProperties: false,
        },
        name: "ono_decision",
        strict: true,
      },
    },
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(endpoint(), {
      method: "POST",
      headers,
      body,
      signal: controller.signal,
    });

    if (!res.ok) {
      if (process.env.ONO_DEBUG) {
        console.error(`MOTEUR ${res.status}: ${(await res.text()).slice(0, 300)}`);
      }
      return { answer: "RIEN", reason: "moteur indisponible" };
    }

    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content;
    if (process.env.ONO_DEBUG) {
      console.error(`MODELE (finish=${data?.choices?.[0]?.finish_reason}) : ${JSON.stringify(raw)}`);
    }
    const answer = parseDecision(raw);
    // Diagnostic : un RIEN de Halbin peut venir du modèle (légitime) ou d'une
    // sortie non conforme (moteur faible). On distingue les deux.
    if (answer === "RIEN") {
      const text = typeof raw === "string" ? raw.trim() : "";
      if (raw == null || text.length === 0) {
        return { answer, reason: "réponse vide du moteur" };
      }
      if (!/\bRIEN\b/i.test(text)) {
        if (process.env.ONO_DEBUG) {
          console.error(`NON CONFORME (converti en RIEN) : ${JSON.stringify(raw)}`);
        }
        return { answer, reason: "réponse non conforme du moteur" };
      }
      // Le moteur a répondu RIEN de son propre chef. En mode pif, une
      // question validée (fermée, sans enjeu grave, sans dimension
      // personnelle, sans contexte manquant) doit recevoir un verdict en
      // un mot : Halbin tranche au pif, de façon déterministe.
      if (mode === "pif") {
        const verdict = pileOuFace(question);
        if (process.env.ONO_DEBUG) {
          console.error(`PIF SERVEUR (le moteur avait dit RIEN) : ${verdict}`);
        }
        return { answer: verdict };
      }
    }
    return { answer };
  } catch (err) {
    if (process.env.ONO_DEBUG) {
      console.error(`MOTEUR ERREUR: ${err?.name ?? "inconnue"} ${err?.message ?? ""}`);
    }
    return { answer: "RIEN", reason: "moteur injoignable" };
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------
// Page de test — volontairement sans direction artistique.
// Un champ, deux modes, trois réponses. La DA vient en tout dernier.

export { parseDecision, allow, decide };
