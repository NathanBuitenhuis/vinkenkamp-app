/* Vinkenkamp Rooster – app */
(function () {
  'use strict';

  const CFG = window.ROOSTER_CONFIG || {};
  const DEMO = !CFG.endpoint;
  const OPSLAG_LOGIN = 'vk_login';
  const OPSLAG_DATA = 'vk_data';
  const WD = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  const WD_LANG = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  const MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

  const $ = (id) => document.getElementById(id);
  let data = null;
  let gekozenDag = null;

  /* ---------- opslag (veilig als opslag geblokkeerd is) ---------- */
  function lees(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function schrijf(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* niets */ } }
  function wis(k) { try { localStorage.removeItem(k); } catch (e) { /* niets */ } }

  /* ---------- datums ---------- */
  function isoVan(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function datumVan(iso) { const p = iso.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function vandaagIso() { return isoVan(new Date()); }
  function weekNr(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dag = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dag);
    const jan1 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - jan1) / 86400000 + 1) / 7);
  }
  function mooiDatum(iso) {
    const d = datumVan(iso);
    const v = vandaagIso();
    const morgen = isoVan(new Date(Date.now() + 86400000));
    const pre = iso === v ? 'Vandaag, ' : iso === morgen ? 'Morgen, ' : '';
    return pre + WD_LANG[d.getDay()] + ' ' + d.getDate() + ' ' + MND[d.getMonth()];
  }

  /* ---------- soort dienst ---------- */
  function soort(tekst) {
    const t = tekst.toLowerCase();
    if (/ziek/.test(t)) return 'ziek';
    if (/verlof|vakantie|\bvrij\b|gesloten/.test(t)) return 'vrij';
    return 'werk';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function itemHtml(it) {
    const s = soort(it.tekst);
    const rol = it.rol ? '<span class="rol">' + esc(it.rol) + '</span>' : '';
    if (s === 'werk') return '<div class="item">' + esc(it.tekst) + rol + '</div>';
    return '<div><span class="label ' + s + '">' + esc(it.tekst) + '</span>' + rol + '</div>';
  }

  /* ---------- ophalen ---------- */
  async function haalOp(verzoek) {
    if (DEMO) return demoData(verzoek);
    const r = await fetch(CFG.endpoint, {
      method: 'POST',
      body: JSON.stringify(verzoek),
      redirect: 'follow',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!r.ok) throw new Error('netwerk');
    return r.json();
  }

  async function vernieuw(stil) {
    const login = lees(OPSLAG_LOGIN);
    if (!login || !login.sleutel) { wis(OPSLAG_LOGIN); wis(OPSLAG_DATA); return toonLogin(); }
    if (!stil) zetStatus('Rooster ophalen…');
    try {
      const res = await haalOp({ sleutel: login.sleutel });
      if (!res.ok) {
        wis(OPSLAG_LOGIN); wis(OPSLAG_DATA);
        toonLogin(res.fout);
        return;
      }
      if (res.sleutel) schrijf(OPSLAG_LOGIN, { naam: res.naam, sleutel: res.sleutel });
      delete res.sleutel;
      data = res;
      schrijf(OPSLAG_DATA, res);
      try { render(); } catch (e) {
        wis(OPSLAG_DATA);
        zetStatus('Er ging iets mis bij het tonen van je rooster. Tik op vernieuwen.');
        return;
      }
    } catch (e) {
      zetStatus(data ? 'Geen verbinding. Je ziet het rooster van ' + tijdTekst(data.bijgewerkt) + '.' : 'Geen verbinding. Probeer het later opnieuw.');
    }
  }

  function tijdTekst(iso) {
    const d = new Date(iso);
    return mooiDatum(isoVan(d)).replace(/^Vandaag, .*/, 'vandaag') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function zetStatus(t) { $('status').textContent = t; }

  /* ---------- schermen ---------- */
  function toonScherm(id) {
    document.querySelectorAll('main.scherm').forEach((m) => { m.hidden = m.id !== id; });
    const ingelogd = id !== 'schermLogin';
    $('nav').hidden = !ingelogd;
    $('knopUit').hidden = !ingelogd;
    $('knopVernieuw').hidden = !ingelogd;
    $('knopBeheer').hidden = !ingelogd || !(data && data.beheerder);
    $('knopBeheer').classList.toggle('actief', id === 'schermBeheer');
    document.querySelectorAll('.onder button[data-scherm]').forEach((b) => b.classList.toggle('actief', b.dataset.scherm === id));
    window.scrollTo(0, 0);
    if (id === 'schermBeheer') beheerActie('overzicht');
    if (VK.opScherm) VK.opScherm(id);
  }

  function toonLogin(fout) {
    toonScherm('schermLogin');
    zetStatus('');
    $('loginFout').hidden = !fout;
    $('loginFout').textContent = fout || '';
    $('demoTip').hidden = !DEMO;
    toonInstalleer();
  }

  /* ---------- installeren op beginscherm ---------- */
  let installPrompt = null;
  let installKeuze = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; toonInstalleer(); });
  function isApp() {
    return window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  }
  function toonInstalleer() {
    let gesloten = false;
    try { gesloten = sessionStorage.getItem('vk_install_dicht') === '1'; } catch (e) { /* niets */ }
    if (isApp() || gesloten) { $('installeer').hidden = true; return; }
    const ua = navigator.userAgent;
    if (!installKeuze) installKeuze = /android/i.test(ua) ? 'android' : /CriOS/i.test(ua) ? 'chrome' : 'safari';
    const STAPPEN = {
      safari: [
        ['safari-1', 'Tik onderin Safari op <b>•••</b>. Zie je meteen het Deel-icoon? Tik daarop en ga naar stap 3.'],
        ['safari-2', 'Tik op <b>Deel</b>.'],
        ['safari-3', 'Kies <b>Zet op beginscherm</b>. Staat hij er niet? Scroll omlaag.'],
        ['safari-4', 'Tik op <b>Voeg toe</b>.'],
        ['thuis', 'Open de app via de vink op je beginscherm en log daar in.'],
      ],
      chrome: [
        ['chrome-1', 'Tik rechtsboven in de adresbalk op het <b>Deel-icoon</b>.'],
        ['chrome-2', 'Kies <b>Zet op beginscherm</b>. Staat hij er niet? Scroll omlaag.'],
        ['chrome-3', 'Tik op <b>Voeg toe</b>.'],
        ['thuis', 'Open de app via de vink op je beginscherm en log daar in.'],
      ],
      android: [
        ['android-1', 'Tik rechtsboven in Chrome op <b>⋮</b>.'],
        ['android-2', 'Kies <b>App installeren</b> (of <b>Toevoegen aan startscherm</b>).'],
        ['android-3', 'Tik op <b>Installeren</b>.'],
        ['thuis', 'Open de app via de vink en log daar in.'],
      ],
    };
    document.querySelectorAll('#installTabs button').forEach((b) => b.classList.toggle('actief', b.dataset.keuze === installKeuze));
    $('installStappen').innerHTML = STAPPEN[installKeuze].map((s) =>
      '<li><span>' + s[1] + '</span><img src="icons/stappen/' + s[0] + '.png" alt="" loading="lazy"></li>').join('');
    $('knopInstalleer').hidden = !installPrompt;
    $('installeer').hidden = false;
  }
  $('installTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-keuze]');
    if (!b) return;
    installKeuze = b.dataset.keuze;
    toonInstalleer();
  });
  $('knopInstalleer').addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    installPrompt = null; toonInstalleer();
  });
  $('knopAlGedaan').addEventListener('click', () => {
    try { sessionStorage.setItem('vk_install_dicht', '1'); } catch (e) { /* niets */ }
    $('installeer').hidden = true;
  });

  function render() {
    if (!data) return;
    renderMijn();
    renderTeam();
    $('knopBeheer').hidden = !data.beheerder;
    zetStatus('Bijgewerkt: ' + tijdTekst(data.bijgewerkt) + (DEMO ? ' · testversie met voorbeeldnamen' : ''));
    if ($('schermLogin').hidden === false) toonScherm('schermMijn');
    if (VK.naRender) { try { VK.naRender(); } catch (e) { wis('vk_f2'); } }
  }

  function renderMijn() {
    const v = vandaagIso();
    $('groet').textContent = 'Hoi ' + data.naam + '!';
    const mijn = data.dagen.filter((d) => d.mijn && d.mijn.length);
    const komend = mijn.filter((d) => d.datum >= v && d.mijn.some((i) => soort(i.tekst) === 'werk'));
    const eerst = komend[0];
    $('volgende').innerHTML = eerst
      ? '<h2>' + (eerst.datum === v ? 'Vandaag werk je' : 'Je volgende dienst') + '</h2>' +
        '<div class="groot">' + eerst.mijn.filter((i) => soort(i.tekst) === 'werk').map((i) => esc(i.tekst)).join(' en ') + '</div>' +
        '<div class="dag">' + esc(mooiDatum(eerst.datum)) + '</div>'
      : '<h2>Je volgende dienst</h2><div class="dag">Er staat nog geen dienst voor je ingepland.</div>';

    const toon = mijn.filter((d) => d.datum >= isoVan(new Date(Date.now() - 2 * 86400000)));
    if (!toon.length) { $('mijnLijst').innerHTML = '<p class="leeg">Geen diensten gevonden.</p>'; return; }
    let html = '';
    let week = null;
    toon.forEach((d) => {
      const dt = datumVan(d.datum);
      const w = weekNr(dt);
      if (w !== week) {
        week = w;
        html += '<div class="week">Week ' + w + (w === weekNr(new Date()) ? ' · deze week' : '') + '</div>';
      }
      const cls = d.datum === v ? ' vandaag' : d.datum < v ? ' voorbij' : '';
      html += '<div class="dienst' + cls + '" data-datum="' + d.datum + '">' +
        '<div class="datumblok"><div class="wd">' + WD[dt.getDay()] + '</div><div class="nr">' + dt.getDate() + '</div></div>' +
        '<div class="items">' + d.mijn.map(itemHtml).join('') + '<div class="acties"></div></div></div>';
    });
    $('mijnLijst').innerHTML = html;
  }

  function renderTeam() {
    const v = vandaagIso();
    const dagen = data.dagen.filter((d) => d.datum >= v).slice(0, 28);
    if (!gekozenDag || !dagen.some((d) => d.datum === gekozenDag)) gekozenDag = dagen.length ? dagen[0].datum : null;
    $('dagStrip').innerHTML = dagen.map((d) => {
      const dt = datumVan(d.datum);
      const ik = d.mijn && d.mijn.some((i) => soort(i.tekst) === 'werk');
      return '<button role="tab" data-dag="' + d.datum + '" class="' + (d.datum === gekozenDag ? 'actief ' : '') + (ik ? 'ikwerk' : '') + '">' +
        '<span class="wd">' + WD[dt.getDay()] + '</span><span class="nr">' + dt.getDate() + '</span></button>';
    }).join('');
    const dag = dagen.find((d) => d.datum === gekozenDag);
    if (!dag) { $('dagInfo').innerHTML = '<p class="leeg">Geen rooster gevonden.</p>'; $('dagTeam').innerHTML = ''; return; }

    const info = Object.keys(dag.info || {});
    $('dagInfo').innerHTML = '<h2>' + esc(mooiDatum(dag.datum)) + '</h2>' +
      (info.length ? info.map((k) => '<div class="rij"><span class="naam">' + esc(k) + '</span><span class="wat">' + dag.info[k].map(esc).join('<br>') + '</span></div>').join('')
        : '<p class="sub" style="margin:0">Geen openingstijden ingevuld.</p>');

    const team = (dag.team || []).slice().sort((a, b) => {
      const wa = a.items.some((i) => soort(i.tekst) === 'werk') ? 0 : 1;
      const wb = b.items.some((i) => soort(i.tekst) === 'werk') ? 0 : 1;
      return wa - wb || a.naam.localeCompare(b.naam);
    });
    $('dagTeam').innerHTML = '<h2>Wie werkt er</h2>' + (team.length
      ? team.map((p) => '<div class="rij"><span class="naam' + (p.naam === data.naam ? ' ik' : '') + '"><span class="avatar">' + esc(p.naam.charAt(0).toUpperCase()) + '</span>' + esc(p.naam) + '</span><span class="wat">' + p.items.map(itemHtml).join('') + '</span></div>').join('')
      : '<p class="sub" style="margin:0">Niemand ingeroosterd.</p>');
  }

  /* ---------- beheer (alleen voor beheerders) ---------- */
  let beheerMelding = null;

  async function beheerActie(actie, naam) {
    const login = lees(OPSLAG_LOGIN);
    if (!login || !data || !data.beheerder) return;
    $('beheerFout').hidden = true;
    if (actie !== 'overzicht') beheerMelding = null;
    try {
      const res = await haalOp({ sleutel: login.sleutel, actie: actie, naam: naam || '' });
      if (!res.ok) {
        if (res.opnieuw) { wis(OPSLAG_LOGIN); wis(OPSLAG_DATA); return toonLogin(res.fout); }
        $('beheerFout').textContent = res.fout; $('beheerFout').hidden = false; return;
      }
      if (res.sleutel) schrijf(OPSLAG_LOGIN, { naam: login.naam, sleutel: res.sleutel });
      if (res.melding) beheerMelding = res.melding;
      renderBeheer(res);
    } catch (e) {
      $('beheerFout').textContent = 'Geen verbinding. Probeer het opnieuw.'; $('beheerFout').hidden = false;
    }
  }

  function renderBeheer(res) {
    $('knopSheet').href = res.sheetUrl || '#';
    $('pinMelding').hidden = !beheerMelding;
    if (beheerMelding) {
      $('pinMelding').innerHTML = '<h2>Nieuwe pincode voor ' + esc(beheerMelding.naam) + '</h2>' +
        '<div class="pin">' + esc(beheerMelding.pin) + '</div>' +
        '<p class="sub" style="margin:0">Geef deze persoonlijk door. De oude pincode werkt niet meer en die telefoon is uitgelogd.</p>';
    }
    const lijst = res.overzicht || [];
    const statusTekst = { actief: 'Actief', geblokkeerd: 'Geblokkeerd', geen: 'Nog geen pincode' };
    $('beheerLijst').innerHTML = '<h2>Collega\'s</h2>' + lijst.map((p) =>
      '<div class="rij"><span class="naam"><span class="avatar">' + esc(p.naam.charAt(0).toUpperCase()) + '</span>' +
      '<span>' + esc(p.naam) + (p.beheerder ? ' <span class="rol">beheerder</span>' : '') +
      '<br><span class="label ' + (p.status === 'actief' ? 'ok' : p.status === 'geblokkeerd' ? 'ziek' : 'vrij') + '">' + statusTekst[p.status] + '</span>' +
      (p.inRooster ? '' : ' <span class="rol">niet in rooster</span>') + '</span></span>' +
      '<span class="knoppen">' +
      '<button class="kleinknop" data-actie="pincode" data-naam="' + esc(p.naam) + '">' + (p.status === 'geen' ? 'Pincode maken' : 'Nieuwe pincode') + '</button>' +
      (p.naam !== data.naam && p.status === 'actief' ? '<button class="kleinknop rood" data-actie="blokkeren" data-naam="' + esc(p.naam) + '">Blokkeren</button>' : '') +
      (p.naam !== data.naam && !p.inRooster && p.status !== 'geen' ? '<button class="kleinknop rood" data-actie="verwijderen" data-naam="' + esc(p.naam) + '">Verwijderen</button>' : '') +
      '</span></div>').join('');
  }

  const bevestig = {
    pincode: (n) => 'Nieuwe pincode maken voor ' + n + '? Een oude pincode werkt dan niet meer.',
    blokkeren: (n) => n + ' blokkeren? ' + n + ' kan dan niet meer inloggen tot je een nieuwe pincode maakt.',
    verwijderen: (n) => n + ' uit de lijst verwijderen?',
    uitloggen: () => 'Alle telefoons uitloggen? Iedereen moet daarna opnieuw inloggen met naam en pincode.',
  };

  /* ---------- demo (alleen voorbeeldnamen, geen echte gegevens) ---------- */
  function demoData(verzoek) {
    let naam = verzoek.naam, pin = verzoek.pin;
    if (verzoek.sleutel) { naam = String(verzoek.sleutel).replace(/^demo\./, ''); pin = '1234'; }
    if (verzoek.actie && String(verzoek.actie).indexOf('f2_') === 0) return VK.demoF2(verzoek, naam);
    if (verzoek.actie) return demoBeheer(verzoek);
    const namen = ['Sanne', 'Tim', 'Lotte', 'Bram', 'Eva', 'Ruben'];
    const gevonden = namen.find((n) => n.toLowerCase() === String(naam).trim().toLowerCase());
    if (!gevonden || pin !== '1234') return { ok: false, fout: 'Naam of pincode klopt niet.' };
    const diensten = ['08.30-12.00 uur', '12.00-20.00 uur', '17.00-20.00 uur', '11.30-17.00 uur', '08.00-17.00 uur'];
    const dagen = [];
    for (let i = -7; i <= 56; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      const iso = isoVan(d);
      const team = [];
      namen.forEach((n, k) => {
        const h = (d.getDate() * 7 + d.getMonth() * 3 + k * 5) % 9;
        if (h < 4) team.push({ naam: n, items: [{ tekst: diensten[(h + k) % diensten.length], rol: '' }] });
        else if (h === 4 && k === 3) team.push({ naam: n, items: [{ tekst: 'Verlof', rol: '' }] });
      });
      if (d.getDay() === 2 && i > 10) team.push({ naam: 'Lotte', items: [{ tekst: 'Ziek', rol: '' }] });
      dagen.push({
        datum: iso,
        info: d.getDay() === 0 ? { Receptie: ['08.30-12.00 uur'] } : { Receptie: ['08.30-12.00 uur', '14.00-17.00 uur'], Brasserie: ['12.00-20.00 uur'] },
        mijn: (team.find((t) => t.naam === gevonden) || { items: [] }).items,
        team: team,
      });
    }
    return { ok: true, naam: gevonden, beheerder: gevonden === 'Sanne', sleutel: 'demo.' + gevonden, bijgewerkt: new Date().toISOString(), dagen: dagen };
  }

  const demoPins = { Sanne: 'actief', Tim: 'actief', Lotte: 'actief', Bram: 'geblokkeerd', Eva: 'actief', Ruben: 'geen' };
  function demoBeheer(v) {
    const n = v.naam;
    if (v.actie === 'pincode') demoPins[n] = 'actief';
    if (v.actie === 'blokkeren') demoPins[n] = 'geblokkeerd';
    return {
      ok: true, sleutel: v.sleutel, sheetUrl: '#',
      melding: v.actie === 'pincode' ? { naam: n, pin: String(1000 + Math.floor(Math.random() * 9000)) } : null,
      overzicht: Object.keys(demoPins).map((k) => ({ naam: k, status: demoPins[k], beheerder: k === 'Sanne', inRooster: true })),
    };
  }

  /* ---------- gebeurtenissen ---------- */
  $('beheerLijst').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-actie]');
    if (!b) return;
    if (!window.confirm(bevestig[b.dataset.actie](b.dataset.naam))) return;
    beheerActie(b.dataset.actie, b.dataset.naam);
  });
  $('formNieuw').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = $('invNieuw').value.trim();
    if (!n) return;
    if (!window.confirm('Pincode maken voor ' + n + '? Gebruik dezelfde naam als bovenaan de kolom in het rooster.')) return;
    $('invNieuw').value = '';
    beheerActie('pincode', n);
  });
  $('knopIedereenUit').addEventListener('click', () => {
    if (window.confirm(bevestig.uitloggen())) beheerActie('uitloggen');
  });

  $('formLogin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const knop = e.target.querySelector('button');
    const naam = $('invNaam').value.trim();
    const pin = $('invPin').value.trim();
    knop.disabled = true; knop.textContent = 'Bezig…';
    $('loginFout').hidden = true;
    try {
      const res = await haalOp({ naam: naam, pin: pin });
      if (!res.ok) { $('loginFout').textContent = res.fout; $('loginFout').hidden = false; return; }
      schrijf(OPSLAG_LOGIN, { naam: res.naam, sleutel: res.sleutel });
      delete res.sleutel;
      schrijf(OPSLAG_DATA, res);
      data = res;
      $('invPin').value = '';
      render();
      toonScherm('schermMijn');
    } catch (err) {
      $('loginFout').textContent = 'Geen verbinding. Probeer het opnieuw.';
      $('loginFout').hidden = false;
    } finally {
      knop.disabled = false; knop.textContent = 'Inloggen';
    }
  });

  $('knopUit').addEventListener('click', () => {
    wis(OPSLAG_LOGIN); wis(OPSLAG_DATA); data = null;
    if (VK.uitgelogd) VK.uitgelogd();
    toonLogin();
  });
  $('knopBeheer').addEventListener('click', () => toonScherm('schermBeheer'));

  document.querySelectorAll('.onder button[data-scherm]').forEach((b) => {
    b.addEventListener('click', () => toonScherm(b.dataset.scherm));
  });
  $('knopVernieuw').addEventListener('click', () => vernieuw(false));

  $('dagStrip').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-dag]');
    if (!b) return;
    gekozenDag = b.dataset.dag;
    renderTeam();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && data) vernieuw(true);
  });

  /* ---------- gedeeld met extra.js (verlof, vervanging, uren, beschikbaarheid) ---------- */
  const VK = window.VK = {
    haalOp: haalOp, lees: lees, schrijf: schrijf, wis: wis, OPSLAG_LOGIN: OPSLAG_LOGIN, OPSLAG_DATA: OPSLAG_DATA,
    data: () => data, DEMO: DEMO, esc: esc, isoVan: isoVan, datumVan: datumVan, vandaagIso: vandaagIso,
    mooiDatum: mooiDatum, soort: soort, weekNr: weekNr, WD: WD, WD_LANG: WD_LANG, MND: MND,
    toonScherm: toonScherm, toonLogin: toonLogin, zetStatus: zetStatus, vernieuw: vernieuw,
  };

  /* ---------- opstartanimatie: één keer per keer openen ---------- */
  (function () {
    const sp = $('splash');
    if (!sp) return;
    let gezien = false;
    try { gezien = sessionStorage.getItem('vk_splash') === '1'; sessionStorage.setItem('vk_splash', '1'); } catch (e) { /* niets */ }
    if (gezien) { sp.classList.add('klaar'); return; }
    sp.addEventListener('animationend', (e) => { if (e.animationName === 'splashweg') sp.classList.add('klaar'); });
    sp.addEventListener('click', () => sp.classList.add('klaar'));
    setTimeout(() => sp.classList.add('klaar'), 3000);
  })();

  /* ---------- inzoomen met twee vingers uit ---------- */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  let laatsteTik = 0;
  document.addEventListener('touchend', (e) => {
    const nu = Date.now();
    if (nu - laatsteTik < 300 && !e.target.closest('input, textarea, select')) e.preventDefault();
    laatsteTik = nu;
  }, { passive: false });

  /* ---------- start (na extra.js) ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    data = lees(OPSLAG_LOGIN) ? lees(OPSLAG_DATA) : null;
    if (data) {
      toonScherm('schermMijn');
      try { render(); } catch (e) {
        // opgeslagen rooster past niet meer bij deze versie: weggooien en vers ophalen
        data = null; wis(OPSLAG_DATA); wis('vk_f2');
        vernieuw(false);
        return;
      }
      vernieuw(true);
      const doel = (location.hash || '').slice(1);
      if (doel && window.VK && VK.naarSchermUitMelding) { history.replaceState(null, '', location.pathname); setTimeout(() => VK.naarSchermUitMelding(doel), 50); }
    }
    else if (lees(OPSLAG_LOGIN)) { toonScherm('schermMijn'); vernieuw(false); }
    else toonLogin();
  });
})();
