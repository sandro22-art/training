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
    { id: 'natur',    name: 'Natur',    text: 'Warm und natürlich',     farbe: '#f3ece0' }
  ];

  var TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  var TITEL = { eintragen: 'Eintragen', verlauf: 'Verlauf', woche: 'Woche', coach: 'Coach', einstellungen: 'Einstellungen', sitzung: 'Training läuft' };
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

  // Neue Namen beginnen groß ("klimmzüge" wird "Klimmzüge")
  function grossAnfang(s) { return s ? s.charAt(0).toLocaleUpperCase('de-DE') + s.slice(1) : s; }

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

  function gueltigesTraining(t) {
    return typeof t === 'string' && t.trim().length > 0;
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
      var neuK = {
        id: id, datum: k.datum, uebung: k.uebung.trim().slice(0, 60),
        saetze: saetze,
        erstellt: typeof k.erstellt === 'number' ? k.erstellt : Date.now()
      };
      if (gueltigesTraining(k.training)) neuK.training = k.training.trim().slice(0, 40);
      ergebnis.kraft.push(neuK);
    });

    (laeufeIn || []).forEach(function (l) {
      var ok = l && typeof l === 'object' &&
        istDatum(l.datum) &&
        typeof l.km === 'number' && isFinite(l.km) && l.km > 0 && l.km < 1000 &&
        typeof l.minuten === 'number' && isFinite(l.minuten) && l.minuten > 0 && l.minuten < 10000;
      if (!ok) { verworfen++; return; }
      var id = typeof l.id === 'string' && l.id && !ids[l.id] ? l.id : neueId('l_');
      ids[id] = true;
      var neuL = {
        id: id, datum: l.datum, km: l.km, minuten: l.minuten,
        erstellt: typeof l.erstellt === 'number' ? l.erstellt : Date.now()
      };
      if (gueltigesTraining(l.training)) neuL.training = l.training.trim().slice(0, 40);
      if (typeof l.strava === 'string' && /^\d{1,30}$/.test(l.strava)) neuL.strava = l.strava;
      ergebnis.laeufe.push(neuL);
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
      if (e.vorlesen === true) einst.vorlesen = true;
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
    var alt = daten;
    daten = anwenden(daten, fn);
    allesZeichnen();
    if (cloud.aktiv) {
      cloudSchreiben(alt, daten);
      return true;
    }
    var ok = schreiben();
    serverAenderung(fn);
    return ok;
  }

  /* ==========================================================
     Claude-Account (Artifact mit Datenbank)
     Läuft die App als Seite in Claude, liegen alle Einträge in der
     Datenbank des Artifacts: ein Dokument pro Eintrag in den
     Sammlungen "kraft" und "laeufe". Alle Geräte sehen Änderungen
     sofort, und Claude kann Einträge direkt hinzufügen.
     ========================================================== */

  var IM_CLAUDE = !!(window.claude && typeof window.claude.use === 'function');
  var ARTEN = ['kraft', 'laeufe'];
  var cloud = {
    db: null, aktiv: false, bereit: false, timer: null,
    docs: { kraft: {}, laeufe: {} },
    geladen: { kraft: false, laeufe: false },
    kette: Promise.resolve(), offen: 0
  };

  function syncHinweis(text) {
    var el = $('#sync-hinweis');
    el.textContent = text || '';
    el.hidden = !text;
  }

  // Jede Person hat einen eigenen, privaten Bereich: data/users/<id>/...
  //   Einträge:  data/users/<id>/tagebuch/kraft/<eintrag>, .../tagebuch/laeufe/<eintrag>
  //   Coach:     data/users/<id>/ziel, data/users/<id>/plan
  function ablage(art) { return cloud.db.doc(cloud.basis + '/tagebuch').collection(art); }
  function coachDoc(feld) { return cloud.db.doc(cloud.basis + '/' + feld); }

  function cloudStart(db, uid) {
    cloud.db = db;
    cloud.basis = 'data/users/' + uid;
    cloud.aktiv = true;
    // Nur der Stand aus dem Konto zählt: alte Reste aus dem Browser-Speicher
    // dürfen nicht mit hochgeladen werden, falls vor dem Laden gespeichert wird.
    daten = leer();
    coach.ziel = null;
    coach.plan = null;
    allesZeichnen();
    syncHinweis('Lade deine Einträge …');
    cloud.timer = setTimeout(function () {
      syncHinweis('Deine Einträge sind gerade nicht erreichbar. Prüfe die Internetverbindung, die App lädt automatisch nach.');
    }, 10000);
    ARTEN.forEach(function (art) {
      coachAbonnieren(db, art);
      ablage(art).onSnapshot(function (snap) {
        var m = {};
        snap.docs.forEach(function (d) { if (d.exists) m[d.id] = d.data(); });
        cloud.docs[art] = m;
        if (!snap.metadata.fromCache) cloud.geladen[art] = true;
        cloudUebernehmen();
      }, function () {
        syncHinweis('Die Verbindung zu deinem Claude-Account ist abgebrochen. Bitte die App neu öffnen.');
      });
    });
    stravaAbonnieren();
    statusZeichnen();
  }

  // Datenbank-Stand in die App übernehmen
  function cloudUebernehmen() {
    var roh = { kraft: [], laeufe: [] };
    ARTEN.forEach(function (art) {
      Object.keys(cloud.docs[art]).forEach(function (id) {
        var e = JSON.parse(JSON.stringify(cloud.docs[art][id]));
        e.id = id;
        roh[art].push(e);
      });
    });
    daten = normalisieren(roh).daten;
    if (!cloud.bereit && cloud.geladen.kraft && cloud.geladen.laeufe) {
      cloud.bereit = true;
      clearTimeout(cloud.timer);
      syncHinweis('');
      // Erst wenn alle Einträge da sind, neue Strava-Läufe prüfen (keine Doppelten)
      setTimeout(function () { stravaAutoPruefen(); }, 0);
    }
    allesZeichnen();
  }

  function cloudKoerper(e) {
    var k = JSON.parse(JSON.stringify(e));
    delete k.id;
    return k;
  }

  // Nur geänderte Einträge schreiben bzw. löschen
  function cloudSchreiben(alt, neu) {
    ARTEN.forEach(function (art) {
      var a = {}, n = {};
      alt[art].forEach(function (e) { a[e.id] = e; });
      neu[art].forEach(function (e) { n[e.id] = e; });
      Object.keys(n).forEach(function (id) {
        if (!a[id] || JSON.stringify(a[id]) !== JSON.stringify(n[id])) {
          cloudAuftrag(function () { return ablage(art).doc(id).set(cloudKoerper(n[id])); });
        }
      });
      Object.keys(a).forEach(function (id) {
        if (!n[id]) cloudAuftrag(function () { return ablage(art).doc(id).delete(); });
      });
    });
  }

  // Schreibvorgänge nacheinander, mit Wiederholung bei kurzen Störungen
  function cloudAuftrag(f) {
    cloud.offen++;
    var versuch = function (n) {
      return f().catch(function (e) {
        var code = e && e.code;
        if ((code === 'unavailable' || code === 'resource_exhausted') && n < 4) {
          return new Promise(function (r) { setTimeout(r, 600 * (n + 1) + Math.random() * 400); })
            .then(function () { return versuch(n + 1); });
        }
        throw e;
      });
    };
    cloud.kette = cloud.kette.then(function () { return versuch(0); }).then(function () {
      cloud.offen--;
    }, function (e) {
      cloud.offen--;
      var code = e && e.code;
      warnung(code === 'quota_exceeded'
        ? 'Der Speicher ist voll. Bitte alte Einträge löschen.'
        : code === 'invalid_argument'
          ? 'Speichern ist für dich in dieser App nicht freigegeben. Bitte die Person, die dir die App geteilt hat, dich als Bearbeiter einzuladen.'
          : 'Ein Eintrag konnte nicht gespeichert werden. Bitte Internetverbindung prüfen und erneut versuchen.');
    });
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
    if (cloud.aktiv) t = 'Claude-Account: Deine Einträge liegen privat in deinem eigenen Bereich der App und sind auf allen deinen Geräten gleich. Andere, mit denen die App geteilt ist, sehen sie nicht.';
    else if (IM_CLAUDE) t = 'Der Claude-Account ist hier nicht erreichbar. Einträge werden nur in diesem Browser gespeichert.';
    else if (!server.bekannt) t = 'Nur auf diesem Gerät (Browser-Speicher).';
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
    sitzungTick();
    window.scrollTo(0, 0);
    allesZeichnen();
  }

  function allesZeichnen() {
    zeichneVorschlaege();
    if (ansicht.tab === 'eintragen') {
      zeichneTraining('kraft');
      zeichneTraining('lauf');
      zeichneListe();
      zeichneStrava();
    }
    if (ansicht.tab === 'verlauf') zeichneVerlauf();
    if (ansicht.tab === 'woche') zeichneWoche();
    if (ansicht.tab === 'einstellungen') zeichneEinstellungen();
    if (ansicht.tab === 'coach') zeichneCoach();
  }

  /* ==========================================================
     Eintragen
     ========================================================== */

  function setzeArt(art) {
    ansicht.art = art;
    $$('.segment-knopf[data-art]').forEach(function (b) {
      var aktiv = b.dataset.art === art;
      b.classList.toggle('aktiv', aktiv);
      b.setAttribute('aria-selected', aktiv ? 'true' : 'false');
    });
    $('#form-kraft').hidden = art !== 'kraft';
    $('#form-lauf').hidden = art !== 'lauf';
    $('#strava-karte').hidden = art !== 'lauf';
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

  // Liest die aktuelle Übung aus dem Formular; bei Fehlern null (Fehler sind markiert)
  function kraftLesen() {
    var f = $('#form-kraft').elements;
    var datum = f.datum.value;
    var name = grossAnfang(f.uebung.value.trim().replace(/\s+/g, ' '));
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
    return null;
  }
  zeigeFehler('kraft', '');
  // Vorhandene Schreibweise übernehmen
  var vorhanden = uebungen().filter(function (u) { return u.schluessel === uebungsSchluessel(name); })[0];
  if (vorhanden) name = vorhanden.name;
  f.uebung.value = name;
  return { datum: datum, uebung: name, saetze: saetze };
}

/* ---------- Ganzes Training: mehrere Übungen sammeln ----------
   Mit "+ Weitere Übung" kommt die aktuelle Übung in die Liste
   "Dieses Training"; "Training speichern" speichert alle zusammen
   mit Datum und Trainingsname. Die Liste übersteht das Schließen. */

var KEY_ENTWURF = 'training.entwurf';
var entwurf = [];

function entwurfLaden() {
  try { var e = JSON.parse(localStorage.getItem(KEY_ENTWURF) || '[]'); if (Array.isArray(e)) entwurf = e.filter(function (x) { return x && x.uebung && Array.isArray(x.saetze) && x.saetze.length; }); } catch (e) {}
}
function entwurfSpeichern() { try { localStorage.setItem(KEY_ENTWURF, JSON.stringify(entwurf)); } catch (e) {} }

function kraftAusgefuellt() {
  var f = $('#form-kraft').elements;
  return !!(f.uebung.value.trim() || f.saetze.value.trim() || f.wdh.value.trim() || f.gewicht.value.trim());
}

function kraftFelderLeeren() {
  var f = $('#form-kraft').elements;
  f.uebung.value = ''; f.saetze.value = ''; f.wdh.value = ''; f.gewicht.value = '';
  satzZeilen = [];
  $('#satz-details').open = false;
  satzZeilenZeichnen();
  aktualisiereKraftVorschau();
  zeichneVorschlaege();
}

function zeichneEntwurf() {
  var box = $('#kraft-entwurf');
  box.hidden = !entwurf.length;
  $('#kraft-entwurf-liste').innerHTML = entwurf.map(function (x, i) {
    return '<li class="entwurf-zeile"><div class="entwurf-text"><strong>' + esc(x.uebung) + '</strong><span class="zahl">' + esc(fmtKraft(x.saetze)) + '</span></div>' +
      '<button type="button" class="knopf-klein" data-entwurf-aendern="' + i + '">Ändern</button>' +
      '<button type="button" class="knopf-klein" data-entwurf-weg="' + i + '" aria-label="' + esc(x.uebung) + ' entfernen">Entfernen</button></li>';
  }).join('');
  $('#kraft-entwurf-titel').textContent = 'Dieses Training (' + entwurf.length + (entwurf.length === 1 ? ' Übung)' : ' Übungen)');
  $('#kraft-speichern').textContent = entwurf.length ? 'Training speichern' : 'Speichern';
}

function uebungDazu() {
  var r = kraftLesen();
  if (!r) return;
  entwurf.push({ uebung: r.uebung, saetze: r.saetze });
  entwurfSpeichern();
  kraftFelderLeeren();
  zeichneEntwurf();
  toast(r.uebung + ' hinzugefügt');
  var feld = $('#form-kraft').elements.uebung;
  feld.scrollIntoView({ behavior: 'smooth', block: 'center' });
  feld.focus();
}

function kraftSpeichern(ev) {
  ev.preventDefault();
  var liste = entwurf.slice();
  var r = null;
  if (!liste.length || kraftAusgefuellt()) {
    r = kraftLesen();
    if (!r) return;
    liste.push({ uebung: r.uebung, saetze: r.saetze });
  }
  var datum = $('#form-kraft').elements.datum.value;
  if (!istDatum(datum)) { zeigeFehler('kraft', 'Bitte prüfen: Datum.', ['datum']); return; }
  var training = trainingAusFeld('kraft');
  var basis = Date.now();
  var ok = aendern(function (d) {
    liste.forEach(function (x, i) {
      var e = { id: neueId('k_'), datum: datum, uebung: x.uebung, saetze: x.saetze, erstellt: basis + i };
      if (training) e.training = training;
      d.kraft.push(e);
    });
  });
  if (entwurf.length) {
    entwurf = [];
    entwurfSpeichern();
    kraftFelderLeeren();
    zeichneEntwurf();
    toast(ok ? 'Training gespeichert: ' + liste.length + (liste.length === 1 ? ' Übung' : ' Übungen') : 'Nur vorläufig gespeichert');
  } else {
    toast(ok ? 'Gespeichert' : 'Nur vorläufig gespeichert');
  }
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
    var training = trainingAusFeld('lauf');
    var ok = aendern(function (d) {
      var e = { id: neueId('l_'), datum: datum, km: Math.round(km * 1000) / 1000, minuten: Math.round(min * 1000) / 1000, erstellt: Date.now() };
      if (training) e.training = training;
      d.laeufe.push(e);
    });
    f.km.value = '';
    f.minuten.value = '';
    aktualisierePace();
    toast(ok ? 'Gespeichert' : 'Nur vorläufig gespeichert');
  }

  /* ---------- Trainingsname und Vergleich mit dem letzten Mal ---------- */

  var TRAINING_VORSCHLAEGE = {
    kraft: ['Ganzkörper', 'Oberkörper', 'Unterkörper', 'Push', 'Pull', 'Legs'],
    lauf: ['Locker', 'Intervall', 'Tempo', 'Lang']
  };
  // true, sobald der Name für das gewählte Datum von Hand gesetzt wurde
  var trainingManuell = { kraft: false, lauf: false };
  var vergleichVorlagen = {};

  function formVon(art) { return art === 'kraft' ? $('#form-kraft') : $('#form-lauf'); }
  function eintraegeVon(art) { return art === 'kraft' ? daten.kraft : daten.laeufe; }
  function trSchluessel(t) { return (t || '').trim().toLocaleLowerCase('de-DE'); }

  // Bisher benutzte Namen (zuletzt benutzte zuerst), danach die Vorschläge
  function trainingsNamen(art) {
    var gesehen = {}, liste = [];
    eintraegeVon(art).slice().sort(function (a, b) {
      return a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : (b.erstellt || 0) - (a.erstellt || 0);
    }).forEach(function (e) {
      var s = trSchluessel(e.training);
      if (s && !gesehen[s]) { gesehen[s] = true; liste.push(e.training); }
    });
    TRAINING_VORSCHLAEGE[art].forEach(function (t) {
      var s = trSchluessel(t);
      if (!gesehen[s]) { gesehen[s] = true; liste.push(t); }
    });
    return liste;
  }

  // Name aus dem Feld, mit der bisher benutzten Schreibweise
  function trainingAusFeld(art) {
    var t = formVon(art).elements.training.value.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!t) return '';
    var vorhanden = trainingsNamen(art).filter(function (n) { return trSchluessel(n) === trSchluessel(t); })[0];
    return vorhanden || t;
  }

  function zeichneTraining(art) {
    var f = formVon(art).elements;
    // Am gewählten Tag schon trainiert? Dann diesen Namen übernehmen
    if (!f.training.value && !trainingManuell[art]) {
      var amTag = eintraegeVon(art).filter(function (e) { return e.datum === f.datum.value && e.training; });
      if (amTag.length) f.training.value = amTag[amTag.length - 1].training;
    }
    var aktuell = trSchluessel(f.training.value);
    $('#training-chips-' + art).innerHTML = trainingsNamen(art).slice(0, 10).map(function (t) {
      var aktiv = trSchluessel(t) === aktuell;
      return '<button type="button" class="chip' + (aktiv ? ' aktiv' : '') + '" data-training="' + esc(t) + '" aria-pressed="' + aktiv + '">' + esc(t) + '</button>';
    }).join('');
    if (art === 'kraft') zeichneVergleichKraft(); else zeichneVergleichLauf();
  }

  // Einträge eines Trainings, nach Datum gruppiert
  function sitzungen(art, schluessel) {
    var m = {};
    eintraegeVon(art).forEach(function (e) {
      if (trSchluessel(e.training) !== schluessel) return;
      (m[e.datum] = m[e.datum] || []).push(e);
    });
    return m;
  }

  // Übungen eines Tages in Eintragsreihenfolge, Sätze zusammengefasst
  function nachUebung(eintraege) {
    var reihen = [], idx = {};
    eintraege.slice().sort(function (a, b) { return (a.erstellt || 0) - (b.erstellt || 0); }).forEach(function (e) {
      var k = uebungsSchluessel(e.uebung);
      if (!(k in idx)) { idx[k] = reihen.length; reihen.push({ schluessel: k, name: e.uebung, saetze: [] }); }
      reihen[idx[k]].saetze = reihen[idx[k]].saetze.concat(e.saetze);
    });
    return reihen;
  }

  // Vergleich: zuerst schwerstes Gewicht, dann Wiederholungen, dann Volumen
  function vergleichSaetze(jetzt, vorher) {
    var max = function (s) { return Math.max.apply(null, s.map(function (x) { return x.gewicht; })); };
    var wdh = function (s) { return s.reduce(function (a, x) { return a + x.wdh; }, 0); };
    var dg = max(jetzt) - max(vorher);
    if (Math.abs(dg) > 1e-9) return deltaHtml(dg, max(vorher), function (b) { return fz(b, 2) + ' kg'; }, false);
    var dw = wdh(jetzt) - wdh(vorher);
    if (dw !== 0) return deltaHtml(dw, wdh(vorher), function (b) { return fz(b, 0) + ' Wdh.'; }, false);
    var dv = volumenSaetze(jetzt) - volumenSaetze(vorher);
    return deltaHtml(dv, volumenSaetze(vorher), function (b) { return fz(Math.round(b), 0) + ' kg'; }, false);
  }

  function vergleichTitel(name, tag, datum) {
    var abstand = tagNr(datum) - tagNr(tag);
    return 'Letztes Mal ' + name + ': ' + fmtDatumListe(tag) + ' (vor ' + abstand + (abstand === 1 ? ' Tag)' : ' Tagen)');
  }

  function zeichneVergleichKraft() {
    var f = $('#form-kraft').elements, box = $('#vergleich-kraft');
    var name = f.training.value.trim(), key = trSchluessel(name), datum = f.datum.value;
    if (!key || !istDatum(datum)) { box.hidden = true; return; }
    box.hidden = false;
    var s = sitzungen('kraft', key);
    var frueher = Object.keys(s).filter(function (d) { return d < datum; }).sort();
    if (!frueher.length) {
      $('#vergleich-kraft-titel').textContent = 'Letztes Mal ' + name;
      $('#vergleich-kraft-inhalt').innerHTML = '<p class="hinweis-klein">Noch kein früheres Training „' + esc(name) +
        '“. Ab dem nächsten Mal siehst du hier, wie es beim letzten Mal lief.</p>';
      return;
    }
    var tag = frueher[frueher.length - 1];
    var vorher = nachUebung(s[tag]);
    var heute = nachUebung(s[datum] || []);
    var heuteIdx = {}, vorherIdx = {};
    heute.forEach(function (r) { heuteIdx[r.schluessel] = r; });
    vergleichVorlagen = {};
    vorher.forEach(function (r) { vorherIdx[r.schluessel] = r; vergleichVorlagen[r.schluessel] = r; });

    $('#vergleich-kraft-titel').textContent = vergleichTitel(name, tag, datum);
    var html = '<p class="hinweis-klein">Antippen übernimmt die Werte ins Formular.</p>';
    html += vorher.map(function (r) {
      var h = heuteIdx[r.schluessel];
      return '<div class="vg-zeile">' +
        '<button type="button" class="vg-uebung" data-vorlage="' + esc(r.schluessel) + '">' +
        '<span class="vg-name">' + esc(r.name) + '</span>' +
        '<span class="vg-detail">' + esc(fmtKraft(r.saetze)) + '</span></button>' +
        (h ? '<span class="vg-heute">heute ' + vergleichSaetze(h.saetze, r.saetze) + '</span>'
          : '<span class="vg-offen">noch offen</span>') +
        '</div>';
    }).join('');
    var neu = heute.filter(function (r) { return !vorherIdx[r.schluessel]; });
    if (neu.length) html += '<p class="hinweis-klein">Heute neu dabei: ' + esc(neu.map(function (r) { return r.name; }).join(', ')) + '</p>';
    var vv = vorher.reduce(function (a, r) { return a + volumenSaetze(r.saetze); }, 0);
    var hv = heute.reduce(function (a, r) { return a + volumenSaetze(r.saetze); }, 0);
    html += '<p class="vg-summe">Volumen letztes Mal: <strong class="zahl">' + fz(Math.round(vv), 0) + ' kg</strong>' +
      (heute.length ? ' · heute bisher: <strong class="zahl">' + fz(Math.round(hv), 0) + ' kg</strong>' : '') + '</p>';
    $('#vergleich-kraft-inhalt').innerHTML = html;
  }

  function zeichneVergleichLauf() {
    var f = $('#form-lauf').elements, box = $('#vergleich-lauf');
    var name = f.training.value.trim(), key = trSchluessel(name), datum = f.datum.value;
    if (!key || !istDatum(datum)) { box.hidden = true; return; }
    box.hidden = false;
    var s = sitzungen('lauf', key);
    var frueher = Object.keys(s).filter(function (d) { return d < datum; }).sort();
    if (!frueher.length) {
      $('#vergleich-lauf-titel').textContent = 'Letztes Mal ' + name;
      $('#vergleich-lauf-inhalt').innerHTML = '<p class="hinweis-klein">Noch kein früherer Lauf „' + esc(name) +
        '“. Ab dem nächsten Mal siehst du hier den Vergleich.</p>';
      return;
    }
    var tag = frueher[frueher.length - 1];
    var v = summe(s[tag].map(function (l) { return { km: l.km, min: l.minuten, anzahl: 1 }; }));
    var sek = function (m) { return Math.round(m * 60) + ' s'; };
    var kmFmt = function (b) { return fz(b, 2) + ' km'; };
    $('#vergleich-lauf-titel').textContent = vergleichTitel(name, tag, datum);
    var html = '<div class="vg-zeile"><div><span class="vg-name">' + fz(v.km, 2) + ' km in ' + fmtDauer(v.min) + '</span>' +
      '<span class="vg-detail">Pace ' + fmtPace(v.min / v.km) + ' min/km</span></div></div>';
    // Vergleich mit heute: gespeichert oder gerade eingegeben
    var jetzt = null, wie = '';
    if (s[datum]) {
      jetzt = summe(s[datum].map(function (l) { return { km: l.km, min: l.minuten, anzahl: 1 }; }));
      wie = 'Heute';
    } else {
      var km = parseZahl(f.km.value), min = parseDauer(f.minuten.value);
      if (km > 0 && min > 0) { jetzt = { km: km, min: min }; wie = 'Eingegeben'; }
    }
    if (jetzt) {
      html += '<div class="vg-zeile"><div><span class="vg-name">' + wie + ': ' + fz(jetzt.km, 2) + ' km, Pace ' + fmtPace(jetzt.min / jetzt.km) + '</span></div>' +
        '<span class="vg-heute">' + deltaHtml(jetzt.min / jetzt.km - v.min / v.km, 0, sek, true) + ' ' +
        deltaHtml(jetzt.km - v.km, v.km, kmFmt, false) + '</span></div>';
    }
    $('#vergleich-lauf-inhalt').innerHTML = html;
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
    if (e.training) titel += ' <span class="training-tag">' + esc(e.training) + '</span>';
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
      var plan = geplantAm(s);
      var planOffen = plan && plan.art !== 'ruhe' && !planErledigt(plan);
      var beschr = TAGE[i] + ' ' + fmtDatum(s) + (hatK || hatL ? ', trainiert' : ', kein Training') +
        (plan ? ', geplant: ' + plan.titel : '');
      var gewaehlt = s === ansicht.tagAuswahl;
      // Hohle Markierung: geplant, noch nicht erledigt
      var planMarken = !planOffen ? '' :
        (plan.art === 'kraft' || plan.art === 'kombi' ? '<i class="mk mk-plan mk-kraft"></i>' : '') +
        (plan.art === 'lauf' || plan.art === 'kombi' ? '<i class="mk mk-plan mk-lauf"></i>' : '');
      html += '<button type="button" class="tag' + (hatK || hatL ? ' trainiert' : '') + (s === h ? ' heute' : '') + (gewaehlt ? ' gewaehlt' : '') +
        '" data-tag="' + s + '" aria-pressed="' + gewaehlt + '" aria-label="' + beschr + '">' +
        '<span class="tag-name">' + TAGE[i] + '</span>' +
        '<span class="tag-nr">' + d.getDate() + '</span>' +
        '<span class="tag-marken">' + (hatK ? '<i class="mk mk-kraft"></i>' : '') + (hatL ? '<i class="mk mk-lauf"></i>' : '') + planMarken + '</span>' +
        '</button>';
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

    // Ein Tag gewählt: nur dessen Einheiten, Plan und Nachtragen
    var sel = ansicht.tagAuswahl;
    if (sel && sel >= vonText && sel <= bisText) {
      zeichneTagesansicht(sel, alle.filter(function (x) { return x.e.datum === sel; }));
      return;
    }
    $('#woche-liste-titel').textContent = 'Training dieser Woche';
    $('#woche-alle').hidden = true;
    $('#tag-aktionen').hidden = true;

    // Tag für Tag: Geplantes und Eingetragenes
    var out = '';
    for (var j = 0; j < 7; j++) {
      var tag = datumText(plusTage(start, j));
      var eintraege = alle.filter(function (x) { return x.e.datum === tag; });
      var geplant = geplantAm(tag);
      if (!eintraege.length && !geplant) continue;
      var namen = [];
      eintraege.forEach(function (y) { if (y.e.training && namen.indexOf(y.e.training) < 0) namen.push(y.e.training); });
      out += '<li class="tag-gruppe">' + TAGE[j] + ', ' + fmtDatum(tag) +
        (namen.length ? ' · ' + esc(namen.join(', ')) : '') + (tag === h ? ' · heute' : '') + '</li>';
      if (geplant) out += planEintragHtml(geplant, tag < h);
      out += eintraege.map(function (x) { return eintragHtml(x, false); }).join('');
    }
    $('#woche-liste').innerHTML = out || '<li class="leer-liste">In dieser Woche weder Training noch Plan.</li>';
  }

  function planEintragHtml(t, vergangen) {
    var erledigt = planErledigt(t);
    var marke = t.art === 'ruhe' ? '' : erledigt ? '<span class="plan-ok">erledigt</span>' : vergangen ? '<span class="plan-offen">ausgelassen</span>' : '';
    return '<li class="plan-eintrag art-' + esc(t.art) + (erledigt ? ' erledigt' : '') + '">' +
      '<div class="plan-eintrag-kopf"><span>Geplant: <strong>' + esc(t.titel) + '</strong>' + (t.km ? ' · ' + fz(t.km, 1) + ' km' : '') +
      (t.eigen ? ' <span class="plan-eigen">von dir</span>' : '') + '</span>' +
      '<span class="plan-eintrag-rechts">' + marke + (erledigt ? '' : startKnopf(t)) + '<button type="button" class="knopf-klein plan-aendern" data-plan-aendern="' + esc(t.datum) + '">Ändern</button></span></div>' +
      (t.details ? '<span class="plan-eintrag-text">' + esc(t.details) + '</span>' : '') +
      (planUebungenText(t) ? '<span class="plan-eintrag-text">' + esc(planUebungenText(t)) + '</span>' : '') +
      '</li>';
  }

  function geplantAm(datum) {
    var p = coach.plan;
    if (!p || !Array.isArray(p.tage)) return null;
    return p.tage.filter(function (t) { return t.datum === datum; })[0] || null;
  }

  function zeichneTagesansicht(datum, eintraege) {
    var d = textDatum(datum), h = heute();
    $('#woche-liste-titel').textContent = TAGE[(d.getDay() + 6) % 7] + ', ' + fmtDatum(datum) +
      (datum === h ? ' · heute' : '');
    $('#woche-alle').hidden = false;
    $('#tag-aktionen').hidden = false;

    var plan = geplantAm(datum);
    var planEl = $('#tag-plan');
    if (plan) {
      planEl.innerHTML = '<span class="tag-plan-kopf"><strong>Geplant: ' + esc(plan.titel) + (plan.km ? ' · ' + fz(plan.km, 1) + ' km' : '') + '</strong>' +
        '<span class="plan-knoepfe">' + startKnopf(plan) + '<button type="button" class="knopf-klein plan-aendern" data-plan-aendern="' + esc(datum) + '">Ändern</button></span></span>' +
        (plan.details ? '<span>' + esc(plan.details) + '</span>' : '') +
        (planUebungenText(plan) ? '<span>' + esc(planUebungenText(plan)) + '</span>' : '') +
        (plan.eigen ? '<span class="plan-eigen">von dir festgelegt</span>' : '');
    }
    planEl.hidden = !plan;
    $('#tag-plan-neu').hidden = !!plan || datum < h;
    $('#tag-eintragen').textContent = datum > h ? 'Für diesen Tag eintragen' : eintraege.length ? 'Weitere Einheit eintragen' : 'Training nachtragen';

    if (!eintraege.length) {
      $('#woche-liste').innerHTML = '<li class="leer-liste">' +
        (datum > h ? 'Noch kein Training eingetragen.' : 'An diesem Tag kein Training eingetragen.') + '</li>';
      return;
    }
    var namen = [];
    eintraege.forEach(function (x) { if (x.e.training && namen.indexOf(x.e.training) < 0) namen.push(x.e.training); });
    var kraftTag = eintraege.filter(function (x) { return x.art === 'kraft'; });
    var vol = kraftTag.reduce(function (a, x) { return a + volumen(x.e); }, 0);
    var zusammen = (namen.length ? esc(namen.join(', ')) + ' · ' : '') +
      (kraftTag.length ? kraftTag.length + (kraftTag.length === 1 ? ' Übung' : ' Übungen') + ', Volumen ' + fz(Math.round(vol), 0) + ' kg' : '') +
      (eintraege.length > kraftTag.length ? (kraftTag.length ? ' · ' : '') + (eintraege.length - kraftTag.length) + ' Lauf' : '');
    $('#woche-liste').innerHTML = '<li class="tag-gruppe">' + zusammen + '</li>' +
      eintraege.map(function (x) { return eintragHtml(x, false); }).join('');
  }

  // Gewählten Tag ins Eintragen-Formular übernehmen
  function tagEintragen() {
    var datum = ansicht.tagAuswahl;
    if (!istDatum(datum)) return;
    var plan = geplantAm(datum);
    ['kraft', 'lauf'].forEach(function (art) {
      var f = formVon(art).elements;
      f.datum.value = datum;
      f.training.value = '';
      trainingManuell[art] = false;
    });
    var art = plan && plan.art === 'lauf' ? 'lauf' : 'kraft';
    if (plan && (plan.art === 'kraft' || plan.art === 'lauf')) {
      formVon(art).elements.training.value = plan.titel;
      trainingManuell[art] = true;
    }
    setzeArt(art);
    zeigeTab('eintragen');
    toast('Datum: ' + fmtDatum(datum));
  }

  function wocheBlaettern(n) {
    ansicht.wocheStart = plusTage(ansicht.wocheStart, 7 * n);
    ansicht.tagAuswahl = null;
    zeichneWoche();
  }

  /* ==========================================================
     Einstellungen
     ========================================================== */

  function setzeDesign(id, speichern) {
    var d = DESIGNS.filter(function (x) { return x.id === id; })[0] || DESIGNS[0];
    einst.design = d.id;
    document.documentElement.setAttribute('data-design', d.id);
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
        '<span class="vorschau" data-design="' + d.id + '">' +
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
    $('#bestand').textContent = (cloud.aktiv ? 'In deinem Claude-Account: ' : 'Auf diesem Gerät: ') + nk + (nk === 1 ? ' Krafteintrag' : ' Krafteinträge') + ', ' + nl + (nl === 1 ? ' Lauf' : ' Läufe') + '.';
    $('#loeschen-info').textContent = cloud.aktiv
      ? 'Löscht alle deine Einträge auf all deinen Geräten. Ziel, Plan und Design bleiben erhalten.'
      : 'Löscht alle Einträge auf diesem Gerät. Das Design bleibt erhalten.';
    $('#hinweis-geraet').hidden = cloud.aktiv;
    $('#hinweis-sichern').hidden = cloud.aktiv;
    $('#hinweis-claude').hidden = !cloud.aktiv;
    var p = $('#letzte-sicherung');
    if (cloud.aktiv) {
      p.textContent = '';
      p.classList.remove('fehler');
    } else if (einst.letzteSicherung) {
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
      laeufe: daten.laeufe,
      ziel: coach.ziel || null,
      plan: coach.plan || null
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
    $('#export-teilen').hidden = IM_CLAUDE || !navigator.share;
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
    var r, roh2;
    try {
      roh2 = JSON.parse(roh);
      r = normalisieren(roh2);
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
      // Ziel und Plan des Coaches mitnehmen
      if (roh2 && roh2.ziel && typeof roh2.ziel === 'object' && roh2.ziel.ziel && (ersetzen || !coach.ziel)) { coachSpeichern('ziel', roh2.ziel); t += ' Ziel übernommen.'; }
      if (roh2 && roh2.plan && Array.isArray(roh2.plan.tage)) { var np = planUebernehmen({ fokus: roh2.plan.fokus, hinweis: roh2.plan.hinweis, tage: roh2.plan.tage.filter(function (x) { return x && x.datum >= heute(); }) }, true); if (np) t += ' Plan: ' + np + ' Tage.'; }
      if (r.verworfen) t += ' ' + r.verworfen + ' ungültige Einträge übersprungen.';
      if (!ok) t += ' Achtung: dauerhaftes Speichern fehlgeschlagen.';
      importErgebnis(t, !ok);
      if (ok) $('#import-text').value = '';
    });
  }

  function allesLoeschen() {
    frage(cloud.aktiv ? 'Alle deine Einträge löschen? Sie verschwinden auf all deinen Geräten.' : 'Alle Einträge auf diesem Gerät löschen?', 'Weiter').then(function (ja) {
      if (!ja) return;
      return frage('Wirklich alles löschen? Das lässt sich nicht rückgängig machen.', 'Endgültig löschen').then(function (ja2) {
        if (!ja2) return;
        aendern(function (d) { d.kraft = []; d.laeufe = []; });
        toast('Alle Einträge gelöscht');
      });
    });
  }

  /* ==========================================================
     Coach: Ziel, Wochenplan und Fragen, beantwortet von Claude
     mit den Einträgen der letzten 8 Wochen. Ziel und Plan liegen
     in der Datenbank (coach/ziel, coach/plan), sonst im Browser.
     ========================================================== */

  var coach = { sample: null, geprueft: false, aus: false, ziel: null, plan: null, verlauf: [], ctl: null, laeuft: false, abonniert: false };
  var COACH_FRAGEN = ['Wie läuft mein Training?', 'Was soll ich heute machen?', 'Bin ich auf Kurs für mein Ziel?', 'Tipps für mein nächstes Krafttraining'];
  var COACH_REGELN = 'Du bist ein erfahrener Trainer für Hybridtraining (Laufen und Krafttraining) und betreust einen Freizeitsportler. ' +
    'Antworte auf Deutsch, klar, freundlich und konkret, ohne Emojis. Stütze dich auf seine Trainingsdaten und nenne Zahlen daraus, wo es hilft. ' +
    'Steigere den Laufumfang vorsichtig (höchstens etwa 10 % pro Woche), lege harte Einheiten nicht auf aufeinanderfolgende Tage, ' +
    'plane schweres Beintraining nicht direkt vor Intervallen oder langen Läufen und plane mindestens einen Ruhetag pro Woche. ' +
    'Gibt es wenige Daten, beginne zurückhaltend. Bei Schmerzen, Krankheit oder Verletzung rate zu Pause und ärztlicher Abklärung, statt Training zu verordnen.';

  function coachLaden() {
    try {
      var c = JSON.parse(localStorage.getItem('training.coach') || '{}');
      if (c.ziel && typeof c.ziel === 'object') coach.ziel = c.ziel;
      if (c.plan && typeof c.plan === 'object') coach.plan = c.plan;
    } catch (e) {}
  }

  function coachAbonnieren(db) {
    if (coach.abonniert) return;
    coach.abonniert = true;
    ['ziel', 'plan'].forEach(function (feld) {
      coachDoc(feld).onSnapshot(function (d) {
        coach[feld] = d.exists ? d.data() : null;
        if (feld === 'ziel') coach.zielGeladen = true;
        if (ansicht.tab === 'coach') zeichneCoach();
        if (ansicht.tab === 'woche') zeichneWoche();
      }, function () {});
    });
  }

  function coachSpeichern(feld, wert) {
    coach[feld] = wert;
    if (cloud.aktiv) {
      cloudAuftrag(function () { return coachDoc(feld).set(wert); });
    } else {
      try { localStorage.setItem('training.coach', JSON.stringify({ ziel: coach.ziel, plan: coach.plan })); } catch (e) {}
    }
    zeichneCoach();
  }

  function zielBeschreibung(z) {
    if (!z || !z.ziel) return '';
    var teile = [z.ziel];
    if (z.datum && istDatum(z.datum)) {
      var wochen = Math.round((tagNr(z.datum) - tagNr(heute())) / 7);
      teile.push('Wettkampf am ' + fmtDatum(z.datum) + (wochen > 0 ? ' (in ' + wochen + (wochen === 1 ? ' Woche)' : ' Wochen)') : ''));
    }
    if (z.zeit) teile.push('Zielzeit ' + z.zeit);
    teile.push(z.lauftage + ' Lauftage und ' + z.krafttage + ' Krafttage pro Woche');
    return teile.join(' · ');
  }

  // Trainingsdaten der letzten 8 Wochen als kompakter Text für Claude
  function coachKontext() {
    var h = heute(), hd = textDatum(h);
    var von = datumText(plusTage(hd, -56));
    var z = coach.ziel || {};
    var z1 = [];
    z1.push('Heute ist ' + TAGE[(hd.getDay() + 6) % 7] + ', ' + h + '.');
    z1.push('Ziel: ' + (z.ziel || 'noch nicht festgelegt'));
    if (z.datum && istDatum(z.datum)) z1.push('Wettkampf: ' + z.datum + ' (in ' + (tagNr(z.datum) - tagNr(h)) + ' Tagen)');
    if (z.zeit) z1.push('Zielzeit: ' + z.zeit);
    if (z.lauftage != null) z1.push('Zeit pro Woche: ' + z.lauftage + ' Lauftage, ' + z.krafttage + ' Krafttage');
    if (z.hinweise) z1.push('Hinweise des Sportlers: ' + String(z.hinweise).slice(0, 500));

    // Gesamtüberblick seit dem ersten Eintrag
    var alleDaten = daten.kraft.map(function (x) { return x.datum; }).concat(daten.laeufe.map(function (x) { return x.datum; })).sort();
    if (alleDaten.length) {
      z1.push('', 'Gesamt seit dem ersten Eintrag am ' + alleDaten[0] + ': ' + daten.kraft.length + ' Kraft-Einträge, ' +
        daten.laeufe.length + ' Läufe mit zusammen ' + fz(daten.laeufe.reduce(function (a, x) { return a + x.km; }, 0), 1) + ' km.');
    }
    if (daten.laeufe.length) {
      var laengster = daten.laeufe.reduce(function (a, x) { return x.km > a.km ? x : a; });
      var ab5 = daten.laeufe.filter(function (x) { return x.km >= 5; });
      var schnellster = ab5.length ? ab5.reduce(function (a, x) { return x.minuten / x.km < a.minuten / a.km ? x : a; }) : null;
      z1.push('Längster Lauf: ' + fz(laengster.km, 2) + ' km am ' + laengster.datum +
        (schnellster ? '. Schnellste Pace ab 5 km: ' + fmtPace(schnellster.minuten / schnellster.km) + ' min/km am ' + schnellster.datum + ' (' + fz(schnellster.km, 2) + ' km)' : '') + '.');
    }

    // Alle Übungen über den ganzen Zeitraum
    var uebListe = uebungen();
    if (uebListe.length) {
      z1.push('', 'Alle Übungen seit Beginn:');
      uebListe.forEach(function (u) {
        var e = einheitenFuer(u.schluessel);
        if (!e.length) return;
        var ohne = e.every(function (x) { return x.max === 0; });
        var wert = function (x) { return ohne ? x.wdh + ' Wdh.' : fz(x.max, 2) + ' kg'; };
        var best = e.reduce(function (a, x) { return (ohne ? x.wdh > a.wdh : x.max > a.max) ? x : a; });
        z1.push('- ' + u.name + ': ' + e.length + (e.length === 1 ? ' Einheit' : ' Einheiten') + ', erstes Mal ' + e[0].datum + ' mit ' + wert(e[0]) +
          ', Bestwert ' + wert(best) + ' am ' + best.datum + ', zuletzt ' + wert(e[e.length - 1]) + ' am ' + e[e.length - 1].datum);
      });
    }

    // Ältere Monate zusammengefasst
    var monate = {};
    daten.laeufe.forEach(function (x) {
      if (x.datum >= von) return;
      var m = monate[x.datum.slice(0, 7)] = monate[x.datum.slice(0, 7)] || { km: 0, min: 0, laeufe: 0, kraft: {} };
      m.km += x.km; m.min += x.minuten; m.laeufe++;
    });
    daten.kraft.forEach(function (x) {
      if (x.datum >= von) return;
      var m = monate[x.datum.slice(0, 7)] = monate[x.datum.slice(0, 7)] || { km: 0, min: 0, laeufe: 0, kraft: {} };
      m.kraft[x.datum] = true;
    });
    var monatsListe = Object.keys(monate).sort();
    if (monatsListe.length) {
      z1.push('', 'Frühere Monate (vor den letzten 8 Wochen):');
      monatsListe.forEach(function (k) {
        var m = monate[k];
        z1.push('- ' + k + ': ' + fz(m.km, 1) + ' km in ' + m.laeufe + ' Läufen' + (m.km > 0 ? ' (Ø Pace ' + fmtPace(m.min / m.km) + ')' : '') +
          ', ' + Object.keys(m.kraft).length + ' Krafteinheiten');
      });
    }

    z1.push('', 'Wochenübersicht der letzten 8 Wochen (Montag bis Sonntag):');
    var ws = wochenStart(hd);
    for (var w = 7; w >= 0; w--) {
      var s = datumText(plusTage(ws, -7 * w)), e = datumText(plusTage(ws, -7 * w + 6));
      var l = daten.laeufe.filter(function (x) { return x.datum >= s && x.datum <= e; });
      var k = daten.kraft.filter(function (x) { return x.datum >= s && x.datum <= e; });
      var tage = {};
      k.forEach(function (x) { tage[x.datum] = true; });
      z1.push('- Woche ab ' + s + ': ' + fz(l.reduce(function (a, x) { return a + x.km; }, 0), 1) + ' km in ' + l.length + ' Läufen, ' +
        Object.keys(tage).length + ' Krafteinheiten' + (w === 0 ? ' (laufende Woche)' : ''));
    }

    var laeufe = daten.laeufe.filter(function (x) { return x.datum >= von; });
    z1.push('', 'Läufe der letzten 8 Wochen:');
    if (!laeufe.length) z1.push('- keine');
    laeufe.forEach(function (x) {
      z1.push('- ' + x.datum + (x.training ? ' ' + x.training : '') + ': ' + fz(x.km, 2) + ' km in ' + fmtDauer(x.minuten) + ', Pace ' + fmtPace(x.minuten / x.km) + ' min/km');
    });

    var kraft = daten.kraft.filter(function (x) { return x.datum >= von; });
    z1.push('', 'Krafttraining der letzten 8 Wochen:');
    if (!kraft.length) z1.push('- keins');
    var nachTag = {};
    kraft.forEach(function (x) { (nachTag[x.datum] = nachTag[x.datum] || []).push(x); });
    Object.keys(nachTag).sort().forEach(function (d) {
      var namen = [];
      nachTag[d].forEach(function (x) { if (x.training && namen.indexOf(x.training) < 0) namen.push(x.training); });
      z1.push('- ' + d + (namen.length ? ' ' + namen.join('/') : '') + ': ' +
        nachUebung(nachTag[d]).map(function (r) { return r.name + ' ' + fmtKraft(r.saetze); }).join('; '));
    });
    // Plan: letzte Woche und kommende Tage
    var abHier = datumText(plusTage(hd, -7));
    var geplant = coach.plan && Array.isArray(coach.plan.tage)
      ? coach.plan.tage.filter(function (t) { return t.datum >= abHier; }) : [];
    if (geplant.length) {
      z1.push('', 'Gespeicherter Plan (letzte Woche und kommende Tage):');
      geplant.forEach(function (t) {
        z1.push('- ' + t.datum + ' ' + t.titel + ' [' + t.art + ']' + (t.eigen ? ' (vom Sportler festgelegt)' : '') +
          (planErledigt(t) ? ' (erledigt)' : '') + (t.details ? ': ' + t.details : ''));
      });
    }
    return z1.join('\n');
  }

  function coachFehlertext(e) {
    var c = e && e.code;
    if (c === 'cancelled') return '';
    if (c === 'api_key') return 'Der Schlüssel für den Coach wird nicht angenommen. Tippe unten auf "Schlüssel entfernen" und trage ihn neu ein.';
    if (c === 'guthaben') return 'Dein Guthaben bei Anthropic ist aufgebraucht. Lade es unter console.anthropic.com auf (Billing).';
    if (c === 'netz') return 'Keine Internetverbindung. Bitte noch einmal versuchen, wenn du online bist.';
    if (c === 'not_granted') { coach.aus = true; return 'Du hast der App den Zugriff auf Claude nicht erlaubt. Öffne die App neu, um es noch einmal zu erlauben.'; }
    if (c === 'sampling_disabled' || c === 'not_declared' || c === 'capability_disabled' || c === 'capability_removed') {
      coach.aus = true;
      return 'Der Coach ist hier nicht verfügbar.';
    }
    if (c === 'rate_limited') return 'Gerade zu viele Anfragen, oder dein Nutzungslimit ist erreicht. Bitte später noch einmal versuchen.';
    if (c === 'session_expired') return 'Bitte melde dich bei Claude neu an.';
    if (c === 'invalid_json') return 'Der Plan kam unvollständig an. Bitte noch einmal versuchen.';
    if (c === 'refused') return 'Darauf antwortet der Coach nicht. Bitte anders formulieren.';
    if (c === 'prompt_too_large') return 'Zu viele Daten auf einmal. Bitte eine kürzere Frage stellen.';
    // Code mit anzeigen, damit sich die Ursache später finden lässt
    return 'Der Coach ist gerade nicht erreichbar. Bitte noch einmal versuchen. (Fehlercode: ' + (c || 'unbekannt') + ')';
  }

  // Codes, bei denen ein zweiter Versuch nichts ändert
  var COACH_ENDGUELTIG = ['cancelled', 'not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled',
    'capability_removed', 'rate_limited', 'session_expired', 'refused'];

  function coachBeschaeftigt(an) {
    coach.laeuft = an;
    $('#plan-erstellen').disabled = an;
    $('#frage-senden').disabled = an;
    $$('#coach-fragen .chip').forEach(function (b) { b.disabled = an; });
    $('#coach-stopp').hidden = !an && !coach.spricht;
  }

  /* ---------- Wochenplan ---------- */

  /* ---------- Coach über die Claude-App (ohne Schlüssel, ohne Credits) ----------
     Die App kopiert Regeln, Trainingsdaten und Frage in die Zwischenablage
     und öffnet Claude. Die Antwort läuft über das Claude-Abo. Einen Plan
     gibt Claude als JSON-Block aus; den holt "Plan aus Claude übernehmen"
     aus der Zwischenablage zurück. */

  var CLAUDE_NEU = 'https://claude.ai/new';

  function coachUebergabe() { return !IM_CLAUDE && !coach.sample; }

  function uebergabeText(frageText, planWunsch) {
    var von = heute(), bis = datumText(plusTage(textDatum(von), 6));
    var planFormat = '{"fokus":"ein Satz","hinweis":"ein Satz","tage":[{"datum":"JJJJ-MM-TT","art":"lauf|kraft|kombi|ruhe","titel":"kurz, z. B. Locker oder Push","details":"1 bis 2 Sätze mit Distanz, Pace oder Übungen","km":6,"uebungen":[{"name":"Bankdrücken","saetze":3,"wdh":8,"gewicht":62.5}]}]}';
    return 'Du bist mein Coach. ' + COACH_REGELN + '\n\n' +
      'Heute ist ' + von + '.' +
      (planWunsch
        ? ' Erstelle einen Hybrid-Trainingsplan für die 7 Tage von ' + von + ' bis ' + bis + ', passend zu meinen verfügbaren Lauf- und Krafttagen. Tage mit "vom Sportler festgelegt" übernimmst du unverändert.'
        : '') +
      ' Wenn du mir einen Plan oder eine Planänderung vorschlägst, schreib zuerst kurz, was du vorschlägst, und gib am Ende einen Codeblock mit dem Plan als JSON in genau diesem Format aus (nur die betroffenen Tage, "uebungen" nur bei kraft und kombi, "gewicht" null wenn unbekannt, 0 ohne Zusatzgewicht, "km" Zahl oder null):\n' + planFormat + '\n' +
      'Ich übernehme den Plan dann mit einem Tipp in meine Trainings-App.\n\n' +
      'Meine Trainingsdaten:\n' + coachKontext() + '\n\n' +
      'Meine Frage: ' + frageText;
  }

