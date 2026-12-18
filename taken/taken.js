/* Vinkenkamp Taken – eigen takenlijst voor schoonmaak, technische dienst, groen, receptie en brasserie */
(function () {
  'use strict';

  const CFG = window.ROOSTER_CONFIG || {};
  const DEMO = !CFG.endpoint || /[?&]demo\b/.test(location.search);
  const OPSLAG_LOGIN = DEMO ? 'vk_taken_demo_login' : 'vk_login'; // zelfde inlog als de rooster-app
  const OPSLAG_DATA = DEMO ? 'vk_taken_demo_data' : 'vk_taken_data';
  const WD = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  const MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  const IKOON = {
    Schoonmaak: 'M19.4 3.2 13 9.6l1.4 1.4 6.4-6.4-1.4-1.4ZM11.6 11l-1.4 1.4c-2 .2-4.7 1.1-6.2 4.6L3 21h4l1.1-2 .9 2h3l-.8-2.6c1.6-1.4 2.4-3 2.6-4.6L15.2 12 11.6 11Z',
    Technisch: 'M22.7 19 13.6 9.9c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4Z',
    Groen: 'M17 8C8 10 5.9 16.2 3.8 21.3l1.9.7.9-2.3c.5.2 1 .3 1.4.3C19 20 22 3 22 3c-1 2-8 2.3-13 3.3S2 11.5 2 13.5s1.8 3.8 1.8 3.8C7 8 17 8 17 8Z',
    Receptie: 'M12 2a3 3 0 0 0-3 3h6a3 3 0 0 0-3-3ZM3 18v2h18v-2H3Zm1-1h16a8 8 0 0 0-16 0Z',
    Brasserie: 'M11 9H9V2H7v7H5V2H3v7c0 2.1 1.7 3.8 3.8 4V22h2.5v-9c2-.2 3.7-1.9 3.7-4V2h-2v7Zm5-3v8h2.5v8H21V2c-2.8 0-5 2.2-5 4Z'
  };
  const SNEL = {
    Schoonmaak: ['Eindschoonmaak na vertrek', 'Tussenschoonmaak', 'Sanitair schoonmaken', 'Bedden opmaken'],
    Technisch: ['Lekkage', 'Lamp kapot', 'Storing verwarming', 'Verstopping', 'Iets los of kapot'],
    Groen: ['Gras maaien', 'Heg snoeien', 'Bladeren ruimen', 'Afval opruimen'],
    Receptie: ['Gast bellen', 'Sleutel klaarleggen', 'Klacht van gast'],
    Brasserie: ['Koeling werkt niet', 'Bestelling aanvullen', 'Apparaat kapot']
  };
  const STATUS = { open: 'Open', bezig: 'Bezig', klaar: 'Klaar', geannuleerd: 'Geannuleerd' };

  const $ = (id) => document.getElementById(id);
  let st = null;               // alles van de server
  let login = null;
  let filterAfd = 'Alle';
  let filterStatus = 'open';
  let zoekTekst = '';
  let open = null;             // geopende taak (id)
  const fotoCache = {};
  let tikker = null;

  /* ---------- hulpjes ---------- */
  function lees(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function schrijf(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* vol of geblokkeerd */ } }
  function wis(k) { try { localStorage.removeItem(k); } catch (e) { /* niets */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function vandaag() { return iso(new Date()); }
  function datum(s) { const p = String(s).slice(0, 10).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function tijdstip(s) { const m = String(s || '').match(/(\d+)-(\d+)-(\d+) (\d+):(\d+)/); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null; }
  function mooiDag(s) {
    if (!s) return '';
    const d = datum(s), v = vandaag();
    const dagen = Math.round((d - datum(v)) / 864e5);
    if (dagen === 0) return 'vandaag';
    if (dagen === 1) return 'morgen';
    if (dagen === -1) return 'gisteren';
    return WD[d.getDay()].slice(0, 2) + ' ' + d.getDate() + ' ' + MND[d.getMonth()];
  }
  function mooiMoment(s) { const d = tijdstip(s); return d ? mooiDag(iso(d)) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : esc(s); }
  function duur(min) { min = Math.round(min); return min < 60 ? min + ' min' : Math.floor(min / 60) + ' u ' + pad(min % 60); }
  function svg(afd) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (IKOON[afd] || IKOON.Technisch) + '"/></svg>'; }
  function afdKlas(a) { return 'afd-' + String(a || '').replace(/[^A-Za-z]/g, ''); }
  function isOpen(t) { return t.status === 'open' || t.status === 'bezig'; }
  function teLaat(t) { return isOpen(t) && t.deadline && t.deadline < vandaag(); }
  function vanMij(t) { return t.aan && t.aan.toLowerCase() === st.ik.toLowerCase(); }
  function inMijnAfd(t) { return (st.mijnAfdelingen || []).indexOf(t.afdeling) >= 0; }

  function toast(tekst, soort) {
    const t = $('toast');
    t.textContent = tekst;
    t.className = 'toast zichtbaar ' + (soort || 'ok');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.className = 'toast'; }, 2600);
  }

  /* ---------- server ---------- */
  async function haalOp(verzoek) {
    if (DEMO) { await new Promise((r) => setTimeout(r, 180)); return window.TK_DEMO(verzoek); }
    const r = await fetch(CFG.endpoint, { method: 'POST', body: JSON.stringify(verzoek), redirect: 'follow', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error('netwerk');
    return r.json();
  }

  async function api(actie, extra, stil) {
    if (!login) return null;
    let res;
    try {
      res = await haalOp(Object.assign({ sleutel: login.sleutel, actie: actie }, extra || {}));
    } catch (e) {
      if (!stil) toast('Geen verbinding. Probeer het zo opnieuw.', 'fout');
      zetStatus(st ? 'Geen verbinding. Je ziet de lijst van ' + mooiMoment(st.bijgewerkt.replace('T', ' ')) : 'Geen verbinding.');
      return null;
    }
    if (res.sleutel) { login.sleutel = res.sleutel; schrijf(OPSLAG_LOGIN, login); }
    if (!res.ok) {
      if (actie === 'f2_taak_lijst') {
        if (res.fout === 'Onbekende actie.') { toonNietGekoppeld(); return null; }
        wis(OPSLAG_LOGIN); login = null; toonLogin(res.fout); return null;
      }
      toast(res.fout || 'Dat lukte niet.', 'fout');
      return null;
    }
    if (res.taken) { st = res.taken; schrijf(OPSLAG_DATA, st); render(); }
    zetStatus('');
    return res;
  }
  function zetStatus(t) { $('status').textContent = t || ''; }

  /* ---------- schermen ---------- */
  let huidig = 'schermVandaag';
  function toonScherm(id) {
    huidig = id;
    document.querySelectorAll('main.scherm').forEach((m) => { m.hidden = m.id !== id; });
    const binnen = id !== 'schermLogin';
    $('nav').hidden = !binnen;
    $('knopMeld').hidden = !binnen;
    $('knopVernieuw').hidden = !binnen;
    $('knopRooster').hidden = !binnen || DEMO;
    document.querySelectorAll('.onder button[data-scherm]').forEach((b) => b.classList.toggle('actief', b.dataset.scherm === id));
    window.scrollTo(0, 0);
  }
  function toonLogin(fout) {
    toonScherm('schermLogin');
    $('loginFout').textContent = fout || '';
    $('loginFout').hidden = !fout;
  }
  function toonNietGekoppeld() {
    toonScherm('schermVandaag');
    $('nav').hidden = true; $('knopMeld').hidden = true;
    $('groet').textContent = 'Bijna klaar';
    $('groetSub').textContent = '';
    $('tellers').innerHTML = '';
    $('vandaagSpoed').innerHTML = '<div class="kaart"><p>De takenlijst is nog niet aan de server gekoppeld. De planner moet eerst één ding in Google Apps Script doen.</p>' +
      '<a class="hoofdknop knoplink" href="?demo">Bekijk de testversie</a></div>';
    $('vandaagMijn').innerHTML = ''; $('vandaagAfd').innerHTML = '';
  }

  /* ---------- tekenen ---------- */
  function render() {
    if (!st) return;
    renderVandaag();
    renderTaken();
    renderObjecten();
    renderBeheer();
    const n = st.taken.filter((t) => isOpen(t) && (vanMij(t) || (t.prio && inMijnAfd(t)))).length;
    $('badge').hidden = !n;
    $('badge').textContent = n;
    if (open) { const t = st.taken.find((x) => x.id === open); if (t && !$('laag').hidden && $('velInhoud').dataset.soort === 'taak') toonTaak(t.id, true); }
  }

  function sorteer(a, b) {
    if (a.prio !== b.prio) return a.prio ? -1 : 1;
    if ((a.status === 'bezig') !== (b.status === 'bezig')) return a.status === 'bezig' ? -1 : 1;
    return String(a.deadline).localeCompare(String(b.deadline)) || String(a.object).localeCompare(String(b.object), 'nl', { numeric: true });
  }

  function taakHtml(t, i) {
    const meta = [];
    if (t.object) meta.push('<span>📍 ' + esc(t.object) + '</span>');
    if (isOpen(t) && t.deadline) meta.push('<span class="' + (teLaat(t) ? 'te-laat' : '') + '">' + (teLaat(t) ? 'Te laat: ' : '') + mooiDag(t.deadline) + '</span>');
    if (t.status === 'klaar' && t.klaar) meta.push('<span>Klaar ' + mooiMoment(t.klaar) + (t.minuten ? ' · ' + duur(t.minuten) : '') + '</span>');
    meta.push('<span>' + (t.aan ? '👤 ' + esc(t.aan) : 'Nog niemand') + '</span>');
    if (t.fotos && t.fotos.length) meta.push('<span>📷 ' + t.fotos.length + '</span>');
    if (t.bron === 'legionella') meta.push('<span>💧 legionella</span>');
    else if (t.bron === 'terugkerend') meta.push('<span>🔁 onderhoud</span>');
    return '<button class="taak ' + afdKlas(t.afdeling) + (t.prio && isOpen(t) ? ' prio' : '') + (t.status === 'klaar' || t.status === 'geannuleerd' ? ' klaar' : '') +
      '" data-taak="' + esc(t.id) + '" style="animation-delay:' + Math.min(i || 0, 12) * 0.03 + 's">' +
      '<span class="ikoon">' + svg(t.afdeling) + '</span>' +
      '<span class="midden"><span class="titel">' + esc(t.titel) + '</span><span class="meta">' + meta.join('') + '</span></span>' +
      '<span class="rechts">' + (t.prio && isOpen(t) ? '<span class="spoedlabel">Spoed</span>' : '') + '<span class="label ' + t.status + '">' + STATUS[t.status] + '</span></span></button>';
  }
  function lijstHtml(titel, taken, leeg) {
    return '<div class="sectiekop"><h2>' + titel + '</h2><span class="aantal">' + taken.length + '</span></div>' +
      (taken.length ? taken.map(taakHtml).join('') : '<p class="leeg">' + leeg + '</p>');
  }

  function renderVandaag() {
    const uur = new Date().getHours();
    $('groet').textContent = (uur < 12 ? 'Goedemorgen' : uur < 18 ? 'Goedemiddag' : 'Goedenavond') + ', ' + st.ik;
    const d = new Date();
    $('groetSub').textContent = 'Het is ' + WD[d.getDay()] + ' ' + d.getDate() + ' ' + MND[d.getMonth()] + '. Dit staat er voor je klaar.';
    const v = vandaag();
    const openT = st.taken.filter(isOpen);
    const mijn = openT.filter((t) => vanMij(t) && (!t.deadline || t.deadline <= v)).sort(sorteer);
    const spoed = openT.filter((t) => t.prio && !vanMij(t)).sort(sorteer);
    const afd = openT.filter((t) => !t.aan && !t.prio && inMijnAfd(t) && (!t.deadline || t.deadline <= v)).sort(sorteer);
    const klaarVandaag = st.taken.filter((t) => t.status === 'klaar' && String(t.klaar).slice(0, 10) === v && vanMij(t)).length;
    $('tellers').innerHTML =
      '<button class="teltegel oranje" data-ga="mijn"><b>' + mijn.length + '</b><span>Voor mij</span></button>' +
      '<button class="teltegel rood" data-ga="spoed"><b>' + openT.filter((t) => t.prio).length + '</b><span>Spoed</span></button>' +
      '<button class="teltegel blauw" data-ga="klaar"><b>' + klaarVandaag + '</b><span>Klaar vandaag</span></button>';
    $('vandaagSpoed').innerHTML = spoed.length ? lijstHtml('Spoed', spoed, '') : '';
    $('vandaagMijn').innerHTML = lijstHtml('Mijn taken voor vandaag', mijn, mijn.length || klaarVandaag ? 'Alles af. Lekker bezig! 🎉' : 'Er staat niets op jouw naam. Pak een taak hieronder of bij Taken.');
    const naamAfd = (st.mijnAfdelingen || []).join(', ');
    $('vandaagAfd').innerHTML = naamAfd
      ? lijstHtml('Vrij te pakken · ' + esc(naamAfd), afd, 'Geen losse taken in jouw afdeling.')
      : '<div class="kaart"><h2>Bij welke afdeling hoor je?</h2><p class="sub">Kies je afdeling, dan zie je hier de taken die nog niemand heeft opgepakt en krijg je spoedmeldingen.</p><button class="hoofdknop klein" data-ga="afdeling">Afdeling kiezen</button></div>';
  }

  function renderTaken() {
    const afdelingen = ['Alle'].concat(st.afdelingen);
    $('filterAfd').innerHTML = afdelingen.map((a) => '<button data-afd="' + esc(a) + '" class="' + (a === filterAfd ? 'actief' : '') + '">' + esc(a) + '</button>').join('');
    const statussen = [['open', 'Te doen'], ['mijn', 'Van mij'], ['laat', 'Te laat'], ['klaar', 'Klaar'], ['alles', 'Alles']];
    $('filterStatus').innerHTML = statussen.map((s) => '<button data-status="' + s[0] + '" class="' + (s[0] === filterStatus ? 'actief' : '') + '">' + s[1] + '</button>').join('');
    const z = zoekTekst.toLowerCase();
    let lijst = st.taken.filter((t) => filterAfd === 'Alle' || t.afdeling === filterAfd);
    if (filterStatus === 'open') lijst = lijst.filter(isOpen);
    if (filterStatus === 'mijn') lijst = lijst.filter((t) => isOpen(t) && vanMij(t));
    if (filterStatus === 'laat') lijst = lijst.filter(teLaat);
    if (filterStatus === 'klaar') lijst = lijst.filter((t) => !isOpen(t));
    if (z) lijst = lijst.filter((t) => [t.titel, t.object, t.aan, t.omschrijving, t.door].join(' ').toLowerCase().indexOf(z) >= 0);
    lijst.sort(filterStatus === 'klaar' ? (a, b) => String(b.klaar || b.gemaakt).localeCompare(String(a.klaar || a.gemaakt)) : sorteer);
    $('takenLijst').innerHTML = lijst.length ? lijst.map(taakHtml).join('') : '<p class="leeg">Geen taken gevonden.</p>';
  }

  function renderObjecten() {
    const groepen = {};
    st.objecten.forEach((o) => { (groepen[o.groep || 'Overig'] = groepen[o.groep || 'Overig'] || []).push(o); });
    const openPer = {};
    st.taken.filter(isOpen).forEach((t) => { openPer[t.object] = (openPer[t.object] || 0) + 1; });
    $('objLijst').innerHTML = Object.keys(groepen).sort().map((g) => '<div class="objgroep"><div class="sectiekop"><h2>' + esc(g) + '</h2><span class="aantal">' + groepen[g].length + '</span></div><div class="objgrid">' +
      groepen[g].sort((a, b) => a.naam.localeCompare(b.naam, 'nl', { numeric: true })).map((o) => '<button class="obj ' + esc(o.status) + '" data-obj="' + esc(o.id) + '"><i class="stip"></i>' +
        '<div class="objnaam">' + esc(o.naam) + '</div><div class="objsub">' + ({ schoon: 'Schoon', vuil: 'Moet schoon', bezet: 'Bezet' }[o.status] || 'Geen status') + (o.legionella ? ' · 💧' : '') + '</div>' +
        (openPer[o.naam] ? '<span class="open">' + openPer[o.naam] + ' open</span>' : '') + '</button>').join('') + '</div></div>').join('') ||
      '<p class="leeg">Nog geen plekken. Een beheerder kan ze toevoegen bij Meer.</p>';
  }

  function renderBeheer() {
    $('beheerMijn').innerHTML = '<h2>Mijn afdeling</h2><p class="sub klein" style="margin-top:0">Je ziet taken van je afdeling bij Vandaag en krijgt een melding bij spoed.</p>' +
      '<div class="keuzerij">' + st.afdelingen.map((a) => '<button class="' + afdKlas(a) + ((st.mijnAfdelingen || []).indexOf(a) >= 0 ? ' actief' : '') + '" data-mijnafd="' + esc(a) + '">' + svg(a) + esc(a) + '</button>').join('') + '</div>' +
      (DEMO ? '<button class="tekstlink" id="demoReset">Testversie opnieuw beginnen</button>' : '');
    const toon = st.beheerder;
    ['beheerStats', 'beheerHerhaal', 'beheerObjecten'].forEach((id) => { $(id).hidden = !toon; });
    if (!toon) return;
    // cijfers
    const week = iso(new Date(Date.now() - 7 * 864e5));
    const klaar = st.taken.filter((t) => t.status === 'klaar' && String(t.klaar).slice(0, 10) >= week);
    const metTijd = klaar.filter((t) => t.minuten > 0);
    const gem = metTijd.length ? metTijd.reduce((s, t) => s + t.minuten, 0) / metTijd.length : 0;
    const openT = st.taken.filter(isOpen);
    const max = Math.max(1, ...st.afdelingen.map((a) => openT.filter((t) => t.afdeling === a).length));
    $('beheerStats').innerHTML = '<h2>Hoe staan we ervoor</h2><div class="statgrid">' +
      '<div class="stat"><b>' + openT.length + '</b><span>open taken</span></div>' +
      '<div class="stat"><b>' + openT.filter(teLaat).length + '</b><span>te laat</span></div>' +
      '<div class="stat"><b>' + klaar.length + '</b><span>klaar in 7 dagen</span></div>' +
      '<div class="stat"><b>' + (gem ? duur(gem) : '–') + '</b><span>gemiddeld per taak</span></div></div>' +
      '<div style="margin-top:14px">' + st.afdelingen.map((a) => { const n = openT.filter((t) => t.afdeling === a).length; return '<div class="' + afdKlas(a) + '"><div class="balkrij"><span>' + esc(a) + '</span><span>' + n + '</span></div><div class="balk"><i style="width:' + (n / max * 100) + '%"></i></div></div>'; }).join('') + '</div>';
    // terugkerend onderhoud
    $('beheerHerhaal').innerHTML = '<h2>Vast onderhoud en controles</h2><p class="sub klein" style="margin-top:0">Deze taken komen vanzelf op de lijst, bijvoorbeeld de speeltuinkeuring of het zwembadwater.</p>' +
      (st.herhaal.length ? st.herhaal.map((h) => '<div class="herhaalrij' + (h.actief ? '' : ' uit') + '"><div class="midden"><b>' + esc(h.titel) + '</b><p class="klein">' + esc(h.afdeling) + (h.object ? ' · ' + esc(h.object) : '') + ' · elke ' + h.elke + (h.elke === 1 ? ' dag' : ' dagen') + ' · volgende ' + mooiDag(h.volgende) + (h.actief ? '' : ' · staat uit') + '</p></div><button class="kleinknop" data-herhaal="' + esc(h.id) + '">Wijzig</button></div>').join('') : '<p class="leeg">Nog niets ingesteld.</p>') +
      '<button class="kleinknop breed" data-herhaal="">+ Nieuwe vaste taak</button>';
    $('beheerObjecten').innerHTML = '<h2>Plekken beheren</h2><p class="sub klein" style="margin-top:0">Chalets, sanitair, velden en gebouwen. Met 💧 maakt de app vanzelf een spoeltaak als een plek 7 dagen niet is gespoeld (legionella).</p>' +
      st.objecten.slice().sort((a, b) => (a.groep + a.naam).localeCompare(b.groep + b.naam, 'nl', { numeric: true })).map((o) => '<div class="objrij"><div class="midden"><b>' + esc(o.naam) + (o.legionella ? ' 💧' : '') + '</b><p class="klein">' + esc(o.groep) + (o.legionella ? ' · gespoeld ' + mooiDag(o.gespoeld) : '') + '</p></div><button class="kleinknop" data-objwijzig="' + esc(o.id) + '">Wijzig</button></div>').join('') +
      '<button class="kleinknop breed" data-objwijzig="">+ Nieuwe plek</button>';
  }

  /* ---------- venster onderin ---------- */
  function openVel(html, soort) {
    $('velInhoud').innerHTML = html;
    $('velInhoud').dataset.soort = soort || '';
    const laag = $('laag');
    if (laag.hidden) {
      laag.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => laag.classList.add('open')));
    }
  }
  function sluitVel() {
    const laag = $('laag');
    laag.classList.remove('open');
    open = null;
    clearInterval(tikker);
    setTimeout(() => { laag.hidden = true; $('velInhoud').innerHTML = ''; }, 260);
  }

  function plekOpties(gekozen) {
    const groepen = {};
    st.objecten.forEach((o) => { (groepen[o.groep] = groepen[o.groep] || []).push(o.naam); });
    return '<option value="">Geen vaste plek</option>' + Object.keys(groepen).sort().map((g) => '<optgroup label="' + esc(g) + '">' +
      groepen[g].sort((a, b) => a.localeCompare(b, 'nl', { numeric: true })).map((n) => '<option' + (n === gekozen ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</optgroup>').join('');
  }
  function mensOpties(gekozen, leeg) {
    return '<option value="">' + (leeg || 'Iedereen van de afdeling') + '</option>' + st.mensen.map((n) => '<option' + (n === gekozen ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
  }

  /* ----- melden ----- */
  let meldFotos = [];
  function toonMelden(plek) {
    meldFotos = [];
    const start = (st.mijnAfdelingen || [])[0] || 'Technisch';
    openVel('<h3>Melden</h3><p class="sub">Een taak, storing of klacht. Hij staat meteen bij de juiste mensen.</p>' +
      '<form id="formMeld" autocomplete="off">' +
      '<label>Afdeling</label><div class="keuzerij" id="meldAfd">' + st.afdelingen.map((a) => '<button type="button" class="' + afdKlas(a) + (a === start ? ' actief' : '') + '" data-kies="' + esc(a) + '">' + svg(a) + esc(a) + '</button>').join('') + '</div>' +
      '<label>Wat is er aan de hand? <input id="meldTitel" maxlength="80" placeholder="Bijvoorbeeld: lamp kapot" required></label>' +
      '<div class="chips klein" id="meldSnel"></div>' +
      '<label>Plek <select id="meldPlek">' + plekOpties(plek || '') + '</select></label>' +
      '<label class="schakel"><span><b>Spoed</b><br><span class="uitleg">Komt bovenaan en de afdeling krijgt meteen een melding.</span></span><input type="checkbox" id="meldPrio"><span class="knopje"></span></label>' +
      '<label>Uitleg (mag leeg) <textarea id="meldOms" maxlength="600" placeholder="Wat zie je, wat is er nodig?"></textarea></label>' +
      '<label>Foto’s</label><div class="fotos" id="meldFotoLijst"><button type="button" class="fotoknop" id="meldFotoKnop"><svg viewBox="0 0 24 24"><path d="M9 3 7.2 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9Zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-2a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/></svg>Foto</button></div>' +
      '<input type="file" id="meldFoto" accept="image/*" capture="environment" hidden>' +
      '<div class="twee"><label>Klaar op <input type="date" id="meldDatum" value="' + vandaag() + '" min="' + vandaag() + '"></label>' +
      '<label>Voor wie <select id="meldAan">' + mensOpties('') + '</select></label></div>' +
      '<button class="hoofdknop" type="submit">Versturen</button></form>', 'melden');
    zetSnel(start);
  }
  function zetSnel(afd) {
    $('meldSnel').innerHTML = (SNEL[afd] || []).map((s) => '<button type="button" data-snel="' + esc(s) + '">' + esc(s) + '</button>').join('');
  }
  function verklein(bestand) {
    return new Promise((klaar, mis) => {
      const url = URL.createObjectURL(bestand);
      const img = new Image();
      img.onload = () => {
        const max = 900;
        const f = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let q = 0.7, data = c.toDataURL('image/jpeg', q);
        while (data.length > 260000 && q > 0.3) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
        klaar(data);
      };
      img.onerror = () => { URL.revokeObjectURL(url); mis(new Error('geen foto')); };
      img.src = url;
    });
  }
  function toonMeldFotos() {
    const knop = '<button type="button" class="fotoknop" id="meldFotoKnop"' + (meldFotos.length >= 3 ? ' hidden' : '') + '><svg viewBox="0 0 24 24"><path d="M9 3 7.2 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9Zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-2a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/></svg>Foto</button>';
    $('meldFotoLijst').innerHTML = meldFotos.map((f, i) => '<img src="' + f + '" alt="Foto ' + (i + 1) + '" data-fotoweg="' + i + '">').join('') + knop;
  }
  async function verstuurMelding(e) {
    e.preventDefault();
    const knop = e.target.querySelector('button[type=submit]');
    const afd = (document.querySelector('#meldAfd button.actief') || {}).dataset;
    knop.disabled = true; knop.textContent = 'Versturen…';
    const res = await api('f2_taak_nieuw', {
      titel: $('meldTitel').value.trim(), afdeling: afd ? afd.kies : '', object: $('meldPlek').value, prio: $('meldPrio').checked,
      omschrijving: $('meldOms').value.trim(), deadline: $('meldDatum').value, aan: $('meldAan').value, fotos: meldFotos
    });
    if (!res) { knop.disabled = false; knop.textContent = 'Versturen'; return; }
    meldFotos.forEach((f, i) => { const t = st.taken.find((x) => x.id === res.id); if (t && t.fotos[i]) fotoCache[t.fotos[i]] = f; });
    sluitVel();
    toast('Gemeld ✓');
  }

  /* ----- taak bekijken ----- */
  function toonTaak(id, alleenVerversen) {
    const t = st.taken.find((x) => x.id === id);
    if (!t) return;
    open = id;
    const magWijzigen = st.beheerder || t.door === st.ik || vanMij(t);
    let acties = '';
    if (t.status === 'open') acties = '<div class="taakacties"><button class="hoofdknop" data-doe="bezig">▶ Starten</button>' + (!t.aan ? '<button class="hoofdknop blauw" data-doe="pak">Ik pak hem</button>' : '') + '</div>';
    if (t.status === 'bezig') acties = '<p class="sub" style="margin:8px 0 0">Bezig sinds ' + mooiMoment(t.gestart) + ' · <span class="tijdloopt" id="tijdLoopt"></span></p><div class="taakacties"><button class="hoofdknop groen" data-doe="klaarvel">✓ Klaar</button></div>';
    if (t.status === 'klaar' || t.status === 'geannuleerd') acties = '<div class="taakacties"><button class="kleinknop breed" data-doe="open">Weer openzetten</button></div>';
    const o = st.objecten.find((x) => x.naam === t.object);
    const html = '<div class="detailkop ' + afdKlas(t.afdeling) + '"><span class="ikoon">' + svg(t.afdeling) + '</span><div><h3>' + esc(t.titel) + '</h3>' +
      (t.prio && isOpen(t) ? '<span class="spoedlabel">Spoed</span> ' : '') + '<span class="label ' + t.status + '">' + STATUS[t.status] + '</span></div></div>' +
      '<dl class="feiten"><dt>Plek</dt><dd>' + (esc(t.object) || '–') + '</dd><dt>Afdeling</dt><dd>' + esc(t.afdeling) + '</dd>' +
      '<dt>Klaar op</dt><dd class="' + (teLaat(t) ? 'te-laat' : '') + '">' + mooiDag(t.deadline) + (teLaat(t) ? ' (te laat)' : '') + '</dd>' +
      '<dt>Wie</dt><dd>' + (esc(t.aan) || 'Nog niemand') + '</dd><dt>Gemeld</dt><dd>' + esc(t.door) + ', ' + mooiMoment(t.gemaakt) + '</dd>' +
      (t.minuten ? '<dt>Tijd</dt><dd>' + duur(t.minuten) + '</dd>' : '') + (t.artikelen ? '<dt>Gebruikt</dt><dd>' + esc(t.artikelen) + '</dd>' : '') + '</dl>' +
      (t.omschrijving ? '<div class="omschrijving">' + esc(t.omschrijving) + '</div>' : '') +
      (o && o.info ? '<div class="omschrijving" style="background:var(--blauw-licht)">ℹ️ ' + esc(o.info) + '</div>' : '') +
      (t.notitie ? '<div class="omschrijving" style="background:#e7f6ec">📝 ' + esc(t.notitie) + '</div>' : '') +
      (t.fotos && t.fotos.length ? '<div class="fotos">' + t.fotos.map((f) => fotoCache[f] ? '<img src="' + fotoCache[f] + '" data-groot="' + esc(f) + '" alt="Foto">' : '<span class="fotoplek" data-laadfoto="' + esc(f) + '">laden…</span>').join('') + '</div>' : '') +
      acties +
      (magWijzigen && isOpen(t) ? '<details class="meer"><summary>Aanpassen</summary><div style="margin-top:10px"><div class="twee"><label>Voor wie <select id="wijzigAan">' + mensOpties(t.aan, 'Nog niemand') + '</select></label>' +
        '<label>Klaar op <input type="date" id="wijzigDatum" value="' + esc(t.deadline) + '"></label></div>' +
        '<label class="schakel"><span><b>Spoed</b></span><input type="checkbox" id="wijzigPrio"' + (t.prio ? ' checked' : '') + '><span class="knopje"></span></label>' +
        '<button class="kleinknop breed" data-doe="wijzig">Wijziging bewaren</button>' +
        '<label style="margin-top:16px">Gaat niet door? Schrijf waarom <input id="annuleerReden" maxlength="400" placeholder="Bijvoorbeeld: dubbel gemeld"></label>' +
        '<button class="kleinknop rood breed" data-doe="annuleer">Taak annuleren</button></div></details>' : '') +
      '<details class="meer"' + (alleenVerversen && document.querySelector('details.meer.log[open]') ? ' open' : '') + '><summary>Geschiedenis (' + t.log.length + ')</summary><ul class="tijdlijn">' +
      t.log.slice().reverse().map((l) => '<li><span class="wanneer">' + mooiMoment(l.t) + ' · ' + esc(l.wie) + '</span>' + esc(l.wat) + '</li>').join('') + '</ul></details>';
    openVel(html, 'taak');
    document.querySelectorAll('[data-laadfoto]').forEach(laadFoto);
    clearInterval(tikker);
    if (t.status === 'bezig') {
      const tik = () => { const el = $('tijdLoopt'); const g = tijdstip(t.gestart); if (el && g) el.textContent = duur(Math.max(0, (Date.now() - g) / 6e4)); };
      tik(); tikker = setInterval(tik, 15000);
    }
  }
  async function laadFoto(el) {
    const fid = el.dataset.laadfoto;
    const res = await (async () => { try { return await haalOp({ sleutel: login.sleutel, actie: 'f2_taak_foto', fid }); } catch (e) { return null; } })();
    if (!res || !res.ok || !res.data) { el.textContent = 'geen foto'; return; }
    fotoCache[fid] = res.data;
    const img = document.createElement('img');
    img.src = res.data; img.alt = 'Foto'; img.dataset.groot = fid;
    el.replaceWith(img);
  }
  function toonKlaarVel(t) {
    const g = tijdstip(t.gestart);
    const min = g ? Math.max(1, Math.round((Date.now() - g) / 6e4)) : 0;
    openVel('<h3>Taak afronden</h3><p class="sub">' + esc(t.titel) + (t.object ? ' · ' + esc(t.object) : '') + '</p><form id="formKlaar">' +
      '<label>Hoe lang heb je erover gedaan? (minuten) <input type="number" id="klaarMin" min="0" max="1440" value="' + min + '" inputmode="numeric"></label>' +
      '<label>Wat heb je gedaan? (mag leeg) <textarea id="klaarNotitie" maxlength="400" placeholder="Bijvoorbeeld: kraanleertje vervangen"></textarea></label>' +
      '<label>Gebruikte spullen (mag leeg) <input id="klaarArt" maxlength="300" placeholder="Bijvoorbeeld: 2x lamp E27, 1x wc-rol"></label>' +
      '<button class="hoofdknop groen" type="submit">✓ Klaar melden</button></form>', 'klaar');
  }

  /* ----- plek bekijken ----- */
  function toonObject(id) {
    const o = st.objecten.find((x) => x.id === id);
    if (!o) return;
    const taken = st.taken.filter((t) => t.object === o.naam);
    const openT = taken.filter(isOpen).sort(sorteer);
    const klaar = taken.filter((t) => !isOpen(t)).sort((a, b) => String(b.klaar).localeCompare(String(a.klaar))).slice(0, 8);
    openVel('<h3>' + esc(o.naam) + '</h3><p class="sub">' + esc(o.groep) + (o.legionella ? ' · 💧 laatst gespoeld ' + mooiDag(o.gespoeld) : '') + '</p>' +
      (o.info ? '<div class="omschrijving" style="background:var(--blauw-licht)">ℹ️ ' + esc(o.info) + '</div>' : '') +
      '<label>Status</label><div class="keuzerij">' + [['schoon', '✨ Schoon'], ['vuil', '🧽 Moet schoon'], ['bezet', '🛏️ Bezet'], ['', 'Geen']].map((s) =>
        '<button data-objstatus="' + s[0] + '" data-id="' + esc(o.id) + '" class="' + (o.status === s[0] ? 'actief' : '') + '">' + s[1] + '</button>').join('') + '</div>' +
      lijstHtml('Open taken', openT, 'Geen open taken.') + (klaar.length ? lijstHtml('Laatst gedaan', klaar, '') : '') +
      '<button class="hoofdknop" data-meldplek="' + esc(o.naam) + '" style="margin-top:12px">+ Taak melden voor deze plek</button>', 'object');
  }

  /* ----- beheer: vaste taak en plek ----- */
  function toonHerhaal(id) {
    const h = st.herhaal.find((x) => x.id === id) || { id: '', titel: '', omschrijving: '', afdeling: 'Technisch', object: '', elke: 7, volgende: vandaag(), actief: true };
    openVel('<h3>' + (h.id ? 'Vaste taak wijzigen' : 'Nieuwe vaste taak') + '</h3><form id="formHerhaal" data-id="' + esc(h.id) + '">' +
      '<label>Wat moet er gebeuren? <input id="hTitel" maxlength="80" value="' + esc(h.titel) + '" placeholder="Bijvoorbeeld: speeltuin controleren" required></label>' +
      '<label>Uitleg <textarea id="hOms" maxlength="400">' + esc(h.omschrijving) + '</textarea></label>' +
      '<div class="twee"><label>Afdeling <select id="hAfd">' + st.afdelingen.map((a) => '<option' + (a === h.afdeling ? ' selected' : '') + '>' + esc(a) + '</option>').join('') + '</select></label>' +
      '<label>Plek <select id="hPlek">' + plekOpties(h.object) + '</select></label></div>' +
      '<div class="twee"><label>Elke … dagen <input type="number" id="hElke" min="1" max="365" value="' + h.elke + '"></label>' +
      '<label>Eerstvolgende keer <input type="date" id="hVolgende" value="' + esc(h.volgende) + '"></label></div>' +
      '<label class="schakel" style="background:var(--vlak)"><span><b>Aan</b></span><input type="checkbox" id="hActief"' + (h.actief ? ' checked' : '') + '><span class="knopje" style="--x:1"></span></label>' +
      '<button class="hoofdknop" type="submit">Bewaren</button></form>', 'herhaal');
  }
  function toonObjWijzig(id) {
    const o = st.objecten.find((x) => x.id === id) || { id: '', groep: '', naam: '', info: '', legionella: false };
    const groepen = Array.from(new Set(st.objecten.map((x) => x.groep).concat(['Chalets', 'Sanitair', 'Kampeerplaatsen', 'Brasserie', 'Terrein', 'Receptie'])));
    openVel('<h3>' + (o.id ? 'Plek wijzigen' : 'Nieuwe plek') + '</h3><form id="formObj" data-id="' + esc(o.id) + '">' +
      '<label>Naam <input id="oNaam" maxlength="60" value="' + esc(o.naam) + '" placeholder="Bijvoorbeeld: Chalet 7" required></label>' +
      '<label>Groep <input id="oGroep" maxlength="40" list="oGroepen" value="' + esc(o.groep) + '" placeholder="Bijvoorbeeld: Chalets"></label><datalist id="oGroepen">' + groepen.map((g) => '<option value="' + esc(g) + '">').join('') + '</datalist>' +
      '<label>Info voor collega’s (mag leeg) <textarea id="oInfo" maxlength="300" placeholder="Bijvoorbeeld: waar de sleutel ligt">' + esc(o.info) + '</textarea></label>' +
      '<label class="schakel" style="background:var(--blauw-licht)"><span><b>💧 Legionella-controle</b><br><span class="uitleg">Elke 7 dagen vanzelf een spoeltaak.</span></span><input type="checkbox" id="oLeg"' + (o.legionella ? ' checked' : '') + '><span class="knopje"></span></label>' +
      '<button class="hoofdknop" type="submit">Bewaren</button>' + (o.id ? '<button type="button" class="tekstlink rood midden" data-objweg="' + esc(o.id) + '">Plek verwijderen</button>' : '') + '</form>', 'obj');
  }

  /* ---------- confetti ---------- */
  function confetti() {
    const c = $('confetti');
    if (!c.getContext || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const x = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight; c.style.display = 'block';
    const kl = ['#ca5817', '#08519e', '#f7cead', '#2e9e57', '#ffffff'];
    const d = Array.from({ length: 90 }, () => ({ x: innerWidth / 2, y: innerHeight * 0.75, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 15 - 6, r: Math.random() * 6 + 4, k: kl[Math.floor(Math.random() * kl.length)], h: Math.random() * 6 }));
    let n = 0;
    (function stap() {
      x.clearRect(0, 0, c.width, c.height);
      d.forEach((p) => { p.x += p.vx; p.y += p.vy; p.vy += 0.45; p.h += 0.2; x.fillStyle = p.k; x.save(); x.translate(p.x, p.y); x.rotate(p.h); x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); });
      if (++n < 90) requestAnimationFrame(stap); else c.style.display = 'none';
    })();
  }

  /* ---------- klikken ---------- */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button, img[data-groot], img[data-fotoweg], .fotogroot');
    if (!b) return;
    if (b.classList.contains('fotogroot')) { b.remove(); return; }
    const d = b.dataset;
    if (d.scherm) return toonScherm(d.scherm);
    if (d.taak) return toonTaak(d.taak);
    if (d.obj) return toonObject(d.obj);
    if (d.sluit !== undefined) return sluitVel();
    if (d.groot) { const g = document.createElement('div'); g.className = 'fotogroot'; g.innerHTML = '<img src="' + fotoCache[d.groot] + '" alt="Foto">'; document.body.appendChild(g); return; }
    if (d.fotoweg !== undefined) { meldFotos.splice(+d.fotoweg, 1); return toonMeldFotos(); }
    if (d.afd) { filterAfd = d.afd; return renderTaken(); }
    if (d.status) { filterStatus = d.status; return renderTaken(); }
    if (d.kies) { document.querySelectorAll('#meldAfd button').forEach((x) => x.classList.toggle('actief', x === b)); return zetSnel(d.kies); }
    if (d.snel) { $('meldTitel').value = d.snel; return; }
    if (b.id === 'meldFotoKnop') return $('meldFoto').click();
    if (d.meldplek !== undefined) return toonMelden(d.meldplek);
    if (d.ga === 'mijn') { filterAfd = 'Alle'; filterStatus = 'mijn'; renderTaken(); return toonScherm('schermTaken'); }
    if (d.ga === 'spoed') { filterAfd = 'Alle'; filterStatus = 'open'; renderTaken(); return toonScherm('schermTaken'); }
    if (d.ga === 'klaar') { filterAfd = 'Alle'; filterStatus = 'klaar'; renderTaken(); return toonScherm('schermTaken'); }
    if (d.ga === 'afdeling') return toonScherm('schermBeheer');
    if (d.mijnafd) {
      const nu = new Set(st.mijnAfdelingen || []);
      nu.has(d.mijnafd) ? nu.delete(d.mijnafd) : nu.add(d.mijnafd);
      b.classList.toggle('actief');
      const r = await api('f2_taak_mijn', { afdelingen: Array.from(nu) });
      if (r) toast('Afdeling bewaard ✓');
      return;
    }
    if (d.objstatus !== undefined) {
      b.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('actief', x === b));
      const r = await api('f2_taak_object', { id: d.id, alleenStatus: true, status: d.objstatus });
      if (r) toast('Status bijgewerkt ✓');
      return;
    }
    if (d.herhaal !== undefined) return toonHerhaal(d.herhaal);
    if (d.objwijzig !== undefined) return toonObjWijzig(d.objwijzig);
    if (d.objweg) {
      if (!b.dataset.zeker) { b.dataset.zeker = '1'; b.textContent = 'Zeker weten? Tik nog een keer (oude taken blijven bewaard)'; return; }
      const o = st.objecten.find((x) => x.id === d.objweg);
      if (await api('f2_taak_object', { id: d.objweg, naam: o ? o.naam : 'x', weg: true })) { sluitVel(); toast('Plek verwijderd'); }
      return;
    }
    if (b.id === 'demoReset') { window.TK_DEMO_RESET(); location.reload(); return; }
    if (d.doe) {
      const t = st.taken.find((x) => x.id === open);
      if (!t) return;
      if (d.doe === 'klaarvel') return toonKlaarVel(t);
      b.disabled = true;
      let r = null;
      if (d.doe === 'bezig') r = await api('f2_taak_status', { id: t.id, status: 'bezig' });
      if (d.doe === 'pak') r = await api('f2_taak_wijzig', { id: t.id, aan: st.ik });
      if (d.doe === 'open') r = await api('f2_taak_status', { id: t.id, status: 'open' });
      if (d.doe === 'wijzig') r = await api('f2_taak_wijzig', { id: t.id, aan: $('wijzigAan').value, deadline: $('wijzigDatum').value, prio: $('wijzigPrio').checked });
      if (d.doe === 'annuleer') {
        const reden = $('annuleerReden').value.trim();
        if (!reden) { b.disabled = false; $('annuleerReden').focus(); toast('Schrijf eerst kort op waarom.', 'fout'); return; }
        r = await api('f2_taak_status', { id: t.id, status: 'geannuleerd', notitie: reden });
      }
      b.disabled = false;
      if (r) { toast({ bezig: 'Gestart. Succes!', pak: 'Staat nu op jouw naam ✓', open: 'Weer open', wijzig: 'Bewaard ✓', annuleer: 'Geannuleerd' }[d.doe]); toonTaak(t.id, true); }
    }
  });

  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (f.id === 'formMeld') return verstuurMelding(e);
    e.preventDefault();
    const knop = f.querySelector('button[type=submit]');
    if (knop) knop.disabled = true;
    let r = null;
    if (f.id === 'formKlaar') {
      const id = open;
      r = await api('f2_taak_status', { id, status: 'klaar', minuten: +$('klaarMin').value, notitie: $('klaarNotitie').value.trim(), artikelen: $('klaarArt').value.trim() });
      if (r) { sluitVel(); confetti(); toast('Top, taak afgerond! ✓'); }
    }
    if (f.id === 'formHerhaal') {
      r = await api('f2_taak_herhaal', { id: f.dataset.id, titel: $('hTitel').value.trim(), omschrijving: $('hOms').value.trim(), afdeling: $('hAfd').value, object: $('hPlek').value, elke: +$('hElke').value, volgende: $('hVolgende').value, actief: $('hActief').checked });
      if (r) { sluitVel(); toast('Vaste taak bewaard ✓'); }
    }
    if (f.id === 'formObj') {
      r = await api('f2_taak_object', { id: f.dataset.id, naam: $('oNaam').value.trim(), groep: $('oGroep').value.trim(), info: $('oInfo').value.trim(), legionella: $('oLeg').checked });
      if (r) { sluitVel(); toast('Plek bewaard ✓'); }
    }
    if (f.id === 'formLogin') {
      $('loginFout').hidden = true;
      try {
        const res = await haalOp({ naam: $('invNaam').value.trim(), pin: $('invPin').value.trim() });
        if (!res.ok) { $('loginFout').textContent = res.fout; $('loginFout').hidden = false; }
        else {
          login = { naam: res.naam, sleutel: res.sleutel };
          schrijf(OPSLAG_LOGIN, login);
          $('invPin').value = '';
          toonScherm('schermVandaag');
          await api('f2_taak_lijst');
        }
      } catch (err) { $('loginFout').textContent = 'Geen verbinding. Probeer het opnieuw.'; $('loginFout').hidden = false; }
    }
    if (knop) knop.disabled = false;
  });

  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'meldFoto' || !e.target.files[0]) return;
    try { meldFotos.push(await verklein(e.target.files[0])); toonMeldFotos(); } catch (err) { toast('Deze foto lukt niet.', 'fout'); }
    e.target.value = '';
  });
  $('zoek').addEventListener('input', (e) => { zoekTekst = e.target.value; renderTaken(); });
  $('laag').addEventListener('click', (e) => { if (e.target === $('laag')) sluitVel(); });
  $('knopMeld').addEventListener('click', () => toonMelden(''));
  $('knopVernieuw').addEventListener('click', async () => { if (await api('f2_taak_lijst')) toast('Bijgewerkt ✓'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && login) api('f2_taak_lijst', null, true); });
  setInterval(() => { if (!document.hidden && login && $('laag').hidden) api('f2_taak_lijst', null, true); }, 60000);

  /* ---------- start ---------- */
  setTimeout(() => $('splash').classList.add('klaar'), 2300);
  if (DEMO) {
    $('demoBalk').hidden = false;
    if (!lees(OPSLAG_LOGIN)) schrijf(OPSLAG_LOGIN, { naam: 'Sanne', sleutel: 'demo.Sanne' });
  }
  login = lees(OPSLAG_LOGIN);
  if (!login || !login.sleutel) { toonLogin(); return; }
  st = lees(OPSLAG_DATA);
  toonScherm('schermVandaag');
  try { if (st) render(); } catch (e) { st = null; wis(OPSLAG_DATA); }
  if (!st) zetStatus('Taken ophalen…');
  api('f2_taak_lijst', null, true);
})();
