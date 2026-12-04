/* Portfolio Gaspar Truchon-Bartès — comportement global */
(function () {
  'use strict';

  /* ---- Mise à l'échelle de la page (design fixe 390px ou 1440px) ---- */
  function fitPage() {
    var page = document.getElementById('page');
    if (!page) return;
    var designW = parseFloat(page.getAttribute('data-w')) || 390;
    var scale = window.innerWidth / designW;
    page.style.transform = 'scale(' + scale + ')';
    var wrap = document.getElementById('viewport');
    if (wrap) wrap.style.height = (page.offsetHeight * scale) + 'px';
    document.querySelectorAll('.overlay-card').forEach(function (card) {
      card.style.transform = 'scale(' + scale + ')';
    });
  }
  window.addEventListener('resize', fitPage);
  window.addEventListener('load', fitPage);
  fitPage();

  /* ---- Overlays projet (modales) ---- */
  var overlays = document.querySelectorAll('.overlay');
  function openOverlay(id, push) {
    overlays.forEach(function (o) { o.classList.toggle('open', o.id === 'overlay-' + id); });
    document.body.classList.add('no-scroll');
    if (push !== false && history.pushState) history.pushState(null, '', '#projet-' + id);
  }
  function closeOverlays(push) {
    overlays.forEach(function (o) { o.classList.remove('open'); });
    document.body.classList.remove('no-scroll');
    if (push !== false && history.pushState) history.pushState(null, '', window.location.pathname + window.location.search);
  }
  document.querySelectorAll('[data-project]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      openOverlay(btn.getAttribute('data-project'));
    });
  });
  document.querySelectorAll('.overlay [data-close]').forEach(function (btn) {
    btn.addEventListener('click', function () { closeOverlays(); });
  });
  document.querySelectorAll('.overlay').forEach(function (o) {
    o.addEventListener('click', function (e) { if (e.target === o) closeOverlays(); });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeOverlays(); });
  window.addEventListener('popstate', function () { applyHash(); });
  function applyHash() {
    var m = (window.location.hash || '').match(/^#projet-(.+)$/);
    if (m && document.getElementById('overlay-' + m[1])) openOverlay(m[1], false);
    else closeOverlays(false);
  }
  applyHash();

  /* ---- Boutons de navigation ---- */
  document.querySelectorAll('[data-scroll]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var el = document.querySelector(btn.getAttribute('data-scroll'));
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      else if (btn.getAttribute('data-scroll') === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
})();
