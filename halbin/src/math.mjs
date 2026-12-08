// Halbin · PHASE 0b — comparaisons mathématiques fermées, évaluées
// déterministement hors moteur : « 4 >= 4 ? », « 2 + 3 est-il égal à 5 ? »,
// « 10 est supérieur à 3 ? »… Renvoie "OUI" / "NON", ou null si la question
// n'est pas une comparaison mathématique.
function normalise(q) {
  return q.normalize("NFC").replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, "").trim();
}

// Évaluateur arithmétique sûr (descente récursive, aucun eval) :
// nombres, + - * / % , parenthèses, virgule décimale.
function evalExpr(s) {
  s = s.replace(/,/g, ".").replace(/\s+/g, "");
  if (!s) throw new Error("vide");
  let i = 0;
  function parseE() {
    let v = parseT();
    while (s[i] === "+" || s[i] === "-") { const op = s[i++]; const r = parseT(); v = op === "+" ? v + r : v - r; }
    return v;
  }
  function parseT() {
    let v = parseF();
    while (s[i] === "*" || s[i] === "/" || s[i] === "%") {
      const op = s[i++]; const r = parseF();
      v = op === "*" ? v * r : op === "/" ? v / r : v % r;
    }
    return v;
  }
  function parseF() {
    if (s[i] === "-") { i++; return -parseF(); }
    if (s[i] === "+") { i++; return parseF(); }
    if (s[i] === "(") { i++; const v = parseE(); if (s[i] !== ")") throw new Error(")"); i++; return v; }
    const m = /^(\d+(\.\d+)?|\.\d+)/.exec(s.slice(i));
    if (!m) throw new Error("nombre");
    i += m[0].length;
    return parseFloat(m[0]);
  }
  const v = parseE();
  if (i !== s.length) throw new Error("reste");
  if (!Number.isFinite(v)) throw new Error("infini");
  return v;
}

// Opérateurs textuels FR (après normalisation sans accents) -> symbole.
const OPS_TEXTE = [
  [/superieur ou egal a|plus grand ou egal a|plus grand ou egale a/, ">="],
  [/inferieur ou egal a|plus petit ou egal a|plus petit ou egale a/, "<="],
  [/superieur a|plus grand que|plus grand a/, ">"],
  [/inferieur a|plus petit que|plus petit a/, "<"],
  [/different de|pas egal a/, "!="],
  [/egal a|pareil a/, "="],
];
const OPS_SYMBOLES = />=|<=|==|!=|≥|≤|≠|>|<|=/;
const SYMBOLE_VERS_OP = { ">=": ">=", "<=": "<=", "==": "=", "!=": "!=", "≥": ">=", "≤": "<=", "≠": "!=", ">": ">", "<": "<", "=": "=" };

function nettoiePartie(s) {
  return s
    .replace(/[?¿¡!.]/g, " ")
    .replace(/\b(est[- ]ce qu['’]?e?|est-ce que|est-ce|est-il|est|il|la valeur|le nombre|le chiffre|la question|alors|donc)\b/gi, " ")
    .trim();
}

export function comparaison(question) {
  // Les symboles unicode sont remplacés AVANT le stripping d'accents :
  // NFD décompose « ≠ » en « = » + signe combinant, ce qui fausserait l'opérateur.
  const q = normalise(question).replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/≠/g, "!=");
  const n = q.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  let op = null, idx = -1, len = 0;
  const mSym = OPS_SYMBOLES.exec(n);
  if (mSym) { op = SYMBOLE_VERS_OP[mSym[0]]; idx = mSym.index; len = mSym[0].length; }
  else {
    for (const [re, sym] of OPS_TEXTE) {
      const m = re.exec(n);
      if (m) { op = sym; idx = m.index; len = m[0].length; break; }
    }
  }
  if (!op) return null;

  const gauche = nettoiePartie(q.slice(0, idx));
  const droite = nettoiePartie(q.slice(idx + len));
  let a, b;
  try { a = evalExpr(gauche); b = evalExpr(droite); } catch { return null; }

  let ok;
  switch (op) {
    case ">=": ok = a >= b; break;
    case "<=": ok = a <= b; break;
    case ">":  ok = a > b;  break;
    case "<":  ok = a < b;  break;
    case "=":  ok = a === b; break;
    case "!=": ok = a !== b; break;
    default: return null;
  }
  return ok ? "OUI" : "NON";
}
