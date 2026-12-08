// Halbin · pages servies (test + prototype visuel, sans DA).
const PAGE = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Halbin · Test</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; }
  main { max-width: 30rem; margin: 4rem auto; padding: 0 1rem; }
  h1 { font-size: 1.2rem; }
  .muted { color: #666; font-size: 0.85rem; }
  fieldset { border: 1px solid #ccc; padding: 0.5rem 1rem; }
  input[type="text"] { width: 100%; box-sizing: border-box; padding: 0.5rem; font-size: 1rem; }
  button { padding: 0.5rem 1.5rem; font-size: 1rem; margin-top: 0.5rem; }
  #reponse { font-size: 4rem; font-weight: bold; min-height: 5rem; margin: 2rem 0 0; }
</style>
</head>
<body>
<main>
  <h1>Halbin</h1>
  <p class="muted" id="moteur">moteur : …</p>

  <form id="formulaire">
    <input type="text" id="question" placeholder="Pose une question fermée (… ?)" autofocus>
    <fieldset>
      <legend class="muted">Mode</legend>
      <label><input type="radio" name="mode" value="strict" checked> strict (goût pur → RIEN)</label><br>
      <label><input type="radio" name="mode" value="pif"> pif (goût pur → Halbin tranche)</label>
    </fieldset>
    <button type="submit">Demander</button>
  </form>

  <p id="reponse" aria-live="polite"></p>
  <p class="muted" id="detail"></p>
</main>
<script>
(function () {
  var moteur = document.getElementById("moteur");
  fetch("/health").then(function (r) { return r.json(); }).then(function (h) {
    moteur.textContent = "moteur : " + h.backend + " · " + h.model + (h.engine === "prêt" ? "" : " · ABSENT");
  });

  document.getElementById("formulaire").addEventListener("submit", function (e) {
    e.preventDefault();
    var question = document.getElementById("question").value.trim();
    if (!question) return;
    var mode = document.querySelector("input[name=mode]:checked").value;
    var reponse = document.getElementById("reponse");
    var detail = document.getElementById("detail");
    reponse.textContent = "…";
    detail.textContent = "";
    fetch("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: question, mode: mode })
    }).then(function (r) { return r.json(); }).then(function (d) {
      reponse.textContent = d.answer;
      detail.textContent = d.reason ? (d.answer + " — " + d.reason) : (mode + " · " + new Date().toLocaleTimeString());
    }).catch(function () {
      reponse.textContent = "RIEN";
      detail.textContent = "serveur injoignable";
    });
  });
})();
</script>
</body>
</html>`;

// ------------------------------------------------------------------
// Prototype visuel (sans DA) — servi à GET /visuel
// Forme métamorphe + deux LED, branché sur POST /ask :
//   OUI -> LED verte, NON -> LED rouge, RIEN -> aucune LED,
//   clignotement lent de présence en permanence.

const VISUEL = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Halbin · Prototype visuel</title>
<style>
  body { margin: 0; background: #0b0b0d; color: #eee; font-family: system-ui, sans-serif;
         display: flex; flex-direction: column; align-items: center; min-height: 100vh; justify-content: center; }
  canvas { display: block; }
  #leds { display: flex; gap: 3rem; margin: 1.5rem 0; }
  .led { width: 28px; height: 28px; border-radius: 50%; background: #222; transition: background .25s, box-shadow .25s; }
  #led-verte.allumee { background: #2ecc71; box-shadow: 0 0 18px #2ecc71; }
  #led-rouge.allumee { background: #e74c3c; box-shadow: 0 0 18px #e74c3c; }
  form { display: flex; gap: .5rem; }
  input[type="text"] { padding: .5rem; font-size: 1rem; width: 22rem; background: #16161a; color: #eee; border: 1px solid #333; }
  button { padding: .5rem 1rem; font-size: 1rem; }
  select { background: #16161a; color: #eee; border: 1px solid #333; }
  .muted { color: #666; font-size: .8rem; }
</style>
</head>
<body>
<canvas id="forme" width="320" height="320"></canvas>
<div id="leds">
  <div class="led" id="led-verte" title="OUI"></div>
  <div class="led" id="led-rouge" title="NON"></div>
</div>
<form id="formulaire">
  <input type="text" id="question" placeholder="Question fermée…" autofocus>
  <select id="mode"><option value="strict">strict</option><option value="pif">pif</option></select>
  <button type="submit">Demander</button>
</form>
<p class="muted" id="etat">Halbin écoute</p>
<script>
(function () {
  var canvas = document.getElementById("forme"), ctx = canvas.getContext("2d");
  var ledV = document.getElementById("led-verte"), ledR = document.getElementById("led-rouge");
  var etat = document.getElementById("etat");
  var t = 0, pulsation = 0;

  // Forme métamorphe : blob organique qui ondule lentement (clignotement de présence)
  function dessine() {
    t += 0.012;
    var cx = 160, cy = 160, r = 90 + Math.sin(t * 1.7) * 10 + pulsation;
    ctx.clearRect(0, 0, 320, 320);
    ctx.beginPath();
    for (var i = 0; i <= 64; i++) {
      var a = (i / 64) * Math.PI * 2;
      var rr = r + Math.sin(a * 3 + t * 2.3) * 14 + Math.sin(a * 5 - t * 1.4) * 7;
      var x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.92;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(120,120,140,0.25)";
    ctx.fill();
    requestAnimationFrame(dessine);
  }
  dessine();

  function eteint() { ledV.className = "led"; ledR.className = "led"; }

  document.getElementById("formulaire").addEventListener("submit", function (e) {
    e.preventDefault();
    var question = document.getElementById("question").value.trim();
    if (!question) return;
    var mode = document.getElementById("mode").value;
    eteint();
    etat.textContent = "…";
    fetch("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: question, mode: mode })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d.answer === "OUI") { ledV.className = "led allumee"; pulsation = 18; etat.textContent = "OUI"; }
      else if (d.answer === "NON") { ledR.className = "led allumee"; pulsation = 18; etat.textContent = "NON"; }
      else { etat.textContent = "RIEN"; } // silence : aucune LED
      setTimeout(function () { pulsation = 0; }, 600);
    }).catch(function () {
      etat.textContent = "RIEN"; // serveur injoignable : aucune LED
    });
  });
})();
</script>
</body>
</html>`;

// ------------------------------------------------------------------
// Serveur HTTP

export { PAGE, VISUEL };
