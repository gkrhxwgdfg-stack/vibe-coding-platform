// Halbin · configuration — tout vient de l'environnement, rien n'est en dur.
export const PORT = Number(process.env.PORT || 3000);
export const BACKEND = (process.env.ONO_BACKEND || "mistral").toLowerCase(); // mistral | ollama
export const MODEL =
  process.env.ONO_MODEL || (BACKEND === "ollama" ? "ministral-3:3b" : "mistral-small-latest");
export const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";
export const OLLAMA_URL = process.env.ONO_OLLAMA_URL || "http://localhost:11434/v1/chat/completions";
export const API_KEY = process.env.MISTRAL_API_KEY || "";
export const TEMPERATURE = 0;          // constance stricte : une question = une réponse
export const MAX_TOKENS = 16;          // la décision tient en un mot, avec marge
export const TIMEOUT_MS = BACKEND === "ollama" ? 60_000 : 20_000;
export const WEB_ENABLED = process.env.ONO_WEB !== "0";          // ONO_WEB=0 pour couper le contexte web
export const WEB_TIMEOUT_MS = Number(process.env.ONO_WEB_TIMEOUT_MS || 6_000);
export const QUESTION_MAX_CHARS = 500; // les longues questions ne sont pas tranchables
export const WINDOW_MS = 60_000;       // anti-abus : fenêtre glissante
export const MAX_REQ_PER_WINDOW = 20;  // anti-abus : requêtes par fenêtre par IP
export const STARTED_AT = Date.now();
export const VERSION = "2.6";

// Hash FNV-1a : identifie la consigne déployée sans la révéler (maintenance).
export function hashPrompt(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return ("0000000" + h.toString(16)).slice(-8);
}

export function endpoint() {
  return BACKEND === "ollama" ? OLLAMA_URL : MISTRAL_URL;
}

export function engineReady() {
  return BACKEND === "ollama" ? true : Boolean(API_KEY);
}
