/* Vinkenkamp Taken – testversie zonder server. Doet hetzelfde als Taken.gs, maar bewaart alles op deze telefoon. */
(function () {
  'use strict';
  const SLEUTEL = 'vk_taken_demo';
  const AFD = ['Schoonmaak', 'Technisch', 'Groen', 'Receptie', 'Brasserie'];
  const MENSEN = ['Sanne', 'Tim', 'Lotte', 'Bram', 'Eva', 'Ruben', 'Nik'];

  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nu(d) { d = d || new Date(); return iso(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function plus(dagen, uren) { return new Date(Date.now() + dagen * 864e5 + (uren || 0) * 36e5); }
  function id() { return Math.random().toString(16).slice(2, 10); }
  function lees() { try { return JSON.parse(localStorage.getItem(SLEUTEL)); } catch (e) { return null; } }
  function bewaar(s) { try { localStorage.setItem(SLEUTEL, JSON.stringify(s)); } catch (e) { /* vol */ } }

  function begin() {
    const o = (groep, naam, status, leg, info) => ({ id: id(), groep, naam, status: status || '', info: info || '', legionella: !!leg, gespoeld: iso(plus(leg === 'oud' ? -9 : -2)) });
    const objecten = [
      o('Chalets', 'Chalet 1', 'schoon'), o('Chalets', 'Chalet 2', 'vuil'), o('Chalets', 'Chalet 3', 'bezet'), o('Chalets', 'Chalet 4', 'vuil'),
      o('Chalets', 'Chalet 5', 'schoon'), o('Chalets', 'Chalet 6', 'bezet', true),
      o('Sanitair', 'Toiletgebouw Noord', 'schoon', 'oud', 'Sleutel hangt in de receptie, haak 4.'), o('Sanitair', 'Toiletgebouw Zuid', 'vuil', true),
      o('Kampeerplaatsen', 'Veld A (1-20)'), o('Kampeerplaatsen', 'Veld B (21-40)'),
      o('Brasserie', 'Brasserie keuken', '', false, 'Storingsnummer koeling: zie sticker op de deur.'), o('Brasserie', 'Terras'),
      o('Terrein', 'Speeltuin'), o('Terrein', 'Zwembad'), o('Terrein', 'Hoofdingang'), o('Receptie', 'Receptie')
    ];
    const t = (titel, afd, obj, extra) => Object.assign({
      id: id(), gemaakt: nu(plus(-1)), door: 'Lotte', titel, omschrijving: '', afdeling: afd, object: obj, prio: false, deadline: iso(new Date()),
      aan: '', status: 'open', gestart: '', klaar: '', minuten: 0, notitie: '', artikelen: '', fotos: [], bron: 'melding',
      log: [{ t: nu(plus(-1)), wie: 'Lotte', wat: 'Gemeld' }]
    }, extra || {});
    const taken = [
      t('Lekkende kraan in de douche', 'Technisch', 'Toiletgebouw Zuid', { prio: true, door: 'Eva', omschrijving: 'Douche 3 blijft druppelen, er staat een plas op de vloer.', log: [{ t: nu(plus(0, -1)), wie: 'Eva', wat: 'Gemeld met prioriteit' }] }),
      t('Eindschoonmaak na vertrek', 'Schoonmaak', 'Chalet 2', { aan: 'Sanne', omschrijving: 'Gasten vertrekken om 10:00. Bedden opmaken voor nieuwe gasten om 15:00.' }),
      t('Eindschoonmaak na vertrek', 'Schoonmaak', 'Chalet 4', { aan: 'Tim' }),
      t('Lamp kapot bij de ingang', 'Technisch', 'Hoofdingang', { aan: 'Sanne', status: 'bezig', gestart: nu(plus(0, -0.4)), log: [{ t: nu(plus(-1)), wie: 'Lotte', wat: 'Gemeld' }, { t: nu(plus(0, -0.4)), wie: 'Sanne', wat: 'Gestart' }] }),
      t('Gras maaien veld A', 'Groen', 'Veld A (1-20)', { deadline: iso(plus(2)) }),
      t('Speeltoestellen controleren', 'Technisch', 'Speeltuin', { bron: 'terugkerend', door: 'Planning', deadline: iso(plus(-1)), log: [{ t: nu(plus(-1)), wie: 'Planning', wat: 'Automatisch gemaakt (elke 30 dagen)' }] }),
      t('Folders bijvullen', 'Receptie', 'Receptie', { aan: 'Bram' }),
      t('Afvoer vetput reinigen', 'Brasserie', 'Brasserie keuken', { deadline: iso(plus(1)) }),
      t('Tussenschoonmaak', 'Schoonmaak', 'Chalet 6', { aan: 'Lotte', deadline: iso(plus(1)) }),
      t('Eindschoonmaak na vertrek', 'Schoonmaak', 'Chalet 1', { aan: 'Sanne', status: 'klaar', gestart: nu(plus(0, -3)), klaar: nu(plus(0, -2)), minuten: 52, notitie: 'Alles schoon, wc-rollen bijgevuld.', artikelen: '4x wc-rol, 1x handzeep', log: [{ t: nu(plus(0, -3)), wie: 'Sanne', wat: 'Gestart' }, { t: nu(plus(0, -2)), wie: 'Sanne', wat: 'Afgerond: Alles schoon, wc-rollen bijgevuld.' }] })
    ];
    const herhaal = [
      { id: id(), titel: 'Speeltoestellen controleren', omschrijving: 'Kijk naar losse bouten, scherpe randen en het valzand.', afdeling: 'Technisch', object: 'Speeltuin', elke: 30, volgende: iso(plus(29)), actief: true },
      { id: id(), titel: 'Zwembadwater meten', omschrijving: 'pH en chloor noteren in het logboek.', afdeling: 'Technisch', object: 'Zwembad', elke: 1, volgende: iso(new Date()), actief: true },
      { id: id(), titel: 'Brandblussers nakijken', omschrijving: '', afdeling: 'Technisch', object: 'Receptie', elke: 180, volgende: iso(plus(60)), actief: true }
    ];
    return { objecten, taken, herhaal, mensen: { Sanne: ['Schoonmaak', 'Technisch'], Tim: ['Schoonmaak'], Lotte: ['Schoonmaak'], Eva: ['Receptie'] }, fotos: {}, gemaakt: '' };
  }

  function maakTerugkerend(s) {
    const vandaag = iso(new Date());
    if (s.gemaakt === vandaag) return;
    s.gemaakt = vandaag;
    s.herhaal.forEach((h) => {
      if (!h.actief || !h.volgende || h.volgende > vandaag) return;
      s.taken.push({ id: id(), gemaakt: nu(), door: 'Planning', titel: h.titel, omschrijving: h.omschrijving, afdeling: h.afdeling, object: h.object, prio: false,
        deadline: h.volgende, aan: '', status: 'open', gestart: '', klaar: '', minuten: 0, notitie: '', artikelen: '', fotos: [], bron: 'terugkerend',
        log: [{ t: nu(), wie: 'Planning', wat: 'Automatisch gemaakt (elke ' + h.elke + ' dagen)' }] });
      let v = h.volgende;
      while (v <= vandaag) { const p = v.split('-').map(Number); v = iso(new Date(p[0], p[1] - 1, p[2] + h.elke)); }
      h.volgende = v;
    });
    s.objecten.forEach((o) => {
      if (!o.legionella) return;
      const p = (o.gespoeld || vandaag).split('-').map(Number);
      const q = vandaag.split('-').map(Number);
      const dagen = Math.round((new Date(q[0], q[1] - 1, q[2]) - new Date(p[0], p[1] - 1, p[2])) / 864e5);
      if (dagen < 7) return;
      if (s.taken.some((t) => t.bron === 'legionella' && t.object === o.naam && (t.status === 'open' || t.status === 'bezig'))) return;
      s.taken.push({ id: id(), gemaakt: nu(), door: 'Planning', titel: 'Legionella: kranen en douches spoelen', omschrijving: 'Alle tappunten minimaal 1 minuut heet water laten lopen.',
        afdeling: 'Technisch', object: o.naam, prio: false, deadline: vandaag, aan: '', status: 'open', gestart: '', klaar: '', minuten: 0, notitie: '', artikelen: '', fotos: [],
        bron: 'legionella', log: [{ t: nu(), wie: 'Planning', wat: 'Automatisch: ' + dagen + ' dagen niet gespoeld' }] });
    });
  }

  function overzicht(s, naam) {
    return {
      ik: naam, beheerder: naam === 'Sanne', afdelingen: AFD, mijnAfdelingen: s.mensen[naam] || [], mensen: MENSEN,
      objecten: s.objecten, herhaal: naam === 'Sanne' ? s.herhaal : [], taken: s.taken, bijgewerkt: new Date().toISOString()
    };
  }
  function log(t, wie, wat) { t.log.push({ t: nu(), wie, wat }); }

  window.TK_DEMO = function (v) {
    let s = lees();
    if (!s || !s.taken) s = begin();
    if (v.naam && v.pin !== undefined) {
      const n = String(v.naam).trim();
      const naam = MENSEN.find((m) => m.toLowerCase() === n.toLowerCase());
      if (!naam || v.pin !== '1234') return { ok: false, fout: 'Naam of pincode klopt niet. (Test: Sanne en 1234)' };
      return { ok: true, naam, sleutel: 'demo.' + naam };
    }
    const naam = String(v.sleutel || '').replace(/^demo\./, '') || 'Sanne';
    const beheer = naam === 'Sanne';
    maakTerugkerend(s);
    const res = { ok: true };
    const taak = s.taken.find((t) => t.id === v.id);
    let fout = null;
    switch (v.actie) {
      case 'f2_taak_lijst': break;
      case 'f2_taak_foto': return { ok: true, fid: v.fid, data: s.fotos[v.fid] || '' };
      case 'f2_taak_nieuw': {
        if (!String(v.titel || '').trim()) { fout = 'Geef de taak een korte titel.'; break; }
        if (AFD.indexOf(v.afdeling) < 0) { fout = 'Kies een afdeling.'; break; }
        const fotos = (v.fotos || []).slice(0, 3).map((f) => { const fid = id(); s.fotos[fid] = f; return fid; });
        const t = { id: id(), gemaakt: nu(), door: naam, titel: v.titel.trim().slice(0, 80), omschrijving: (v.omschrijving || '').slice(0, 600), afdeling: v.afdeling,
          object: v.object || '', prio: !!v.prio, deadline: v.deadline || iso(new Date()), aan: v.aan || '', status: 'open', gestart: '', klaar: '', minuten: 0,
          notitie: '', artikelen: '', fotos, bron: 'melding', log: [{ t: nu(), wie: naam, wat: 'Gemeld' + (v.prio ? ' met prioriteit' : '') + (v.aan ? ', voor ' + v.aan : '') }] };
        s.taken.push(t); res.id = t.id; break;
      }
      case 'f2_taak_status': {
        if (!taak) { fout = 'Taak niet gevonden.'; break; }
        const naar = v.status;
        if (naar === 'geannuleerd' && !String(v.notitie || '').trim()) { fout = 'Schrijf kort op waarom de taak niet doorgaat.'; break; }
        taak.status = naar;
        if (naar === 'bezig') { taak.gestart = nu(); if (!taak.aan) taak.aan = naam; }
        if (naar === 'klaar') {
          taak.klaar = nu();
          taak.minuten = v.minuten >= 0 ? Math.round(v.minuten) : (taak.gestart ? Math.max(0, Math.round((Date.now() - new Date(taak.gestart.replace(' ', 'T'))) / 6e4)) : 0);
          if (v.notitie) taak.notitie = v.notitie;
          if (v.artikelen) taak.artikelen = v.artikelen;
          const o = s.objecten.find((x) => x.naam === taak.object);
          if (o && taak.bron === 'legionella') o.gespoeld = iso(new Date());
          else if (o && taak.afdeling === 'Schoonmaak') o.status = 'schoon';
        }
        if (naar === 'geannuleerd') taak.notitie = v.notitie;
        if (naar === 'open') { taak.gestart = ''; taak.klaar = ''; }
        log(taak, naam, { open: 'Weer open gezet', bezig: 'Gestart', klaar: 'Afgerond', geannuleerd: 'Geannuleerd' }[naar] + (v.notitie ? ': ' + v.notitie : ''));
        break;
      }
      case 'f2_taak_wijzig': {
        if (!taak) { fout = 'Taak niet gevonden.'; break; }
        const st = [];
        if (v.aan !== undefined && v.aan !== taak.aan) { taak.aan = v.aan; st.push(v.aan ? 'Toegewezen aan ' + v.aan : 'Niemand meer toegewezen'); }
        if (v.deadline && v.deadline !== taak.deadline) { taak.deadline = v.deadline; st.push('Deadline ' + v.deadline); }
        if (v.prio !== undefined && !!v.prio !== taak.prio) { taak.prio = !!v.prio; st.push(v.prio ? 'Prioriteit aan' : 'Prioriteit uit'); }
        if (v.afdeling && v.afdeling !== taak.afdeling) { taak.afdeling = v.afdeling; st.push('Naar ' + v.afdeling); }
        if (st.length) log(taak, naam, st.join(', '));
        break;
      }
      case 'f2_taak_object': {
        const o = v.id ? s.objecten.find((x) => x.id === v.id) : null;
        if (o && v.alleenStatus) { o.status = v.status || ''; break; }
        if (!beheer) { fout = 'Alleen voor beheerders.'; break; }
        if (!String(v.naam || '').trim()) { fout = 'Geef het object een naam.'; break; }
        if (o && v.weg) { s.objecten = s.objecten.filter((x) => x !== o); break; }
        if (o) Object.assign(o, { groep: v.groep || 'Overig', naam: v.naam, info: v.info || '', legionella: !!v.legionella });
        else s.objecten.push({ id: id(), groep: v.groep || 'Overig', naam: v.naam, status: '', info: v.info || '', legionella: !!v.legionella, gespoeld: iso(new Date()) });
        break;
      }
      case 'f2_taak_herhaal': {
        if (!beheer) { fout = 'Alleen voor beheerders.'; break; }
        if (!String(v.titel || '').trim()) { fout = 'Geef de taak een titel.'; break; }
        const h = v.id ? s.herhaal.find((x) => x.id === v.id) : null;
        const w = { titel: v.titel, omschrijving: v.omschrijving || '', afdeling: v.afdeling, object: v.object || '', elke: Math.max(1, +v.elke || 7), volgende: v.volgende || iso(new Date()), actief: v.actief !== false };
        if (h) Object.assign(h, w); else s.herhaal.push(Object.assign({ id: id() }, w));
        s.gemaakt = '';
        maakTerugkerend(s);
        break;
      }
      case 'f2_taak_mijn': s.mensen[naam] = (v.afdelingen || []).filter((a) => AFD.indexOf(a) >= 0); break;
      default: fout = 'Onbekende actie.';
    }
    if (fout) return { ok: false, fout };
    bewaar(s);
    res.taken = overzicht(s, naam);
    return JSON.parse(JSON.stringify(res));
  };
  window.TK_DEMO_RESET = function () { try { localStorage.removeItem(SLEUTEL); } catch (e) { /* niets */ } };
})();
