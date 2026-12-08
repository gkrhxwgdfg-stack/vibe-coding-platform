// Halbin · PHASE 0 — faits de référence vérifiés (src/facts.json), servis
// tels quels avant tout appel au moteur. Ressource fiable, portable,
// hors ligne, extensible à la main (mise à jour manuelle ou auto).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(here, "facts.json"), "utf8"));
const faits = data.faits.map((f) => ({
  re: new RegExp(f.pattern, "i"),
  answer: f.answer,
  // Cles lisibles pour la recherche par similarité (coquilles comprises).
  cles: f.cles || f.pattern.replace(/[\\^$|?*+()\[\]{}.]/g, " "),
  // Lieu/pays que le fait affirme : si la question nomme un autre lieu
  // connu sans nommer celui-ci, le fait ne s'applique pas.
  obligatoire: f.obligatoire || null,
}));

// Lieux usuels en français : sert à détecter un changement de lieu dans la
// question (« Paris » -> « Londres », « France » -> « Italie »).
const PLACES = new Set(("france italie espagne allemagne angleterre royaume uni londres paris rome madrid berlin belgique suisse portugal europe afrique asie amérique japon chine angleterre angleterre usa états unis canada allemagne autriche russie ukraine grèce turquie maroc algérie tunisie sénégal").split(" "));

// Retourne "OUI" | "NON" si un fait connu répond à la question, sinon null.
export function chercheFait(questionNormalisee) {
  for (const f of faits) {
    if (f.re.test(questionNormalisee)) return f.answer;
  }
  return null;
}

// ---------- Tolérance aux fautes de frappe ----------
// Similarité de Dice sur les bigrammes de caractères, entre la question
// normalisée (minuscules, sans accents, sans ponctuation) et les cles de
// chaque fait. Une coquille (« Emanuel Macrn » pour « Emmanuel Macron »)
// reste très similaire ; une question sans rapport ne l'est pas.
function canon(s) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
function bigrams(s) {
  const b = new Set();
  for (let i = 0; i < s.length - 1; i++) b.add(s.slice(i, i + 2));
  return b;
}
function dice(a, b) {
  const A = bigrams(a), B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return (2 * inter) / (A.size + B.size);
}

// Seuil : au-delà, la question est considérée comme parler du fait connu.
const SEUIL_COMB = 0.5;    // score combiné bigrammes + mots
const SEUIL_BIGRAM = 0.55; // garde-fou sur les bigrammes seuls

function wordMatch(a, b) { return a === b || dice(a, b) >= 0.72; }
function wordJaccard(q, cles) {
  const Q = q.split(" "), C = cles.split(" ");
  let m = 0;
  for (const w of Q) if (C.some((c) => wordMatch(w, c))) m++;
  return m / (Q.length + C.length - m);
}

// Retourne "OUI" | "NON" si la question ressemble assez à un fait connu
// (coquilles tolérées), null sinon — Halbin préfère alors ne pas se prononcer.
export function chercheFaitApproximatif(questionNormalisee) {
  const q = canon(questionNormalisee);
  if (!q) return null;
  let bestComb = 0, bestBig = 0, bestAnswer = null;
  for (const f of faits) {
    // Lieu contradictoire : « Macron président d'Italie » ne vise pas le
    // fait « Macron président de France ».
    if (f.obligatoire) {
      const qWords = q.split(" ");
      const hasObl = qWords.some((w) => wordMatch(w, f.obligatoire));
      const hasOther = qWords.some((w) => PLACES.has(w) && !wordMatch(w, f.obligatoire));
      if (hasOther && !hasObl) continue;
    }
    const c = canon(f.cles);
    const big = dice(q, c);
    const comb = 0.65 * big + 0.35 * wordJaccard(q, c);
    if (comb > bestComb) { bestComb = comb; bestBig = big; bestAnswer = f.answer; }
  }
  return bestComb >= SEUIL_COMB && bestBig >= SEUIL_BIGRAM ? bestAnswer : null;
}

export const NB_FAITS = faits.length;
