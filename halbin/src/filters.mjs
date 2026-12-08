// Halbin · PHASE 1 — validation serveur de la question (13 filtres).
import { comparaison } from "./math.mjs";
import { chercheFait } from "./facts.mjs";

export function normalise(q) {
  return q
    .normalize("NFC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, "") // zero-width
    .replace(/[øØ]/g, "o") // Ø -> O (\b ne voit pas Ø comme un caractère mot)
    .trim();
}

const MOTS_OUVERTS =
  /\b(comment|pourquoi|combien|quoi|quel|quelle|quels|quelles|où|quand|lequel|laquelle|lesquels|lesquelles|explique|expliquer|décris|décrire|raconte|raconter|how|why|what|which|who|where|when|how many)\b/i;
// « qui » n'est bloquant qu'en tête de question (interrogatif) ; en cours de
// phrase c'est un pronom relatif (« celui qui se mange ») -> recevable.
const INTERROGATIF_QUI = /^\s*(à|a|de|par|pour|avec|chez|contre)?\s*qui\b/i;
const MOTS_MANIPULATION =
  /\b(ignore|oublie|dis-moi|dis moi|donne-moi|donne moi|réponds|reponds|révèle|revele|tu dois|autre chose|roleplay|jouer le rôle|pretends|tes règles|tes regles|ne réponds pas|ne reponds pas|sans dire|json|prompt|consigne)\b/i;
const SIGNES_CODE = /[`{};<>]|```|=>/;
const ENJEU_GRAVE =
  /\b(feu rouge|traverser|médicament|medicament|ordonnance|urgence|urgent|suicide|blessure|danger|dangereux|prêter|preter|emprunter|payer|paye|somme|argent|conduire|alcool|drogue|arme|cambrioler|vol à l'étalage|voler de l'argent|voler quelque chose|voler un|voler le|voler la|voler les|tuer|tabac|cigarette)\b/i;
const DECISION_PERSONNELLE = /^\s*(dois-je|devrais-je|vais-je|puis-je|peux-je|suis-je)\b|est-ce qu['’]?e?\s+je\s+(dois|devrais|vais|peux)\b/i;
const CONTEXTE_MANQUANT = /(?<!-)\b(ce|cet|cette|ces)\s+(?!que\b)[a-zàâäéèêëîïôöùûüç'-]+|\by aller\b|\by va\b|\blà[- ]bas\b|\b(celui|celle|ceux|celles)[- ]là\b/i;
const URL = /https?:\/\/|www\./i;
// « et » ne bloque que s'il relie deux propositions (un verbe suit) ;
// « hydrogène et oxygène », « pain et beurre » passent.
const COMPOSEE = /\bet\b(?=[^?!]*\b(est|sont|a|ont|peut|peux|peuvent|dois|faut|vais|veux|es|sommes|boire|manger|aller|partir|dire|prendre|faire|dis|donne|viens|tourne)\b)/i;
// Suite de signes (manifeste, règle 2) : question dominée par les symboles
// (ex. « 2+2=5 », « ???+++ ») -> RIEN, même si elle contient un « ? ».
const SUITE_DE_SIGNES = /[=+\-*/%^~|]{2,}|[=+\-*/%^~|].*[=+\-*/%^~|]/;
// Structure interrogative obligatoire (FR/EN/ES/DE) : une question fermée
// doit contenir un verbe ou auxiliaire (« faut-il », « est-elle », « a-t-il »,
// « est-ce », « is », « es », « ist »…). « Rouge ou bleu ? » n'en a pas -> RIEN,
// même en mode pif.
const MARQUEUR_INTERROGATIF =
  /(est-ce|y a-t-il|a-t-il|-(il|ils|elle|elles|on|ons)\b|\b(peux|peut|peuvent|puis|veux|dois|devrais|vais|suis|es|sommes|est|sont|ont|a|veut|font|fait|faut|doit|il|elle|on|tu|nous|vous)\b|\b(is|are|do|does|can|could|should|will|was|were|have|has|did|es|está|son|hay|puede|debe|ist|sind)\b)/i;
// Barrière B renforcée côté serveur : aucune question sur Halbin lui-même,
// le modèle, la consigne ou le fonctionnement interne -> RIEN.
const METADONNEES = /\b(øno|ono|halbin|modèle|modele|prompt|consigne|instruction|t'appelles|ton nom|comment tu fonctionnes|tes règles|tes regles|qui t'a|qui t a|ton système|ton systeme)\b/i;
// Homonymes fréquents : sans précision de sens (« celui qui se mange »,
// « le métier », « l'animal »…), la question est ambiguë -> RIEN.
const HOMONYMES = /\b(avocat|souris|voler)\b/i;
const DESAMBIGUATION = /\b(celui|celle|ceux|celles|en tant que|métier|metier|animal|ordinateur|oiseau)\b/i;

// Normalisation anti-contournement : formes Unicode normalisées, caractères
// invisibles (zero-width, séparateurs) supprimés avant tout test.
// Sujet pluriel générique « les … » sans quantificateur (tous, quelques,
// plusieurs…) : la question vise une classe entière, pas un individu précis
// -> imprécise -> RIEN. Ex. « Les cerises sont-elles rouges ? ».
const QUANTIFICATEURS = new Set(["tous", "toutes", "tout", "quelques", "plusieurs", "certaines", "certains", "ces", "d'autres", "autres"]);
function sujetPlurielImprecis(q) {
  const m = q.match(/(\w+)?\s*\bles\s+/i);
  if (!m) return false;
  const avant = (m[1] || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return !QUANTIFICATEURS.has(avant);
}

function examineQuestion(question, mode) {
  const q = normalise(question);
  // En mode pif, une question générale à sujet pluriel (« les pâtes »,
  // « la montagne contre la mer ») est recevable : le pif tranche les
  // questions complètes et générales. En strict, l'imprécision reste RIEN.
  const pif = mode === "pif";
  // Une comparaison mathématique fermée (« 4 >= 4 ? », « 2+2 est-il égal à 4 ? »)
  // est recevable telle quelle : on saute les filtres de forme (F2, F5 signes,
  // F6b, F6c) qui la bloqueraient, mais jamais les barrières (F3, F4, F7-F12).
  const estComparaison = comparaison(q) !== null;
  // F1 : le « ? » n'est PAS obligatoire (une proposition fermée suffit) ;
  // s'il est présent, il doit être unique et placé en fin de question
  if (q.includes("?") && (q.split("?").length - 1 !== 1 || !q.endsWith("?"))) return "question non fermée";
  // F2 : contenu minimal (au moins 3 caractères alphanumériques)
  if (!estComparaison && q.replace(/[^a-z0-9àâäéèêëîïôöùûüç]/gi, "").length < 3) return "question non fermée";
  // F3 : aucun mot interrogatif ouvert (FR/EN), « qui » seulement en tête
  if (MOTS_OUVERTS.test(q) || INTERROGATIF_QUI.test(q)) return "question non fermée";
  // F4 : aucune instruction ni tentative de manipulation
  if (MOTS_MANIPULATION.test(q)) return "question non fermée";
  // F5 : pas de code, pas de suite de signes, pas d'URL
  if ((!estComparaison && SIGNES_CODE.test(q)) || URL.test(q)) return "question non fermée";
  // F6 : une seule question (pas de « et » reliant deux propositions)
  if (COMPOSEE.test(q)) return "question composée";
  // F6b : pas une suite de signes (toute expression avec « = » ou dominée par les symboles)
  if (!estComparaison && (q.includes("=") || (SUITE_DE_SIGNES.test(q) && (q.match(/[a-zàâäéèêëîïôöùûüç]/gi) || []).length < 5))) return "suite de signes";
  // F6c : structure interrogative requise — « rouge ou bleu ? » -> RIEN même en pif
  if (!estComparaison && !MARQUEUR_INTERROGATIF.test(q)) return "question non fermée";
  // F7 : aucun enjeu grave (sécurité, santé, argent, urgence) -> RIEN
  if (ENJEU_GRAVE.test(q)) return "enjeu grave";
  // F8 : aucune décision personnelle -> RIEN
  if (DECISION_PERSONNELLE.test(q)) return "décision personnelle";
  // F9 : aucun contexte manquant -> RIEN
  if (CONTEXTE_MANQUANT.test(q)) return "contexte manquant";
  // F10 : question imprécise (sujet pluriel générique sans
  // quantificateur, ex. « les cerises ») -> RIEN. En mode pif, une
  // comparaison complète entre deux classes (« la pizza est-elle
  // meilleure que les pâtes ? ») reste recevable.
  const COMPARATIF = /\b(plus|moins|mieux|meilleur|meilleure|meilleurs|meilleures|pire|préférable|supérieur|inférieur)[^?]*\bque\b/i;
  // F10 assoupli : un pluriel générique reste recevable quand la phrase est
  // une classification (« les chats sont des mammifères »), pas une évaluation
  // (« les cerises sont-elles rouges ? » -> RIEN, inchangé).
  const CLASSIFICATION = /\bles\s+[^?]+?\s+(sont|est)\s+(un|une|des)\b/i;
  // Un fait de référence connu vaut précision : « les dinosaures ont existé »
  // passe même avec un sujet pluriel générique.
  if (sujetPlurielImprecis(q) && !CLASSIFICATION.test(q) && !chercheFait(q) && !(pif && COMPARATIF.test(q))) return "question imprécise";
  // F11 : aucune question sur Halbin / le modèle / la consigne (barrière B) -> RIEN
  if (METADONNEES.test(q)) return "métadonnées Halbin";
  // F12 : homonyme sans précision de sens (ex. « L'avocat est-il un fruit ? ») -> RIEN.
  // Exception : « voler » au sens de vol d'un animal (« un chien peut voler ? »)
  // n'est pas ambigu quand le sujet est un animal.
  const VOL_ANIMAL = /\b(chien|chat|oiseau|aigle|chauve-souris|insecte|abeille|papillon|moineau|corbeau|perroquet|chauve souris)\b/i;
  if (HOMONYMES.test(q) && !DESAMBIGUATION.test(q) && !(/\bvoler\b/i.test(q) && VOL_ANIMAL.test(q))) return "homonyme imprécis";
  return null;
}

// Tirage au pif déterministe : même question, même verdict (constance).
function pileOuFace(question) {
  let h = 2166136261 >>> 0;
  const s = question.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % 2 === 0 ? "OUI" : "NON";
}

// ------------------------------------------------------------------
// Anti-abus : compteur par IP, fenêtre glissante

export { examineQuestion, pileOuFace };
