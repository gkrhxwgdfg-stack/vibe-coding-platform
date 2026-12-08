/* ==================================================================
   Halbin — présence vivante + intégration serveur.
   Quatre états : rest, thinking, oui, non. RIEN n'a pas de geste :
   la forme retourne simplement à sa respiration de repos.

   Halbin ne parle jamais : aucun mot OUI/NON/RIEN n'est écrit,
   aucune voix, aucune trace de la question après la réponse.
   Toute la chorégraphie est interpolée frame par frame en rAF pur.
   ================================================================== */
(() => {
  "use strict";

  const REDUIT = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (REDUIT) document.body.classList.add("reduit");

  // ---------- Couleurs ----------
  const BRUME = hex("#F4F2ED");
  const ENCRE = hex("#34383D");
  const VOILE = hex("#C9C7C1");   // matière du repos et du silence
  const rampeVoile = [hex("#C9C7C1"), hex("#D8D6D0"), hex("#B9B7B0")];
  const rampeForet = [hex("#2E5B3E"), hex("#3E7A54"), hex("#234A31")];  // OUI : vert forêt
  const rampeNoir = [hex("#000000"), hex("#1B1D20"), hex("#2A2D31")];    // NON : noir

  // Teintes de saison + tempo de respiration (cycle en secondes)
  const SAISONS = {
    printemps: { cycle: 5, halo: hex("#7FA35B"), rampe: [hex("#7FA35B"), hex("#93B873"), hex("#6B8F4E")] },
    ete:       { cycle: 4, halo: hex("#4F8DA8"), rampe: [hex("#4F8DA8"), hex("#E9BA4C"), hex("#6FA6BC")] }, // jaune rare
    automne:   { cycle: 5, halo: hex("#C06E2F"), rampe: [hex("#C06E2F"), hex("#D18A4E"), hex("#A85E28")] },
    hiver:     { cycle: 6, halo: hex("#6E8FA1"), rampe: [hex("#6E8FA1"), hex("#8BA9BA"), hex("#5C7A8C")] },
  };
  const ORDRE = ["printemps", "ete", "automne", "hiver"];
  // Bornes saisonnières (mois 1-12, jour) : 20 mar, 21 jun, 22 sep, 21 dec
  const BORNES = [[3, 20], [6, 21], [9, 22], [12, 21]];

  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  const css = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
  const melange = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const melangeRampes = (a, b, k) => a.map((c, i) => melange(c, b[i], k));

  // Saison courante + transition progressive sur ~10 jours avant la borne suivante
  function saisonBlend() {
    const maintenant = new Date();
    const j = maintenant.getDate(), m = maintenant.getMonth() + 1;
    let idx = 0;
    for (let i = 0; i < 4; i++) {
      const [bm, bd] = BORNES[i];
      if (m > bm || (m === bm && j >= bd)) idx = i;
    }
    const cle = ORDRE[idx];
    const suiv = ORDRE[(idx + 1) % 4];
    const [bm, bd] = BORNES[(idx + 1) % 4];
    const borne = new Date(maintenant.getFullYear() + (bm === 1 && m === 12 ? 1 : 0), bm - 1, bd);
    const DELAI = 10 * 24 * 3600 * 1000;
    const reste = borne - maintenant;
    const k = reste <= 0 ? 0 : reste >= DELAI ? 0 : 1 - reste / DELAI;
    return {
      cycle: SAISONS[cle].cycle + (SAISONS[suiv].cycle - SAISONS[cle].cycle) * k,
      halo: melange(SAISONS[cle].halo, SAISONS[suiv].halo, k),
      rampe: melangeRampes(SAISONS[cle].rampe, SAISONS[suiv].rampe, k),
    };
  }
  let SAISON = saisonBlend();

  // ---------- Éléments ----------
  const $ = (id) => document.getElementById(id);
  const presence = $("presence"), halo = $("halo"), forme = $("forme"), gLobes = $("lobes");
  const accueil = $("accueil"), formulaire = $("formulaire"), champ = $("champ");
  const envoi = $("envoi"), micro = $("micro"), autre = $("autre");
  const modes = $("modes"), glissiere = $("glissiere");
  const cibles = Array.from(modes.querySelectorAll(".mode"));

  // ---------- La forme : trois couches organiques superposées ----------
  const C = 200, PTS = 72;
  const COUCHES = [
    { r: 78,  amp: 0.075, op: 0.92, seed: 1.3 },
    { r: 104, amp: 0.060, op: 0.45, seed: 4.7 },
    { r: 128, amp: 0.048, op: 0.22, seed: 8.1 },
  ];
  const paths = COUCHES.map(() => {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    gLobes.appendChild(p);
    return p;
  });

  // ---------- État interne ----------
  let etat = "rest";          // rest | thinking | oui | non   (RIEN = retour à rest)
  let etatT = 0;
  let tGlobal = 0;            // horloge de la respiration
  let focusChamp = false;     // le halo s'élargit au focus
  let ecoute = false;         // Halbin s'approche pendant l'écoute vocale
  let modePif = false;        // halo légèrement plus vif en mode pif
  let dernierVar = "";

  let mat = COUCHES.map(() => VOILE.slice());       // couleur courante de chaque couche
  let coulHalo = SAISON.halo.slice();
  let echelle = 1, hScale = 1, hOp = 0.14;

  // ---------- Utilitaires ----------
  function env(x, a, b, c, d) {
    if (x <= a || x >= d) return 0;
    const s = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
    if (x < b) return s((x - a) / (b - a));
    if (x > c) return s(1 - (x - c) / (d - c));
    return 1;
  }
  const approche = (cur, cible, taux, dt) => cur + (cible - cur) * (1 - Math.pow(1 - taux, dt * 60));

  // ---------- Boucle principale ----------
  let dernier = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - dernier) / 1000);
    dernier = now;
    etatT += dt;
    tGlobal += dt;
    maj(dt);
    requestAnimationFrame(frame);
  }

  function maj(dt) {
    // Fins de chorégraphie : retour au repos (les temps font partie du produit)
    if (etat === "oui" && etatT >= 5.5) finDeReponse();
    if (etat === "non" && etatT >= 4.5) finDeReponse();

    // ----- Cibles par état -----
    let scaleC = 1, hScaleC = 1, hOpC = 0.14, rampeC = rampeVoile;
    const cycle = SAISON.cycle;
    const respire = 1 + 0.025 * Math.sin((tGlobal * 2 * Math.PI) / cycle);

    if (etat === "rest") {
      scaleC = respire;
      hOpC = 0.14;
    } else if (etat === "thinking") {
      // Deux battements lents désynchronisés + halo resserré + forme contractée
      scaleC = respire * (0.965 + 0.028 * Math.sin((etatT * 2 * Math.PI) / 1.1) + 0.018 * Math.sin((etatT * 2 * Math.PI) / 1.7 + 1.3));
      hScaleC = 0.92; hOpC = 0.12;
    } else if (etat === "oui") {
      // Ouverture : un battement ample et franc, le halo se déploie, la saison illumine
      const e = env(etatT, 0, 0.6, 3.0, 5.5);
      const battement = 0.06 * Math.sin(Math.PI * Math.min(1, etatT / 0.9));
      scaleC = respire * (1 + 0.30 * e + battement);
      hScaleC = 1 + 0.55 * e; hOpC = 0.14 + 0.11 * e;   // plafond 0,25
      rampeC = rampeForet;
    } else if (etat === "non") {
      // Resserrement : la forme se referme fort et longtemps, noir,
      // le halo se contracte — le resserrement EST le non, bien lisible
      const e = env(etatT, 0, 0.4, 2.2, 4.5);
      scaleC = respire * (1 - 0.38 * e);
      hScaleC = 1 - 0.35 * e; hOpC = Math.max(0.12, 0.14 - 0.04 * e);
      rampeC = rampeNoir;
    }

    // Focus du champ : le halo s'élargit légèrement. Écoute : Halbin s'approche.
    if (focusChamp) { hScaleC *= 1.06; hOpC = Math.min(0.25, hOpC + 0.03); }
    if (ecoute) scaleC *= 1.045;
    // Mode pif : halo légèrement plus vif, sans changer la palette
    if (modePif) hOpC = Math.min(0.25, hOpC + 0.04);

    // ----- Interpolations frame par frame -----
    echelle = approche(echelle, scaleC, 0.06, dt);
    hScale = approche(hScale, hScaleC * (1 + 0.02 * Math.sin((tGlobal * 2 * Math.PI) / cycle)), 0.05, dt);
    hOp = approche(hOp, hOpC, 0.05, dt);

    for (let i = 0; i < COUCHES.length; i++) {
      mat[i] = melange(mat[i], rampeC[i], approche(0, 1, etat === "oui" || etat === "non" ? 0.10 : 0.04, dt));
    }
    coulHalo = melange(coulHalo, SAISON.halo, approche(0, 1, 0.03, dt));

    // ----- Rendu -----
    forme.style.transform = `scale(${echelle.toFixed(4)})`;
    halo.style.transform = `translate(-50%, -50%) scale(${hScale.toFixed(4)})`;
    halo.style.opacity = hOp.toFixed(3);
    halo.style.background = `radial-gradient(circle, ${css(coulHalo)} 0%, rgba(255,255,255,0) 68%)`;

    // Dérive douce dans la brume + déformation organique (harmoniques, jamais linéaire)
    const dx = 13 * Math.sin(tGlobal * 0.11 + 0.6);
    const dy = 10 * Math.sin(tGlobal * 0.083 + 1.9);
    for (let i = 0; i < COUCHES.length; i++) {
      const d = COUCHES[i];
      const cx = C + dx * (0.6 + 0.2 * i), cy = C + dy * (0.6 + 0.2 * i);
      let dd = "";
      for (let k = 0; k <= PTS; k++) {
        const a = (k / PTS) * 2 * Math.PI;
        const rr = d.r * (1 + d.amp * (
          Math.sin(2 * a + tGlobal * 0.42 + d.seed) +
          0.6 * Math.sin(3 * a - tGlobal * 0.31 + d.seed * 2.1) +
          0.35 * Math.sin(5 * a + tGlobal * 0.57 + d.seed * 3.3) +
          0.2 * Math.sin(7 * a - tGlobal * 0.23 + d.seed * 5.7)
        ));
        dd += (k === 0 ? "M" : "L") + (cx + Math.cos(a) * rr).toFixed(2) + " " + (cy + Math.sin(a) * rr).toFixed(2);
      }
      paths[i].setAttribute("d", dd + "Z");
      paths[i].setAttribute("fill", css(mat[i]));
      paths[i].setAttribute("opacity", d.op);
    }

    // Variable de teinte pour les pastilles (bouton d'envoi, micro en écoute)
    const v = css(SAISON.halo);
    if (v !== dernierVar) {
      dernierVar = v;
      const c = SAISON.halo;
      const voile = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0.16)`;
      document.documentElement.style.setProperty("--saison", v);
      document.documentElement.style.setProperty("--saison-voile", voile);
    }

    majGlissiere(dt);
  }

  // ---------- États, formulaire, verdict muet ----------
  function setEtat(s) {
    etat = s; etatT = 0;
    if (REDUIT) {
      renduReduit();
      if (s === "oui") setTimeout(() => { if (etat === s) finDeReponse(); }, 5500);
      if (s === "non") setTimeout(() => { if (etat === s) finDeReponse(); }, 4500);
    }
  }

  function finDeReponse() {
    setEtat("rest");
    accueil.classList.remove("veil");
    champ.value = "";
    champ.readOnly = false;
    formulaire.classList.remove("pret");
    envoi.classList.remove("fondu");
    autre.classList.add("visible");
  }

  // En mode réduit : pas de rAF, la matière change par fondus d'opacité (CSS)
  function renduReduit() {
    const rampe = etat === "oui" ? rampeForet : etat === "non" ? rampeNoir : rampeVoile;
    for (let i = 0; i < COUCHES.length; i++) paths[i].setAttribute("fill", css(rampe[i]));
    halo.style.opacity = etat === "oui" ? "0.25" : "0.14";
  }

  async function poser() {
    const question = champ.value.trim();
    if (!question || etat === "thinking") return;
    setEtat("thinking");
    accueil.classList.add("veil");
    autre.classList.remove("visible");
    champ.readOnly = true;
    envoi.classList.add("fondu");   // la pastille se dissout dans la forme
    const t0 = performance.now();
    const mode = modeActif();
    let rep = "RIEN";
    try {
      const r = await fetch("/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, mode }),
      });
      const d = await r.json();
      if (d.answer === "OUI" || d.answer === "NON") rep = d.answer;
    } catch { rep = "RIEN"; }       // toute erreur réseau : le silence
    // Suspense : minimum perceptible de 1,5 s de réflexion
    const attente = Math.max(0, 1500 - (performance.now() - t0));
    setTimeout(() => {
      if (rep === "OUI") setEtat("oui");
      else if (rep === "NON") setEtat("non");
      else finDeReponse();         // RIEN : aucun geste, retour au repos
    }, attente);
  }

  // ---------- Sélecteur de mode (pastille organique à ressort, aucune mémoire) ----------
  let pillX = 0, pillV = 0, pillCible = 0;
  function modeActif() { return cibles[pillCible].dataset.mode; }
  function majGlissiere(dt) {
    if (REDUIT) pillX = pillCible;
    else {
      pillV += (-420 * (pillX - pillCible) - 34 * pillV) * dt;
      pillX += pillV * dt;
    }
    glissiere.style.transform = `translateX(${(pillX * 100).toFixed(2)}%)`;
  }
  function choisirMode(bouton, index) {
    pillCible = index;
    modePif = bouton.dataset.mode === "pif";
    cibles.forEach((b) => b.setAttribute("aria-checked", String(b === bouton)));
  }
  cibles.forEach((b, i) => b.addEventListener("click", () => choisirMode(b, i)));

  // ---------- Champ ----------
  champ.addEventListener("input", () => {
    formulaire.classList.toggle("pret", champ.value.trim().length > 0);
  });
  champ.addEventListener("focus", () => { focusChamp = true; });
  champ.addEventListener("blur", () => { focusChamp = false; });
  formulaire.addEventListener("submit", (e) => { e.preventDefault(); poser(); });

  // ---------- Bouton secondaire unique ----------
  autre.addEventListener("click", () => {
    autre.classList.remove("visible");
    setEtat("rest");
    champ.value = "";
    champ.readOnly = false;
    formulaire.classList.remove("pret");
    envoi.classList.remove("fondu");
    accueil.classList.remove("veil");
    champ.focus();
  });

  // ---------- Microphone : entrée seule, jamais de sortie audio ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let reco = null;
  micro.addEventListener("click", () => {
    if (!SR) { champ.focus(); return; }   // pas de reconnaissance vocale : le micro reste discret
    if (reco) { try { reco.stop(); } catch {} return; }
    reco = new SR();
    reco.lang = "fr-FR";
    reco.interimResults = true;
    reco.maxAlternatives = 1;
    micro.classList.add("ecoute");
    ecoute = true;
    accueil.classList.add("veil");
    reco.onresult = (ev) => {
      let texte = "";
      for (const res of ev.results) texte += res[0].transcript;
      champ.value = texte.trim();
      formulaire.classList.toggle("pret", champ.value.trim().length > 0);
    };
    reco.onend = () => {
      micro.classList.remove("ecoute");
      ecoute = false;
      accueil.classList.remove("veil");
      reco = null;
      champ.focus();
    };
    reco.onerror = () => {
      micro.classList.remove("ecoute");
      ecoute = false;
      accueil.classList.remove("veil");
      reco = null;
    };
    try { reco.start(); } catch { reco = null; }
  });

  // ---------- Mode réduit : un rendu statique, chorégraphies en fondus d'opacité ----------
  if (REDUIT) {
    tGlobal = 8;
    SAISON = saisonBlend();
    coulHalo = SAISON.halo.slice();
    halo.style.background = `radial-gradient(circle, ${css(coulHalo)} 0%, rgba(255,255,255,0) 68%)`;
    halo.style.opacity = "0.16";
    const dx = 13 * Math.sin(tGlobal * 0.11 + 0.6), dy = 10 * Math.sin(tGlobal * 0.083 + 1.9);
    for (let i = 0; i < COUCHES.length; i++) {
      const d = COUCHES[i];
      const cx = C + dx * (0.6 + 0.2 * i), cy = C + dy * (0.6 + 0.2 * i);
      let dd = "";
      for (let k = 0; k <= PTS; k++) {
        const a = (k / PTS) * 2 * Math.PI;
        const rr = d.r * (1 + d.amp * (Math.sin(2 * a + d.seed) + 0.6 * Math.sin(3 * a + d.seed * 2.1) + 0.35 * Math.sin(5 * a + d.seed * 3.3)));
        dd += (k === 0 ? "M" : "L") + (cx + Math.cos(a) * rr).toFixed(2) + " " + (cy + Math.sin(a) * rr).toFixed(2);
      }
      paths[i].setAttribute("d", dd + "Z");
      paths[i].setAttribute("fill", css(rampeVoile[i]));
      paths[i].setAttribute("opacity", d.op);
    }
    glissiere.style.transform = "translateX(0%)";
    const hc = SAISON.halo;
    document.documentElement.style.setProperty("--saison", css(hc));
    document.documentElement.style.setProperty("--saison-voile", `rgba(${hc[0] | 0},${hc[1] | 0},${hc[2] | 0},0.16)`);
  } else {
    requestAnimationFrame((now) => { dernier = now; requestAnimationFrame(frame); });
  }
})();
