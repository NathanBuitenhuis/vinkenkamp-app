/* Vangnet: blijft het scherm leeg (bijv. door een fout of een oude opgeslagen versie),
   dan komt er na een paar seconden een knop om de app te herstellen.
   Bewust oud JavaScript, zodat dit ook op oudere telefoons werkt. */
(function () {
  'use strict';
  var fouten = [];
  window.addEventListener('error', function (e) { fouten.push((e && e.message) || 'fout'); });
  window.addEventListener('unhandledrejection', function () { fouten.push('belofte'); });

  function ietsZichtbaar() {
    var m = document.querySelectorAll('main.scherm');
    for (var i = 0; i < m.length; i++) if (!m[i].hidden) return true;
    return false;
  }

  function herstel() {
    var knop = document.getElementById('reddingKnop');
    if (knop) { knop.disabled = true; knop.textContent = 'Bezig…'; }
    // Opgeslagen roostergegevens weg (login blijft bewaard), daarna oude app-versie weg.
    try { ['vk_data', 'vk_f2', 'vk_demo_f2'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* niets */ }
    try { sessionStorage.clear(); } catch (e) { /* niets */ }
    var klussen = [];
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        klussen.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
          return Promise.all(rs.map(function (r) { return r.unregister(); }));
        }));
      }
      if (window.caches && caches.keys) {
        klussen.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }));
      }
    } catch (e) { /* niets */ }
    var klaar = function () { location.replace(location.pathname + '?herstel=' + Date.now()); };
    Promise.all(klussen).then(klaar, klaar);
    setTimeout(klaar, 4000);
  }

  function toon() {
    if (ietsZichtbaar() || document.getElementById('redding')) return;
    var sp = document.getElementById('splash');
    if (sp) sp.className += ' klaar';
    var d = document.createElement('div');
    d.id = 'redding';
    d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;inset:0;top:0;left:0;right:0;bottom:0;z-index:200;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:sans-serif;color:#222';
    d.innerHTML = '<img src="icons/vink.svg" alt="" style="height:80px;margin-bottom:16px">' +
      '<h2 style="margin:0 0 8px;font-size:22px">De app laadt niet goed</h2>' +
      '<p style="margin:0 0 20px;max-width:320px;line-height:1.4;color:#555">Tik op de knop. De app haalt dan de nieuwste versie op en start opnieuw. Je blijft ingelogd.</p>' +
      '<button id="reddingKnop" type="button" style="background:#ca5817;color:#fff;border:0;border-radius:12px;padding:14px 22px;font-size:17px;font-weight:700">App herstellen</button>';
    document.body.appendChild(d);
    document.getElementById('reddingKnop').addEventListener('click', herstel);
  }

  // Splash duurt ruim 2 s; daarna moet er een scherm zichtbaar zijn.
  function controleer() {
    if (ietsZichtbaar()) return;
    toon();
  }
  function start() { setTimeout(controleer, 5000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.VK_REDDING = { toon: toon, herstel: herstel, fouten: fouten };
})();