// Kopieren im Tippen: erst die Zwischenablage-Schnittstelle, sonst Markieren und Kopieren
function kopierenErsatz(text) {
  var ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.left = '0';
  ta.style.width = '1px';
  ta.style.height = '1px';
  ta.style.opacity = '0';
  ta.style.fontSize = '16px'; // verhindert Zoom auf dem iPhone
  document.body.appendChild(ta);
  var ok = false;
  try {
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    ok = document.execCommand('copy');
  } catch (e) {}
  document.body.removeChild(ta);
  return ok;
}

function kopieren(text) {
  if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
    // writeText direkt im Tippen starten (iPhone verlangt das)
    var p = navigator.clipboard.writeText(text);
    return p.then(function () { return true; }, function () { return kopierenErsatz(text); });
  }
  return Promise.resolve(kopierenErsatz(text));
}

var letzteUebergabe = '';

// Muss direkt im Tippen laufen
function inClaudeFragen(frageText, planWunsch) {
  frageText = String(frageText || '').trim() || (planWunsch ? 'Bitte erstelle mir den Plan.' : 'Wie läuft mein Training?');
  var text = uebergabeText(frageText, planWunsch);
  letzteUebergabe = text;
  var box = $('#uebergabe-status');
  box.hidden = false;
  $('#uebergabe-manuell').hidden = true;
  $('#uebergabe-text').textContent = 'Wird kopiert …';
  kopieren(text).then(function (ok) {
    if (ok) {
      $('#uebergabe-text').textContent = planWunsch
        ? 'Kopiert. Jetzt in die Claude-App wechseln, neuen Chat öffnen, ins Feld tippen, "Einfügen" und senden. Wenn der Plan da ist: Antwort kopieren und hier unter Wochenplan einfügen.'
        : 'Kopiert. Jetzt in die Claude-App wechseln, neuen Chat öffnen, ins Feld tippen, "Einfügen" und senden. Danach kannst du dort normal weiterschreiben oder sprechen.';
      toast('Kopiert. Jetzt in Claude einfügen');
    } else {
      // Kopieren ging nicht: Text zeigen, damit man ihn selbst kopieren kann
      $('#uebergabe-text').textContent = 'Automatisches Kopieren ging nicht. Tippe auf "Alles markieren" und dann auf "Kopieren".';
      var feld = $('#uebergabe-feld');
      feld.value = text;
      $('#uebergabe-manuell').hidden = false;
    }
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

  function planAusText(roh) {
    var t = String(roh || '');
    // Codeblock bevorzugen, falls vorhanden
    var block = t.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (block && block[1].indexOf('{') >= 0) t = block[1];
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return 0;
    var roh2 = t.slice(a, b + 1), p;
    try { p = JSON.parse(roh2); } catch (e) {
      // Manche Tastaturen machen aus " typografische Anführungszeichen
      try { p = JSON.parse(roh2.replace(/[“”„]/g, '"')); } catch (e2) { return 0; }
    }
    if (!p || typeof p !== 'object') return 0;
    if (Array.isArray(p)) p = { tage: p };
    return planUebernehmen(p, true);
  }

function planEinfuegenErgebnis(n, still) {
  var s = $('#plan-einfuegen-status');
  if (!n && still) { s.hidden = true; return; }
  s.hidden = false;
  s.classList.toggle('fehler', !n);
  s.textContent = n
    ? 'Plan übernommen: ' + n + (n === 1 ? ' Tag' : ' Tage') + '. Er steht jetzt in deiner Wochenübersicht.'
    : 'Darin ist kein Plan zu finden. Kopiere in Claude die ganze Antwort mit dem Codeblock und füge sie noch einmal ein.';
  if (n) { $('#plan-einfuegen-feld').value = ''; toast('Plan übernommen'); }
}

function uebergabeVerbinden() {
  var feld = $('#plan-einfuegen-feld');
  // Beim Einfügen sofort prüfen
  feld.addEventListener('input', function () {
    var n = planAusText(feld.value);
    if (n) planEinfuegenErgebnis(n);
    else planEinfuegenErgebnis(0, true);
  });
  $('#plan-einfuegen-los').addEventListener('click', function () {
    planEinfuegenErgebnis(planAusText(feld.value));
  });
  $('#uebergabe-markieren').addEventListener('click', function () {
    var ta = $('#uebergabe-feld');
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    if (ok) { toast('Kopiert. Jetzt in Claude einfügen'); $('#uebergabe-text').textContent = 'Kopiert. Jetzt in die Claude-App wechseln, ins Feld tippen, "Einfügen" und senden.'; }
  });
  $('#uebergabe-nochmal').addEventListener('click', function () {
    if (!letzteUebergabe) return;
    kopieren(letzteUebergabe).then(function (ok) { toast(ok ? 'Noch einmal kopiert' : 'Kopieren ging nicht'); });
  });
}

function zeichneUebergabe() {
  var an = coachUebergabe();
  $('#uebergabe-hinweis').hidden = !an;
  $('#plan-einfuegen-bereich').hidden = !an;
  if (!an) $('#uebergabe-status').hidden = true;
  $('#frage-senden').textContent = an ? 'In Claude fragen' : 'Fragen';
  $('#plan-erstellen').textContent = an ? 'Plan in Claude erstellen lassen' : (coach.plan ? 'Neuen Plan für die nächsten 7 Tage erstellen' : 'Plan für die nächsten 7 Tage erstellen');
}

  function planErstellen() {
    if (coachUebergabe()) { inClaudeFragen('', true); return; }
    if (!coach.sample || coach.laeuft) return;
    var von = heute(), bis = datumText(plusTage(textDatum(von), 6));
    var prompt = COACH_REGELN + '\n\nErstelle einen Hybrid-Trainingsplan für die 7 Tage von ' + von + ' bis ' + bis +
      '. Halte dich an die verfügbaren Lauf- und Krafttage. Wurde heute schon trainiert, plane heute nichts Zusätzliches. ' +
      'Tage mit "vom Sportler festgelegt" übernimmst du unverändert und planst die übrigen Tage passend drumherum.\n\n' +
      'Trainingsdaten:\n' + coachKontext() + '\n\n' +
      'Antworte nur mit JSON in genau dieser Form:\n' +
      '{"fokus": "ein Satz zum Schwerpunkt dieser Woche", "tage": [{"datum": "JJJJ-MM-TT", "art": "lauf", "titel": "Locker", "details": "6 km locker in 6:00 bis 6:20 min/km", "km": 6}, ' +
      '{"datum": "JJJJ-MM-TT", "art": "kraft", "titel": "Push", "details": "Schwerpunkt Brust und Schultern", "km": null, "uebungen": [{"name": "Bankdrücken", "saetze": 3, "wdh": 8, "gewicht": 62.5}]}], "hinweis": "ein Satz mit dem wichtigsten Tipp"}\n' +
      'Für Kraft- und Kombitage gib in "uebungen" 3 bis 6 Übungen mit Sätzen, Wiederholungen und Gewicht in kg an. Nutze bekannte Übungen in seiner Schreibweise und Gewichte passend zu seinen letzten Werten; "gewicht" ist null, wenn du es nicht weißt, und 0 ohne Zusatzgewicht.\n' +
      'Regeln: genau 7 Einträge in "tage", einer pro Datum von ' + von + ' bis ' + bis + ' in dieser Reihenfolge. ' +
      '"art" ist "lauf", "kraft", "kombi" oder "ruhe". "titel" ist kurz, zum Beispiel Locker, Intervall, Lang, Tempo, Push, Pull, Legs, Ganzkörper, Ruhetag. ' +
      '"details" sind 1 bis 2 Sätze mit konkreten Vorgaben (Distanz, Pace, Übungen mit Sätzen und Wiederholungen). "km" ist eine Zahl oder null.';
    coach.ctl = new AbortController();
    coachBeschaeftigt(true);
    var status = $('#plan-status');
    status.hidden = false;
    status.classList.remove('fehler');
    status.textContent = 'Der Coach erstellt deinen Plan. Das kann bis zu einer Minute dauern …';
    jsonAnfragen(prompt, { signal: coach.ctl.signal, cache: false }).then(function (p) {
      if (!planUebernehmen(p, true)) throw { code: 'invalid_json' };
      status.hidden = true;
    }, function (e) {
      var t = coachFehlertext(e);
      status.textContent = t;
      status.hidden = !t;
      status.classList.toggle('fehler', !!t);
      if (coach.aus) zeichneCoach();
    }).then(function () { coachBeschaeftigt(false); });
  }

  function ganzImBereich(x, min, max, standard) {
    var n = Math.round(Number(x));
    return isFinite(n) && n >= min && n <= max ? n : standard;
  }

  function planTagBereinigen(t) {
    var tag = {
      datum: t.datum,
      art: ['lauf', 'kraft', 'kombi', 'ruhe'].indexOf(t.art) >= 0 ? t.art : 'lauf',
      titel: String(t.titel).slice(0, 40),
      details: typeof t.details === 'string' ? t.details.slice(0, 400) : '',
      km: typeof t.km === 'number' && isFinite(t.km) ? t.km : null
    };
    // Übungsliste für Krafttage: Grundlage für "Training starten"
    if ((tag.art === 'kraft' || tag.art === 'kombi') && Array.isArray(t.uebungen)) {
      var ue = t.uebungen.filter(function (x) { return x && typeof x.name === 'string' && x.name.trim(); }).slice(0, 12).map(function (x) {
        var g = typeof x.gewicht === 'number' && isFinite(x.gewicht) && x.gewicht >= 0 && x.gewicht < 2000 ? Math.round(x.gewicht * 100) / 100 : null;
        return { name: x.name.trim().slice(0, 60), saetze: ganzImBereich(x.saetze, 1, 10, 3), wdh: ganzImBereich(x.wdh, 1, 50, 8), gewicht: g };
      });
      if (ue.length) tag.uebungen = ue;
    }
    return tag;
  }

  function planUebungenText(t) {
    if (!Array.isArray(t.uebungen) || !t.uebungen.length) return '';
    return t.uebungen.map(function (x) {
      var bekannt = findeUebung(x.name);
      return (bekannt ? bekannt.name : x.name) + ' ' + x.saetze + ' × ' + x.wdh + (x.gewicht ? ' mit ' + fz(x.gewicht, 2) + ' kg' : '');
    }).join(' · ');
  }

  // Neuen Plan speichern. Tage früherer Pläne bleiben (bis 6 Wochen zurück)
  // erhalten, damit die Wochenübersicht auch vergangene Planwochen zeigt.
  // eigeneSchuetzen: selbst festgelegte Tage nicht überschreiben (Plan-Knopf).
  function planUebernehmen(p, eigeneSchuetzen) {
    var alt = coach.plan && Array.isArray(coach.plan.tage) ? coach.plan.tage : [];
    var eigene = {};
    alt.forEach(function (t) { if (t.eigen) eigene[t.datum] = true; });
    var neu = p && Array.isArray(p.tage) ? p.tage.filter(function (t) {
      return t && istDatum(t.datum) && typeof t.titel === 'string' && t.titel.trim();
    }).slice(0, 14).map(planTagBereinigen) : [];
    if (!neu.length) return 0;
    neu.sort(function (a, b) { return a.datum < b.datum ? -1 : 1; });
    var von = neu[0].datum, bis = neu[neu.length - 1].datum;
    if (eigeneSchuetzen) neu = neu.filter(function (t) { return !eigene[t.datum]; });
    var neueDaten = {};
    neu.forEach(function (t) { neueDaten[t.datum] = true; });
    var grenze = datumText(plusTage(textDatum(heute()), -42));
    var tage = alt.filter(function (t) { return !neueDaten[t.datum] && t.datum >= grenze; })
      .concat(neu)
      .sort(function (a, b) { return a.datum < b.datum ? -1 : 1; })
      .slice(-60);
    coachSpeichern('plan', {
      von: von, bis: bis, erstellt: Date.now(),
      fokus: typeof p.fokus === 'string' ? p.fokus.slice(0, 300) : '',
      hinweis: typeof p.hinweis === 'string' ? p.hinweis.slice(0, 300) : '',
      tage: tage
    });
    if (ansicht.tab === 'woche') zeichneWoche();
    return neu.length || 1;
  }

  /* ---------- Plan selbst ändern ---------- */

  var planBearbeitung = { datum: null, art: 'kraft' };

  // Einen Tag setzen (tag) oder entfernen (null); als eigene Entscheidung markiert
  function planTagSetzen(datum, tag) {
    var p = coach.plan ? JSON.parse(JSON.stringify(coach.plan)) : { von: datum, bis: datum, erstellt: Date.now(), fokus: '', hinweis: '', tage: [] };
    if (!Array.isArray(p.tage)) p.tage = [];
    p.tage = p.tage.filter(function (t) { return t.datum !== datum; });
    if (tag) p.tage.push(tag);
    p.tage.sort(function (a, b) { return a.datum < b.datum ? -1 : 1; });
    coachSpeichern('plan', p);
    if (ansicht.tab === 'woche') zeichneWoche();
  }

  function planArtZeigen() {
    $$('#plan-arten [data-planart]').forEach(function (b) {
      var aktiv = b.dataset.planart === planBearbeitung.art;
      b.classList.toggle('aktiv', aktiv);
      b.setAttribute('aria-pressed', aktiv ? 'true' : 'false');
    });
    $('#plan-km-feld').hidden = planBearbeitung.art === 'kraft' || planBearbeitung.art === 'ruhe';
  }

  function planDialogOeffnen(datum) {
    if (!istDatum(datum)) return;
    var t = geplantAm(datum);
    planBearbeitung = { datum: datum, art: t ? t.art : 'kraft' };
    var f = $('#form-plan').elements;
    f.titel.value = t ? t.titel : '';
    f.details.value = t ? t.details || '' : '';
    f.km.value = t && t.km ? String(t.km).replace('.', ',') : '';
    $('#plan-dialog-titel').textContent = (t ? 'Plan ändern: ' : 'Plan hinzufügen: ') + fmtDatumListe(datum);
    $('#plan-dialog-entfernen').hidden = !t;
    $('#plan-dialog-fehler').hidden = true;
    planArtZeigen();
    $('#plan-dialog').hidden = false;
    f.titel.focus();
  }

  function planDialogSchliessen() { $('#plan-dialog').hidden = true; }

  function planDialogSpeichern(ev) {
    ev.preventDefault();
    var f = ev.target.elements, art = planBearbeitung.art;
    var titel = f.titel.value.trim().replace(/\s+/g, ' ').slice(0, 40) || (art === 'ruhe' ? 'Ruhetag' : '');
    var kmText = f.km.value.trim();
    var km = kmText && art !== 'kraft' && art !== 'ruhe' ? parseZahl(kmText) : null;
    var fehler = $('#plan-dialog-fehler');
    if (!titel || (kmText && art !== 'kraft' && art !== 'ruhe' && !(km > 0 && km < 1000))) {
      fehler.textContent = !titel ? 'Bitte einen Namen eingeben, zum Beispiel Push oder Locker.' : 'Die Distanz bitte als Zahl, zum Beispiel 6,5.';
      fehler.hidden = false;
      return;
    }
    var neu = {
      datum: planBearbeitung.datum, art: art, titel: titel,
      details: f.details.value.trim().slice(0, 400), km: km, eigen: true
    };
    // Übungsliste des Coaches behalten, solange es ein Krafttag bleibt
    var vorher = geplantAm(planBearbeitung.datum);
    if (vorher && vorher.uebungen && (art === 'kraft' || art === 'kombi')) neu.uebungen = vorher.uebungen;
    planTagSetzen(planBearbeitung.datum, neu);
    planDialogSchliessen();
    toast('Plan gespeichert');
  }

  function planErledigt(t) {
    var lauf = daten.laeufe.some(function (x) { return x.datum === t.datum; });
    var kraft = daten.kraft.some(function (x) { return x.datum === t.datum; });
    return t.art === 'lauf' ? lauf : t.art === 'kraft' ? kraft : t.art === 'kombi' ? (lauf && kraft) : false;
  }

  function zeichnePlan() {
    var p = coach.plan, el = $('#plan');
    $('#plan-erstellen').textContent = p ? 'Neuen Plan für die nächsten 7 Tage erstellen' : 'Plan für die nächsten 7 Tage erstellen';
    if (!p || !Array.isArray(p.tage)) {
      el.innerHTML = '<p class="hinweis-klein">Noch kein Plan. Lege oben dein Ziel fest und lass dir einen Wochenplan erstellen.</p>';
      $('#plan-stand').textContent = '';
      return;
    }
    var h = heute();
    // Im Coach alle geplanten Tage ab heute (2 Wochen), egal ob vom Plan-Knopf,
    // aus dem Chat oder selbst eingetragen. Ältere Tage zeigt die Wochenübersicht.
    var bisDann = datumText(plusTage(textDatum(h), 13));
    var aktuell = p.tage.filter(function (t) { return t.datum >= h && t.datum <= bisDann; });
    if (!aktuell.length) {
      el.innerHTML = '<p class="hinweis-klein">Für die kommenden Tage ist nichts geplant. Lass dir einen neuen Wochenplan erstellen.</p>';
      $('#plan-stand').textContent = '';
      return;
    }
    $('#plan-stand').textContent = fmtDatumKurz(aktuell[0].datum) + ' – ' + fmtDatum(aktuell[aktuell.length - 1].datum);
    var html = p.fokus ? '<p class="plan-fokus">' + esc(p.fokus) + '</p>' : '';
    html += '<ol class="plan-liste">' + aktuell.map(function (t) {
      var erledigt = planErledigt(t);
      var zustand = erledigt ? 'erledigt' : t.datum < h && t.art !== 'ruhe' ? 'verpasst' : t.datum === h ? 'heute' : '';
      return '<li class="plan-tag ' + zustand + ' art-' + esc(t.art) + '">' +
        '<span class="plan-datum">' + esc(fmtDatumListe(t.datum)) + '</span>' +
        '<span class="plan-inhalt"><strong>' + esc(t.titel) + (t.km ? ' · ' + fz(t.km, 1) + ' km' : '') + '</strong>' +
        (t.details ? '<span>' + esc(t.details) + '</span>' : '') +
        (planUebungenText(t) ? '<span>' + esc(planUebungenText(t)) + '</span>' : '') + '</span>' +
        '<span class="plan-marke">' + (erledigt ? 'erledigt' : zustand === 'heute' ? 'heute' : '') +
        (t.eigen ? '<span class="plan-eigen">von dir</span>' : '') +
        (erledigt ? '' : startKnopf(t)) + '<button type="button" class="knopf-klein plan-aendern" data-plan-aendern="' + esc(t.datum) + '">Ändern</button></span>' +
        '</li>';
    }).join('') + '</ol>';
    if (p.hinweis) html += '<p class="hinweis-klein">' + esc(p.hinweis) + '</p>';
    el.innerHTML = html;
  }

  /* ---------- Fragen ---------- */

  /* ---------- Fragen an den Coach ----------
     Der Coach braucht keine Claude-Werkzeuge (die gibt es nicht überall,
     z. B. nicht auf dem iPhone). Soll in der App etwas passieren, hängt er
     am Ende eine Zeile "@@AKTIONEN@@ [...]" an. Die App blendet sie aus
     und führt die Aktionen selbst aus. */

  var AKTION_MARKE = '@@AKTIONEN@@';

  // Antwort aufteilen: Text für den Sportler, Aktionen für die App
  function antwortTeilen(text) {
    var s = String(text || '');
    var i = s.indexOf(AKTION_MARKE);
    if (i < 0) {
      // Während des Schreibens: einen angefangenen Markenanfang nicht zeigen
      var teil = s.lastIndexOf('@@');
      var halb = teil >= 0 && AKTION_MARKE.indexOf(s.slice(teil).trim()) === 0;
      return { text: (halb ? s.slice(0, teil) : s).trim(), aktionen: null, kaputt: false };
    }
    var rest = s.slice(i + AKTION_MARKE.length);
    var a = rest.indexOf('['), b = rest.lastIndexOf(']');
    var aktionen = null;
    if (a >= 0 && b > a) {
      try { aktionen = JSON.parse(rest.slice(a, b + 1)); } catch (e) { aktionen = null; }
    }
    return { text: s.slice(0, i).trim(), aktionen: Array.isArray(aktionen) ? aktionen : null, kaputt: !Array.isArray(aktionen) && rest.trim().length > 0 };
  }

  // Aktionen des Coaches in der App ausführen; Rückgabe: kurze Hinweise
  function aktionenAusfuehren(aktionen) {
    var werkzeuge = {};
    coachWerkzeuge().forEach(function (w) { werkzeuge[w.name] = w; });
    var hinweise = [];
    aktionen.slice(0, 5).forEach(function (a) {
      var w = a && typeof a.typ === 'string' ? werkzeuge[a.typ] : null;
      if (!w || a.typ === 'eintraege_lesen') return;
      try {
        w.execute(a, {});
        if (a.typ === 'plan_speichern') hinweise.push('Plan gespeichert. Er steht jetzt in deiner Wochenübersicht.');
      } catch (e) {
        if (a.typ === 'plan_speichern') hinweise.push('Der Plan konnte nicht gespeichert werden. Tippe im Coach auf "Plan erstellen".');
      }
    });
    return hinweise;
  }

  function coachAktionsRegeln() {
    return ' Wenn in der App etwas passieren soll, hänge GANZ AM ENDE eine eigene Zeile an, die mit ' + AKTION_MARKE +
      ' beginnt, gefolgt von einem JSON-Array mit Aktionen. Erwähne diese Zeile im Text nicht; die 150 Wörter gelten nur für den Text davor. Ohne Aktion lass die Zeile weg. Mögliche Aktionen:' +
      ' 1) Wenn er um einen Trainingsplan oder eine Änderung daran bittet: {"typ":"plan_speichern","fokus":"ein Satz","hinweis":"ein Satz","tage":[{"datum":"JJJJ-MM-TT","art":"lauf|kraft|kombi|ruhe","titel":"kurz, z. B. Intervall oder Push","details":"1 bis 2 Sätze mit Distanz, Pace oder Übungen","km":Zahl oder null,"uebungen":[{"name":"Bankdrücken","saetze":3,"wdh":8,"gewicht":62.5}]}]}.' +
      ' Heute ist ' + heute() + '. Nimm nur die betroffenen Tage auf. "uebungen" nur bei kraft und kombi, Gewicht passend zu seinen Werten (null wenn unbekannt, 0 ohne Zusatzgewicht).' +
      ' Tage mit "vom Sportler festgelegt" änderst du nur, wenn er ausdrücklich darum bittet. Fasse den Plan im Text nur kurz zusammen.' +
      ' 2) Wenn er eine Übung sehen will: {"typ":"zeige_uebung","uebung":"Name wie in den Daten","zeitraum":"4w|3m|6m|1j|alles"}.' +
      ' 3) Wenn er seine Läufe sehen will: {"typ":"zeige_laeufe","zeitraum":"4w|3m|6m|1j|alles"}.' +
      ' 4) Wenn er eine bestimmte Woche sehen will: {"typ":"zeige_woche","datum":"JJJJ-MM-TT"}.';
  }

  function frageSenden(text, gesprochen) {
    text = String(text || '').trim();
    if (coachUebergabe()) {
      if (!text) return;
      // Gesprochene Frage: ins Feld zurück, das Senden braucht ein Tippen
      if (gesprochen) { $('#form-frage').elements.frage.value = text; toast('Tippe auf "In Claude fragen"'); return; }
      inClaudeFragen(text, false);
      return;
    }
    if (!text || !coach.sample || coach.laeuft) return;
    vorlesenStoppen();
    coach.verlauf.push({ role: 'user', content: text });
    var vorlesen = !!coach.tts && (gesprochen || einst.vorlesen === true);
    // Fehlermeldungen bleiben sichtbar, gehen aber nicht an Claude
    var gespraech = coach.verlauf.filter(function (m) { return !m.fehler; }).slice(-8);
    var regeln = COACH_REGELN + ' Antworte in höchstens 150 Wörtern' +
      (vorlesen ? ', in ganzen Sätzen ohne Aufzählungszeichen, denn die Antwort wird vorgelesen.' : ', gern mit kurzen Aufzählungen. Verwende kein Markdown außer einfachen Aufzählungen mit "-".') +
      coachAktionsRegeln() +
      ' Der Sportler entscheidet selbst: Deine Pläne sind Vorschläge.';
    var turns = [{ role: 'user', content: regeln + '\n\nTrainingsdaten:\n' + coachKontext() }].concat(
      gespraech.map(function (m) { return { role: m.role, content: m.content }; }));
    var antwort = { role: 'assistant', content: '', denkt: true, frage: text, gesprochen: !!gesprochen };
    coach.verlauf.push(antwort);
    zeichneChat();
    coach.ctl = new AbortController();
    coachBeschaeftigt(true);
    coach.sample(turns, {
      cache: false,
      signal: coach.ctl.signal,
      onText: function (u) {
        var t = antwortTeilen(u.text).text;
        if (t) { antwort.content = t; antwort.denkt = false; zeichneChat(); }
      }
    }).then(function (r) {
      var teile = antwortTeilen(r.text);
      var hinweise = teile.aktionen ? aktionenAusfuehren(teile.aktionen) : [];
      if (teile.kaputt) hinweise.push('Die gewünschte Aktion kam unvollständig an. Bitte noch einmal fragen.');
      antwort.content = (teile.text || 'Erledigt.') + (hinweise.length ? '\n\n' + hinweise.join('\n') : '');
      antwort.denkt = false;
      if (vorlesen && teile.text) vorlesenStarten(teile.text);
    }, function (e) {
      antwort.denkt = false;
      var t = coachFehlertext(e);
      var schon = e && e.text ? antwortTeilen(e.text).text : '';
      antwort.content = (schon ? schon + '\n\n' : '') + (t || '');
      if (!antwort.content) coach.verlauf.pop();
      else antwort.fehler = true;
    }).then(function () {
      coachBeschaeftigt(false);
      zeichneChat();
      if (coach.aus) zeichneCoach();
    });
  }

  // JSON vom Coach holen; wo "json" nicht geht, als Text holen und selbst lesen
  function jsonAnfragen(prompt, opts) {
    var ersatz = function () {
      return coach.sample(prompt + '\n\nAntworte ausschließlich mit dem JSON-Objekt, ohne weiteren Text.', opts).then(function (r) {
        var t = String(r && r.text || ''), a = t.indexOf('{'), b = t.lastIndexOf('}');
        if (a < 0 || b <= a) throw { code: 'invalid_json' };
        try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { throw { code: 'invalid_json' }; }
      });
    };
    if (typeof coach.sample.json !== 'function') return ersatz();
    return coach.sample.json(prompt, opts).catch(function (e) {
      var c = e && e.code;
      if (c === 'capability_removed' || c === 'invalid_request' || c === 'invalid_json' || c === 'upstream_error') return ersatz();
      throw e;
    });
  }

  /* ---------- Werkzeuge: der Coach zeigt Daten in der App ---------- */

  function findeUebung(name) {
    var key = uebungsSchluessel(String(name || ''));
    var liste = uebungen();
    return liste.filter(function (u) { return u.schluessel === key; })[0] ||
      liste.filter(function (u) { return key && (u.schluessel.indexOf(key) >= 0 || key.indexOf(u.schluessel) >= 0); })[0];
  }

  function zeitraumSetzen(z) {
    if (ZEITRAEUME.some(function (x) { return x[0] === z; })) ansicht.zeitraum = z;
  }

  function coachWerkzeuge() {
    return [{
      name: 'zeige_uebung',
      description: 'Öffnet in der App den Verlauf einer Kraftübung (Diagramm und Fortschritt), damit der Sportler ihn sieht. Gibt die Werte je Trainingstag zurück: schwerstes Gewicht, geschätztes 1RM und Volumen.',
      inputSchema: {
        type: 'object',
        properties: {
          uebung: { type: 'string', description: 'Name der Übung, wie in den Trainingsdaten' },
          zeitraum: { type: 'string', enum: ['4w', '3m', '6m', '1j', 'alles'], description: 'Angezeigter Zeitraum, Standard 3m' }
        },
        required: ['uebung']
      },
      execute: function (input) {
        var u = findeUebung(input.uebung);
        if (!u) throw new Error('Übung nicht gefunden. Vorhanden: ' + uebungen().map(function (x) { return x.name; }).join(', '));
        ansicht.uebung = u.schluessel;
        ansicht.kennzahl = 'max';
        zeitraumSetzen(String(input.zeitraum || ''));
        zeigeTab('verlauf');
        $('#karte-uebung').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return u.name + ':\n' + einheitenFuer(u.schluessel).slice(-12).map(function (e) {
          return e.datum + ': schwerstes Gewicht ' + e.max + ' kg, 1RM ' + Math.round(e.e1rm * 10) / 10 + ' kg, Volumen ' + Math.round(e.volumen) + ' kg';
        }).join('\n');
      }
    }, {
      name: 'zeige_laeufe',
      description: 'Öffnet in der App die Diagramme zu Pace und Distanz der Läufe. Gibt die Läufe im gewählten Zeitraum zurück.',
      inputSchema: {
        type: 'object',
        properties: { zeitraum: { type: 'string', enum: ['4w', '3m', '6m', '1j', 'alles'], description: 'Angezeigter Zeitraum, Standard 3m' } }
      },
      execute: function (input) {
        zeitraumSetzen(String(input.zeitraum || ''));
        zeigeTab('verlauf');
        $('#chart-pace').scrollIntoView({ behavior: 'smooth', block: 'center' });
        var start = zeitraumStart(ansicht.zeitraum);
        var l = daten.laeufe.filter(function (x) { return !start || x.datum >= start; });
        return l.length ? l.map(function (x) {
          return x.datum + ': ' + x.km + ' km, Pace ' + fmtPace(x.minuten / x.km) + (x.training ? ', ' + x.training : '');
        }).join('\n') : 'Keine Läufe in diesem Zeitraum.';
      }
    }, {
      name: 'plan_speichern',
      description: 'Speichert Trainingstage in der App. Sie erscheinen dann in der Wochenübersicht und im Coach-Bereich. Tage mit demselben Datum werden ersetzt, andere bleiben. Gibt zurück, wie viele Tage gespeichert wurden.',
      inputSchema: {
        type: 'object',
        properties: {
          fokus: { type: 'string', description: 'Ein Satz zum Schwerpunkt' },
          hinweis: { type: 'string', description: 'Ein Satz mit dem wichtigsten Tipp' },
          tage: {
            type: 'array',
            description: 'Ein Eintrag pro Tag, höchstens 14',
            items: {
              type: 'object',
              properties: {
                datum: { type: 'string', description: 'JJJJ-MM-TT' },
                art: { type: 'string', enum: ['lauf', 'kraft', 'kombi', 'ruhe'] },
                titel: { type: 'string', description: 'Kurz, z. B. Intervall, Lang, Push, Legs, Ruhetag' },
                details: { type: 'string', description: '1 bis 2 Sätze mit Distanz, Pace oder Übungen' },
                km: { type: ['number', 'null'] },
                uebungen: {
                  type: 'array',
                  description: 'Für Kraft- und Kombitage: 3 bis 6 Übungen mit Zielwerten, Gewicht passend zu seinen bisherigen Werten (null wenn unbekannt, 0 ohne Zusatzgewicht)',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string', description: 'Übungsname, bekannte Übungen in seiner Schreibweise' },
                      saetze: { type: 'integer' },
                      wdh: { type: 'integer' },
                      gewicht: { type: ['number', 'null'] }
                    },
                    required: ['name', 'saetze', 'wdh']
                  }
                }
              },
              required: ['datum', 'art', 'titel']
            }
          }
        },
        required: ['tage']
      },
      execute: function (input) {
        var n = planUebernehmen(input);
        if (!n) throw new Error('Keine gültigen Tage. Jeder Tag braucht datum (JJJJ-MM-TT), art und titel.');
        return n + ' Tage gespeichert. Sie stehen jetzt in der Wochenübersicht.';
      }
    }, {
      name: 'eintraege_lesen',
      description: 'Liest eingetragene Einheiten in einem Zeitraum, auch weit zurück: Krafttraining mit allen Sätzen und Läufe mit Distanz, Dauer und Pace. Optional nur eine Übung. Gibt höchstens 200 Zeilen zurück.',
      inputSchema: {
        type: 'object',
        properties: {
          von: { type: 'string', description: 'JJJJ-MM-TT' },
          bis: { type: 'string', description: 'JJJJ-MM-TT' },
          uebung: { type: 'string', description: 'Optional: nur diese Übung' }
        },
        required: ['von', 'bis']
      },
      execute: function (input) {
        var von = String(input.von || ''), bis = String(input.bis || '');
        if (!istDatum(von) || !istDatum(bis)) throw new Error('von und bis bitte als JJJJ-MM-TT angeben.');
        var u = input.uebung ? findeUebung(input.uebung) : null;
        if (input.uebung && !u) throw new Error('Übung nicht gefunden. Vorhanden: ' + uebungen().map(function (x) { return x.name; }).join(', '));
        var zeilen = [];
        alleEintraege().slice().reverse().forEach(function (x) {
          var e = x.e;
          if (e.datum < von || e.datum > bis) return;
          if (x.art === 'kraft') {
            if (u && uebungsSchluessel(e.uebung) !== u.schluessel) return;
            zeilen.push(e.datum + (e.training ? ' ' + e.training : '') + ': ' + e.uebung + ' ' + fmtKraft(e.saetze));
          } else if (!u) {
            zeilen.push(e.datum + (e.training ? ' ' + e.training : '') + ': Lauf ' + fz(e.km, 2) + ' km in ' + fmtDauer(e.minuten) + ', Pace ' + fmtPace(e.minuten / e.km));
          }
        });
        if (!zeilen.length) return 'Keine Einträge in diesem Zeitraum.';
        return zeilen.slice(0, 200).join('\n') + (zeilen.length > 200 ? '\n(gekürzt, ' + zeilen.length + ' Einträge)' : '');
      }
    }, {
      name: 'zeige_woche',
      description: 'Öffnet in der App die Wochenübersicht der Woche, die das Datum enthält, und gibt ihre Summen zurück.',
      inputSchema: {
        type: 'object',
        properties: { datum: { type: 'string', description: 'Ein Datum der Woche als JJJJ-MM-TT' } },
        required: ['datum']
      },
      execute: function (input) {
        var d = String(input.datum || '');
        if (!istDatum(d)) throw new Error('Datum bitte als JJJJ-MM-TT angeben.');
        ansicht.wocheStart = wochenStart(textDatum(d));
        zeigeTab('woche');
        return $('#woche-kw').textContent + ' ' + $('#woche-spanne').textContent + ': ' +
          $('#s-kraft').textContent + ' Krafteinheiten, ' + $('#s-laeufe').textContent + ' Läufe, ' +
          $('#s-km').textContent + ' km, Volumen ' + $('#s-volumen').textContent + ' kg';
      }
    }];
  }

  /* ---------- Sprache: Mikrofon und Vorlesen ---------- */

  // Ersatz, wo Claude kein Vorlesen anbietet (iPhone, Safari): die
  // eingebaute Sprachausgabe des Geräts. Gleiche Form wie Claudes "tts".
  function browserVorlesen() {
    var synth = window.speechSynthesis;
    if (!synth || typeof window.SpeechSynthesisUtterance === 'undefined') return null;
    var handler = null, lauf = 0;
    function melden(state) { if (handler) handler({ state: state }); }
    function stimme() {
      var alle = synth.getVoices() || [];
      return alle.filter(function (v) { return /^de([-_]|$)/i.test(v.lang) && v.localService; })[0] ||
        alle.filter(function (v) { return /^de([-_]|$)/i.test(v.lang); })[0] || null;
    }
    return {
      browser: true,
      speak: function (text) {
        // In Sätzen vorlesen: lange Texte brechen sonst in manchen Browsern ab
        var saetze = String(text).match(/[^.!?\n]+[.!?]*/g) || [String(text)];
        var meinLauf = ++lauf;
        synth.cancel();
        return new Promise(function (resolve) {
          var i = 0;
          var weiter = function () {
            if (meinLauf !== lauf) return resolve();
            if (i >= saetze.length) { melden('idle'); return resolve(); }
            var satz = saetze[i++].trim();
            if (!satz) return weiter();
            var u = new SpeechSynthesisUtterance(satz);
            u.lang = 'de-DE';
            var s = stimme();
            if (s) u.voice = s;
            u.onend = weiter;
            u.onerror = function () { melden('idle'); resolve(); };
            synth.speak(u);
          };
          melden('speaking');
          weiter();
        });
      },
      stop: function () { lauf++; synth.cancel(); melden('idle'); },
      onState: function (h) { handler = h; },
      // iPhone: Sprachausgabe einmal innerhalb eines Tippens freischalten
      entsperren: function () {
        if (this.frei) return;
        this.frei = true;
        try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } catch (e) {}
      }
    };
  }

  // Ersatz, wo Claude kein Mikrofon anbietet: Spracherkennung des Browsers.
  // Gleiche Form wie Claudes "dictation". Verweigert das Gerät das
  // Mikrofon, blendet die App den Knopf aus und zeigt den Tastatur-Hinweis.
  function browserDiktat() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    var rec = null, aktiv = false, hP = null, hF = null, hS = null;
    return {
      browser: true,
      onPartial: function (h) { hP = h; },
      onFinal: function (h) { hF = h; },
      onState: function (h) { hS = h; setTimeout(function () { h({ state: 'idle' }); }, 0); },
      active: function () { return aktiv; },
      start: function () {
        return new Promise(function (resolve, reject) {
          var ende = 'stopped', gestartet = false;
          try {
            rec = new SR();
            rec.lang = 'de-DE';
            rec.interimResults = true;
            rec.continuous = true;
          } catch (e) { reject({ code: 'unavailable' }); return; }
          rec.onstart = function () { aktiv = true; gestartet = true; if (hS) hS({ state: 'listening' }); resolve(); };
          rec.onresult = function (ev) {
            var zwischen = '';
            for (var i = ev.resultIndex; i < ev.results.length; i++) {
              var r = ev.results[i];
              if (r.isFinal) { if (hF) hF({ text: ' ' + r[0].transcript.trim() }); }
              else zwischen += r[0].transcript;
            }
            if (hP) hP({ text: zwischen.trim() });
          };
          rec.onerror = function (e) {
            ende = e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture' ? 'not_granted'
              : e.error === 'no-speech' || e.error === 'aborted' ? 'stopped' : 'upstream_error';
            if (!gestartet) reject({ code: ende });
          };
          rec.onend = function () { aktiv = false; if (hS) hS({ state: 'idle', reason: ende }); };
          try {
            if (hS) hS({ state: 'starting' });
            rec.start();
          } catch (e) { aktiv = false; if (hS) hS({ state: 'idle', reason: 'upstream_error' }); reject({ code: 'upstream_error' }); }
        });
      },
      stop: function () { if (rec && aktiv) rec.stop(); return Promise.resolve(); }
    };
  }

  function vorlesenEinrichten(t) {
    coach.tts = t;
    $('#vorlesen-zeile').hidden = false;
    $('#vorlesen').checked = einst.vorlesen === true;
    t.onState(function (e) {
      coach.spricht = e.state === 'speaking' || e.state === 'paused';
      $('#coach-stopp').hidden = !coach.laeuft && !coach.spricht;
    });
  }

  // Im Tippen aufrufen, damit das iPhone das spätere Vorlesen erlaubt
  function vorlesenEntsperren() {
    if (coach.tts && coach.tts.entsperren) coach.tts.entsperren();
  }

  function vorlesenStarten(text) {
    if (!coach.tts) return;
    var sauber = String(text).replace(/^\s*[-*]\s+/gm, '').replace(/[*_#`]/g, '').slice(0, 2000);
    if (!sauber.trim()) return;
    coach.tts.speak(sauber).catch(function () {});
  }

  function vorlesenStoppen() {
    if (coach.tts) { try { coach.tts.stop(); } catch (e) {} }
  }

  function mikroEinrichten(d) {
    coach.dictation = d;
    var knopf = $('#mikro');
    knopf.hidden = false;
    $('#mikro-hinweis').hidden = true;
    var feld = $('#form-frage').elements.frage;
    var basis = '';
    d.onPartial(function (e) {
      feld.value = (basis + (e.text ? ' ' + e.text : '')).trim();
    });
    d.onFinal(function (e) {
      basis = (basis + e.text).replace(/^\s+/, '');
      feld.value = basis;
    });
    d.onState(function (e) {
      var hoert = e.state === 'listening' || e.state === 'starting';
      knopf.classList.toggle('aktiv', hoert);
      knopf.setAttribute('aria-pressed', hoert ? 'true' : 'false');
      knopf.setAttribute('aria-label', hoert ? 'Zuhören beenden und Frage senden' : 'Frage sprechen');
      $('#mikro-status').hidden = !hoert;
      if (e.state !== 'idle') return;
      if (e.reason === 'stopped' || e.reason === 'viewer_stopped') {
        // Gesprochene Frage direkt senden
        var frage = feld.value.trim();
        feld.value = '';
        basis = '';
        if (frage) frageSenden(frage, true);
      } else if (e.reason === 'not_granted' || e.reason === 'unavailable') {
        $('#mikro-hinweis').hidden = false;
      } else if (e.reason === 'rate_limited' || e.reason === 'upstream_error') {
        toast('Mikrofon gerade nicht verfügbar');
      }
    });
    knopf.addEventListener('click', function () {
      if (d.active()) { d.stop().catch(function () {}); return; }
      vorlesenEntsperren();
      vorlesenStoppen();
      basis = feld.value.trim();
      // start() muss direkt im Klick laufen
      d.start().catch(function (err) {
        if (err && err.code === 'not_granted') { $('#mikro-hinweis').hidden = false; toast('Mikrofon nicht freigegeben, siehe Hinweis'); }
        else if (err && err.code === 'unavailable') toast('Sprechen ist hier nicht verfügbar');
      });
    });
  }

  function zeichneChat() {
    var el = $('#chat');
    el.innerHTML = '';
    coach.verlauf.forEach(function (m) {
      var b = document.createElement('div');
      b.className = 'blase ' + (m.role === 'user' ? 'du' : 'coach') + (m.fehler ? ' fehler-blase' : '');
      b.textContent = m.denkt ? 'Der Coach denkt nach …' : m.content;
      el.appendChild(b);
      // Fehlgeschlagene Antwort: dieselbe Frage noch einmal stellen
      if (m.fehler && m.frage && !coach.laeuft) {
        var k = document.createElement('button');
        k.type = 'button';
        k.className = 'knopf-klein erneut';
        k.textContent = 'Erneut versuchen';
        k.addEventListener('click', function () {
          var i = coach.verlauf.indexOf(m);
          if (i < 0) return;
          var vorher = coach.verlauf[i - 1];
          coach.verlauf.splice(vorher && vorher.role === 'user' && vorher.content === m.frage ? i - 1 : i, vorher && vorher.role === 'user' && vorher.content === m.frage ? 2 : 1);
          vorlesenEntsperren();
          frageSenden(m.frage, m.gesprochen);
        });
        el.appendChild(k);
      }
    });
    el.hidden = !coach.verlauf.length;
    var letzte = el.lastElementChild;
    if (letzte && coach.laeuft) letzte.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- Ziel ---------- */

  function zielFormularFuellen() {
    var f = $('#form-ziel').elements, z = coach.ziel || {};
    f.ziel.value = z.ziel || 'Halbmarathon';
    f.datum.value = z.datum || '';
    f.zeit.value = z.zeit || '';
    f.lauftage.value = z.lauftage != null ? String(z.lauftage) : '3';
    f.krafttage.value = z.krafttage != null ? String(z.krafttage) : '2';
    f.hinweise.value = z.hinweise || '';
  }

  function zielSpeichern(ev) {
    ev.preventDefault();
    var f = ev.target.elements;
    var lauf = parseGanz(f.lauftage.value), kraft = parseGanz(f.krafttage.value);
    var zeit = f.zeit.value.trim();
    var fehler = [];
    if (!f.ziel.value.trim()) fehler.push('Ziel');
    if (f.datum.value && !istDatum(f.datum.value)) fehler.push('Datum');
    if (zeit && !(parseDauer(zeit) > 0)) fehler.push('Zielzeit (z. B. 1:59:00)');
    if (!(lauf >= 0 && lauf <= 7)) fehler.push('Lauftage (0 bis 7)');
    if (!(kraft >= 0 && kraft <= 7)) fehler.push('Krafttage (0 bis 7)');
    var p = $('#ziel-fehler');
    p.textContent = fehler.length ? 'Bitte prüfen: ' + fehler.join(', ') + '.' : '';
    p.hidden = !fehler.length;
    if (fehler.length) return;
    $('#form-ziel').hidden = true;
    coachSpeichern('ziel', {
      ziel: f.ziel.value.trim().slice(0, 80), datum: f.datum.value || '', zeit: zeit.slice(0, 12),
      lauftage: lauf, krafttage: kraft, hinweise: f.hinweise.value.trim().slice(0, 500), geaendert: Date.now()
    });
    toast('Ziel gespeichert');
  }

  function zeichneCoach() {
    var verfuegbar = IM_CLAUDE ? !coach.aus && !!(coach.sample || !coach.geprueft) : true;
    $('#coach-nicht').hidden = verfuegbar || !IM_CLAUDE;
    $('#coach-einrichten').hidden = IM_CLAUDE || !!coach.sample;
    $('#schluessel-weg').hidden = IM_CLAUDE || !coach.sample;
    $('#coach-bereich').hidden = !verfuegbar;
    if (!verfuegbar) return;
    var beschreibung = zielBeschreibung(coach.ziel);
    $('#ziel-text').textContent = beschreibung || 'Noch kein Ziel festgelegt.';
    $('#ziel-bearbeiten').textContent = beschreibung ? 'Ändern' : 'Festlegen';
    // Zielformular nur aufklappen, wenn sicher kein Ziel gespeichert ist
    var zielBekannt = !cloud.aktiv || coach.zielGeladen;
    if (!beschreibung && zielBekannt && $('#form-ziel').hidden && !$('#form-ziel').dataset.gezeigt) {
      $('#form-ziel').dataset.gezeigt = '1';
      zielFormularFuellen();
      $('#form-ziel').hidden = false;
    }
    $('#coach-fragen').innerHTML = COACH_FRAGEN.map(function (q) {
      return '<button type="button" class="chip" data-frage="' + esc(q) + '"' + (coach.laeuft ? ' disabled' : '') + '>' + esc(q) + '</button>';
    }).join('');
    zeichnePlan();
    zeichneUebergabe();
    zeichneChat();
  }

  function coachVerbinden() {
    $('#ziel-bearbeiten').addEventListener('click', function () {
      var form = $('#form-ziel');
      if (form.hidden) zielFormularFuellen();
      form.hidden = !form.hidden;
    });
    $('#form-ziel').addEventListener('submit', zielSpeichern);
    $('#plan-erstellen').addEventListener('click', planErstellen);
    uebergabeVerbinden();
    $('#coach-fragen').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-frage]');
      if (!b) return;
      vorlesenEntsperren();
      frageSenden(b.dataset.frage);
    });
    $('#form-frage').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var feld = ev.target.elements.frage;
      if (!feld.value.trim()) return;
      vorlesenEntsperren();
      frageSenden(feld.value);
      feld.value = '';
    });
    $('#coach-stopp').addEventListener('click', function () {
      if (coach.ctl) coach.ctl.abort();
      vorlesenStoppen();
    });
    $('#vorlesen').addEventListener('change', function (ev) {
      einst.vorlesen = ev.target.checked;
      einstSchreiben();
      if (!ev.target.checked) vorlesenStoppen();
    });
  }

  /* ==========================================================
     Training starten: geführtes Training nach Plan oder nach dem
     letzten Training mit demselben Namen. Der Zwischenstand liegt
     im Browser, damit nichts verloren geht, wenn die App zugeht.
     ========================================================== */

  var KEY_SITZUNG = 'training.sitzung';
  var PAUSE_SEK = 90;
  var ICON_HAKEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var sitzung = null;
  var sitzungTakt = null;

  function sitzungLaden() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY_SITZUNG) || 'null');
      if (s && s.start && Array.isArray(s.uebungen)) sitzung = s;
    } catch (e) {}
  }

  function sitzungMerken() {
    try {
      if (sitzung) localStorage.setItem(KEY_SITZUNG, JSON.stringify(sitzung));
      else localStorage.removeItem(KEY_SITZUNG);
    } catch (e) {}
  }

  function kgText(g) { return g == null || g === '' ? '' : String(g).replace('.', ','); }

  function zeitText(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + pad(m) : m) + ':' + pad(x);
  }

  // Eine Übung mit Zielwerten; fehlende Werte vom letzten Mal
  function sitzungUebung(name, saetze, wdh, gewicht) {
    var u = findeUebung(name);
    name = grossAnfang(String(name).trim());
    var letzte = u ? u.letzter.saetze : null;
    var g = gewicht != null ? gewicht : (letzte ? letzte[0].gewicht : null);
    var n = Math.max(1, Math.min(10, saetze || (letzte ? letzte.length : 3)));
    var w = wdh || (letzte ? letzte[0].wdh : 8);
    var liste = [];
    for (var i = 0; i < n; i++) liste.push({ wdh: String(w), gewicht: kgText(g), fertig: false });
    return {
      name: u ? u.name : String(name).trim().slice(0, 60),
      ziel: 'Ziel: ' + n + ' × ' + w + ' Wdh.' + (g ? ' mit ' + fz(g, 2) + ' kg' : g === 0 ? ' ohne Zusatzgewicht' : ''),
      saetze: liste
    };
  }

  function sitzungBauen(titel, art, plan) {
    var s = {
      titel: titel || (art === 'lauf' ? 'Lauf' : 'Training'), datum: heute(), start: Date.now(),
      uebungen: [], lauf: null, pauseBis: null, details: plan && plan.details ? plan.details : ''
    };
    if (art !== 'lauf') {
      if (plan && Array.isArray(plan.uebungen) && plan.uebungen.length) {
        s.uebungen = plan.uebungen.map(function (x) { return sitzungUebung(x.name, x.saetze, x.wdh, x.gewicht); });
      } else if (titel) {
        // Vorlage: letztes Training mit demselben Namen
        var m = sitzungen('kraft', trSchluessel(titel)), tage = Object.keys(m).sort();
        if (tage.length) {
          s.uebungen = nachUebung(m[tage[tage.length - 1]]).map(function (r) {
            return {
              name: r.name, ziel: 'Letztes Mal: ' + fmtKraft(r.saetze),
              saetze: r.saetze.map(function (x) { return { wdh: String(x.wdh), gewicht: kgText(x.gewicht), fertig: false }; })
            };
          });
        }
      }
    }
    if (art === 'lauf' || art === 'kombi') {
      s.lauf = { zielKm: plan && plan.km ? plan.km : null, km: plan && plan.km ? kgText(plan.km) : '', basis: 0, seit: null, dauer: '', dauerManuell: false };
    }
    return s;
  }

  function trainingStarten(titel, art, plan) {
    var los = function () {
      sitzung = sitzungBauen(titel, art, plan);
      sitzungMerken();
      zeichneSitzung();
      zeigeTab('sitzung');
      sitzungTaktStarten();
    };
    if (sitzung) {
      frage('Es läuft schon ein Training. Verwerfen und neu starten?', 'Neu starten').then(function (ja) { if (ja) los(); });
    } else {
      los();
    }
  }

  function laufMs() {
    var l = sitzung.lauf;
    return l.basis + (l.seit ? Date.now() - l.seit : 0);
  }

  function zeichneSitzung() {
    if (!sitzung) return;
    $('#sz-titel').textContent = sitzung.titel;
    $('#sz-details').textContent = sitzung.details || '';
    $('#sz-details').hidden = !sitzung.details;
    $('#sz-fehler').hidden = true;
    $('#sz-uebungen').innerHTML = sitzung.uebungen.map(function (u, i) {
      return '<div class="karte sz-uebung">' +
        '<div class="karte-kopf"><h2>' + esc(u.name) + '</h2>' +
        '<button type="button" class="knopf-klein" data-sz-entfernen="' + i + '">Entfernen</button></div>' +
        (u.ziel ? '<p class="hinweis-klein sz-ziel">' + esc(u.ziel) + '</p>' : '') +
        u.saetze.map(function (s, j) {
          var nr = j + 1;
          return '<div class="sz-satz' + (s.fertig ? ' fertig' : '') + '">' +
            '<span class="sz-nr">' + nr + '</span>' +
            '<input type="text" inputmode="numeric" pattern="[0-9]*" data-i="' + i + '" data-s="' + j + '" data-feld="wdh" value="' + esc(s.wdh) + '" placeholder="0" aria-label="' + esc(u.name) + ', Satz ' + nr + ', Wiederholungen">' +
            '<span class="sz-einheit">Wdh.</span>' +
            '<input type="text" inputmode="decimal" data-i="' + i + '" data-s="' + j + '" data-feld="gewicht" value="' + esc(s.gewicht) + '" placeholder="0" aria-label="' + esc(u.name) + ', Satz ' + nr + ', Gewicht in kg">' +
            '<span class="sz-einheit">kg</span>' +
            '<button type="button" class="sz-haken" data-haken="' + i + ':' + j + '" aria-pressed="' + s.fertig + '" aria-label="Satz ' + nr + ' erledigt">' + ICON_HAKEN + '</button>' +
            '</div>';
        }).join('') +
        '<button type="button" class="knopf-klein sz-satz-plus" data-satz-plus="' + i + '">Satz hinzufügen</button>' +
        '</div>';
    }).join('');
    $('#sz-leer').hidden = sitzung.uebungen.length > 0 || !!sitzung.lauf;
    var l = sitzung.lauf;
    $('#sz-lauf').hidden = !l;
    if (l) {
      $('#sz-km').value = l.km;
      $('#sz-dauer').value = l.dauer;
      $('#sz-lauf-ziel').textContent = l.zielKm ? 'Ziel: ' + fz(l.zielKm, 1) + ' km' : '';
    }
    sitzungTick();
  }

  // Jede Sekunde: Trainingsuhr, Pause, Stoppuhr, Balken
  function sitzungTick() {
    var banner = $('#sitzung-banner');
    if (!sitzung) { banner.hidden = true; return; }
    var dauer = zeitText(Date.now() - sitzung.start);
    $('#sz-uhr').textContent = dauer;
    $('#sitzung-banner-text').textContent = sitzung.titel + ' läuft · ' + dauer;
    banner.hidden = ansicht.tab === 'sitzung';
    var p = $('#sz-pause');
    if (sitzung.pauseBis && sitzung.pauseBis > Date.now()) {
      p.hidden = false;
      $('#sz-pause-text').textContent = 'Pause ' + zeitText(sitzung.pauseBis - Date.now());
    } else {
      if (sitzung.pauseBis) { sitzung.pauseBis = null; sitzungMerken(); }
      p.hidden = true;
    }
    var l = sitzung.lauf;
    if (l) {
      $('#sz-lauf-uhr').textContent = zeitText(laufMs());
      $('#sz-lauf-knopf').textContent = l.seit ? 'Pause' : l.basis ? 'Weiter' : 'Lauf starten';
      $('#sz-lauf-knopf').classList.toggle('laeuft', !!l.seit);
      if (!l.dauerManuell && (l.seit || l.basis)) {
        l.dauer = zeitText(laufMs());
        if (document.activeElement !== $('#sz-dauer')) $('#sz-dauer').value = l.dauer;
      }
    }
  }

  function sitzungTaktStarten() {
    if (!sitzungTakt) sitzungTakt = setInterval(sitzungTick, 1000);
  }

  function sitzungFehler(text) {
    var p = $('#sz-fehler');
    p.textContent = text || '';
    p.hidden = !text;
  }

  function sitzungSchliessen() {
    sitzung = null;
    sitzungMerken();
    sitzungTick();
  }

  function sitzungBeenden() {
    var neueK = [], fehlerhaft = [];
    sitzung.uebungen.forEach(function (u) {
      var s = [];
      u.saetze.forEach(function (x) {
        if (!x.fertig) return;
        var w = parseGanz(x.wdh), g = String(x.gewicht).trim() === '' ? 0 : parseZahl(x.gewicht);
        if (w >= 1 && w < 10000 && g >= 0 && g < 2000) s.push({ wdh: w, gewicht: Math.round(g * 100) / 100 });
        else if (fehlerhaft.indexOf(u.name) < 0) fehlerhaft.push(u.name);
      });
      if (s.length) neueK.push({ uebung: u.name, saetze: s });
    });
    var lauf = null, l = sitzung.lauf;
    if (l && (l.km || l.basis || l.seit)) {
      var km = parseZahl(l.km), min = parseDauer(l.dauer || zeitText(laufMs()));
      if (km > 0 && km < 1000 && min > 0) lauf = { km: km, min: min };
      else fehlerhaft.push('Lauf: Distanz und Dauer');
    }
    if (fehlerhaft.length) {
      sitzungFehler('Bitte prüfen: ' + fehlerhaft.join(', ') + '.');
      return;
    }
    if (!neueK.length && !lauf) {
      frage('Noch nichts abgehakt. Training beenden, ohne etwas zu speichern?', 'Beenden').then(function (ja) {
        if (!ja) return;
        sitzungSchliessen();
        zeigeTab('woche');
      });
      return;
    }
    var titel = sitzung.titel, datum = sitzung.datum, basis = Date.now();
    aendern(function (d) {
      neueK.forEach(function (k, i) {
        var vorhanden = findeUebung(k.uebung);
        d.kraft.push({ id: neueId('k_'), datum: datum, uebung: vorhanden ? vorhanden.name : k.uebung, saetze: k.saetze, training: titel, erstellt: basis + i });
      });
      if (lauf) {
        d.laeufe.push({ id: neueId('l_'), datum: datum, km: Math.round(lauf.km * 1000) / 1000, minuten: Math.round(lauf.min * 1000) / 1000, training: titel, erstellt: basis + 50 });
      }
    });
    sitzungSchliessen();
    ansicht.wocheStart = wochenStart(textDatum(datum));
    ansicht.tagAuswahl = datum;
    zeigeTab('woche');
    toast('Training gespeichert');
  }

  function sitzungVerbinden() {
    var bereich = $('#tab-sitzung');
    bereich.addEventListener('input', function (ev) {
      var el = ev.target;
      if (!sitzung) return;
      if (el.dataset.feld) {
        var s = sitzung.uebungen[+el.dataset.i] && sitzung.uebungen[+el.dataset.i].saetze[+el.dataset.s];
        if (s) { s[el.dataset.feld] = el.value; sitzungMerken(); }
      } else if (el.id === 'sz-km' && sitzung.lauf) {
        sitzung.lauf.km = el.value; sitzungMerken();
      } else if (el.id === 'sz-dauer' && sitzung.lauf) {
        sitzung.lauf.dauer = el.value; sitzung.lauf.dauerManuell = true; sitzungMerken();
      }
    });
    bereich.addEventListener('click', function (ev) {
      if (!sitzung) return;
      var b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.haken) {
        var t = b.dataset.haken.split(':'), s = sitzung.uebungen[+t[0]].saetze[+t[1]];
        s.fertig = !s.fertig;
        b.closest('.sz-satz').classList.toggle('fertig', s.fertig);
        b.setAttribute('aria-pressed', s.fertig ? 'true' : 'false');
        sitzung.pauseBis = s.fertig ? Date.now() + PAUSE_SEK * 1000 : sitzung.pauseBis;
        sitzungFehler('');
        sitzungMerken();
        sitzungTick();
      } else if (b.dataset.satzPlus) {
        var u = sitzung.uebungen[+b.dataset.satzPlus], letzt = u.saetze[u.saetze.length - 1];
        u.saetze.push({ wdh: letzt ? letzt.wdh : '', gewicht: letzt ? letzt.gewicht : '', fertig: false });
        sitzungMerken();
        zeichneSitzung();
      } else if (b.dataset.szEntfernen) {
        var i = +b.dataset.szEntfernen;
        frage(sitzung.uebungen[i].name + ' aus diesem Training entfernen?', 'Entfernen').then(function (ja) {
          if (!ja || !sitzung) return;
          sitzung.uebungen.splice(i, 1);
          sitzungMerken();
          zeichneSitzung();
        });
      } else if (b.id === 'sz-neu-knopf') {
        var feld = $('#sz-neu'), name = feld.value.trim().replace(/\s+/g, ' ');
        if (!name) { feld.focus(); return; }
        sitzung.uebungen.push(sitzungUebung(name));
        feld.value = '';
        sitzungMerken();
        zeichneSitzung();
      } else if (b.id === 'sz-pause-weiter') {
        sitzung.pauseBis = null;
        sitzungMerken();
        sitzungTick();
      } else if (b.id === 'sz-lauf-knopf') {
        var l = sitzung.lauf;
        if (l.seit) { l.basis += Date.now() - l.seit; l.seit = null; } else { l.seit = Date.now(); }
        sitzungMerken();
        sitzungTick();
      } else if (b.id === 'sz-beenden') {
        sitzungBeenden();
      } else if (b.id === 'sz-abbrechen') {
        frage('Training abbrechen? Nichts davon wird gespeichert.', 'Abbrechen').then(function (ja) {
          if (!ja) return;
          sitzungSchliessen();
          zeigeTab('eintragen');
        });
      }
    });
    $('#sz-neu').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); $('#sz-neu-knopf').click(); }
    });
    $('#sitzung-banner-knopf').addEventListener('click', function () { zeigeTab('sitzung'); });

    // "Starten" an geplanten Tagen
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-plan-start]');
      if (!b) return;
      var t = geplantAm(b.dataset.planStart);
      if (t) trainingStarten(t.titel, t.art, t);
    });
    // Ohne Plan: Training mit gewähltem Namen starten
    $('#kraft-starten').addEventListener('click', function () {
      trainingStarten(trainingAusFeld('kraft'), 'kraft', null);
    });
    $('#lauf-starten').addEventListener('click', function () {
      trainingStarten(trainingAusFeld('lauf'), 'lauf', null);
    });
  }

  function startKnopf(t) {
    return t.art !== 'ruhe' && t.datum >= heute()
      ? '<button type="button" class="knopf-klein plan-start" data-plan-start="' + esc(t.datum) + '">Starten</button>' : '';
  }

  /* ==========================================================
     Strava: Läufe über die Strava-Verbindung des eigenen
     Claude-Kontos holen und übernehmen. Übernommene Läufe tragen
     die Strava-Kennung (Feld "strava", Eintrag "l_strava_<id>"),
     damit nichts doppelt hineinkommt.
     ========================================================== */

  var STRAVA = 'Strava';
  var strava = { mcp: null, geprueft: false, liste: null, laedt: false, fehler: '' };

  function stravaFehlertext(e) {
    var c = e && e.code;
    if (c === 'strava_auth') return 'Strava hat die Anmeldung abgelehnt. Prüfe Client-ID und Client-Secret und verbinde neu. Ist Strava schon verbunden, tippe vorher auf "Strava trennen".';
    if (c === 'strava_daten') return 'Bitte zuerst Client-ID und Client-Secret eintragen.';
    if (c === 'netz') return 'Keine Verbindung zu Strava. Bist du online?';
    if (c === 'rate_limited') return 'Strava bremst gerade. Bitte in 15 Minuten noch einmal.';
    if (c === 'server_not_connected' || c === 'server_not_found') return 'Strava ist in deinem Claude-Konto noch nicht verbunden. In Claude unter Einstellungen, Konnektoren, Strava hinzufügen und danach erneut tippen.';
    if (c === 'needs_reauth') return 'Die Strava-Verbindung ist abgelaufen. Bitte Strava in den Claude-Einstellungen unter Konnektoren neu verbinden.';
    if (c === 'not_in_manifest' || c === 'approval_required') return 'Der Zugriff auf Strava wurde für diese App nicht erlaubt. Tippe erneut und erlaube ihn, wenn Claude fragt.';
    if (c === 'selection_required') return 'Du hast mehrere Strava-Verbindungen. Bitte wähle in Claude eine aus und tippe erneut.';
    if (c === 'blocked_by_policy') return 'Strava ist für dein Konto gesperrt.';
    if (c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed') return 'Strava ist hier nicht verfügbar.';
    return 'Strava ist gerade nicht erreichbar. Bitte später noch einmal versuchen.';
  }

  // Strava-Antwort in Läufe der App umwandeln
  function stravaAbbilden(r) {
    var p = r && r.payload;
    var acts = p && Array.isArray(p.activities) ? p.activities : [];
    return acts.map(function (a) {
      var s = a && a.summary || {};
      var datum = typeof a.start_local === 'string' ? a.start_local.slice(0, 10) : '';
      var km = Number(s.distance) / 1000, min = Number(s.moving_time || s.elapsed_time) / 60;
      return {
        id: String(a.id || ''), name: typeof a.name === 'string' ? a.name.slice(0, 80) : 'Lauf',
        datum: datum, km: km, minuten: min
      };
    }).filter(function (a) { return /^\d{1,30}$/.test(a.id) && istDatum(a.datum) && a.km > 0 && a.km < 1000 && a.minuten > 0; });
  }

  function stravaAbrufen(eingabe) {
    var e = { sport_types: ['Run', 'TrailRun', 'VirtualRun'], first: 30 };
    if (eingabe && eingabe.ab) e.start_date_min = eingabe.ab + 'T00:00:00';
    if (!IM_CLAUDE) return stravaEigenAbrufen(eingabe);
    return strava.mcp.callTool(STRAVA, 'search_activities', e, { cache: false }).then(stravaAbbilden);
  }

  /* ---------- Automatisch übernehmen ----------
     Einstellung je Person in data/users/<id>/strava: {auto, ab}.
     Neue Läufe ab dem Datum "ab" werden beim Öffnen übernommen. */

  var STRAVA_ABSTAND_MS = 10 * 60 * 1000;

  function stravaAbonnieren() {
    coachDoc('strava').onSnapshot(function (d) {
      strava.einst = d.exists ? d.data() : null;
      strava.einstGeladen = true;
      zeichneStrava();
      stravaAutoPruefen();
    }, function () {});
  }

  function stravaEinstSetzen(auto) {
    var neu = { auto: !!auto, ab: (strava.einst && istDatum(strava.einst.ab)) ? strava.einst.ab : heute() };
    strava.einst = neu;
    if (!IM_CLAUDE) { stravaEigen.auto = neu.auto; stravaEigen.ab = neu.ab; stravaEigenSpeichern(); zeichneStrava(); return; }
    cloudAuftrag(function () { return coachDoc('strava').set(neu); });
    zeichneStrava();
  }

  function stravaAutoPruefen(erzwingen) {
    if (!stravaVerfuegbar() || (IM_CLAUDE && (!cloud.aktiv || !cloud.bereit)) || !strava.einstGeladen || strava.laedt) return;
    // Erstes Mal: automatisch einschalten, ab heute
    if (!strava.einst) { stravaEinstSetzen(true); return; }
    if (!strava.einst.auto) return;
    if (!erzwingen && Date.now() - (strava.letzteAuto || 0) < STRAVA_ABSTAND_MS) return;
    strava.letzteAuto = Date.now();
    var ab = istDatum(strava.einst.ab) ? strava.einst.ab : heute();
    stravaAbrufen({ ab: ab }).then(function (liste) {
      var neu = liste.filter(function (a) { return a.datum >= ab && !stravaUebernommen(a.id); });
      if (neu.length) stravaUebernehmen(neu.map(function (a) { return a.id; }), neu, true);
    }, function (e) {
      // Still bleiben; die Karte zeigt den Grund, wenn man sie öffnet
      strava.fehler = stravaFehlertext(e);
      zeichneStrava();
    });
  }

  function stravaVerfuegbar() { return IM_CLAUDE ? !!strava.mcp : stravaEigenVerbunden(); }

  function stravaHolen() {
    if (!stravaVerfuegbar() || strava.laedt) return;
    strava.laedt = true;
    strava.fehler = '';
    zeichneStrava();
    stravaAbrufen(null)
      .then(function (liste) {
        strava.liste = liste;
      }, function (e) {
        strava.fehler = stravaFehlertext(e);
      }).then(function () {
        strava.laedt = false;
        zeichneStrava();
      });
  }

  function stravaUebernommen(id) {
    return daten.laeufe.some(function (l) { return l.strava === id || l.id === 'l_strava_' + id; });
  }

  function stravaUebernehmen(ids, quelle, automatisch) {
    var neu = (quelle || strava.liste || []).filter(function (a) { return ids.indexOf(a.id) >= 0 && !stravaUebernommen(a.id); });
    if (!neu.length) return;
    var basis = Date.now();
    aendern(function (d) {
      neu.forEach(function (a, i) {
        var e = {
          id: 'l_strava_' + a.id, strava: a.id, datum: a.datum,
          km: Math.round(a.km * 1000) / 1000, minuten: Math.round(a.minuten * 1000) / 1000, erstellt: basis + i
        };
        // Geplanter Lauf an diesem Tag: dessen Namen übernehmen
        var plan = geplantAm(a.datum);
        if (plan && (plan.art === 'lauf' || plan.art === 'kombi')) e.training = plan.titel;
        d.laeufe.push(e);
      });
    });
    toast(automatisch
      ? (neu.length === 1 ? '1 neuer Lauf von Strava übernommen' : neu.length + ' neue Läufe von Strava übernommen')
      : (neu.length === 1 ? 'Lauf übernommen' : neu.length + ' Läufe übernommen'));
    zeichneStrava();
  }

  function zeichneStrava() {
    var karte = $('#strava-karte');
    if (!karte) return;
    var verfuegbar = IM_CLAUDE ? !!(strava.mcp || !strava.geprueft) : stravaEigenVerbunden();
    zeichneStravaEigen();
    $('#strava-holen').hidden = !verfuegbar;
    $('#strava-holen').disabled = strava.laedt;
    $('#strava-holen').textContent = strava.laedt ? 'Lade Läufe von Strava …' : strava.liste ? 'Neu laden' : 'Läufe von Strava holen';
    $('#strava-nicht').hidden = verfuegbar || !IM_CLAUDE;
    var autoZeile = $('#strava-auto-zeile');
    autoZeile.hidden = !verfuegbar || (IM_CLAUDE && !cloud.aktiv) || !strava.einstGeladen;
    $('#strava-auto').checked = !!(strava.einst && strava.einst.auto);
    $('#strava-auto-info').textContent = strava.einst && strava.einst.auto && istDatum(strava.einst.ab)
      ? 'Übernimmt beim Öffnen der App neue Läufe ab ' + fmtDatum(strava.einst.ab) + '.' : '';
    var status = $('#strava-status');
    status.textContent = strava.fehler;
    status.hidden = !strava.fehler;
    var ul = $('#strava-liste');
    if (!strava.liste) { ul.innerHTML = ''; $('#strava-alle').hidden = true; return; }
    if (!strava.liste.length) {
      ul.innerHTML = '<li class="leer-liste">Bei Strava sind keine Läufe zu finden.</li>';
      $('#strava-alle').hidden = true;
      return;
    }
    var offen = strava.liste.filter(function (a) { return !stravaUebernommen(a.id); });
    $('#strava-alle').hidden = offen.length < 2;
    $('#strava-alle').textContent = 'Alle neuen übernehmen (' + offen.length + ')';
    ul.innerHTML = strava.liste.map(function (a) {
      var drin = stravaUebernommen(a.id);
      var selberTag = !drin && daten.laeufe.some(function (l) { return l.datum === a.datum && !l.strava; });
      return '<li class="strava-lauf' + (drin ? ' drin' : '') + '">' +
        '<div class="strava-text"><strong>' + esc(a.name) + '</strong>' +
        '<span class="zahl">' + esc(fmtDatumListe(a.datum)) + ' · ' + fz(a.km, 2) + ' km · ' + fmtDauer(a.minuten) + ' · ' + fmtPace(a.minuten / a.km) + ' min/km</span>' +
        (selberTag ? '<span class="hinweis-klein">An diesem Tag ist schon ein Lauf eingetragen.</span>' : '') +
        '</div>' +
        (drin ? '<span class="plan-ok">übernommen</span>'
          : '<button type="button" class="knopf-klein plan-start" data-strava-id="' + esc(a.id) + '">Übernehmen</button>') +
        '</li>';
    }).join('');
  }

  function stravaVerbinden() {
    $('#strava-holen').addEventListener('click', stravaHolen);
    $('#strava-auto').addEventListener('change', function (ev) {
      stravaEinstSetzen(ev.target.checked);
      if (ev.target.checked) stravaAutoPruefen(true);
    });
    // Beim Zurückwechseln in die App erneut nachsehen (höchstens alle 10 Minuten)
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') stravaAutoPruefen();
    });
    $('#strava-alle').addEventListener('click', function () {
      stravaUebernehmen((strava.liste || []).map(function (a) { return a.id; }));
    });
    $('#strava-liste').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-strava-id]');
      if (b) stravaUebernehmen([b.dataset.stravaId]);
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
$('#uebung-plus').addEventListener('click', uebungDazu);
$('#kraft-entwurf-liste').addEventListener('click', function (ev) {
  var weg = ev.target.closest('[data-entwurf-weg]'), aendernB = ev.target.closest('[data-entwurf-aendern]');
  if (weg) { entwurf.splice(+weg.dataset.entwurfWeg, 1); entwurfSpeichern(); zeichneEntwurf(); return; }
  if (aendernB) {
    if (kraftAusgefuellt()) { toast('Erst die aktuelle Übung hinzufügen oder leeren'); return; }
    var x = entwurf.splice(+aendernB.dataset.entwurfAendern, 1)[0];
    entwurfSpeichern();
    $('#form-kraft').elements.uebung.value = x.uebung;
    uebernehmeSaetze(x.saetze);
    zeichneVorschlaege();
    zeichneEntwurf();
    $('#form-kraft').elements.uebung.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
});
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
    // Trainingsname: Knöpfe, eigenes Feld, Datumswechsel
    ['kraft', 'lauf'].forEach(function (art) {
      var form = formVon(art);
      $('#training-chips-' + art).addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-training]');
        if (!b) return;
        var feld = form.elements.training;
        trainingManuell[art] = true;
        // Erneutes Antippen hebt die Auswahl auf
        feld.value = trSchluessel(feld.value) === trSchluessel(b.dataset.training) ? '' : b.dataset.training;
        zeichneTraining(art);
      });
      form.elements.training.addEventListener('input', function () {
        trainingManuell[art] = true;
        zeichneTraining(art);
      });
      form.elements.datum.addEventListener('change', function () {
        trainingManuell[art] = false;
        form.elements.training.value = '';
        zeichneTraining(art);
      });
    });
    $('#form-lauf').elements.km.addEventListener('input', zeichneVergleichLauf);
    $('#form-lauf').elements.minuten.addEventListener('input', zeichneVergleichLauf);
    // Übung aus dem letzten Training übernehmen
    $('#vergleich-kraft-inhalt').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-vorlage]');
      var r = b && vergleichVorlagen[b.dataset.vorlage];
      if (!r) return;
      $('#form-kraft').elements.uebung.value = r.name;
      uebernehmeSaetze(r.saetze);
      zeigeFehler('kraft', '');
      zeichneVorschlaege();
      $('#form-kraft').elements.uebung.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('Werte vom letzten Mal übernommen');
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
      ansicht.tagAuswahl = null;
      zeichneWoche();
    });
    // Tag antippen: Tagesansicht; nochmal antippen: ganze Woche
    $('#woche-tage').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-tag]');
      if (!b) return;
      ansicht.tagAuswahl = ansicht.tagAuswahl === b.dataset.tag ? null : b.dataset.tag;
      zeichneWoche();
    });
    $('#woche-alle').addEventListener('click', function () {
      ansicht.tagAuswahl = null;
      zeichneWoche();
    });
    $('#tag-eintragen').addEventListener('click', tagEintragen);

    // Plan selbst ändern: "Ändern" in Woche, Tagesansicht und Coach
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-plan-aendern]');
      if (b) planDialogOeffnen(b.dataset.planAendern);
    });
    $('#tag-plan-neu').addEventListener('click', function () { planDialogOeffnen(ansicht.tagAuswahl); });
    $('#plan-arten').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-planart]');
      if (!b) return;
      planBearbeitung.art = b.dataset.planart;
      var titel = $('#form-plan').elements.titel;
      if (planBearbeitung.art === 'ruhe' && !titel.value.trim()) titel.value = 'Ruhetag';
      planArtZeigen();
    });
    $('#form-plan').addEventListener('submit', planDialogSpeichern);
    $('#plan-dialog-abbrechen').addEventListener('click', planDialogSchliessen);
    $('#plan-dialog').addEventListener('click', function (ev) { if (ev.target.id === 'plan-dialog') planDialogSchliessen(); });
    $('#plan-dialog-entfernen').addEventListener('click', function () {
      var datum = planBearbeitung.datum;
      planDialogSchliessen();
      frage('Plan für ' + fmtDatumListe(datum) + ' entfernen?', 'Entfernen').then(function (ja) {
        if (!ja) return;
        planTagSetzen(datum, null);
        toast('Plan entfernt');
      });
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !$('#plan-dialog').hidden) planDialogSchliessen();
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
    if (!IM_CLAUDE && navigator.clipboard && navigator.clipboard.readText) {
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
      if (server.bekannt && !IM_CLAUDE) abgleich();
      var h = heute();
      if (h !== letzterTag) {
        $$('input[type="date"]').forEach(function (i) { if (i.value === letzterTag) i.value = h; });
        letzterTag = h;
        allesZeichnen();
      }
    });
  }

  /* ==========================================================
     Eigene App (Home-Bildschirm, ohne Claude)
     Coach: über einen eigenen Anthropic-Schlüssel, den die Person
     selbst einträgt. Strava: über eine eigene Strava-API-App.
     Alles bleibt auf diesem Gerät.
     ========================================================== */

  var KEY_API = 'training.apikey';
  var KEY_STRAVA = 'training.strava';
  var COACH_MODELL = 'claude-sonnet-5-5';

  function lokalLesen(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lokalSchreiben(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  // Gleiche Form wie Claudes "sample": sample(eingabe, {onText, signal})
  function apiSample(schluessel) {
    return function (eingabe, opt) {
      opt = opt || {};
      var turns = typeof eingabe === 'string' ? [{ role: 'user', content: eingabe }] : eingabe;
      return fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: opt.signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': schluessel,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({ model: COACH_MODELL, max_tokens: 4000, stream: true, messages: turns })
      }).then(function (res) {
        if (!res.ok) {
          return res.text().then(function (t) {
            var msg = '';
            try { msg = JSON.parse(t).error.message || ''; } catch (e) {}
            var code = res.status === 401 || res.status === 403 ? 'api_key'
              : res.status === 429 ? 'rate_limited'
              : res.status === 400 && /credit|balance|billing/i.test(msg) ? 'guthaben'
              : res.status === 400 ? 'invalid_request'
              : 'upstream_error';
            throw { code: code, message: msg };
          });
        }
        var text = '';
        var leser = res.body.getReader(), dec = new TextDecoder(), puffer = '';
        var lesen = function () {
          return leser.read().then(function (r) {
            if (r.done) return { text: text, truncated: false };
            puffer += dec.decode(r.value, { stream: true });
            var zeilen = puffer.split('\n');
            puffer = zeilen.pop();
            zeilen.forEach(function (z) {
              if (z.indexOf('data:') !== 0) return;
              var ev;
              try { ev = JSON.parse(z.slice(5)); } catch (e) { return; }
              if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') {
                text += ev.delta.text;
                if (opt.onText) opt.onText({ text: text, delta: ev.delta.text });
              } else if (ev.type === 'error') {
                throw { code: ev.error && ev.error.type === 'overloaded_error' ? 'upstream_error' : 'upstream_error', text: text };
              }
            });
            return lesen();
          });
        };
        return lesen();
      }, function (e) {
        if (e && e.name === 'AbortError') throw { code: 'cancelled' };
        if (e && e.code) throw e;
        throw { code: 'netz' };
      }).catch(function (e) {
        if (e && e.name === 'AbortError') throw { code: 'cancelled', text: '' };
        throw e;
      });
    };
  }

  function coachEigenStarten() {
    var k = lokalLesen(KEY_API);
    coach.sample = k ? apiSample(k) : null;
    coach.aus = false;
    coach.geprueft = true;
    zeichneCoach();
  }

  function coachEigenVerbinden() {
    $('#form-schluessel').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var feld = ev.target.elements.schluessel;
      var k = feld.value.trim();
      if (!/^sk-ant-/.test(k)) { $('#schluessel-fehler').textContent = 'Der Schlüssel beginnt mit sk-ant-. Bitte vollständig einfügen.'; $('#schluessel-fehler').hidden = false; return; }
      $('#schluessel-fehler').hidden = true;
      feld.value = '';
      lokalSchreiben(KEY_API, k);
      coachEigenStarten();
      toast('Coach eingerichtet');
    });
    $('#schluessel-weg').addEventListener('click', function () {
      frage('Schlüssel für den Coach von diesem Gerät entfernen?', 'Entfernen').then(function (ja) {
        if (!ja) return;
        lokalSchreiben(KEY_API, null);
        coach.verlauf = [];
        coachEigenStarten();
      });
    });
  }

  /* ---------- Strava direkt (eigene Strava-API-App) ---------- */

  var stravaEigen = {}; // {clientId, clientSecret, access, refresh, laeuft, auto, ab}

  function stravaEigenLaden() {
    try { stravaEigen = JSON.parse(lokalLesen(KEY_STRAVA) || 'null'); } catch (e) { stravaEigen = null; }
    if (!stravaEigen || typeof stravaEigen !== 'object') stravaEigen = {};
  }
  function stravaEigenSpeichern() { lokalSchreiben(KEY_STRAVA, JSON.stringify(stravaEigen)); }
  function stravaEigenVerbunden() { return !!(stravaEigen && stravaEigen.refresh); }
  function stravaRueckweg() { return location.origin + location.pathname; }

  function stravaToken(felder) {
    var body = new URLSearchParams();
    Object.keys(felder).forEach(function (k) { body.append(k, felder[k]); });
    return fetch('https://www.strava.com/oauth/token', { method: 'POST', body: body }).then(function (res) {
      if (res.status === 400 || res.status === 401) throw { code: 'strava_auth' };
      if (!res.ok) throw { code: 'upstream_error' };
      return res.json();
    }, function () { throw { code: 'netz' }; }).then(function (j) {
      if (!j || !j.access_token) throw { code: 'strava_auth' };
      stravaEigen.access = j.access_token;
      stravaEigen.refresh = j.refresh_token || stravaEigen.refresh;
      stravaEigen.laeuft = Number(j.expires_at) || 0;
      stravaEigenSpeichern();
    });
  }

  function stravaCodeEinloesen(code) {
    if (!stravaEigen.clientId || !stravaEigen.clientSecret) return Promise.reject({ code: 'strava_daten' });
    return stravaToken({ client_id: stravaEigen.clientId, client_secret: stravaEigen.clientSecret, code: code, grant_type: 'authorization_code' })
      .then(function () {
        if (!istDatum(stravaEigen.ab)) { stravaEigen.ab = heute(); stravaEigen.auto = true; stravaEigenSpeichern(); }
        strava.einst = { auto: !!stravaEigen.auto, ab: stravaEigen.ab };
        strava.einstGeladen = true;
      });
  }

  function stravaGueltigerToken() {
    if (stravaEigen.access && stravaEigen.laeuft * 1000 > Date.now() + 60000) return Promise.resolve(stravaEigen.access);
    return stravaToken({ client_id: stravaEigen.clientId, client_secret: stravaEigen.clientSecret, refresh_token: stravaEigen.refresh, grant_type: 'refresh_token' })
      .then(function () { return stravaEigen.access; });
  }

  // Gleiche Rückgabe wie stravaAbbilden: [{id, name, datum, km, minuten}]
  function stravaEigenAbrufen(eingabe) {
    return stravaGueltigerToken().then(function (token) {
      var url = 'https://www.strava.com/api/v3/athlete/activities?per_page=50';
      if (eingabe && eingabe.ab) url += '&after=' + Math.floor(textDatum(eingabe.ab).getTime() / 1000 - 86400);
      return fetch(url, { headers: { Authorization: 'Bearer ' + token } }).then(function (res) {
        if (res.status === 401) throw { code: 'strava_auth' };
        if (res.status === 429) throw { code: 'rate_limited' };
        if (!res.ok) throw { code: 'upstream_error' };
        return res.json();
      }, function () { throw { code: 'netz' }; });
    }).then(function (liste) {
      if (!Array.isArray(liste)) return [];
      return liste.filter(function (a) {
        var t = a && (a.sport_type || a.type);
        return t === 'Run' || t === 'TrailRun' || t === 'VirtualRun';
      }).map(function (a) {
        return {
          id: String(a.id || ''), name: typeof a.name === 'string' ? a.name.slice(0, 80) : 'Lauf',
          datum: typeof a.start_date_local === 'string' ? a.start_date_local.slice(0, 10) : '',
          km: Number(a.distance) / 1000, minuten: Number(a.moving_time || a.elapsed_time) / 60
        };
      }).filter(function (a) { return /^\d{1,30}$/.test(a.id) && istDatum(a.datum) && a.km > 0 && a.km < 1000 && a.minuten > 0; });
    });
  }

  function zeichneStravaEigen() {
    var box = $('#strava-einrichten');
    if (!box) return;
    var verbunden = stravaEigenVerbunden();
    box.hidden = IM_CLAUDE || verbunden;
    $('#strava-trennen').hidden = IM_CLAUDE || !verbunden;
    var f = $('#form-strava');
    if (!IM_CLAUDE && !verbunden) {
      if (!f.elements.clientId.value && stravaEigen.clientId) f.elements.clientId.value = stravaEigen.clientId;
      $('#strava-code-zeile').hidden = !stravaEigen.wartet;
    }
  }

  function stravaEigenVerbinden() {
    $('#strava-domain').textContent = location.hostname;
    $('#form-strava').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target.elements;
      var id = f.clientId.value.trim(), geheim = f.clientSecret.value.trim();
      var fehler = $('#strava-einricht-fehler');
      if (!/^\d{1,12}$/.test(id) || geheim.length < 20) {
        fehler.textContent = 'Bitte Client-ID (nur Ziffern) und Client-Secret von strava.com/settings/api einfügen.';
        fehler.hidden = false;
        return;
      }
      fehler.hidden = true;
      stravaEigen.clientId = id;
      stravaEigen.clientSecret = geheim;
      stravaEigen.wartet = true;
      stravaEigenSpeichern();
      location.href = 'https://www.strava.com/oauth/authorize?client_id=' + encodeURIComponent(id) +
        '&response_type=code&approval_prompt=auto&scope=activity:read_all&state=training&redirect_uri=' + encodeURIComponent(stravaRueckweg());
    });
    $('#strava-code-los').addEventListener('click', function () {
      var roh = $('#strava-code').value.trim();
      var m = roh.match(/code=([A-Za-z0-9]+)/);
      var code = m ? m[1] : roh;
      if (!/^[A-Za-z0-9]{10,100}$/.test(code)) { toast('Bitte den Code vollständig einfügen'); return; }
      stravaEigenAbschliessen(code);
    });
    $('#strava-trennen').addEventListener('click', function () {
      frage('Strava auf diesem Gerät trennen? Übernommene Läufe bleiben.', 'Trennen').then(function (ja) {
        if (!ja) return;
        var token = stravaEigen.access;
        if (token) fetch('https://www.strava.com/oauth/deauthorize', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }).catch(function () {});
        stravaEigen = { clientId: stravaEigen.clientId };
        stravaEigenSpeichern();
        strava.liste = null;
        strava.einst = null;
        zeichneStrava();
      });
    });
    $('#strava-code-kopieren').addEventListener('click', function () {
      var t = $('#strava-code-anzeige').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast('Kopiert'); }, function () {});
    });
  }

  function stravaEigenAbschliessen(code) {
    strava.fehler = '';
    stravaCodeEinloesen(code).then(function () {
      stravaEigen.wartet = false;
      stravaEigenSpeichern();
      $('#strava-code').value = '';
      toast('Strava verbunden');
      zeichneStrava();
      stravaAutoPruefen(true);
    }, function (e) {
      strava.fehler = stravaFehlertext(e);
      zeichneStrava();
    });
  }

  // Rückkehr von Strava mit ?code=...
  function stravaRueckkehrPruefen() {
    var p = new URLSearchParams(location.search);
    if (p.get('state') !== 'training' || (!p.get('code') && !p.get('error'))) return;
    history.replaceState(null, '', stravaRueckweg());
    zeigeTab('eintragen');
    setzeArt('lauf');
    if (p.get('error')) { strava.fehler = 'Strava wurde nicht freigegeben.'; zeichneStrava(); return; }
    var code = p.get('code');
    if (stravaEigen.clientSecret) { stravaEigenAbschliessen(code); return; }
    // Seite wurde außerhalb der Home-Bildschirm-App geöffnet: Code zum Übertragen zeigen
    $('#strava-code-box').hidden = false;
    $('#strava-code-anzeige').textContent = code;
  }

  function eigenStarten() {
    coachEigenVerbinden();
    coachEigenStarten();
    stravaEigenLaden();
    stravaEigenVerbinden();
    if (stravaEigenVerbunden()) {
      strava.einst = { auto: !!stravaEigen.auto, ab: istDatum(stravaEigen.ab) ? stravaEigen.ab : heute() };
    }
    strava.einstGeladen = true;
    strava.geprueft = true;
    stravaRueckkehrPruefen();
    zeichneStrava();
    stravaAutoPruefen();
    var d = browserDiktat();
    if (d) mikroEinrichten(d);
    var v = browserVorlesen();
    if (v) vorlesenEinrichten(v);
  }

  /* ==========================================================
     Start
     ========================================================== */

  function start() {
    laden();
    entwurfLaden();
    coachLaden();
    sitzungLaden();
    zeichneDesigns();
    var h = heute();
    $$('input[type="date"]').forEach(function (i) { i.value = h; });
    verbinden();
    zeichneEntwurf();
    coachVerbinden();
    sitzungVerbinden();
    stravaVerbinden();
    if (sitzung) { zeichneSitzung(); sitzungTaktStarten(); }
    setzeArt('kraft');
    zeigeTab('eintragen');

    // Speicher möglichst vor automatischem Löschen schützen (wo unterstützt)
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(function () {});
    }

    if (IM_CLAUDE) {
      // Als Seite in Claude: Datenbank im Claude-Account nutzen
      syncHinweis('Verbinde mit deinem Claude-Account …');
      Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
        var db = r[0], user = r[1];
        if (!db || !user) { syncHinweis(''); statusZeichnen(); return; }
        return user.id().then(function (uid) {
          if (uid) cloudStart(db, uid);
          else { syncHinweis('Melde dich bei Claude an, damit deine Einträge gespeichert werden.'); statusZeichnen(); }
        });
      }).catch(function () { syncHinweis(''); });
      // Auf dem Mac: Knopf zum Installieren als eigene App
      window.claude.use('sample').then(function (s) {
        coach.sample = s;
        coach.geprueft = true;
        if (ansicht.tab === 'coach') zeichneCoach();
      }, function () { coach.geprueft = true; });
      // Sprechen (nur Mac-App und Chrome) und Vorlesen
      // Wo Claude es nicht anbietet (iPhone, Safari), übernimmt der Browser
      window.claude.use('dictation').then(function (d) {
        var m = d || browserDiktat();
        if (m) mikroEinrichten(m);
      }, function () {
        var m = browserDiktat();
        if (m) mikroEinrichten(m);
      });
      window.claude.use('tts').then(function (t) {
        var v = t || browserVorlesen();
        if (v) vorlesenEinrichten(v);
      }, function () {
        var v = browserVorlesen();
        if (v) vorlesenEinrichten(v);
      });
      window.claude.use('mcp').then(function (m) {
        strava.mcp = m;
        strava.geprueft = true;
        zeichneStrava();
        stravaAutoPruefen();
      }, function () { strava.geprueft = true; zeichneStrava(); });
      window.claude.use('desktop').then(function (desktop) {
        if (!desktop || !desktop.install) return;
        return desktop.install.state().then(function (s) {
          if (s !== 'available') return;
          var b = $('#als-app');
          b.hidden = false;
          b.onclick = function () {
            desktop.install.request().then(function (r) {
              if (r === 'installed') toast('Wird als App installiert');
            }, function () {});
          };
        });
      }).catch(function () {});
      return;
    }

    // Eigene App: Coach mit eigenem Schlüssel, Strava direkt, Sprache vom Gerät
    eigenStarten();

    // Mac-Server suchen; wenn vorhanden, regelmäßig abgleichen
    abgleich();
    window.addEventListener('focus', function () { if (server.bekannt) abgleich(); });
    setInterval(function () {
      if (server.bekannt) abgleich();
    }, ABGLEICH_MS);

    if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      var hatteSteuerung = !!navigator.serviceWorker.controller, neuGeladen = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        // Neue Fassung aktiv: einmal neu laden, damit sie sofort gilt
        if (hatteSteuerung && !neuGeladen) { neuGeladen = true; location.reload(); }
      });
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) {
        document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') r.update().catch(function () {}); });
      }).catch(function () {});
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
