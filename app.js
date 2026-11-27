'use strict';

(function () {

  /* ==========================================================
     Konstanten
     ========================================================== */

  var KEY_DATEN = 'training.daten';
  var KEY_EINST = 'training.einstellungen';
  var KEY_SERVER = 'training.server';
  var ABGLEICH_MS = 8000;

  var DESIGNS = [
    { id: 'klar',     name: 'Klar',     text: 'Hell und clean',        farbe: '#f4f5f7' },
    { id: 'neon',     name: 'Neon',     text: 'Dunkel mit Leuchtakzent', farbe: '#07080c' },
    { id: 'kontrast', name: 'Kontrast', text: 'Kontrastreich, kantig',  farbe: '#ffffff' },
    { id: 'natur',    name: 'Natur',    text: 'Warm und natürlich',     farbe: '#f3ece0' }
  ];

  var TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  var TITEL = { eintragen: 'Eintragen', verlauf: 'Verlauf', woche: 'Woche', einstellungen: 'Einstellungen' };
  var LISTE_SCHRITT = 30;

  var ICON_LOESCHEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';

  /* ==========================================================
     Zustand
     ========================================================== */

  var daten = leer();
  var einst = { design: 'klar', letzteSicherung: null };
  var ansicht = {
    tab: 'eintragen',
    art: 'kraft',
    listeAnzahl: LISTE_SCHRITT,
    uebung: null,
    zeitraum: '3m',
    kennzahl: 'max',
    wocheStart: wochenStart(new Date())
  };

  function leer() { return { version: 1, kraft: [], laeufe: [] }; }

  /* ==========================================================
     Hilfsfunktionen
     ========================================================== */

  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function neueId(praefix) {
    return praefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- Datum (immer lokale Zeit) ---------- */

  function datumText(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function heute() { return datumText(new Date()); }
  function textDatum(s) {
    var t = s.split('-');
    return new Date(+t[0], +t[1] - 1, +t[2]);
  }
  function istDatum(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    return datumText(textDatum(s)) === s;
  }
  // Fortlaufende Tagesnummer, nur zum Rechnen (zeitzonenunabhängig)
  function tagNr(s) {
    var t = s.split('-');
    return Math.round(Date.UTC(+t[0], +t[1] - 1, +t[2]) / 864e5);
  }
  function wochenStart(d) {
    var versatz = (d.getDay() + 6) % 7; // Montag = 0
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - versatz);
  }
  function plusTage(d, n) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  }
  function kalenderwoche(d) {
    var t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    t.setDate(t.getDate() - ((t.getDay() + 6) % 7) + 3); // Donnerstag dieser Woche
    var jahr = t.getFullYear();
    var erster = new Date(jahr, 0, 4);
    erster.setDate(erster.getDate() - ((erster.getDay() + 6) % 7) + 3);
    return { nr: 1 + Math.round((t - erster) / (7 * 864e5)), jahr: jahr };
  }
  function fmtDatum(s) {
    var t = s.split('-');
    return t[2] + '.' + t[1] + '.' + t[0];
  }
  function fmtDatumKurz(s) {
    var t = s.split('-');
    return t[2] + '.' + t[1] + '.';
  }
  function fmtDatumListe(s) {
    var d = textDatum(s);
    var h = heute();
    if (s === h) return 'Heute';
    if (s === datumText(plusTage(textDatum(h), -1))) return 'Gestern';
    return TAGE[(d.getDay() + 6) % 7] + ', ' + fmtDatumKurz(s) + (d.getFullYear() !== new Date().getFullYear() ? String(d.getFullYear()).slice(2) : '');
  }

  /* ---------- Zahlen ---------- */

  var formate = {};
  function fz(n, stellen) {
    stellen = stellen == null ? 1 : stellen;
    if (!formate[stellen]) formate[stellen] = new Intl.NumberFormat('de-DE', { maximumFractionDigits: stellen });
    return formate[stellen].format(n);
  }

  // Akzeptiert Komma und Punkt als Dezimaltrennzeichen
  function parseZahl(s) {
    if (s == null) return NaN;
    s = String(s).trim().replace(/\s+/g, '').replace(',', '.');
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return NaN;
    return parseFloat(s);
  }
  function parseGanz(s) {
    s = String(s == null ? '' : s).trim();
    if (!/^\d+$/.test(s)) return NaN;
    return parseInt(s, 10);
  }
  // Minuten als Zahl (28,5) oder als mm:ss bzw. h:mm:ss
  function parseDauer(s) {
    s = String(s == null ? '' : s).trim();
    if (s.indexOf(':') < 0) return parseZahl(s);
    var teile = s.split(':');
    if (teile.length > 3 || teile.some(function (t) { return !/^\d+$/.test(t); })) return NaN;
    var z = teile.map(Number);
    if (z.length === 2) return z[1] < 60 ? z[0] + z[1] / 60 : NaN;
    return (z[1] < 60 && z[2] < 60) ? z[0] * 60 + z[1] + z[2] / 60 : NaN;
  }

  function fmtPace(minProKm) {
    var sek = Math.round(minProKm * 60);
    return Math.floor(sek / 60) + ':' + pad(sek % 60);
  }
  function fmtDauer(min) {
    var sek = Math.round(min * 60);
    var h = Math.floor(sek / 3600), m = Math.floor((sek % 3600) / 60), s = sek % 60;
    return h ? h + ':' + pad(m) + ':' + pad(s) + ' h' : m + ':' + pad(s) + ' min';
  }

  /* ==========================================================
     Speicher
     ========================================================== */

  function warnung(text) {
    $('#warnung-text').textContent = text;
    $('#warnung').hidden = false;
  }

  function sortieren(d) {
    var f = function (a, b) {
      return a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : (a.erstellt || 0) - (b.erstellt || 0);
    };
    d.kraft.sort(f);
    d.laeufe.sort(f);
  }

  function gueltigerSatz(s) {
    return !!s && typeof s === 'object' &&
      Number.isInteger(s.wdh) && s.wdh >= 1 && s.wdh < 10000 &&
      typeof s.gewicht === 'number' && isFinite(s.gewicht) && s.gewicht >= 0 && s.gewicht < 2000;
  }

  // Sätze eines Krafteintrags als Liste [{ wdh, gewicht }].
  // Altes Format (gewicht, wdh, saetze als Anzahl) wird umgewandelt.
  function satzListe(k) {
    if (Array.isArray(k.saetze)) {
      if (!k.saetze.length || k.saetze.length > 50 || !k.saetze.every(gueltigerSatz)) return null;
      return k.saetze.map(function (s) { return { wdh: s.wdh, gewicht: s.gewicht }; });
    }
    var alt = { wdh: k.wdh, gewicht: k.gewicht };
    if (!Number.isInteger(k.saetze) || k.saetze < 1 || k.saetze > 50 || !gueltigerSatz(alt)) return null;
    var liste = [];
    for (var i = 0; i < k.saetze; i++) liste.push({ wdh: alt.wdh, gewicht: alt.gewicht });
    return liste;
  }

  // Prüft und bereinigt Daten (für Laden und Import)
  function normalisieren(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Kein gültiges Datenformat.');
    var kraftIn = Array.isArray(obj.kraft) ? obj.kraft : null;
    var laeufeIn = Array.isArray(obj.laeufe) ? obj.laeufe : null;
    if (!kraftIn && !laeufeIn) throw new Error('Keine Trainingsdaten gefunden.');
    var verworfen = 0;
    var ids = {};
    var ergebnis = leer();

    (kraftIn || []).forEach(function (k) {
      var saetze = k && typeof k === 'object' ? satzListe(k) : null;
      var ok = saetze &&
        istDatum(k.datum) &&
        typeof k.uebung === 'string' && k.uebung.trim().length > 0;
      if (!ok) { verworfen++; return; }
      var id = typeof k.id === 'string' && k.id && !ids[k.id] ? k.id : neueId('k_');
      ids[id] = true;
      ergebnis.kraft.push({
        id: id, datum: k.datum, uebung: k.uebung.trim().slice(0, 60),
        saetze: saetze,
        erstellt: typeof k.erstellt === 'number' ? k.erstellt : Date.now()
      });
    });

    (laeufeIn || []).forEach(function (l) {
      var ok = l && typeof l === 'object' &&
        istDatum(l.datum) &&
        typeof l.km === 'number' && isFinite(l.km) && l.km > 0 && l.km < 1000 &&
        typeof l.minuten === 'number' && isFinite(l.minuten) && l.minuten > 0 && l.minuten < 10000;
      if (!ok) { verworfen++; return; }
      var id = typeof l.id === 'string' && l.id && !ids[l.id] ? l.id : neueId('l_');
      ids[id] = true;
      ergebnis.laeufe.push({
        id: id, datum: l.datum, km: l.km, minuten: l.minuten,
        erstellt: typeof l.erstellt === 'number' ? l.erstellt : Date.now()
      });
    });

    sortieren(ergebnis);
    return { daten: ergebnis, verworfen: verworfen };
  }

  function laden() {
    var roh = null;
    try {
      roh = localStorage.getItem(KEY_DATEN);
      var e = JSON.parse(localStorage.getItem(KEY_EINST) || '{}');
      if (DESIGNS.some(function (d) { return d.id === e.design; })) einst.design = e.design;
      if (typeof e.letzteSicherung === 'number') einst.letzteSicherung = e.letzteSicherung;
      var s = JSON.parse(localStorage.getItem(KEY_SERVER) || '{}');
      server.bekannt = s.bekannt === true;
      server.stand = typeof s.stand === 'number' ? s.stand : 0;
      server.offen = s.offen === true;
    } catch (err) {
      if (roh === null) {
        warnung('Kein Zugriff auf den Gerätespeicher. Einträge gehen beim Schließen verloren. Bitte vorher exportieren.');
        return;
      }
    }
    if (!roh) return;
    try {
      daten = normalisieren(JSON.parse(roh)).daten;
    } catch (err) {
      try { localStorage.setItem(KEY_DATEN + '.defekt', roh); } catch (e2) {}
      warnung('Gespeicherte Daten sind beschädigt und wurden nicht geladen. Eine Kopie liegt unter "training.daten.defekt".');
    }
  }

  function schreiben() {
    try {
      localStorage.setItem(KEY_DATEN, JSON.stringify(daten));
      return true;
    } catch (err) {
      warnung('Speichern nicht möglich (Speicher voll oder gesperrt). Die Änderung gilt nur bis zum Schließen der App. Bitte jetzt exportieren.');
      return false;
    }
  }

  function einstSchreiben() {
    try {
      localStorage.setItem(KEY_EINST, JSON.stringify(einst));
      return true;
    } catch (err) {
      warnung('Einstellungen konnten nicht gespeichert werden.');
      return false;
    }
  }

  function anwenden(basis, fn) {
    var neu = JSON.parse(JSON.stringify(basis));
    fn(neu);
    sortieren(neu);
    return neu;
  }

  // Alle Datenänderungen laufen hierüber
  function aendern(fn) {
    daten = anwenden(daten, fn);
    var ok = schreiben();
    allesZeichnen();
    serverAenderung(fn);
    return ok;
  }

  /* ==========================================================
     Mac-Server (optional)
     Läuft die App über den lokalen Server auf dem Mac, liegen die
     Daten zusätzlich in einer Datei. Dort können auch Einträge per
     Befehlszeile hinzukommen. Ohne Server (z. B. GitHub Pages auf
     dem iPhone) bleibt alles wie bisher im Gerätespeicher.
     ========================================================== */

  var server = { bekannt: false, erreichbar: false, stand: 0, offen: false };
  var serverKette = Promise.resolve();
  var serverBeschaeftigt = 0;
  var serverWarnungGezeigt = false;

  function serverMerken() {
    try {
      localStorage.setItem(KEY_SERVER, JSON.stringify({ bekannt: server.bekannt, stand: server.stand, offen: server.offen }));
    } catch (e) {}
  }

  function api(methode, body) {
    var opt = { method: methode, cache: 'no-store', headers: {} };
    if (body) {
      opt.headers['Content-Type'] = 'application/json';
      opt.body = JSON.stringify(body);
    }
    return fetch('api/daten', opt).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = JSON.parse(t); } catch (e) {}
        if (!r.ok || !j || typeof j.stand !== 'number') {
          var err = new Error('HTTP ' + r.status);
          err.status = r.status;
          err.body = j;
          throw err;
        }
        return j;
      });
    });
  }

  // Server-Daten plus lokale Einträge, die dort fehlen (nach ID)
  function vereinigen(basis, lokal) {
    var neu = JSON.parse(JSON.stringify(basis));
    var ids = {};
    neu.kraft.forEach(function (k) { ids[k.id] = true; });
    neu.laeufe.forEach(function (l) { ids[l.id] = true; });
    lokal.kraft.forEach(function (k) { if (!ids[k.id]) neu.kraft.push(k); });
    lokal.laeufe.forEach(function (l) { if (!ids[l.id]) neu.laeufe.push(l); });
    sortieren(neu);
    return neu;
  }

  // Schickt den aktuellen Stand. Hat sich die Datei inzwischen geändert,
  // wird die Änderung (fn) auf den neuen Stand angewendet und erneut gesendet.
  function serverSchreiben(fn, versuch) {
    versuch = versuch || 0;
    return api('PUT', { basis: server.stand, daten: daten }).then(function (r) {
      server.stand = r.stand;
      server.offen = false;
      server.erreichbar = true;
      serverMerken();
      statusZeichnen();
    }, function (e) {
      if (e.status === 409 && e.body && e.body.daten && versuch < 3) {
        server.stand = e.body.stand;
        var basis = normalisieren(e.body.daten).daten;
        daten = fn ? anwenden(basis, fn) : vereinigen(basis, daten);
        schreiben();
        allesZeichnen();
        return serverSchreiben(fn, versuch + 1);
      }
      server.offen = true;
      server.erreichbar = false;
      serverMerken();
      statusZeichnen();
      if (!serverWarnungGezeigt) {
        serverWarnungGezeigt = true;
        warnung('Mac-Server nicht erreichbar. Die Änderung ist auf diesem Gerät gespeichert und wird übertragen, sobald der Server wieder läuft.');
      }
    });
  }

  function serverAuftrag(fn) {
    serverBeschaeftigt++;
    var fertig = function () { serverBeschaeftigt--; };
    serverKette = serverKette.then(function () { return serverSchreiben(fn); }).then(fertig, fertig);
  }

  function serverAenderung(fn) {
    if (!server.bekannt) return;
    server.offen = true;
    serverMerken();
    serverAuftrag(fn);
  }

  // Holt den Stand der Datei und gleicht ab
  function abgleich() {
    if (serverBeschaeftigt > 0) return Promise.resolve();
    return api('GET').then(function (r) {
      if (serverBeschaeftigt > 0) return;
      var serverDaten = normalisieren(r.daten).daten;
      var ersterKontakt = !server.bekannt;
      // Beim Start immer die Datei übernehmen, auch bei gleichem Stand
      // (eine ältere App-Version könnte Einträge nicht verstanden haben)
      var ersterSeitStart = !server.geladen;
      server.geladen = true;
      server.bekannt = true;
      server.erreichbar = true;
      var lokalHatDaten = daten.kraft.length + daten.laeufe.length > 0;

      if (server.offen || (ersterKontakt && lokalHatDaten)) {
        // Lokale Änderungen nachreichen bzw. bisherige Gerätedaten einmalig übernehmen
        if (!(server.offen && r.stand === server.stand)) daten = vereinigen(serverDaten, daten);
        server.stand = r.stand;
        schreiben();
        allesZeichnen();
        serverAuftrag(null);
        return;
      }
      if (ersterKontakt || ersterSeitStart || r.stand !== server.stand) {
        var vorher = JSON.stringify(daten);
        daten = serverDaten;
        server.stand = r.stand;
        schreiben();
        serverMerken();
        if (JSON.stringify(daten) !== vorher) {
          allesZeichnen();
          if (!ersterKontakt) toast('Einträge aktualisiert');
        }
      }
      statusZeichnen();
    }, function () {
      if (server.bekannt) {
        server.erreichbar = false;
        statusZeichnen();
      }
    });
  }

  function statusZeichnen() {
    var el = $('#speicherort');
    if (!el) return;
    var t;
    if (!server.bekannt) t = 'Nur auf diesem Gerät (Browser-Speicher).';
    else if (server.offen) t = 'Mac-Datei: Änderungen noch nicht übertragen. Wird automatisch nachgeholt, sobald der Server läuft.';
    else if (!server.erreichbar) t = 'Mac-Datei: Server gerade nicht erreichbar. Die App nutzt solange den Gerätespeicher.';
    else t = 'Mac-Datei: Alle Einträge liegen in einer Datei auf diesem Mac, mit täglicher automatischer Sicherung. Einträge können auch per Befehl hinzukommen, die App übernimmt sie nach wenigen Sekunden.';
    el.textContent = t;
  }

  /* ==========================================================
     Auswertungen
     ========================================================== */

  function uebungsSchluessel(name) { return name.trim().toLocaleLowerCase('de-DE'); }

  // Übungen, zuletzt benutzte zuerst; Schreibweise des jüngsten Eintrags
  function uebungen() {
    var map = {};
    daten.kraft.forEach(function (k) {
      var s = uebungsSchluessel(k.uebung);
      var rang = k.datum + '|' + String(k.erstellt || 0).padStart(15, '0');
      if (!map[s] || map[s].rang <= rang) map[s] = { name: k.uebung, schluessel: s, rang: rang, letzter: k };
    });
    return Object.keys(map).map(function (s) { return map[s]; })
      .sort(function (a, b) { return a.rang < b.rang ? 1 : -1; });
  }

  function volumenSaetze(saetze) {
    return saetze.reduce(function (a, s) { return a + s.wdh * s.gewicht; }, 0);
  }
  function volumen(k) { return volumenSaetze(k.saetze); }
  function maxGewicht(k) {
    return Math.max.apply(null, k.saetze.map(function (s) { return s.gewicht; }));
  }

  function fmtLast(g) { return g > 0 ? 'mit ' + fz(g, 2) + ' kg' : 'ohne Zusatzgewicht'; }

  // Eindeutige Schreibweise:
  //   alle gleich:        "3 Sätze × 8 Wdh. mit 62,5 kg"
  //   gleiches Gewicht:   "3 Sätze mit 62,5 kg: 8 / 8 / 6 Wdh."
  //   Gewicht wechselt:   "3 Sätze: 8 Wdh. mit 60 kg, 8 Wdh. mit 62,5 kg, 6 Wdh. mit 65 kg"
  function fmtKraft(saetze) {
    var n = saetze.length, a = saetze[0];
    var gleicheWdh = saetze.every(function (s) { return s.wdh === a.wdh; });
    var gleichesGew = saetze.every(function (s) { return s.gewicht === a.gewicht; });
    var anzahl = n + (n === 1 ? ' Satz' : ' Sätze');
    if (gleicheWdh && gleichesGew) return anzahl + ' × ' + a.wdh + ' Wdh. ' + fmtLast(a.gewicht);
    if (gleichesGew) {
      return anzahl + ' ' + fmtLast(a.gewicht) + ': ' + saetze.map(function (s) { return s.wdh; }).join(' / ') + ' Wdh.';
    }
    return anzahl + ': ' + saetze.map(function (s) { return s.wdh + ' Wdh. ' + fmtLast(s.gewicht); }).join(', ');
  }
  function fmtVolumen(saetze) {
    var a = saetze[0];
    var gleich = saetze.every(function (s) { return s.wdh === a.wdh && s.gewicht === a.gewicht; });
    return 'Volumen ' + fz(Math.round(volumenSaetze(saetze)), 0) + ' kg' +
      (gleich ? ' (' + saetze.length + ' × ' + a.wdh + ' × ' + fz(a.gewicht, 2) + ' kg)' : '');
  }

  /* ==========================================================
     Tabs
     ========================================================== */

  function zeigeTab(tab) {
    ansicht.tab = tab;
    $$('.tab').forEach(function (s) {
      var aktiv = s.id === 'tab-' + tab;
      s.hidden = !aktiv;
      s.classList.toggle('aktiv', aktiv);
    });
    $$('.tab-knopf').forEach(function (b) {
      var aktiv = b.dataset.tab === tab;
      b.classList.toggle('aktiv', aktiv);
      if (aktiv) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('#titel').textContent = TITEL[tab];
    window.scrollTo(0, 0);
    allesZeichnen();
  }

  function allesZeichnen() {
    zeichneVorschlaege();
    if (ansicht.tab === 'eintragen') zeichneListe();
    if (ansicht.tab === 'verlauf') zeichneVerlauf();
    if (ansicht.tab === 'woche') zeichneWoche();
    if (ansicht.tab === 'einstellungen') zeichneEinstellungen();
  }

  /* ==========================================================
     Eintragen
     ========================================================== */

  function setzeArt(art) {
    ansicht.art = art;
    $$('.segment-knopf').forEach(function (b) {
      var aktiv = b.dataset.art === art;
      b.classList.toggle('aktiv', aktiv);
      b.setAttribute('aria-selected', aktiv ? 'true' : 'false');
    });
    $('#form-kraft').hidden = art !== 'kraft';
    $('#form-lauf').hidden = art !== 'lauf';
  }

  function zeigeFehler(art, text, felder) {
    var form = art === 'kraft' ? $('#form-kraft') : $('#form-lauf');
    $$('input', form).forEach(function (i) { i.classList.remove('ungueltig'); });
    (felder || []).forEach(function (n) {
      var el = typeof n === 'string' ? form.elements[n] : n;
      if (el) el.classList.add('ungueltig');
    });
    var p = $('[data-fehler-fuer="' + art + '"]');
    p.textContent = text || '';
    p.hidden = !text;
  }

  function zeichneVorschlaege() {
    var liste = uebungen();
    $('#uebungen-liste').innerHTML = liste.map(function (u) {
      return '<option value="' + esc(u.name) + '"></option>';
    }).join('');

    // Zuletzt genutzte Übungen als Schnellwahl
    var aktuell = uebungsSchluessel($('#form-kraft').elements.uebung.value || '');
    $('#uebung-chips').innerHTML = liste.slice(0, 6)
      .filter(function (u) { return u.schluessel !== aktuell; })
      .map(function (u) {
        return '<button type="button" class="chip" data-uebung="' + esc(u.name) + '">' + esc(u.name) + '</button>';
      }).join('');

    // Alle bisherigen Übungen alphabetisch
    var alle = $('#uebung-alle');
    alle.hidden = liste.length < 2;
    alle.innerHTML = '<option value="">Alle Übungen (' + liste.length + ') …</option>' +
      liste.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); }).map(function (u) {
        return '<option value="' + esc(u.name) + '">' + esc(u.name) + '</option>';
      }).join('');
    alle.value = '';
    zeigeZuletzt();
  }

  // Übung wählen und Sätze vom letzten Mal vorausfüllen
  function waehleUebung(name) {
    var f = $('#form-kraft').elements;
    f.uebung.value = name;
    var u = uebungen().filter(function (x) { return x.schluessel === uebungsSchluessel(name); })[0];
    if (u) uebernehmeSaetze(u.letzter.saetze);
    zeigeFehler('kraft', '');
    zeichneVorschlaege();
  }

  function uebernehmeSaetze(saetze) {
    var f = $('#form-kraft').elements;
    var a = saetze[0];
    var text = function (g) { return String(g).replace('.', ','); };
    f.saetze.value = String(saetze.length);
    f.wdh.value = String(a.wdh);
    f.gewicht.value = text(a.gewicht);
    satzZeilen = saetze.map(function (s) {
      return { wdh: String(s.wdh), gewicht: text(s.gewicht), wdhManuell: s.wdh !== a.wdh, gewichtManuell: s.gewicht !== a.gewicht };
    });
    satzZeilenZeichnen();
    if (satzZeilen.some(function (z) { return z.wdhManuell || z.gewichtManuell; })) $('#satz-details').open = true;
    aktualisiereKraftVorschau();
  }

  function zeigeZuletzt() {
    var eingabe = uebungsSchluessel($('#form-kraft').elements.uebung.value || '');
    var p = $('#uebung-zuletzt');
    var u = eingabe && uebungen().filter(function (x) { return x.schluessel === eingabe; })[0];
    if (!u) { p.hidden = true; return; }
    var k = u.letzter;
    p.textContent = 'Zuletzt am ' + fmtDatum(k.datum) + ': ' + fmtKraft(k.saetze);
    p.hidden = false;
  }

  /* ---------- Einzelne Sätze im Formular ----------
     Die Felder oben (Wdh., Gewicht) sind die Vorgabe für alle Sätze.
     In der aufklappbaren Liste lässt sich jeder Satz einzeln ändern;
     geänderte Werte bleiben stehen, der Rest folgt der Vorgabe. */

  var MAX_SAETZE = 20;
  var satzZeilen = []; // [{ wdh, gewicht, wdhManuell, gewichtManuell }] als Text

  function satzZeilenAbgleichen() {
    var f = $('#form-kraft').elements;
    var n = parseGanz(f.saetze.value);
    if (!(n >= 1 && n <= MAX_SAETZE)) n = 0;
    while (satzZeilen.length < n) satzZeilen.push({ wdh: '', gewicht: '', wdhManuell: false, gewichtManuell: false });
    satzZeilen.length = n;
    satzZeilen.forEach(function (z) {
      if (!z.wdhManuell) z.wdh = f.wdh.value.trim();
      if (!z.gewichtManuell) z.gewicht = f.gewicht.value.trim();
    });
    return n;
  }

  function satzZeilenZeichnen() {
    var n = satzZeilenAbgleichen();
    $('#satz-details').hidden = n === 0;
    $('#satz-liste').innerHTML = satzZeilen.map(function (z, i) {
      var nr = i + 1;
      return '<div class="satz-zeile">' +
        '<span class="satz-nr">Satz ' + nr + '</span>' +
        '<input type="text" inputmode="numeric" pattern="[0-9]*" data-i="' + i + '" data-feld="wdh" value="' + esc(z.wdh) + '" placeholder="0" aria-label="Satz ' + nr + ', Wiederholungen"' + (z.wdhManuell ? ' class="angepasst"' : '') + '>' +
        '<span class="satz-einheit">Wdh.</span>' +
        '<input type="text" inputmode="decimal" data-i="' + i + '" data-feld="gewicht" value="' + esc(z.gewicht) + '" placeholder="0" aria-label="Satz ' + nr + ', Gewicht in kg"' + (z.gewichtManuell ? ' class="angepasst"' : '') + '>' +
        '<span class="satz-einheit">kg</span>' +
        '</div>';
    }).join('');
    satzKopf();
  }

  function satzKopf() {
    var angepasst = satzZeilen.some(function (z) { return z.wdhManuell || z.gewichtManuell; });
    $('#satz-summary').textContent = 'Sätze einzeln anpassen' + (angepasst ? ' (angepasst)' : '');
    $('#satz-zuruecksetzen').hidden = !angepasst;
  }

  // Gültige Sätze aus dem Formular oder null
  function formSaetze() {
    var n = satzZeilenAbgleichen();
    if (!n) return null;
    var out = [];
    for (var i = 0; i < n; i++) {
      var w = parseGanz(satzZeilen[i].wdh), g = parseZahl(satzZeilen[i].gewicht);
      if (!(w >= 1 && w < 10000 && g >= 0 && g < 2000)) return null;
      out.push({ wdh: w, gewicht: Math.round(g * 100) / 100 });
    }
    return out;
  }

  function aktualisiereKraftVorschau() {
    var s = formSaetze();
    $('#kraft-satz').textContent = s ? fmtKraft(s) : 'Sätze, Wiederholungen und Gewicht eingeben';
    $('#kraft-volumen').textContent = s && volumenSaetze(s) > 0 ? fmtVolumen(s) : '';
  }

  function aktualisierePace() {
    var f = $('#form-lauf').elements;
    var km = parseZahl(f.km.value), min = parseDauer(f.minuten.value);
    $('#pace-live').textContent = (km > 0 && min > 0) ? fmtPace(min / km) + ' min/km' : '–';
  }

  function kraftSpeichern(ev) {
    ev.preventDefault();
    var f = ev.target.elements;
    var datum = f.datum.value;
    var name = f.uebung.value.trim().replace(/\s+/g, ' ');
    var falsch = [], texte = [];
    if (!istDatum(datum)) { falsch.push('datum'); texte.push('Datum'); }
    if (!name) { falsch.push('uebung'); texte.push('Übung'); }
    var n = satzZeilenAbgleichen();
    var saetze = [];
    if (!n) {
      falsch.push('saetze');
      texte.push('Sätze (1 bis ' + MAX_SAETZE + ')');
    } else {
      var schlecht = [];
      satzZeilen.forEach(function (z, i) {
        var w = parseGanz(z.wdh), g = parseZahl(z.gewicht);
        var wOk = w >= 1 && w < 10000, gOk = g >= 0 && g < 2000;
        // Fehler am Satzfeld markieren, sonst am Vorgabefeld oben
        if (!wOk) falsch.push(z.wdhManuell ? $('#satz-liste [data-i="' + i + '"][data-feld="wdh"]') : 'wdh');
        if (!gOk) falsch.push(z.gewichtManuell ? $('#satz-liste [data-i="' + i + '"][data-feld="gewicht"]') : 'gewicht');
        if (wOk && gOk) saetze.push({ wdh: w, gewicht: Math.round(g * 100) / 100 });
        else schlecht.push(i + 1);
      });
      if (schlecht.length === n) texte.push('Wiederholungen und Gewicht');
      else if (schlecht.length) texte.push('Satz ' + schlecht.join(', '));
    }
    if (falsch.length) {
      zeigeFehler('kraft', 'Bitte prüfen: ' + texte.join(', ') + '.', falsch);
      return;
    }
    zeigeFehler('kraft', '');
    // Vorhandene Schreibweise übernehmen
    var vorhanden = uebungen().filter(function (u) { return u.schluessel === uebungsSchluessel(name); })[0];
    if (vorhanden) name = vorhanden.name;
    f.uebung.value = name;
    var ok = aendern(function (d) {
      d.kraft.push({ id: neueId('k_'), datum: datum, uebung: name, saetze: saetze, erstellt: Date.now() });
    });
    toast(ok ? 'Gespeichert' : 'Nur vorläufig gespeichert');
  }

  function laufSpeichern(ev) {
    ev.preventDefault();
    var f = ev.target.elements;
    var datum = f.datum.value;
    var km = parseZahl(f.km.value);
    var min = parseDauer(f.minuten.value);
    var falsch = [];
    if (!istDatum(datum)) falsch.push('datum');
    if (!(km > 0 && km < 1000)) falsch.push('km');
    if (!(min > 0 && min < 10000)) falsch.push('minuten');
    if (falsch.length) {
      zeigeFehler('lauf', 'Bitte prüfen: ' + falsch.map(function (n) {
        return { datum: 'Datum', km: 'Distanz', minuten: 'Dauer' }[n];
      }).join(', ') + '.', falsch);
      return;
    }
    zeigeFehler('lauf', '');
    var ok = aendern(function (d) {
      d.laeufe.push({ id: neueId('l_'), datum: datum, km: Math.round(km * 1000) / 1000, minuten: Math.round(min * 1000) / 1000, erstellt: Date.now() });
    });
    f.km.value = '';
    f.minuten.value = '';
    aktualisierePace();
    toast(ok ? 'Gespeichert' : 'Nur vorläufig gespeichert');
  }

  function alleEintraege() {
    var a = daten.kraft.map(function (k) { return { art: 'kraft', e: k }; })
      .concat(daten.laeufe.map(function (l) { return { art: 'lauf', e: l }; }));
    a.sort(function (x, y) {
      return x.e.datum < y.e.datum ? 1 : x.e.datum > y.e.datum ? -1 : (y.e.erstellt || 0) - (x.e.erstellt || 0);
    });
    return a;
  }

  function eintragHtml(x, mitDatum) {
    var e = x.e, titel, detail;
    if (x.art === 'kraft') {
      titel = esc(e.uebung);
      detail = fmtKraft(e.saetze);
    } else {
      titel = 'Lauf ' + fz(e.km, 2) + ' km';
      detail = fmtDauer(e.minuten) + ' · ' + fmtPace(e.minuten / e.km) + ' min/km';
    }
    return '<li class="eintrag ' + x.art + '">' +
      '<span class="eintrag-art" aria-hidden="true"></span>' +
      '<div class="eintrag-inhalt"><div class="eintrag-titel">' + titel + '</div>' +
      '<div class="eintrag-detail zahl">' + detail + '</div></div>' +
      (mitDatum ? '<span class="eintrag-datum">' + fmtDatumListe(e.datum) + '</span>' : '') +
      '<button type="button" class="loeschen" data-loeschen="' + esc(e.id) + '" data-art="' + x.art + '" aria-label="Eintrag löschen">' + ICON_LOESCHEN + '</button>' +
      '</li>';
  }

  function zeichneListe() {
    var alle = alleEintraege();
    var ul = $('#liste');
    if (!alle.length) {
      ul.innerHTML = '<li class="leer-liste">Noch keine Einträge.</li>';
      $('#mehr').hidden = true;
      return;
    }
    ul.innerHTML = alle.slice(0, ansicht.listeAnzahl).map(function (x) { return eintragHtml(x, true); }).join('');
    $('#mehr').hidden = alle.length <= ansicht.listeAnzahl;
  }

  function eintragLoeschen(id, art) {
    frage('Diesen Eintrag löschen?', 'Löschen').then(function (ja) {
      if (!ja) return;
      aendern(function (d) {
        if (art === 'kraft') d.kraft = d.kraft.filter(function (k) { return k.id !== id; });
        else d.laeufe = d.laeufe.filter(function (l) { return l.id !== id; });
      });
      toast('Gelöscht');
    });
  }

  /* ==========================================================
     Diagramme (eigenes SVG)
     ========================================================== */

  function schoeneSchritte(min, max, anzahl, schrittListe) {
    var spanne = max - min;
    var roh = spanne / anzahl;
    var schritt;
    if (schrittListe) {
      schritt = schrittListe.filter(function (s) { return s >= roh; })[0] || schrittListe[schrittListe.length - 1];
    } else {
      var mag = Math.pow(10, Math.floor(Math.log10(roh)));
      var n = roh / mag;
      schritt = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
    }
    var start = Math.floor(min / schritt) * schritt;
    var ende = Math.ceil(max / schritt) * schritt;
    var ticks = [];
    for (var v = start; v <= ende + schritt / 1e6; v += schritt) ticks.push(Math.round(v / schritt) * schritt);
    return ticks;
  }

  /**
   * punkte: [{ datum: 'JJJJ-MM-TT', y: Zahl }], nach Datum sortiert
   * opt: { leer, farbe, fmt(y), einheit, nullBasis }
   */
  function diagramm(el, punkte, opt) {
    if (!punkte.length) {
      el.innerHTML = '<p class="leer">' + esc(opt.leer) + '</p>';
      return;
    }
    var W = 340, H = 200, L = 44, R = 14, O = 22, U = 26;
    var iw = W - L - R, ih = H - O - U;

    var ys = punkte.map(function (p) { return p.y; });
    var ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
    if (opt.nullBasis) ymin = 0;
    if (ymax - ymin < 1e-9) {
      var d = Math.abs(ymax) * 0.1 || 1;
      ymin = opt.nullBasis ? 0 : ymin - d;
      ymax = ymax + d;
    }
    var ticks = schoeneSchritte(ymin, ymax, 4, opt.schrittListe);
    var y0 = ticks[0], y1 = ticks[ticks.length - 1];

    var t0 = tagNr(punkte[0].datum), t1 = tagNr(punkte[punkte.length - 1].datum);
    var gleich = t1 === t0;
    function px(p) { return gleich ? L + iw / 2 : L + (tagNr(p.datum) - t0) / (t1 - t0) * iw; }
    function py(v) { return O + ih - (v - y0) / (y1 - y0) * ih; }

    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opt.titel || 'Diagramm') + '">';

    ticks.forEach(function (t) {
      var y = py(t).toFixed(1);
      s += '<line class="ch-gitter" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/>';
      s += '<text class="ch-text" x="' + (L - 6) + '" y="' + y + '" dy="4" text-anchor="end">' + esc(opt.fmt(t)) + '</text>';
    });
    s += '<line class="ch-achse" x1="' + L + '" x2="' + (W - R) + '" y1="' + (O + ih) + '" y2="' + (O + ih) + '"/>';

    // x-Beschriftung
    var jahre = punkte[0].datum.slice(0, 4) !== punkte[punkte.length - 1].datum.slice(0, 4);
    function xLabel(datum) {
      return jahre ? fmtDatumKurz(datum) + datum.slice(2, 4) : fmtDatumKurz(datum);
    }
    var yText = H - 6;
    if (gleich) {
      s += '<text class="ch-text" x="' + (L + iw / 2) + '" y="' + yText + '" text-anchor="middle">' + xLabel(punkte[0].datum) + '</text>';
    } else {
      s += '<text class="ch-text" x="' + L + '" y="' + yText + '" text-anchor="start">' + xLabel(punkte[0].datum) + '</text>';
      s += '<text class="ch-text" x="' + (W - R) + '" y="' + yText + '" text-anchor="end">' + xLabel(punkte[punkte.length - 1].datum) + '</text>';
      if (t1 - t0 > 20 && punkte.length > 2) {
        var mitte = punkte[Math.floor(punkte.length / 2)];
        var mx = px(mitte);
        if (mx > L + 60 && mx < W - R - 60) {
          s += '<text class="ch-text" x="' + mx.toFixed(1) + '" y="' + yText + '" text-anchor="middle">' + xLabel(mitte.datum) + '</text>';
        }
      }
    }

    var coords = punkte.map(function (p) { return [px(p), py(p.y)]; });
    if (coords.length > 1) {
      var pfad = coords.map(function (c, i) { return (i ? 'L' : 'M') + c[0].toFixed(1) + ' ' + c[1].toFixed(1); }).join(' ');
      var flaeche = pfad + ' L' + coords[coords.length - 1][0].toFixed(1) + ' ' + (O + ih) + ' L' + coords[0][0].toFixed(1) + ' ' + (O + ih) + ' Z';
      s += '<path class="ch-flaeche ' + opt.farbe + '" d="' + flaeche + '"/>';
      s += '<path class="ch-linie ' + opt.farbe + '" d="' + pfad + '"/>';
    }
    var r = coords.length > 40 ? 2.5 : coords.length === 1 ? 6 : 4;
    coords.forEach(function (c) {
      s += '<circle class="ch-punkt ' + opt.farbe + '" cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="' + r + '"/>';
    });
    // Letzten Wert beschriften
    var letzt = coords[coords.length - 1];
    var anker = letzt[0] > W - R - 30 ? 'end' : letzt[0] < L + 30 ? 'start' : 'middle';
    s += '<text class="ch-wert ' + opt.farbe + '" x="' + letzt[0].toFixed(1) + '" y="' + (letzt[1] - 10).toFixed(1) + '" text-anchor="' + anker + '">' + esc(opt.fmt(punkte[punkte.length - 1].y)) + '</text>';

    s += '</svg>';
    el.innerHTML = (opt.kopf || '') + s;
  }

  function kennzahlen(liste) {
    return '<div class="chart-kopf">' + liste.map(function (k) {
      return '<div>' + esc(k[0]) + '<strong class="zahl">' + esc(k[1]) + '</strong>' + (k[2] || '') + '</div>';
    }).join('') + '</div>';
  }

  /* ---------- Zeiträume und Vergleiche ---------- */

  var ZEITRAEUME = [['4w', '4 Wo.'], ['3m', '3 Mon.'], ['6m', '6 Mon.'], ['1j', '1 Jahr'], ['alles', 'Alles']];
  var VERGLEICHE = [['vor 4 Wochen', '4w'], ['vor 3 Monaten', '3m'], ['vor 6 Monaten', '6m'], ['vor 1 Jahr', '1j']];

  // Erster Tag eines Zeitraums (lokale Zeit) als Text, null = alles
  function zeitraumStart(key) {
    var h = textDatum(heute());
    if (key === '4w') return datumText(plusTage(h, -28));
    if (key === '3m') return datumText(new Date(h.getFullYear(), h.getMonth() - 3, h.getDate()));
    if (key === '6m') return datumText(new Date(h.getFullYear(), h.getMonth() - 6, h.getDate()));
    if (key === '1j') return datumText(new Date(h.getFullYear() - 1, h.getMonth(), h.getDate()));
    return null;
  }

  // Alle Trainingstage einer Übung mit Kennzahlen, nach Datum sortiert
  function einheitenFuer(schluessel) {
    var tage = {};
    daten.kraft.forEach(function (k) {
      if (uebungsSchluessel(k.uebung) !== schluessel) return;
      var t = tage[k.datum] || (tage[k.datum] = { datum: k.datum, max: 0, e1rm: 0, volumen: 0, wdh: 0, wdhSumme: 0 });
      k.saetze.forEach(function (s) {
        t.max = Math.max(t.max, s.gewicht);
        // Geschätztes Maximalgewicht für 1 Wiederholung (Formel nach Epley)
        t.e1rm = Math.max(t.e1rm, s.wdh === 1 ? s.gewicht : s.gewicht * (1 + s.wdh / 30));
        t.volumen += s.wdh * s.gewicht;
        t.wdh = Math.max(t.wdh, s.wdh);
        t.wdhSumme += s.wdh;
      });
    });
    return Object.keys(tage).sort().map(function (d) { return tage[d]; });
  }

  // Übungen ohne Zusatzgewicht werden über Wiederholungen bewertet
  function kennzahlenFuer(einheiten) {
    var ohneGewicht = einheiten.length > 0 && einheiten.every(function (e) { return e.max === 0; });
    return ohneGewicht
      ? [{ id: 'wdh', name: 'Beste Wdh.', kg: false }, { id: 'wdhSumme', name: 'Wdh. gesamt', kg: false }]
      : [{ id: 'max', name: 'Gewicht', kg: true }, { id: 'e1rm', name: 'Max. (1RM)', kg: true }, { id: 'volumen', name: 'Volumen', kg: true }];
  }

  function fmtWert(v, kz) { return kz.kg ? fz(v, 1) + ' kg' : fz(v, 0) + ' Wdh.'; }

  // Veränderung als farbige Marke; kleinerBesser z. B. für Pace
  function deltaHtml(diff, basis, fmtBetrag, kleinerBesser) {
    if (Math.abs(diff) < 1e-9) return '<span class="delta gleich">±0</span>';
    var gut = kleinerBesser ? diff < 0 : diff > 0;
    var zeichen = diff > 0 ? '+' : '−';
    var proz = basis > 0 ? ' (' + zeichen + fz(Math.abs(diff) / basis * 100, 0) + ' %)' : '';
    return '<span class="delta ' + (gut ? 'plus' : 'minus') + '">' + zeichen + fmtBetrag(Math.abs(diff)) + proz + '</span>';
  }

  function letzteBis(einheiten, grenze, exklusiv) {
    for (var i = einheiten.length - 1; i >= 0; i--) {
      if (exklusiv ? einheiten[i].datum < grenze : einheiten[i].datum <= grenze) return einheiten[i];
    }
    return null;
  }

  /* ---------- Verlauf zeichnen ---------- */

  function zeichneVerlauf() {
    $('#zeitraum').innerHTML = ZEITRAEUME.map(function (z) {
      var aktiv = z[0] === ansicht.zeitraum;
      return '<button type="button" class="segment-knopf' + (aktiv ? ' aktiv' : '') + '" data-zeitraum="' + z[0] + '" aria-pressed="' + aktiv + '">' + z[1] + '</button>';
    }).join('');
    var start = zeitraumStart(ansicht.zeitraum);
    var liste = uebungen();

    zeichneUebersicht(liste, start);

    // Übung im Detail
    var wahl = $('#uebung-wahl');
    if (!liste.some(function (u) { return u.schluessel === ansicht.uebung; })) {
      ansicht.uebung = liste.length ? liste[0].schluessel : null;
    }
    var alphabetisch = liste.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); });
    wahl.innerHTML = liste.length
      ? alphabetisch.map(function (u) {
        return '<option value="' + esc(u.schluessel) + '"' + (u.schluessel === ansicht.uebung ? ' selected' : '') + '>' + esc(u.name) + '</option>';
      }).join('')
      : '<option value="">Keine Übungen</option>';
    wahl.disabled = !liste.length;

    var einh = ansicht.uebung ? einheitenFuer(ansicht.uebung) : [];
    var kzs = kennzahlenFuer(einh);
    if (!kzs.some(function (k) { return k.id === ansicht.kennzahl; })) ansicht.kennzahl = kzs[0].id;
    var kz = kzs.filter(function (k) { return k.id === ansicht.kennzahl; })[0];
    var kzEl = $('#kennzahl-wahl');
    kzEl.hidden = !einh.length;
    kzEl.style.gridTemplateColumns = 'repeat(' + kzs.length + ', 1fr)';
    kzEl.innerHTML = kzs.map(function (k) {
      return '<button type="button" class="segment-knopf' + (k.id === kz.id ? ' aktiv' : '') + '" data-kennzahl="' + k.id + '" aria-pressed="' + (k.id === kz.id) + '">' + esc(k.name) + '</button>';
    }).join('');

    var drin = einh.filter(function (e) { return !start || e.datum >= start; });
    var punkte = drin.map(function (e) { return { datum: e.datum, y: e[kz.id] }; });
    var best = punkte.length ? Math.max.apply(null, punkte.map(function (p) { return p.y; })) : 0;
    diagramm($('#chart-kraft'), punkte, {
      leer: liste.length ? 'In diesem Zeitraum keine Einheit mit dieser Übung.' : 'Noch keine Krafteinträge. Trage eine Übung ein, dann erscheint hier dein Verlauf.',
      farbe: 'farbe1',
      titel: kz.name,
      nullBasis: kz.id === 'volumen' || kz.id === 'wdhSumme',
      fmt: function (v) { return fz(v, kz.kg ? 1 : 0); },
      kopf: punkte.length ? kennzahlen([
        ['Bestwert', fmtWert(best, kz)],
        ['Zuletzt', fmtWert(punkte[punkte.length - 1].y, kz)],
        ['Einheiten', String(punkte.length)]
      ]) : ''
    });
    $('#kennzahl-info').textContent = !einh.length ? '' : kz.id === 'e1rm'
      ? 'Geschätztes Gewicht, das du 1 Mal schaffen würdest. Berücksichtigt auch mehr Wiederholungen beim gleichen Gewicht.'
      : kz.id === 'volumen' ? 'Summe aus Wiederholungen × Gewicht aller Sätze eines Tages.'
        : kz.id === 'max' ? 'Schwerstes Gewicht des Tages.' : '';

    zeichneFortschritt(einh, kz);
    zeichneLaufVerlauf(start);
  }

  function zeichneUebersicht(liste, start) {
    var zeilen = [];
    liste.forEach(function (u) {
      var einh = einheitenFuer(u.schluessel);
      var drin = einh.filter(function (e) { return !start || e.datum >= start; });
      if (!drin.length) return;
      var kz = kennzahlenFuer(einh)[0];
      var jetzt = drin[drin.length - 1];
      var basis = (start && letzteBis(einh, start, true)) || drin[0];
      zeilen.push('<li><button type="button" class="ue-zeile" data-waehle="' + esc(u.schluessel) + '">' +
        '<span class="ue-name">' + esc(u.name) + '<small>' + drin.length + (drin.length === 1 ? ' Einheit' : ' Einheiten') +
        (basis !== jetzt ? ' · seit ' + fmtDatumKurz(basis.datum) : '') + '</small></span>' +
        '<span class="ue-rechts"><span class="ue-wert zahl">' + fmtWert(jetzt[kz.id], kz) + '</span>' +
        (basis !== jetzt
          ? deltaHtml(jetzt[kz.id] - basis[kz.id], basis[kz.id], function (b) { return fmtWert(b, kz); }, false)
          : '<span class="delta gleich">neu</span>') +
        '</span></button></li>');
    });
    $('#uebersicht').innerHTML = zeilen.length
      ? zeilen.join('')
      : '<li class="leer-liste">' + (liste.length ? 'In diesem Zeitraum keine Krafteinheiten.' : 'Noch keine Krafteinträge.') + '</li>';
  }

  function zeichneFortschritt(einh, kz) {
    var el = $('#fortschritt');
    if (einh.length < 2) {
      el.innerHTML = '<p class="hinweis-klein">' + (einh.length
        ? 'Erst eine Einheit. Ab der zweiten siehst du hier, wie du dich entwickelst.'
        : 'Noch keine Einheiten mit dieser Übung.') + '</p>';
      return;
    }
    var jetzt = einh[einh.length - 1];
    var betrag = function (b) { return fmtWert(b, kz); };
    var zeile = function (titel, damals) {
      if (!damals) {
        return '<div class="fs-zeile fs-leer"><span>' + titel + '<small>noch keine Einheit so weit zurück</small></span><span>–</span><span></span></div>';
      }
      return '<div class="fs-zeile"><span>' + titel + '<small>' + fmtDatum(damals.datum) + '</small></span>' +
        '<span class="zahl">' + fmtWert(damals[kz.id], kz) + '</span>' +
        deltaHtml(jetzt[kz.id] - damals[kz.id], damals[kz.id], betrag, false) + '</div>';
    };
    var html = '<div class="fs-zeile fs-jetzt"><span>Zuletzt<small>' + fmtDatum(jetzt.datum) + '</small></span>' +
      '<span class="zahl">' + fmtWert(jetzt[kz.id], kz) + '</span><span></span></div>';
    VERGLEICHE.forEach(function (v) {
      var damals = letzteBis(einh, zeitraumStart(v[1]), false);
      html += zeile(v[0], damals && damals !== jetzt ? damals : null);
    });
    html += zeile('Seit Beginn', einh[0]);
    el.innerHTML = html;
  }

  /* ---------- Laufen ---------- */

  function laufTage(von, bis) {
    var tage = {};
    daten.laeufe.forEach(function (l) {
      if (von && l.datum < von) return;
      if (bis && l.datum >= bis) return;
      var t = tage[l.datum] || (tage[l.datum] = { km: 0, min: 0, anzahl: 0 });
      t.km += l.km;
      t.min += l.minuten;
      t.anzahl++;
    });
    return Object.keys(tage).sort().map(function (d) { return { datum: d, km: tage[d].km, min: tage[d].min, anzahl: tage[d].anzahl }; });
  }

  function summe(tage) {
    return tage.reduce(function (a, t) { a.km += t.km; a.min += t.min; a.anzahl += t.anzahl; return a; }, { km: 0, min: 0, anzahl: 0 });
  }

  function zeichneLaufVerlauf(start) {
    var tage = laufTage(start, null);
    var s = summe(tage);
    // Gleich langer Zeitraum davor als Vergleich
    var vorher = null;
    if (start) {
      var tageZurueck = tagNr(heute()) - tagNr(start);
      var vonVorher = datumText(plusTage(textDatum(start), -tageZurueck));
      var v = summe(laufTage(vonVorher, start));
      if (v.km > 0) vorher = v;
    }
    var leerLauf = daten.laeufe.length ? 'In diesem Zeitraum keine Läufe.' : 'Noch keine Läufe. Trage einen Lauf ein, dann erscheint hier dein Verlauf.';
    var sek = function (m) { return Math.round(m * 60) + ' s'; };

    var pp = tage.map(function (t) { return { datum: t.datum, y: t.min / t.km }; });
    var schnellste = pp.length ? Math.min.apply(null, pp.map(function (p) { return p.y; })) : 0;
    var schnitt = s.km > 0 ? s.min / s.km : 0;
    diagramm($('#chart-pace'), pp, {
      leer: leerLauf,
      farbe: 'farbe2',
      titel: 'Pace',
      fmt: fmtPace,
      // Achsenschritte in ganzen Sekunden: 5 s, 10 s, 15 s, 20 s, 30 s, 1 min, 2 min, 5 min
      schrittListe: [5, 10, 15, 20, 30, 60, 120, 300].map(function (x) { return x / 60; }),
      kopf: pp.length ? kennzahlen([
        ['Ø Pace', fmtPace(schnitt), vorher ? deltaHtml(schnitt - vorher.min / vorher.km, 0, sek, true) : ''],
        ['Schnellste', fmtPace(schnellste)],
        ['Zuletzt', fmtPace(pp[pp.length - 1].y)]
      ]) : ''
    });

    var dp = tage.map(function (t) { return { datum: t.datum, y: t.km }; });
    var weiteste = dp.length ? Math.max.apply(null, dp.map(function (p) { return p.y; })) : 0;
    diagramm($('#chart-distanz'), dp, {
      leer: leerLauf,
      farbe: 'farbe1',
      titel: 'Distanz',
      nullBasis: true,
      fmt: function (x) { return fz(x, 1); },
      kopf: dp.length ? kennzahlen([
        ['Gesamt', fz(s.km, 1) + ' km', vorher ? deltaHtml(s.km - vorher.km, vorher.km, function (b) { return fz(b, 1) + ' km'; }, false) : ''],
        ['Weiteste', fz(weiteste, 2) + ' km'],
        ['Läufe', String(s.anzahl)]
      ]) : ''
    });
    $('#lauf-vergleich').textContent = vorher
      ? 'Veränderung gegenüber dem gleich langen Zeitraum davor (' + fz(vorher.km, 1) + ' km, Ø ' + fmtPace(vorher.min / vorher.km) + ' min/km).'
      : '';
  }

  /* ==========================================================
     Woche
     ========================================================== */

  function zeichneWoche() {
    var start = ansicht.wocheStart;
    var ende = plusTage(start, 6);
    var vonText = datumText(start), bisText = datumText(ende);
    var kw = kalenderwoche(start);
    $('#woche-kw').textContent = 'KW ' + kw.nr + ' · ' + kw.jahr;
    $('#woche-spanne').textContent = fmtDatumKurz(vonText) + ' – ' + fmtDatum(bisText);
    $('#woche-heute').hidden = datumText(wochenStart(new Date())) === vonText;

    var inWoche = function (e) { return e.datum >= vonText && e.datum <= bisText; };
    var kraft = daten.kraft.filter(inWoche);
    var laeufe = daten.laeufe.filter(inWoche);
    var h = heute();

    var html = '';
    for (var i = 0; i < 7; i++) {
      var d = plusTage(start, i);
      var s = datumText(d);
      var hatK = kraft.some(function (k) { return k.datum === s; });
      var hatL = laeufe.some(function (l) { return l.datum === s; });
      var beschr = TAGE[i] + ' ' + fmtDatum(s) + (hatK || hatL ? ', trainiert' : ', kein Training');
      html += '<div class="tag' + (hatK || hatL ? ' trainiert' : '') + (s === h ? ' heute' : '') + '" aria-label="' + beschr + '">' +
        '<span class="tag-name">' + TAGE[i] + '</span>' +
        '<span class="tag-nr">' + d.getDate() + '</span>' +
        '<span class="tag-marken">' + (hatK ? '<i class="mk mk-kraft"></i>' : '') + (hatL ? '<i class="mk mk-lauf"></i>' : '') + '</span>' +
        '</div>';
    }
    $('#woche-tage').innerHTML = html;

    var einheiten = {};
    kraft.forEach(function (k) { einheiten[k.datum] = true; });
    $('#s-kraft').textContent = Object.keys(einheiten).length;
    $('#s-laeufe').textContent = laeufe.length;
    $('#s-km').textContent = fz(laeufe.reduce(function (a, l) { return a + l.km; }, 0), 1);
    $('#s-volumen').textContent = fz(Math.round(kraft.reduce(function (a, k) { return a + volumen(k); }, 0)), 0);

    var alle = kraft.map(function (k) { return { art: 'kraft', e: k }; })
      .concat(laeufe.map(function (l) { return { art: 'lauf', e: l }; }))
      .sort(function (x, y) { return x.e.datum < y.e.datum ? -1 : x.e.datum > y.e.datum ? 1 : (x.e.erstellt || 0) - (y.e.erstellt || 0); });
    if (!alle.length) {
      $('#woche-liste').innerHTML = '<li class="leer-liste">In dieser Woche keine Einträge.</li>';
      return;
    }
    var out = '', letzter = null;
    alle.forEach(function (x) {
      if (x.e.datum !== letzter) {
        letzter = x.e.datum;
        var dd = textDatum(letzter);
        out += '<li class="tag-gruppe">' + TAGE[(dd.getDay() + 6) % 7] + ', ' + fmtDatum(letzter) + '</li>';
      }
      out += eintragHtml(x, false);
    });
    $('#woche-liste').innerHTML = out;
  }

  function wocheBlaettern(n) {
    ansicht.wocheStart = plusTage(ansicht.wocheStart, 7 * n);
    zeichneWoche();
  }

  /* ==========================================================
     Einstellungen
     ========================================================== */

  function setzeDesign(id, speichern) {
    var d = DESIGNS.filter(function (x) { return x.id === id; })[0] || DESIGNS[0];
    einst.design = d.id;
    document.documentElement.setAttribute('data-theme', d.id);
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', d.farbe);
    if (speichern) einstSchreiben();
    $$('.design-karte').forEach(function (b) {
      var aktiv = b.dataset.design === d.id;
      b.classList.toggle('aktiv', aktiv);
      b.setAttribute('aria-pressed', aktiv ? 'true' : 'false');
    });
  }

  function zeichneDesigns() {
    $('#designs').innerHTML = DESIGNS.map(function (d) {
      return '<button type="button" class="design-karte" data-design="' + d.id + '" aria-pressed="false">' +
        '<span class="vorschau" data-theme="' + d.id + '">' +
        '<span class="vorschau-titel">' + esc(d.name) + '</span>' +
        '<span class="vorschau-text">' + esc(d.text) + '</span>' +
        '<span class="vorschau-leiste"><span class="vorschau-knopf"></span><span class="vorschau-punkt"></span></span>' +
        '</span></button>';
    }).join('');
    setzeDesign(einst.design, false);
  }

  function zeichneEinstellungen() {
    statusZeichnen();
    var nk = daten.kraft.length, nl = daten.laeufe.length;
    $('#bestand').textContent = 'Auf diesem Gerät: ' + nk + (nk === 1 ? ' Krafteintrag' : ' Krafteinträge') + ', ' + nl + (nl === 1 ? ' Lauf' : ' Läufe') + '.';
    var p = $('#letzte-sicherung');
    if (einst.letzteSicherung) {
      var tage = Math.floor((Date.now() - einst.letzteSicherung) / 864e5);
      p.textContent = 'Letzte Sicherung: ' + fmtDatum(datumText(new Date(einst.letzteSicherung))) + (tage >= 14 ? '. Zeit für eine neue Sicherung.' : '.');
      p.classList.toggle('fehler', tage >= 14 && (nk + nl) > 0);
    } else {
      p.textContent = (nk + nl) > 0 ? 'Noch nie gesichert.' : '';
      p.classList.toggle('fehler', (nk + nl) > 0);
    }
  }

  function exportText() {
    return JSON.stringify({
      app: 'training',
      version: 1,
      exportiert: new Date().toISOString(),
      kraft: daten.kraft,
      laeufe: daten.laeufe
    });
  }

  function sicherungMerken() {
    einst.letzteSicherung = Date.now();
    einstSchreiben();
    zeichneEinstellungen();
  }

  function exportErzeugen() {
    var ta = $('#export-text');
    ta.value = exportText();
    $('#export-bereich').hidden = false;
    $('#export-teilen').hidden = !navigator.share;
  }

  function exportKopieren() {
    var ta = $('#export-text');
    var text = ta.value;
    var fertig = function () { toast('Kopiert'); sicherungMerken(); };
    var ersatz = function () {
      ta.focus();
      ta.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      if (ok) fertig(); else toast('Bitte Text markieren und kopieren');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(fertig, ersatz);
    } else {
      ersatz();
    }
  }

  function exportTeilen() {
    navigator.share({ title: 'Training Sicherung ' + fmtDatum(heute()), text: $('#export-text').value })
      .then(sicherungMerken, function () {});
  }

  function importErgebnis(text, fehler) {
    var p = $('#import-ergebnis');
    p.textContent = text;
    p.classList.toggle('fehler-text', !!fehler);
    p.hidden = false;
  }

  function importAusfuehren(ersetzen) {
    var roh = $('#import-text').value.trim();
    if (!roh) { importErgebnis('Bitte zuerst den exportierten Text einfügen.', true); return; }
    var r;
    try {
      r = normalisieren(JSON.parse(roh));
    } catch (e) {
      importErgebnis('Import nicht möglich: ' + (e instanceof SyntaxError ? 'Der Text ist kein gültiges JSON. Wurde er vollständig kopiert?' : e.message), true);
      return;
    }
    var weiter = ersetzen
      ? frage('Alle vorhandenen Einträge durch den Import ersetzen?', 'Ersetzen')
      : Promise.resolve(true);
    weiter.then(function (ja) {
      if (!ja) return;
      var neuK = 0, neuL = 0;
      var ok = aendern(function (d) {
        if (ersetzen) {
          d.kraft = r.daten.kraft;
          d.laeufe = r.daten.laeufe;
          neuK = d.kraft.length;
          neuL = d.laeufe.length;
          return;
        }
        var ids = {};
        d.kraft.forEach(function (k) { ids[k.id] = true; });
        d.laeufe.forEach(function (l) { ids[l.id] = true; });
        r.daten.kraft.forEach(function (k) { if (!ids[k.id]) { d.kraft.push(k); neuK++; } });
        r.daten.laeufe.forEach(function (l) { if (!ids[l.id]) { d.laeufe.push(l); neuL++; } });
      });
      var t = (ersetzen ? 'Ersetzt. ' : 'Zusammengeführt. ') + 'Übernommen: ' + neuK + ' Kraft, ' + neuL + ' Lauf.';
      if (r.verworfen) t += ' ' + r.verworfen + ' ungültige Einträge übersprungen.';
      if (!ok) t += ' Achtung: dauerhaftes Speichern fehlgeschlagen.';
      importErgebnis(t, !ok);
      if (ok) $('#import-text').value = '';
    });
  }

  function allesLoeschen() {
    frage('Alle Einträge auf diesem Gerät löschen?', 'Weiter').then(function (ja) {
      if (!ja) return;
      return frage('Wirklich alles löschen? Das lässt sich nicht rückgängig machen.', 'Endgültig löschen').then(function (ja2) {
        if (!ja2) return;
        aendern(function (d) { d.kraft = []; d.laeufe = []; });
        toast('Alle Einträge gelöscht');
      });
    });
  }

  /* ==========================================================
     Dialog und Toast
     ========================================================== */

  var dialogAntwort = null;
  function frage(text, jaText) {
    return new Promise(function (resolve) {
      $('#dialog-text').textContent = text;
      $('#dialog-ja').textContent = jaText || 'OK';
      $('#dialog').hidden = false;
      dialogAntwort = function (wert) {
        $('#dialog').hidden = true;
        dialogAntwort = null;
        resolve(wert);
      };
      $('#dialog-nein').focus();
    });
  }

  var toastTimer = null;
  function toast(text) {
    var t = $('#toast');
    t.textContent = text;
    t.classList.add('sichtbar');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('sichtbar'); }, 1800);
  }

  /* ==========================================================
     Ereignisse
     ========================================================== */

  function verbinden() {
    $$('.tab-knopf').forEach(function (b) {
      b.addEventListener('click', function () { zeigeTab(b.dataset.tab); });
    });
    $$('.segment-knopf').forEach(function (b) {
      b.addEventListener('click', function () { setzeArt(b.dataset.art); });
    });

    $('#form-kraft').addEventListener('submit', kraftSpeichern);
    $('#form-lauf').addEventListener('submit', laufSpeichern);
    // Fehlermarkierung verschwindet, sobald das Feld geändert wird
    ['kraft', 'lauf'].forEach(function (art) {
      $('#form-' + art).addEventListener('input', function (ev) {
        if (!ev.target.classList.contains('ungueltig')) return;
        ev.target.classList.remove('ungueltig');
        if (!$('.ungueltig', $('#form-' + art))) zeigeFehler(art, '');
      });
    });
    $('#form-kraft').elements.uebung.addEventListener('input', zeigeZuletzt);
    // Getippter Name einer bekannten Übung: Werte vom letzten Mal übernehmen, wenn noch leer
    $('#form-kraft').elements.uebung.addEventListener('change', function () {
      var f = $('#form-kraft').elements;
      var u = uebungen().filter(function (x) { return x.schluessel === uebungsSchluessel(f.uebung.value || ''); })[0];
      if (u && !f.saetze.value && !f.wdh.value && !f.gewicht.value) uebernehmeSaetze(u.letzter.saetze);
      zeichneVorschlaege();
    });
    $('#uebung-alle').addEventListener('change', function (ev) {
      if (ev.target.value) waehleUebung(ev.target.value);
    });
    ['gewicht', 'wdh', 'saetze'].forEach(function (n) {
      $('#form-kraft').elements[n].addEventListener('input', function () {
        satzZeilenZeichnen();
        aktualisiereKraftVorschau();
      });
    });
    $('#satz-liste').addEventListener('input', function (ev) {
      var i = +ev.target.dataset.i, feld = ev.target.dataset.feld;
      if (!satzZeilen[i] || !feld) return;
      satzZeilen[i][feld] = ev.target.value.trim();
      satzZeilen[i][feld + 'Manuell'] = true;
      ev.target.classList.add('angepasst');
      satzKopf();
      aktualisiereKraftVorschau();
    });
    $('#satz-zuruecksetzen').addEventListener('click', function () {
      satzZeilen.forEach(function (z) { z.wdhManuell = false; z.gewichtManuell = false; });
      satzZeilenZeichnen();
      aktualisiereKraftVorschau();
    });
    $('#form-lauf').elements.km.addEventListener('input', aktualisierePace);
    $('#form-lauf').elements.minuten.addEventListener('input', aktualisierePace);

    $('#uebung-chips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-uebung]');
      if (b) waehleUebung(b.dataset.uebung);
    });

    document.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-loeschen]');
      if (b) eintragLoeschen(b.dataset.loeschen, b.dataset.art);
    });

    $('#mehr').addEventListener('click', function () {
      ansicht.listeAnzahl += LISTE_SCHRITT;
      zeichneListe();
    });

    $('#uebung-wahl').addEventListener('change', function (ev) {
      ansicht.uebung = ev.target.value;
      zeichneVerlauf();
    });
    $('#zeitraum').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-zeitraum]');
      if (b) { ansicht.zeitraum = b.dataset.zeitraum; zeichneVerlauf(); }
    });
    $('#kennzahl-wahl').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-kennzahl]');
      if (b) { ansicht.kennzahl = b.dataset.kennzahl; zeichneVerlauf(); }
    });
    $('#uebersicht').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-waehle]');
      if (!b) return;
      ansicht.uebung = b.dataset.waehle;
      zeichneVerlauf();
      $('#karte-uebung').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('#woche-zurueck').addEventListener('click', function () { wocheBlaettern(-1); });
    $('#woche-vor').addEventListener('click', function () { wocheBlaettern(1); });
    $('#woche-heute').addEventListener('click', function () {
      ansicht.wocheStart = wochenStart(new Date());
      zeichneWoche();
    });
    // Wischen zwischen Wochen
    var wischX = null, wischY = null;
    var wochenFlaeche = $('#woche-tage');
    wochenFlaeche.addEventListener('touchstart', function (ev) {
      wischX = ev.touches[0].clientX;
      wischY = ev.touches[0].clientY;
    }, { passive: true });
    wochenFlaeche.addEventListener('touchend', function (ev) {
      if (wischX === null) return;
      var dx = ev.changedTouches[0].clientX - wischX;
      var dy = ev.changedTouches[0].clientY - wischY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) wocheBlaettern(dx < 0 ? 1 : -1);
      wischX = null;
    });

    $('#designs').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-design]');
      if (b) { setzeDesign(b.dataset.design, true); toast('Design: ' + b.querySelector('.vorschau-titel').textContent); }
    });

    $('#export-start').addEventListener('click', exportErzeugen);
    $('#export-kopieren').addEventListener('click', exportKopieren);
    $('#export-teilen').addEventListener('click', exportTeilen);
    $('#import-zusammen').addEventListener('click', function () { importAusfuehren(false); });
    $('#import-ersetzen').addEventListener('click', function () { importAusfuehren(true); });
    if (navigator.clipboard && navigator.clipboard.readText) {
      $('#import-einfuegen').hidden = false;
      $('#import-einfuegen').addEventListener('click', function () {
        navigator.clipboard.readText().then(function (t) {
          $('#import-text').value = t;
        }, function () { toast('Bitte lange tippen und Einfügen wählen'); });
      });
    }
    $('#alles-loeschen').addEventListener('click', allesLoeschen);

    $('#dialog-ja').addEventListener('click', function () { if (dialogAntwort) dialogAntwort(true); });
    $('#dialog-nein').addEventListener('click', function () { if (dialogAntwort) dialogAntwort(false); });
    $('#dialog').addEventListener('click', function (ev) {
      if (ev.target.id === 'dialog' && dialogAntwort) dialogAntwort(false);
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && dialogAntwort) dialogAntwort(false);
    });

    $('#warnung-zu').addEventListener('click', function () { $('#warnung').hidden = true; });

    // Beim Zurückkehren in die App: Datum auf heute aktualisieren, falls ein neuer Tag ist
    var letzterTag = heute();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      if (server.bekannt) abgleich();
      var h = heute();
      if (h !== letzterTag) {
        $$('input[type="date"]').forEach(function (i) { if (i.value === letzterTag) i.value = h; });
        letzterTag = h;
        allesZeichnen();
      }
    });
  }

  /* ==========================================================
     Start
     ========================================================== */

  function start() {
    laden();
    zeichneDesigns();
    var h = heute();
    $$('input[type="date"]').forEach(function (i) { i.value = h; });
    verbinden();
    setzeArt('kraft');
    zeigeTab('eintragen');

    // Speicher möglichst vor automatischem Löschen schützen (wo unterstützt)
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(function () {});
    }

    // Mac-Server suchen; wenn vorhanden, regelmäßig abgleichen
    abgleich();
    window.addEventListener('focus', function () { if (server.bekannt) abgleich(); });
    setInterval(function () {
      if (server.bekannt) abgleich();
    }, ABGLEICH_MS);

    if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  // Für Tests von außen erreichbar, ohne die App zu verändern
  window.TrainingApp = {
    parseZahl: parseZahl, parseDauer: parseDauer, wochenStart: wochenStart,
    kalenderwoche: kalenderwoche, datumText: datumText, fmtPace: fmtPace,
    daten: function () { return daten; },
    server: function () { return server; },
    abgleich: abgleich
  };

  start();
})();
