/* Vinkenkamp Rooster – verlof, vervanging, uren en beschikbaarheid */
(function () {
  'use strict';

  const VK = window.VK;
  const $ = (id) => document.getElementById(id);
  const esc = VK.esc;
  const MAAND_LANG = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  const RUSTIG = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let f2 = null;            // laatste gegevens van de server
  let kalMaand = eersteVanMaand(new Date());
  let kalGezet = false;
  let urenMaand = eersteVanMaand(new Date());
  let beheerMaand = eersteVanMaand(new Date());
  let beheerDag = null;
  let teBewaren = {};       // beschikbaarheid die nog naar de server moet
  let bewaarTimer = null;
  let gezienGemeld = false;

  /* ---------- hulpjes ---------- */
  function eersteVanMaand(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function maandTekst(d) { return MAAND_LANG[d.getMonth()] + ' ' + d.getFullYear(); }
  function plusDagen(iso, n) { const d = VK.datumVan(iso); d.setDate(d.getDate() + n); return VK.isoVan(d); }
  function kortDatum(iso) { const d = VK.datumVan(iso); return VK.WD[d.getDay()] + ' ' + d.getDate() + ' ' + VK.MND[d.getMonth()]; }
  function uurTekst(u) {
    const neg = u < 0; u = Math.abs(u);
    const h = Math.floor(u + 1e-9); const m = Math.round((u - h) * 60);
    return (neg ? '-' : '') + h + (m ? ':' + String(m).padStart(2, '0') : '') + ' u';
  }
  // "08.30-12.00 uur" -> {van: 8.5, tot: 12}
  function tijdvak(tekst) {
    const m = String(tekst).match(/(\d{1,2})(?:[.:](\d{2}))?\s*(?:-|–|tot)\s*(\d{1,2})(?:[.:](\d{2}))?/);
    if (!m) return null;
    const van = +m[1] + (+m[2] || 0) / 60;
    let tot = +m[3] + (+m[4] || 0) / 60;
    if (van > 24 || tot > 24) return null;
    if (tot <= van) tot += 24;
    return { van: van, tot: tot };
  }
  function urenVan(tekst) { const t = tijdvak(tekst); return t ? t.tot - t.van : 0; }
  function hhmm(u) { u = ((u % 24) + 24) % 24; return String(Math.floor(u)).padStart(2, '0') + ':' + String(Math.round((u % 1) * 60)).padStart(2, '0'); }
  function overlapt(a, b) { return a.van < b.tot && b.van < a.tot; }
  function dagVan(iso) { const d = VK.data(); return d && d.dagen.find((x) => x.datum === iso); }
  function werkItems(items) { return (items || []).filter((i) => VK.soort(i.tekst) === 'werk'); }

  /* ---------- server ---------- */
  async function vraag(actie, extra, stil) {
    const login = VK.lees(VK.OPSLAG_LOGIN);
    if (!login || !login.sleutel) return null;
    try {
      const res = await VK.haalOp(Object.assign({ sleutel: login.sleutel, actie: actie }, extra || {}));
      if (!res.ok) {
        if (res.opnieuw) { VK.wis(VK.OPSLAG_LOGIN); VK.wis(VK.OPSLAG_DATA); VK.toonLogin(res.fout); return null; }
        if (!stil) toast(res.fout || 'Dat lukte niet.', 'fout');
        return null;
      }
      if (res.sleutel) VK.schrijf(VK.OPSLAG_LOGIN, { naam: login.naam, sleutel: res.sleutel });
      if (res.f2) { f2 = res.f2; VK.schrijf('vk_f2', f2); tekenAlles(); }
      return res;
    } catch (e) {
      if (!stil) toast('Geen verbinding. Probeer het opnieuw.', 'fout');
      return null;
    }
  }
  async function laad() {
    const oud = f2;
    const res = await vraag('f2_lijst', null, true);
    if (res && res.f2) meldNieuw(oud);
  }

  /* ---------- meldingen ---------- */
  function meldNieuw(oud) {
    if (!f2) return;
    const m = f2.meldingen || [];
    const nieuw = m.filter((x) => !x.gezien);
    if (!nieuw.length || gezienGemeld) return;
    gezienGemeld = true;
    const blij = nieuw.find((x) => x.soort === 'ruil_ok' || x.soort === 'verlof_ok');
    if (blij) confetti();
    toast(nieuw.length === 1 ? nieuw[0].tekst : 'Je hebt ' + nieuw.length + ' nieuwe meldingen.', 'info', () => VK.toonScherm('schermVerzoeken'));
    if (oud === undefined) return;
  }
  function tekenBadge() {
    if (!f2) { $('badge').hidden = true; return; }
    const n = (f2.ruilIn || []).filter((r) => r.status === 'open').length + (f2.meldingen || []).filter((x) => !x.gezien && x.soort !== 'ruil_vraag').length;
    $('badge').hidden = !n;
    $('badge').textContent = n > 9 ? '9+' : n;
  }

  /* ---------- tekenen ---------- */
  function tekenAlles() {
    if (!f2 || !VK.data()) return;
    tekenBadge();
    tekenMijnActies();
    tekenVerzoeken();
    tekenKalender();
    tekenUren();
    if (!$('schermBeheer').hidden) tekenBeheer();
  }

  // Knoppen onder je diensten in Mijn rooster
  function tekenMijnActies() {
    const v = VK.vandaagIso();
    document.querySelectorAll('#mijnLijst .dienst[data-datum]').forEach((el) => {
      const iso = el.dataset.datum;
      const dag = dagVan(iso);
      const werk = werkItems(dag && dag.mijn);
      const vak = el.querySelector('.acties');
      if (!vak) return;
      let html = '';
      if (werk.length && iso >= v) {
        const open = (f2.ruilUit || []).find((r) => r.datum === iso && r.status === 'open');
        const over = (f2.ruilUit || []).find((r) => r.datum === iso && r.status === 'ok' && !r.verwerkt);
        html += over
          ? '<span class="label ok">Overgenomen door ' + esc(over.door) + '</span><span class="label wacht">planner past rooster aan</span>'
          : open
            ? '<span class="label wacht">Vervanging gevraagd</span>'
            : '<button class="minikop" data-ruil="' + iso + '">Vervanging vragen</button>';
      }
      if (werk.length && iso <= v) {
        const u = (f2.uren || {})[iso];
        html += u
          ? '<button class="minikop klaar" data-uren="' + iso + '">✓ ' + uurTekst(u.uren) + ' ingevuld</button>'
          : '<button class="minikop" data-uren="' + iso + '">Uren invullen</button>';
      }
      vak.innerHTML = html;
    });
  }

  function tekenVerzoeken() {
    const ik = VK.data().naam;
    // Aan jou gevraagd
    const inkomend = (f2.ruilIn || []).filter((r) => r.status === 'open');
    const meld = (f2.meldingen || []).filter((x) => x.soort !== 'ruil_vraag').slice(0, 6);
    let html = '';
    if (inkomend.length) {
      html += '<div class="kaart vraagkaart"><h2>Kun jij invallen?</h2>' + inkomend.map((r) =>
        '<div class="vraag in">' +
          '<div class="wie"><span class="avatar">' + esc(r.van.charAt(0)) + '</span><div><b>' + esc(r.van) + '</b> vraagt of jij deze dienst wilt overnemen' +
          '<div class="dienstregel">' + esc(VK.mooiDatum(r.datum)) + ' · ' + esc(r.dienst) + '</div>' +
          (r.bericht ? '<div class="bericht">“' + esc(r.bericht) + '”</div>' : '') + '</div></div>' +
          '<div class="tweeknop"><button class="kleinknop rood" data-antwoord="nee" data-id="' + esc(r.id) + '">Afwijzen</button>' +
          '<button class="hoofdknop klein" data-antwoord="ja" data-id="' + esc(r.id) + '">Accepteren</button></div>' +
        '</div>').join('') + '</div>';
    }
    if (meld.length) {
      html += '<div class="kaart"><h2>Meldingen</h2>' + meld.map((x) =>
        '<div class="melditem ' + esc(x.soort) + (x.gezien ? '' : ' nieuw') + '"><span class="stip"></span><div>' + esc(x.tekst) +
        '<div class="wanneer">' + esc(x.wanneer || '') + '</div></div></div>').join('') + '</div>';
    }
    $('ruilIn').innerHTML = html;

    // Verlof
    const tot = f2.roosterTot;
    $('verlofUitleg').textContent = tot
      ? 'Het rooster staat al tot en met ' + VK.mooiDatum(tot) + '. Verlof vraag je aan vanaf ' + VK.mooiDatum(plusDagen(tot, 1)) + '.'
      : 'Vraag verlof aan voordat het nieuwe rooster gemaakt wordt.';
    const st = { open: ['wacht', 'Wacht op planner'], ok: ['ok', 'Goedgekeurd'], nee: ['ziek', 'Afgewezen'], doorgegeven: ['ok', 'Doorgegeven'] };
    const vl = (f2.verlof || []).slice().sort((a, b) => b.van.localeCompare(a.van));
    $('verlofLijst').innerHTML = vl.length ? vl.map((x) =>
      '<div class="rij"><span><b>' + esc(kortDatum(x.van)) + (x.tot !== x.van ? ' – ' + esc(kortDatum(x.tot)) : '') + '</b>' +
      (x.reden ? '<br><span class="sub">' + esc(x.reden) + '</span>' : '') + '</span>' +
      '<span class="knoppen"><span class="label ' + (st[x.status] || st.open)[0] + '">' + (st[x.status] || st.open)[1] + '</span>' +
      (x.status === 'open' ? '<button class="tekstlink" data-verlofweg="' + esc(x.id) + '">Intrekken</button>' : '') + '</span></div>').join('')
      : '';

    // Mijn vervangingsverzoeken
    const uit = (f2.ruilUit || []).filter((r) => r.datum >= plusDagen(VK.vandaagIso(), -7));
    $('ruilUitKaart').hidden = !uit.length;
    const rs = { open: ['wacht', 'Wacht op antwoord'], ok: ['ok', 'Overgenomen'], nee: ['ziek', 'Niemand kon'], weg: ['vrij', 'Ingetrokken'] };
    $('ruilUit').innerHTML = uit.map((r) =>
      '<div class="rij"><span><b>' + esc(kortDatum(r.datum)) + '</b> · ' + esc(r.dienst) +
      '<br><span class="sub">' + (r.status === 'ok' ? 'Overgenomen door ' + esc(r.door) : 'Gevraagd aan ' + esc(r.aan.join(', '))) +
      (r.afgewezen && r.afgewezen.length && r.status === 'open' ? ' · ' + esc(r.afgewezen.join(', ')) + ' kan niet' : '') + '</span></span>' +
      '<span class="knoppen"><span class="label ' + (rs[r.status] || rs.open)[0] + '">' + (rs[r.status] || rs.open)[1] + '</span>' +
      (r.status === 'open' ? '<button class="tekstlink" data-ruilweg="' + esc(r.id) + '">Intrekken</button>' : '') + '</span></div>').join('');
    if (ik) { /* naam gebruikt voor toekomstige uitbreiding */ }
  }

  /* ---------- beschikbaarheid ---------- */
  function statusVan(iso) {
    if (iso in teBewaren) return teBewaren[iso];
    return (f2.beschikbaar || {})[iso] || '';
  }
  function verlofOp(iso) {
    return (f2.verlof || []).find((x) => (x.status === 'ok' || x.status === 'open' || x.status === 'doorgegeven') && x.van <= iso && x.tot >= iso);
  }
  function kalenderHtml(maand, celFn) {
    const dagenInMaand = new Date(maand.getFullYear(), maand.getMonth() + 1, 0).getDate();
    const leeg = (maand.getDay() + 6) % 7; // maandag eerst
    let html = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((d) => '<span class="kopdag">' + d + '</span>').join('');
    for (let i = 0; i < leeg; i++) html += '<span></span>';
    for (let n = 1; n <= dagenInMaand; n++) html += celFn(VK.isoVan(new Date(maand.getFullYear(), maand.getMonth(), n)), n);
    return html;
  }
  function dagDicht(iso) {
    if (iso < VK.vandaagIso() || (!!f2.roosterTot && iso <= f2.roosterTot)) return true;
    const dag = dagVan(iso);
    return werkItems(dag && dag.mijn).length > 0; // je bent die dag al ingeroosterd
  }
  function tekenKalender() {
    $('kalMaand').textContent = maandTekst(kalMaand);
    const v = VK.vandaagIso();
    const vast = f2.roosterTot || '';
    $('kalVast').hidden = !vast;
    if (vast) $('kalVast').textContent = '🔒 Tot en met ' + VK.mooiDatum(vast).toLowerCase() + ' staat het rooster al vast. Beschikbaarheid geef je op vanaf de dag erna.';
    $('kalender').innerHTML = kalenderHtml(kalMaand, (iso, n) => {
      const s = statusVan(iso);
      const dag = dagVan(iso);
      const dienst = werkItems(dag && dag.mijn).length;
      const vl = verlofOp(iso);
      const dicht = dagDicht(iso);
      const cls = ['dag', !dicht && s === 'g' ? 'groen' : !dicht && s === 'r' ? 'rood' : '', iso < v ? 'voorbij' : dicht ? 'vast' : '', iso === v ? 'vandaag' : '', vl ? 'verlof' : ''].join(' ');
      return '<button class="' + cls + '" data-kal="' + iso + '"' + (dicht ? ' disabled title="' + (dienst ? 'Je bent al ingeroosterd' : 'Rooster staat al vast') + '"' : '') + '>' + n +
        (dienst ? '<i class="dienststip"></i>' : '') + '</button>';
    });
    const telG = Object.keys(f2.beschikbaar || {}).filter((k) => k.startsWith(VK.isoVan(kalMaand).slice(0, 7)) && !dagDicht(k) && statusVan(k) === 'g').length;
    if (!bewaarTimer && !$('kalOpslag').dataset.bezig) $('kalOpslag').textContent = telG ? telG + ' dagen beschikbaar deze maand' : '';
  }
  function zetDag(iso, s) {
    teBewaren[iso] = s;
    clearTimeout(bewaarTimer);
    $('kalOpslag').textContent = 'Bewaren…';
    bewaarTimer = setTimeout(bewaar, 1200);
  }
  async function bewaar() {
    bewaarTimer = null;
    const wijz = teBewaren; teBewaren = {};
    if (!Object.keys(wijz).length) return;
    $('kalOpslag').dataset.bezig = '1';
    const res = await vraag('f2_beschikbaar', { wijzigingen: wijz });
    delete $('kalOpslag').dataset.bezig;
    if (res) { $('kalOpslag').textContent = 'Bewaard ✓'; $('kalOpslag').classList.remove('flits'); void $('kalOpslag').offsetWidth; $('kalOpslag').classList.add('flits'); }
    else { teBewaren = Object.assign(wijz, teBewaren); $('kalOpslag').textContent = 'Niet bewaard, probeer het opnieuw.'; tekenKalender(); }
  }

  $('kalender').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-kal]');
    if (!b || b.disabled) return;
    const iso = b.dataset.kal;
    const volgende = { '': 'g', g: 'r', r: '' }[statusVan(iso)];
    zetDag(iso, volgende);
    b.classList.remove('groen', 'rood', 'pop');
    if (volgende) b.classList.add(volgende === 'g' ? 'groen' : 'rood');
    void b.offsetWidth; b.classList.add('pop');
    if (navigator.vibrate) navigator.vibrate(8);
  });
  document.querySelector('#schermBeschikbaar .maandkop').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-maand]');
    if (!b) return;
    kalMaand = new Date(kalMaand.getFullYear(), kalMaand.getMonth() + +b.dataset.maand, 1);
    $('kalender').classList.remove('schuif-l', 'schuif-r'); void $('kalender').offsetWidth;
    $('kalender').classList.add(+b.dataset.maand > 0 ? 'schuif-l' : 'schuif-r');
    tekenKalender();
  });
  document.querySelector('.snelknoppen').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-snel]');
    if (!b) return;
    const v = VK.vandaagIso();
    const n = new Date(kalMaand.getFullYear(), kalMaand.getMonth() + 1, 0).getDate();
    for (let i = 1; i <= n; i++) {
      const d = new Date(kalMaand.getFullYear(), kalMaand.getMonth(), i);
      const iso = VK.isoVan(d);
      if (dagDicht(iso)) continue;
      if (b.dataset.snel === 'g') teBewaren[iso] = 'g';
      if (b.dataset.snel === 'leeg') teBewaren[iso] = '';
      if (b.dataset.snel === 'weekend' && (d.getDay() === 0 || d.getDay() === 6)) teBewaren[iso] = 'g';
    }
    tekenKalender();
    document.querySelectorAll('#kalender .dag').forEach((el, i) => { el.style.animationDelay = (i * 12) + 'ms'; el.classList.add('pop'); });
    clearTimeout(bewaarTimer); $('kalOpslag').textContent = 'Bewaren…'; bewaarTimer = setTimeout(bewaar, 600);
  });

  /* ---------- uren ---------- */
  function tekenUren() {
    $('urenMaand').textContent = maandTekst(urenMaand);
    const pre = VK.isoVan(urenMaand).slice(0, 7);
    const v = VK.vandaagIso();
    const rijen = {};
    (VK.data().dagen || []).forEach((d) => {
      if (d.datum.startsWith(pre) && d.datum <= v && werkItems(d.mijn).length) rijen[d.datum] = { gepland: werkItems(d.mijn).map((i) => i.tekst).join(' en ') };
    });
    Object.keys(f2.uren || {}).forEach((iso) => { if (iso.startsWith(pre)) rijen[iso] = Object.assign(rijen[iso] || {}, { u: f2.uren[iso] }); });
    const lijst = Object.keys(rijen).sort().reverse();
    let gepland = 0, gewerkt = 0;
    lijst.forEach((iso) => {
      const r = rijen[iso];
      const gp = r.u && r.u.gepland != null ? r.u.gepland : (r.gepland ? r.gepland.split(' en ').reduce((s, t) => s + urenVan(t), 0) : 0);
      r.gp = gp;
      if (r.u) { gepland += gp; gewerkt += r.u.uren; }
    });
    telOp($('tGepland'), gepland);
    telOp($('tGewerkt'), gewerkt);
    telOp($('tOver'), gewerkt - gepland, true);
    $('urenLijst').innerHTML = lijst.length ? lijst.map((iso) => {
      const r = rijen[iso];
      const dt = VK.datumVan(iso);
      const verschil = r.u ? r.u.uren - r.gp : 0;
      return '<div class="dienst urenrij" data-uren="' + iso + '">' +
        '<div class="datumblok"><div class="wd">' + VK.WD[dt.getDay()] + '</div><div class="nr">' + dt.getDate() + '</div></div>' +
        '<div class="items"><div class="item">' + (r.u ? esc(r.u.begin + ' – ' + r.u.eind) + (r.u.pauze ? '<span class="rol">' + r.u.pauze + ' min pauze</span>' : '') : '<span class="sub">Nog niet ingevuld</span>') + '</div>' +
        '<div class="rol" style="margin:0">Gepland: ' + esc(r.gepland || (r.u && r.u.geplandTekst) || 'geen dienst') + '</div></div>' +
        (r.u ? '<div class="urenblok"><b>' + uurTekst(r.u.uren) + '</b>' + (Math.abs(verschil) > 0.01 ? '<span class="' + (verschil > 0 ? 'plus' : 'min') + '">' + (verschil > 0 ? '+' : '') + uurTekst(verschil) + '</span>' : '') + '</div>'
          : '<button class="minikop" data-uren="' + iso + '">Invullen</button>') +
      '</div>';
    }).join('') : '<p class="leeg">Nog geen diensten deze maand.</p>';
  }
  function telOp(el, doel, teken) {
    const start = parseFloat(el.dataset.waarde || '0');
    el.dataset.waarde = doel;
    const zet = (x) => { el.textContent = (teken && x > 0.005 ? '+' : '') + uurTekst(x).replace(' u', ''); };
    if (RUSTIG || start === doel) return zet(doel);
    const t0 = performance.now();
    const stap = (t) => {
      const p = Math.min(1, (t - t0) / 600);
      zet(start + (doel - start) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(stap);
    };
    requestAnimationFrame(stap);
  }
  document.querySelector('#schermUren .maandkop').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-umaand]');
    if (!b) return;
    urenMaand = new Date(urenMaand.getFullYear(), urenMaand.getMonth() + +b.dataset.umaand, 1);
    tekenUren();
  });

  function urenVenster(iso) {
    const vrij = !iso;
    iso = iso || VK.vandaagIso();
    const dag = dagVan(iso);
    const werk = werkItems(dag && dag.mijn);
    const bestaand = (f2.uren || {})[iso];
    const vak = werk.length ? tijdvak(werk[0].tekst) : null;
    const vakLaatst = werk.length ? tijdvak(werk[werk.length - 1].tekst) : null;
    const begin = bestaand ? bestaand.begin : vak ? hhmm(vak.van) : '';
    const eind = bestaand ? bestaand.eind : vakLaatst ? hhmm(vakLaatst.tot) : '';
    open('<h3>Uren invullen</h3>' +
      (vrij ? '<label>Datum<input type="date" id="uDatum" value="' + iso + '" max="' + VK.vandaagIso() + '"></label>'
        : '<p class="sub">' + esc(VK.mooiDatum(iso)) + (werk.length ? ' · gepland ' + esc(werk.map((i) => i.tekst).join(' en ')) : '') + '</p>') +
      '<div class="tweekol"><label>Begin<input type="time" id="uBegin" value="' + esc(begin) + '" required></label>' +
      '<label>Eind<input type="time" id="uEind" value="' + esc(eind) + '" required></label></div>' +
      '<label>Pauze (minuten)<input type="number" id="uPauze" inputmode="numeric" min="0" max="240" step="5" value="' + (bestaand ? bestaand.pauze : 0) + '"></label>' +
      '<label>Opmerking (mag leeg)<input id="uNotitie" maxlength="120" value="' + esc(bestaand ? bestaand.notitie || '' : '') + '" placeholder="bijv. langer door drukte"></label>' +
      '<p class="urenvoorbeeld" id="uTotaal"></p>' +
      '<button class="hoofdknop" id="uOpslaan">Opslaan</button>' +
      (bestaand ? '<button class="tekstlink rood midden" id="uWissen">Uren wissen</button>' : ''));
    const reken = () => {
      const b = $('uBegin').value, e = $('uEind').value;
      if (!b || !e) { $('uTotaal').textContent = ''; return null; }
      const [bh, bm] = b.split(':').map(Number), [eh, em] = e.split(':').map(Number);
      let u = (eh + em / 60) - (bh + bm / 60); if (u <= 0) u += 24;
      u -= (+$('uPauze').value || 0) / 60;
      $('uTotaal').textContent = 'Totaal: ' + uurTekst(Math.max(0, u));
      return Math.max(0, Math.round(u * 100) / 100);
    };
    ['uBegin', 'uEind', 'uPauze'].forEach((id) => $(id).addEventListener('input', reken));
    reken();
    $('uOpslaan').addEventListener('click', async () => {
      const u = reken();
      const datum = vrij ? $('uDatum').value : iso;
      if (u == null || !datum) return toast('Vul begin en eind in.', 'fout');
      if (datum > VK.vandaagIso()) return toast('Uren vul je in na je dienst.', 'fout');
      const d2 = dagVan(datum);
      const w2 = werkItems(d2 && d2.mijn);
      const gepland = w2.length ? w2.reduce((s, i) => s + urenVan(i.tekst), 0) : (bestaand && bestaand.gepland) || 0;
      const verzoek = { datum: datum, begin: $('uBegin').value, eind: $('uEind').value, pauze: +$('uPauze').value || 0,
        notitie: $('uNotitie').value.trim(), gepland: gepland, geplandTekst: w2.map((i) => i.tekst).join(' en ') };
      // meteen tonen, op de achtergrond bewaren
      const vorig = (f2.uren || {})[datum];
      f2.uren = f2.uren || {};
      f2.uren[datum] = { begin: verzoek.begin, eind: verzoek.eind, pauze: verzoek.pauze, notitie: verzoek.notitie, uren: u, gepland: gepland, geplandTekst: verzoek.geplandTekst };
      VK.schrijf('vk_f2', f2); sluit(); tekenUren(); toast('Uren bewaard ✓', 'ok');
      const res = await vraag('f2_uren', verzoek, true);
      if (!res) { if (vorig) f2.uren[datum] = vorig; else delete f2.uren[datum]; VK.schrijf('vk_f2', f2); tekenUren(); toast('Uren konden niet bewaard worden. Probeer het opnieuw.', 'fout'); }
    });
    if (bestaand) $('uWissen').addEventListener('click', async () => {
      const vorig = f2.uren[iso];
      delete f2.uren[iso]; VK.schrijf('vk_f2', f2); sluit(); tekenUren(); toast('Uren gewist.');
      if (!await vraag('f2_uren', { datum: iso, wissen: true }, true)) { f2.uren[iso] = vorig; VK.schrijf('vk_f2', f2); tekenUren(); toast('Wissen lukte niet. Probeer het opnieuw.', 'fout'); }
    });
  }
  $('knopExtraUren').addEventListener('click', () => urenVenster(null));
  $('urenLijst').addEventListener('click', (e) => { const r = e.target.closest('[data-uren]'); if (r) urenVenster(r.dataset.uren); });

  /* ---------- vervanging vragen ---------- */
  function ruilVenster(iso) {
    const data = VK.data();
    const dag = dagVan(iso);
    const mijn = werkItems(dag && dag.mijn);
    if (!mijn.length) return;
    const vakken = mijn.map((i) => tijdvak(i.tekst));
    const tb = f2.teamBeschikbaar || {};
    const kandidaten = (f2.collegas || []).filter((n) => n !== data.naam).map((n) => {
      const p = (dag.team || []).find((t) => t.naam === n);
      const items = p ? p.items : [];
      const werk = werkItems(items);
      let bezet = false;
      werk.forEach((w) => {
        const t = tijdvak(w.tekst);
        if (!t || vakken.some((v) => !v || overlapt(v, t))) bezet = true;
      });
      const afwezig = items.some((i) => VK.soort(i.tekst) !== 'werk');
      const s = (tb[n] || {})[iso] || '';
      return { naam: n, bezet: bezet, afwezig: afwezig, s: s, werkt: werk.map((w) => w.tekst).join(', ') };
    }).sort((a, b) => (a.bezet || a.afwezig) - (b.bezet || b.afwezig) || (a.s === 'g' ? -1 : 0) - (b.s === 'g' ? -1 : 0) || (a.s === 'r') - (b.s === 'r') || a.naam.localeCompare(b.naam));

    open('<h3>Vervanging vragen</h3><p class="sub">' + esc(VK.mooiDatum(iso)) + ' · ' + esc(mijn.map((i) => i.tekst).join(' en ')) + '</p>' +
      '<div class="kieslijst">' + kandidaten.map((k) => {
        const kan = !k.bezet && !k.afwezig;
        return '<label class="kies' + (kan ? '' : ' uit') + '"><input type="checkbox" value="' + esc(k.naam) + '"' + (kan ? '' : ' disabled') + '>' +
          '<span class="avatar">' + esc(k.naam.charAt(0)) + '</span><span class="kiesnaam">' + esc(k.naam) + '</span>' +
          (k.bezet ? '<span class="label vrij">werkt al ' + esc(k.werkt) + '</span>' : k.afwezig ? '<span class="label vrij">afwezig</span>'
            : k.s === 'g' ? '<span class="label ok">beschikbaar</span>' : k.s === 'r' ? '<span class="label ziek">liever niet</span>' : '') +
          '<span class="vinkje"></span></label>';
      }).join('') + '</div>' +
      '<div class="alleknop"><button class="tekstlink" id="rAlle">Iedereen die kan selecteren</button></div>' +
      '<label>Bericht (mag leeg)<input id="rBericht" maxlength="140" placeholder="bijv. ik heb een verjaardag"></label>' +
      '<button class="hoofdknop" id="rStuur" disabled>Kies collega\'s</button>' +
      '<p class="sub klein">Wie als eerste accepteert, krijgt de dienst. ' + (f2.autowissel ? 'Het rooster wordt dan meteen aangepast.' : 'De planner zet de wissel daarna in het rooster.') + '</p>');
    const tel = () => {
      const n = document.querySelectorAll('.kieslijst input:checked').length;
      $('rStuur').disabled = !n;
      $('rStuur').textContent = n ? 'Vraag ' + n + (n === 1 ? ' collega' : ' collega\'s') : 'Kies collega\'s';
    };
    document.querySelector('.kieslijst').addEventListener('change', tel);
    $('rAlle').addEventListener('click', () => { document.querySelectorAll('.kieslijst input:not(:disabled)').forEach((i) => { i.checked = true; }); tel(); });
    $('rStuur').addEventListener('click', async () => {
      const aan = Array.from(document.querySelectorAll('.kieslijst input:checked')).map((i) => i.value);
      $('rStuur').disabled = true; $('rStuur').textContent = 'Versturen…';
      const res = await vraag('f2_ruil_vraag', { datum: iso, dienst: mijn.map((i) => i.tekst).join(' en '), aan: aan, bericht: $('rBericht').value.trim() });
      if (res) { sluit(); vlieg(); toast('Verzoek verstuurd naar ' + aan.join(', ') + '.', 'ok'); } else tel();
    });
  }

  $('mijnLijst').addEventListener('click', (e) => {
    const r = e.target.closest('button[data-ruil]');
    if (r) return ruilVenster(r.dataset.ruil);
    const u = e.target.closest('button[data-uren]');
    if (u) urenVenster(u.dataset.uren);
  });

  $('ruilIn').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-antwoord]');
    if (!b) return;
    const ja = b.dataset.antwoord === 'ja';
    const kaart = b.closest('.vraag');
    kaart.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    const res = await vraag('f2_ruil_antwoord', { id: b.dataset.id, antwoord: ja ? 'ja' : 'nee' });
    if (!res) { kaart.querySelectorAll('button').forEach((x) => { x.disabled = false; }); return; }
    if (ja) { confetti(); toast(res.melding || 'Top! Je neemt de dienst over.', 'ok'); VK.vernieuw(true); }
    else toast('Afgewezen. Bedankt voor je antwoord.');
  });
  $('ruilUit').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-ruilweg]');
    if (b && await vraag('f2_ruil_intrekken', { id: b.dataset.ruilweg })) toast('Verzoek ingetrokken.');
  });

  /* ---------- verlof ---------- */
  $('knopVerlof').addEventListener('click', () => {
    const vanaf = f2.roosterTot ? plusDagen(f2.roosterTot, 1) : plusDagen(VK.vandaagIso(), 1);
    open('<h3>Verlof aanvragen</h3><p class="sub">Kan vanaf ' + esc(VK.mooiDatum(vanaf)) + ', want tot dan staat het rooster al vast.</p>' +
      '<div class="tweekol"><label>Van<input type="date" id="vVan" min="' + vanaf + '" value="' + vanaf + '"></label>' +
      '<label>Tot en met<input type="date" id="vTot" min="' + vanaf + '" value="' + vanaf + '"></label></div>' +
      '<label>Reden (verplicht)<input id="vReden" maxlength="120" required placeholder="Goede reden, bijv. bruiloft van mijn zus"></label>' +
      '<p class="sub klein" style="margin:-6px 0 12px">Geef een goede reden. Zonder duidelijke reden keurt de planner het niet goed.</p>' +
      '<p class="urenvoorbeeld" id="vDagen"></p>' +
      '<button class="hoofdknop" id="vStuur">Aanvragen</button>');
    const reken = () => {
      if ($('vTot').value < $('vVan').value) $('vTot').value = $('vVan').value;
      const n = Math.round((VK.datumVan($('vTot').value) - VK.datumVan($('vVan').value)) / 86400000) + 1;
      $('vDagen').textContent = n > 0 ? n + (n === 1 ? ' dag' : ' dagen') : '';
    };
    $('vVan').addEventListener('change', reken); $('vTot').addEventListener('change', reken); reken();
    $('vStuur').addEventListener('click', async () => {
      if (!$('vVan').value || $('vVan').value < vanaf) return toast('Kies een datum vanaf ' + kortDatum(vanaf) + '.', 'fout');
      if ($('vReden').value.trim().length < 5) { $('vReden').focus(); return toast('Vul een goede reden in.', 'fout'); }
      $('vStuur').disabled = true;
      const res = await vraag('f2_verlof', { van: $('vVan').value, tot: $('vTot').value, reden: $('vReden').value.trim() });
      if (res) { sluit(); vlieg(); toast(res.melding || 'Verlof aangevraagd. De planner kijkt ernaar.', 'ok'); } else $('vStuur').disabled = false;
    });
  });
  $('verlofLijst').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-verlofweg]');
    if (b && await vraag('f2_verlof_intrekken', { id: b.dataset.verlofweg })) toast('Verlofaanvraag ingetrokken.');
  });

  /* ---------- beheer: verlof, beschikbaarheid, vervangingen ---------- */
  function tekenBeheer() {
    const bh = f2 && f2.beheer;
    ['beheerVerlof', 'beheerBeschikbaar', 'beheerRuil'].forEach((id) => { $(id).hidden = !bh; });
    if (!bh) return;
    const open = (bh.verlof || []).filter((x) => x.status === 'open');
    const recent = (bh.verlof || []).filter((x) => x.status !== 'open').slice(0, 8);
    $('beheerVerlof').innerHTML = '<h2>Verlofaanvragen' + (open.length ? ' <span class="teller">' + open.length + '</span>' : '') + '</h2>' +
      '<div class="vastform"><label>Rooster staat vast tot en met<input type="date" id="bRoosterTot" value="' + esc(bh.roosterTot || '') + '"></label>' +
      '<button class="kleinknop" id="bRoosterTotOpslaan">Opslaan</button></div>' +
      '<p class="sub klein" style="margin:-4px 0 12px">Collega\'s kunnen verlof aanvragen vanaf de dag erna.' + (bh.roosterTotVast ? '' : ' Nog niet ingesteld: nu standaard 4 weken vooruit.') + '</p>' +
      (open.length ? open.map((x) =>
        '<div class="rij"><span class="naam"><span class="avatar">' + esc(x.naam.charAt(0)) + '</span><span>' + esc(x.naam) +
        '<br><span class="sub">' + esc(kortDatum(x.van)) + (x.tot !== x.van ? ' – ' + esc(kortDatum(x.tot)) : '') + (x.reden ? ' · ' + esc(x.reden) : '') + '</span></span></span>' +
        (bh.goedkeuren ? '<span class="knoppen"><button class="kleinknop" data-besluit="ok" data-id="' + esc(x.id) + '">Goedkeuren</button>' +
        '<button class="kleinknop rood" data-besluit="nee" data-id="' + esc(x.id) + '">Afwijzen</button></span>' : '') + '</div>').join('')
        : '<p class="sub" style="margin:0">Geen open aanvragen.</p>') +
      (recent.length ? '<details class="eerder"><summary>Eerder</summary>' + recent.map((x) =>
        '<div class="rij"><span>' + esc(x.naam) + ' · ' + esc(kortDatum(x.van)) + (x.tot !== x.van ? ' – ' + esc(kortDatum(x.tot)) : '') + '</span><span class="label ' + (x.status === 'nee' ? 'ziek' : 'ok') + '">' +
        (x.status === 'nee' ? 'Afgewezen' : x.status === 'doorgegeven' ? 'Doorgegeven' : 'Goedgekeurd') + '</span></div>').join('') + '</details>' : '');

    // Beschikbaarheid van iedereen
    const alle = bh.beschikbaar || {};
    const telDag = (iso, s) => Object.keys(alle).filter((n) => alle[n][iso] === s);
    const verlofDag = (iso) => (bh.verlof || []).filter((x) => x.status !== 'nee' && x.van <= iso && x.tot >= iso).map((x) => x.naam);
    let html = '<h2>Beschikbaarheid team</h2><div class="maandkop"><button class="pijl" data-bmaand="-1" aria-label="Vorige maand">‹</button>' +
      '<span class="maandnaam">' + maandTekst(beheerMaand) + '</span><button class="pijl" data-bmaand="1" aria-label="Volgende maand">›</button></div>' +
      '<div class="kalender team">' + kalenderHtml(beheerMaand, (iso, n) => {
        const g = telDag(iso, 'g').length, r = telDag(iso, 'r').length + verlofDag(iso).length;
        return '<button class="dag' + (beheerDag === iso ? ' gekozen' : '') + '" data-bdag="' + iso + '">' + n +
          '<span class="tal">' + (g ? '<em class="g">' + g + '</em>' : '') + (r ? '<em class="r">' + r + '</em>' : '') + '</span></button>';
      }) + '</div>';
    if (beheerDag) {
      const g = telDag(beheerDag, 'g'), r = telDag(beheerDag, 'r'), vl = verlofDag(beheerDag);
      html += '<div class="dagdetail"><b>' + esc(VK.mooiDatum(beheerDag)) + '</b>' +
        '<p><span class="label ok">Beschikbaar</span> ' + (g.length ? esc(g.join(', ')) : '<span class="sub">niemand</span>') + '</p>' +
        '<p><span class="label ziek">Niet beschikbaar</span> ' + (r.length ? esc(r.join(', ')) : '<span class="sub">niemand</span>') + '</p>' +
        (vl.length ? '<p><span class="label wacht">Verlof</span> ' + esc(vl.join(', ')) + '</p>' : '') + '</div>';
    } else html += '<p class="sub klein">Tik op een dag om te zien wie kan. Groen = beschikbaar, rood = niet beschikbaar of verlof.</p>';
    $('beheerBeschikbaar').innerHTML = html;

    const rl = (bh.ruil || []).slice(0, 10);
    const teDoen = rl.filter((r) => r.status === 'ok' && !r.verwerkt).length;
    $('beheerRuil').innerHTML = '<h2>Vervangingen' + (teDoen ? ' <span class="teller">' + teDoen + '</span>' : '') + '</h2>' + (rl.length ? rl.map((r) => {
      const doen = r.status === 'ok' && !r.verwerkt;
      return '<div class="rij"><span>' + esc(kortDatum(r.datum)) + ' · <b>' + esc(r.van) + '</b>' + (r.status === 'ok' ? ' → <b>' + esc(r.door) + '</b>' : '') +
      '<br><span class="sub">' + esc(r.dienst) + '</span></span>' +
      (doen ? '<span class="knoppen"><span class="label wacht">Nog in rooster zetten</span><button class="kleinknop" data-verwerkt="' + esc(r.id) + '">Aangepast</button></span>'
        : '<span class="label ' + (r.status === 'ok' ? 'ok' : r.status === 'open' ? 'wacht' : 'vrij') + '">' +
          ({ ok: 'Gewisseld', open: 'Open', nee: 'Niemand', weg: 'Ingetrokken' }[r.status] || r.status) + '</span>') + '</div>';
    }).join('') : '<p class="sub" style="margin:0">Nog geen vervangingen.</p>') +
      '<p class="sub klein">' + (f2.autowissel ? 'Een geaccepteerde vervanging wordt meteen in het rooster gezet.'
        : 'Zet een geaccepteerde vervanging zelf in het rooster en tik dan op Aangepast.') + ' Alles staat ook in de spreadsheet "Vinkenkamp App - aanvragen en uren".</p>';
  }
  $('beheerVerlof').addEventListener('click', async (e) => {
    if (e.target.id === 'bRoosterTotOpslaan') {
      if (await vraag('f2_rooster_tot', { datum: $('bRoosterTot').value })) toast('Opgeslagen ✓', 'ok');
      return;
    }
    const b = e.target.closest('button[data-besluit]');
    if (!b) return;
    b.closest('.knoppen').querySelectorAll('button').forEach((x) => { x.disabled = true; });
    if (await vraag('f2_verlof_besluit', { id: b.dataset.id, besluit: b.dataset.besluit })) toast(b.dataset.besluit === 'ok' ? 'Goedgekeurd ✓' : 'Afgewezen.');
  });
  $('beheerRuil').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-verwerkt]');
    if (!b) return;
    b.disabled = true;
    if (await vraag('f2_ruil_verwerkt', { id: b.dataset.verwerkt })) toast('Verwerkt ✓', 'ok');
  });
  $('beheerBeschikbaar').addEventListener('click', (e) => {
    const m = e.target.closest('button[data-bmaand]');
    if (m) { beheerMaand = new Date(beheerMaand.getFullYear(), beheerMaand.getMonth() + +m.dataset.bmaand, 1); beheerDag = null; return tekenBeheer(); }
    const d = e.target.closest('button[data-bdag]');
    if (d) { beheerDag = beheerDag === d.dataset.bdag ? null : d.dataset.bdag; tekenBeheer(); }
  });


  /* ---------- beheer: planning maken ---------- */
  let planDag = null;       // datum die open staat
  let planData = null;      // { datum, cellen: [{id, naam, rol, tekst}] }
  let planWijz = {};        // id -> nieuwe tekst (nog niet bewaard)
  let planSugg = [];
  let planLaden = 0;

  function planOpen() { return Object.keys(planWijz).length; }
  const planCache = {};     // datum -> dag (snel terugbladeren)
  async function haalPlanDag(iso, stil) {
    const res = await vraag('f2_plan_dag', { datum: iso }, stil);
    if (res && res.dag) { planCache[iso] = res.dag; if (res.suggesties) planSugg = res.suggesties; return res.dag; }
    return null;
  }
  async function laadPlan(iso, opAchtergrond) {
    if (!opAchtergrond && iso !== planDag && planOpen() && !confirm('Je wijzigingen zijn nog niet bewaard. Toch naar een andere dag?')) { tekenPlan(); return; }
    if (iso !== planDag) planWijz = {};
    planDag = iso;
    planData = planCache[iso] || (opAchtergrond ? planData : null);
    const nr = ++planLaden;
    tekenPlan();
    const dag = await haalPlanDag(iso, !!planData);
    if (nr !== planLaden) return;
    if (dag) planData = dag;
    else if (!planData) planData = { datum: iso, cellen: [], fout: true };
    tekenPlan();
    // de dagen ernaast alvast ophalen, dan bladert het meteen
    [1, -1].forEach((n) => { const d = plusDagen(iso, n); if (!planCache[d]) haalPlanDag(d, true); });
  }
  function tekenPlan() {
    if (!planDag) return;
    $('planDatum').value = planDag;
    $('planDagNaam').textContent = VK.mooiDatum(planDag);
    const n = planOpen();
    $('planActies').hidden = !n;
    $('planBewaar').textContent = 'Bewaren (' + n + ')';
    if (!planData) { $('planLijst').innerHTML = '<p class="sub">Laden…</p>'; return; }
    if (planData.fout) { $('planLijst').innerHTML = '<p class="sub">Kon de planning niet ophalen.</p>'; return; }
    if (!planData.cellen.length) { $('planLijst').innerHTML = '<p class="sub">Deze dag staat niet in de planning-Sheet. Voeg hem eerst toe in de Sheet.</p>'; return; }
    const groepen = [];
    planData.cellen.forEach((c) => {
      const sleutel = c.naam + '|' + c.rol;
      let g = groepen.find((x) => x.sleutel === sleutel);
      if (!g) { g = { sleutel: sleutel, naam: c.naam, rol: c.rol, cellen: [] }; groepen.push(g); }
      g.cellen.push(c);
    });
    $('planLijst').innerHTML = groepen.map((g) => '<div class="planrij"><div class="wie">' + esc(g.naam) + (g.rol ? '<small>' + esc(g.rol) + '</small>' : '') + '</div><div class="vakken">' +
      g.cellen.map((c) => {
        const anders = Object.prototype.hasOwnProperty.call(planWijz, c.id);
        const t = anders ? planWijz[c.id] : c.tekst;
        const soort = t ? (VK.soort(t) === 'werk' ? 'vol' : 'vrij') : '';
        return '<button class="planvak ' + soort + (anders ? ' anders' : '') + '" data-plancel="' + esc(c.id) + '">' + (t ? esc(t) : '+') + '</button>';
      }).join('') + '</div></div>').join('');
  }
  function zetPlanCel(id, tekst) {
    const c = planData.cellen.find((x) => x.id === id);
    if (!c) return;
    tekst = String(tekst || '').trim();
    if (tekst === c.tekst) delete planWijz[id]; else planWijz[id] = tekst;
  }
  $('planLijst').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-plancel]');
    if (!b || !planData) return;
    const c = planData.cellen.find((x) => x.id === b.dataset.plancel);
    if (!c) return;
    const nu = Object.prototype.hasOwnProperty.call(planWijz, c.id) ? planWijz[c.id] : c.tekst;
    open('<h2>' + esc(c.naam) + (c.rol ? ' <span class="sub">' + esc(c.rol) + '</span>' : '') + '</h2>' +
      '<p class="sub">' + esc(VK.mooiDatum(planDag)) + (c.tekst ? ' · nu in de Sheet: ' + esc(c.tekst) : '') + '</p>' +
      '<label class="veld">Dienst<input id="pcTekst" type="text" maxlength="60" value="' + esc(nu) + '" placeholder="bijv. 12.00-20.00 uur" autocomplete="off"></label>' +
      '<div class="suggesties">' + planSugg.map((t) => '<button data-sugg="' + esc(t) + '">' + esc(t) + '</button>').join('') +
      '<button class="leeg" data-sugg="">Leeg</button></div>' +
      '<button id="pcKlaar" class="hoofdknop">Klaar</button>');
    const kies = (t) => { zetPlanCel(c.id, t); sluit(); tekenPlan(); };
    $('velInhoud').querySelector('.suggesties').addEventListener('click', (ev) => {
      const s = ev.target.closest('button[data-sugg]');
      if (s) kies(s.dataset.sugg);
    });
    $('pcKlaar').addEventListener('click', () => kies($('pcTekst').value));
    $('pcTekst').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') kies($('pcTekst').value); });
  });
  document.querySelector('#beheerPlan .plankop').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-pdag]');
    if (b && planDag) laadPlan(plusDagen(planDag, +b.dataset.pdag));
  });
  $('planDatum').addEventListener('change', () => { if ($('planDatum').value) laadPlan($('planDatum').value); });
  $('planHerstel').addEventListener('click', () => { planWijz = {}; tekenPlan(); });
  $('planVorigeWeek').addEventListener('click', async () => {
    if (!planData || !planData.cellen.length) return;
    const b = $('planVorigeWeek'); b.disabled = true;
    const res = await vraag('f2_plan_dag', { datum: plusDagen(planDag, -7) });
    b.disabled = false;
    if (!res || !res.dag) return;
    // per persoon/rol de vakjes in dezelfde volgorde overnemen
    const teller = {};
    const vorig = {};
    res.dag.cellen.forEach((c) => { const k = c.naam + '|' + c.rol; teller[k] = (teller[k] || 0) + 1; vorig[k + '|' + teller[k]] = c.tekst; });
    const nu = {}; let n = 0;
    planData.cellen.forEach((c) => {
      const k = c.naam + '|' + c.rol; nu[k] = (nu[k] || 0) + 1;
      const t = vorig[k + '|' + nu[k]];
      if (t !== undefined && t !== c.tekst) { zetPlanCel(c.id, t); n++; }
    });
    tekenPlan();
    toast(n ? n + ' vakjes overgenomen van ' + kortDatum(plusDagen(planDag, -7)) + '. Kijk ze na en tik op Bewaren.' : 'Vorige week was precies hetzelfde.');
  });
  $('planBewaar').addEventListener('click', async () => {
    const wijz = Object.keys(planWijz).map((id) => ({ id: id, oud: planData.cellen.find((c) => c.id === id).tekst, nieuw: planWijz[id] }));
    if (!wijz.length) return;
    $('planBewaar').disabled = true;
    const res = await vraag('f2_plan_zet', { datum: planDag, wijzigingen: wijz });
    $('planBewaar').disabled = false;
    if (res) {
      planWijz = {}; planData = res.dag; planCache[planDag] = res.dag; tekenPlan();
      confetti(); toast(res.melding || 'Bewaard in de planning.', 'ok');
      VK.vernieuw(true);
    } else {
      // opnieuw ophalen wat er nu in de Sheet staat; jouw wijzigingen blijven staan
      const nieuw = await vraag('f2_plan_dag', { datum: planDag }, true);
      if (nieuw && nieuw.dag) { planData = nieuw.dag; Object.keys(planWijz).forEach((id) => { if (!planData.cellen.some((c) => c.id === id)) delete planWijz[id]; }); tekenPlan(); }
    }
  });
  window.addEventListener('beforeunload', (e) => { if (planOpen()) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- wijzigingen van anderen (Sheet of app) meteen ophalen ---------- */
  let versie = null;
  let checkBezig = false;
  async function checkVersie() {
    if (checkBezig || document.hidden || !f2 || VK.DEMO) return;
    const login = VK.lees(VK.OPSLAG_LOGIN);
    if (!login || !login.sleutel) return;
    checkBezig = true;
    try {
      const res = await vraag('f2_versie', null, true);
      if (!res || !res.versie) return;
      if (versie && res.versie !== versie) {
        Object.keys(planCache).forEach((k) => { delete planCache[k]; });
        VK.vernieuw(true);
        laad();
        if (planDag && !$('schermBeheer').hidden && !planOpen()) laadPlan(planDag, true);
      }
      versie = res.versie;
    } finally { checkBezig = false; }
  }
  setInterval(checkVersie, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersie(); });

  /* ---------- pushmeldingen ---------- */
  const PUSH_KAN = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const STANDALONE = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function b64NaarBytes(b64) {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }
  async function huidigAbonnement() {
    if (!PUSH_KAN) return null;
    try { const reg = await navigator.serviceWorker.ready; return await reg.pushManager.getSubscription(); } catch (e) { return null; }
  }
  async function tekenPush() {
    const kaart = $('pushKaart');
    if (!kaart || VK.DEMO) { if (kaart) kaart.hidden = true; return; }
    let html = '';
    if (!PUSH_KAN) {
      html = IOS && !STANDALONE
        ? '<h2>🔔 Meldingen op je telefoon</h2><p class="sub">Zet de app eerst op je beginscherm (Deel-knop → Zet op beginscherm). Open hem daar en zet dan hier de meldingen aan.</p>'
        : '';
    } else if (Notification.permission === 'denied') {
      html = '<h2>🔔 Meldingen staan uit</h2><p class="sub">Je hebt meldingen voor deze app geblokkeerd. Zet ze aan in de instellingen van je telefoon (Meldingen → Vinkenkamp).</p>';
    } else {
      const sub = await huidigAbonnement();
      if (!sub || Notification.permission !== 'granted') {
        html = '<h2>🔔 Meldingen op je telefoon</h2><p class="sub">Krijg een seintje zodra iemand je vraagt om in te vallen, of als je verlof is goedgekeurd. Net als bij WhatsApp.</p>' +
          '<button class="hoofdknop" id="pushAan">Zet meldingen aan</button>';
      }
    }
    kaart.innerHTML = html;
    kaart.hidden = !html;
    const knop = $('pushAan');
    if (knop) knop.addEventListener('click', zetPushAan);
  }
  async function zetPushAan() {
    const knop = $('pushAan');
    if (!f2 || !f2.pushSleutel) return toast('Even geduld, de app is nog aan het laden.', 'fout');
    if (knop) knop.disabled = true;
    try {
      const toestemming = await Notification.requestPermission();
      if (toestemming !== 'granted') { tekenPush(); return toast('Meldingen zijn niet aangezet.', 'fout'); }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64NaarBytes(f2.pushSleutel) });
      const res = await vraag('f2_push_aan', { sub: sub.toJSON(), toestel: (IOS ? 'iPhone' : /android/i.test(navigator.userAgent) ? 'Android' : 'Overig'), welkom: true });
      if (res) { VK.schrijf('vk_push_dag', VK.vandaagIso()); confetti(); toast('Meldingen staan aan ✓ Je krijgt zo een testmelding.', 'ok'); }
    } catch (e) {
      toast('Meldingen aanzetten lukte niet op deze telefoon.', 'fout');
    }
    if (knop) knop.disabled = false;
    tekenPush();
  }
  // één keer per dag doorgeven dat deze telefoon nog meldingen wil (ook na opnieuw inloggen)
  async function pushBijwerken() {
    if (!PUSH_KAN || VK.DEMO || Notification.permission !== 'granted' || VK.lees('vk_push_dag') === VK.vandaagIso()) return;
    const sub = await huidigAbonnement();
    if (!sub) return;
    if (await vraag('f2_push_aan', { sub: sub.toJSON(), toestel: IOS ? 'iPhone' : 'Android' }, true)) VK.schrijf('vk_push_dag', VK.vandaagIso());
  }
  // tik op een melding: naar het goede scherm
  const SCHERMEN = { verzoeken: 'schermVerzoeken', beheer: 'schermBeheer', rooster: 'schermMijn' };
  VK.naarSchermUitMelding = function (naam) { const id = SCHERMEN[naam]; if (id && $(id)) VK.toonScherm(id); };
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.soort === 'open') VK.naarSchermUitMelding(e.data.scherm);
  });

  /* ---------- venster onderin ---------- */
  function open(html) {
    $('velInhoud').innerHTML = '<button class="sluitknop" id="velSluit" aria-label="Sluiten">×</button>' + html;
    $('laag').hidden = false;
    requestAnimationFrame(() => $('laag').classList.add('open'));
    $('velSluit').addEventListener('click', sluit);
  }
  function sluit() {
    $('laag').classList.remove('open');
    setTimeout(() => { $('laag').hidden = true; $('velInhoud').innerHTML = ''; }, RUSTIG ? 0 : 260);
  }
  $('laag').addEventListener('click', (e) => { if (e.target === $('laag')) sluit(); });

  /* ---------- toast ---------- */
  let toastTimer = null;
  function toast(tekst, soort, klik) {
    const t = $('toast');
    t.textContent = tekst;
    t.className = 'toast ' + (soort || '') + ' zichtbaar';
    t.onclick = klik ? () => { klik(); t.classList.remove('zichtbaar'); } : null;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('zichtbaar'), klik ? 5000 : 3200);
  }

  /* ---------- animaties ---------- */
  function confetti() {
    if (RUSTIG) return;
    const c = $('confetti'), ctx = c.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    c.width = innerWidth * dpr; c.height = innerHeight * dpr; c.style.display = 'block';
    ctx.scale(dpr, dpr);
    const kleuren = ['#ca5817', '#08519e', '#f7cead', '#ffffff', '#1e7b3f', '#d96a26'];
    const stukjes = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .55,
      vx: (Math.random() - .5) * 13, vy: -Math.random() * 15 - 6,
      r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3,
      w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, k: kleuren[Math.floor(Math.random() * kleuren.length)],
    }));
    const t0 = performance.now();
    const stap = (t) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      stukjes.forEach((s) => {
        s.vy += .38; s.vx *= .99; s.x += s.vx; s.y += s.vy; s.r += s.vr;
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.r); ctx.fillStyle = s.k;
        ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h * Math.abs(Math.cos(s.r * 2))); ctx.restore();
      });
      if (t - t0 < 2600) requestAnimationFrame(stap);
      else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); c.style.display = 'none'; }
    };
    requestAnimationFrame(stap);
  }
  // Vinkje dat wegvliegt na versturen
  function vlieg() {
    if (RUSTIG) return;
    const v = document.createElement('img');
    v.src = 'icons/vink.svg'; v.className = 'vliegvink'; v.alt = '';
    document.body.appendChild(v);
    setTimeout(() => v.remove(), 1500);
  }

  /* ---------- koppeling met app.js ---------- */
  VK.naRender = function () {
    if (!f2) f2 = VK.lees('vk_f2');
    if (f2) { try { tekenAlles(); } catch (e) { f2 = null; VK.wis('vk_f2'); } }
    laad().then(() => { tekenPush(); pushBijwerken(); checkVersie(); });
  };
  VK.opScherm = function (id) {
    if (!f2) return;
    if (id === 'schermBeheer') {
      tekenBeheer();
      if (!planDag) laadPlan(f2.roosterTot ? plusDagen(f2.roosterTot, 1) : VK.vandaagIso()); else tekenPlan();
    }
    if (id === 'schermBeschikbaar') {
      if (!kalGezet && f2.roosterTot) { kalGezet = true; kalMaand = eersteVanMaand(VK.datumVan(plusDagen(f2.roosterTot, 1))); }
      tekenKalender();
    }
    if (id === 'schermUren') tekenUren();
    if (id === 'schermVerzoeken') tekenPush();
    if (id === 'schermVerzoeken' && (f2.meldingen || []).some((x) => !x.gezien)) {
      setTimeout(() => vraag('f2_gezien'), 1500);
    }
  };
  VK.uitgelogd = function () { f2 = null; VK.wis('vk_f2'); gezienGemeld = false; };

  /* ---------- testversie (alleen voorbeeldnamen) ---------- */
  VK.demoF2 = function (v, naam) {
    const OPSLAG = 'vk_demo_f2';
    const namen = ['Sanne', 'Tim', 'Lotte', 'Bram', 'Eva', 'Ruben'];
    const nu = new Date().toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    let db = VK.lees(OPSLAG);
    if (!db) {
      const morgen = plusDagen(VK.vandaagIso(), 3);
      db = { verlof: [], ruil: [{ id: 'r1', van: 'Tim', datum: morgen, dienst: '17.00-20.00 uur', aan: ['Sanne', 'Eva'], afgewezen: [], status: 'open', bericht: 'Ik moet naar de tandarts', wanneer: nu }],
        uren: {}, beschikbaar: {}, gezien: {}, meldingen: [] };
      namen.forEach((n, k) => { db.beschikbaar[n] = {}; for (let i = 1; i < 40; i++) { const iso = plusDagen(VK.vandaagIso(), i); const h = (i * 3 + k * 7) % 5; if (h < 2) db.beschikbaar[n][iso] = 'g'; else if (h === 2) db.beschikbaar[n][iso] = 'r'; } });
      db.uren[naam] = {};
    }
    const bewaarDb = () => VK.schrijf(OPSLAG, db);
    const id = () => Math.random().toString(36).slice(2, 9);
    const roosterTot = db.roosterTot || plusDagen(VK.vandaagIso(), 21);
    const fout = (t) => ({ ok: false, fout: t });
    db.uren[naam] = db.uren[naam] || {};
    db.beschikbaar[naam] = db.beschikbaar[naam] || {};
    const a = v.actie;
    if (a === 'f2_verlof') {
      if (v.van <= roosterTot) return fout('Dat rooster staat al vast. Vraag de planner.');
      if (String(v.reden || '').trim().length < 5) return fout('Vul een goede reden in.');
      db.verlof.push({ id: id(), naam: naam, van: v.van, tot: v.tot, reden: v.reden, status: 'open' });
    } else if (a === 'f2_plan_dag' || a === 'f2_plan_zet') {
      if (naam !== 'Sanne') return fout('Alleen voor beheerders.');
      db.plan = db.plan || {};
      const plek = [['Sanne', 'receptie'], ['Sanne', 'receptie'], ['Tim', ''], ['Lotte', 'bar'], ['Bram', 'keuken'], ['Eva', ''], ['Ruben', 'td']];
      const dag = (iso) => {
        const d = VK.datumVan(iso).getDay();
        return { datum: iso, cellen: plek.map((p, i) => {
          const cid = 'Planning!' + iso + '!' + i;
          const std = (i + d) % 4 === 0 ? 'Vrij' : (i + d) % 3 === 0 ? '' : ['09.00-17.00 uur', '12.00-20.00 uur', '17.00-22.00 uur'][(i + d) % 3];
          return { id: cid, naam: p[0], rol: p[1], tekst: cid in db.plan ? db.plan[cid] : std };
        }) };
      };
      if (a === 'f2_plan_zet') {
        const nu2 = dag(v.datum);
        for (const w of v.wijzigingen) { const c = nu2.cellen.find((x) => x.id === w.id); if (!c) return fout('Die plek hoort niet bij deze dag.'); if (c.tekst !== w.oud) return fout('Iemand anders heeft net ' + c.naam + ' aangepast. Ververs en probeer opnieuw.'); }
        v.wijzigingen.forEach((w) => { db.plan[w.id] = w.nieuw; });
        bewaarDb();
        return { ok: true, melding: v.wijzigingen.length === 1 ? 'Bewaard in de planning.' : v.wijzigingen.length + ' wijzigingen bewaard in de planning.', dag: dag(v.datum) };
      }
      return { ok: true, dag: dag(v.datum), suggesties: ['09.00-17.00 uur', '12.00-20.00 uur', '17.00-22.00 uur', '08.30-12.00 uur', 'Vrij'] };
    } else if (a === 'f2_verlof_intrekken') {
      db.verlof = db.verlof.filter((x) => !(x.id === v.id && x.naam === naam && x.status === 'open'));
    } else if (a === 'f2_verlof_besluit') {
      const x = db.verlof.find((y) => y.id === v.id); if (x) { x.status = v.besluit; db.meldingen.push({ aan: x.naam, soort: v.besluit === 'ok' ? 'verlof_ok' : 'verlof_nee', tekst: 'Je verlof vanaf ' + kortDatum(x.van) + ' is ' + (v.besluit === 'ok' ? 'goedgekeurd' : 'afgewezen') + '.', wanneer: nu }); }
    } else if (a === 'f2_ruil_vraag') {
      if (db.ruil.some((r) => r.van === naam && r.datum === v.datum && r.status === 'open')) return fout('Je hebt voor deze dienst al vervanging gevraagd.');
      db.ruil.push({ id: id(), van: naam, datum: v.datum, dienst: v.dienst, aan: v.aan, afgewezen: [], status: 'open', bericht: v.bericht, wanneer: nu });
    } else if (a === 'f2_ruil_antwoord') {
      const r = db.ruil.find((x) => x.id === v.id);
      if (!r || r.status !== 'open') return fout('Dit verzoek is al afgehandeld.');
      if (v.antwoord === 'ja') { r.status = 'ok'; r.door = naam; r.verwerkt = 'automatisch'; db.meldingen.push({ aan: r.van, soort: 'ruil_ok', tekst: naam + ' neemt je dienst van ' + kortDatum(r.datum) + ' over.', wanneer: nu }); }
      else { r.afgewezen.push(naam); if (r.afgewezen.length >= r.aan.length) r.status = 'nee'; }
    } else if (a === 'f2_ruil_intrekken') {
      const r = db.ruil.find((x) => x.id === v.id && x.van === naam); if (r && r.status === 'open') r.status = 'weg';
    } else if (a === 'f2_uren') {
      if (v.wissen) delete db.uren[naam][v.datum];
      else {
        const [bh, bm] = v.begin.split(':').map(Number), [eh, em] = v.eind.split(':').map(Number);
        let u = (eh + em / 60) - (bh + bm / 60); if (u <= 0) u += 24; u = Math.max(0, u - v.pauze / 60);
        db.uren[naam][v.datum] = { begin: v.begin, eind: v.eind, pauze: v.pauze, notitie: v.notitie, uren: Math.round(u * 100) / 100, gepland: v.gepland, geplandTekst: v.geplandTekst };
      }
    } else if (a === 'f2_beschikbaar') {
      Object.keys(v.wijzigingen || {}).filter((k) => k > roosterTot).forEach((k) => { if (v.wijzigingen[k]) db.beschikbaar[naam][k] = v.wijzigingen[k]; else delete db.beschikbaar[naam][k]; });
    } else if (a === 'f2_gezien') {
      db.meldingen.forEach((m) => { if (m.aan === naam) m.gezien = true; });
    } else if (a === 'f2_ruil_verwerkt') {
      const r = db.ruil.find((x) => x.id === v.id); if (r) r.verwerkt = 'ja';
    } else if (a === 'f2_rooster_tot') {
      db.roosterTot = v.datum;
    } else if (a !== 'f2_lijst') return fout('Onbekende actie.');
    bewaarDb();
    const tb = {};
    namen.forEach((n) => { if (n !== naam) tb[n] = db.beschikbaar[n] || {}; });
    return {
      ok: true, sleutel: v.sleutel,
      f2: {
        collegas: namen, roosterTot: roosterTot, autowissel: true,
        verlof: db.verlof.filter((x) => x.naam === naam),
        ruilIn: db.ruil.filter((r) => r.aan.indexOf(naam) >= 0 && r.afgewezen.indexOf(naam) < 0 && r.status === 'open'),
        ruilUit: db.ruil.filter((r) => r.van === naam),
        uren: db.uren[naam], beschikbaar: db.beschikbaar[naam], teamBeschikbaar: tb,
        meldingen: db.meldingen.filter((m) => m.aan === naam).reverse(),
        beheer: naam === 'Sanne' ? { goedkeuren: true, roosterTot: roosterTot, roosterTotVast: !!db.roosterTot, verlof: db.verlof.slice().reverse(), beschikbaar: db.beschikbaar, ruil: db.ruil.slice().reverse() } : null,
      },
    };
  };
})();
