/* Gerçek maç verisi: 365Scores'un herkese açık servisinden (webws.365scores.com) bugünün maçları,
   skor ve saniyeli maç saati, takım istatistikleri, önemli olaylar, konumlu şut haritası ve Bet365 oranları.
   app.js bu modülü sim.js ile aynı arayüzle kullanır (MP.live). Piyasada olmayan bahislerin oranı, gerçek
   oranlara uydurulan bir Poisson modelinden hesaplanır ve arayüzde ≈ ile ayrılır. */
(function (G) {
  'use strict';
  const MP = G.MP || (G.MP = {});
  const SIM = MP.sim;
  if (!SIM) return;
  const API = 'https://webws.365scores.com/web/';
  let TZ = 'Europe/Istanbul';
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (z && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(z)) TZ = z;
  } catch (e) {}
  // userCountryId=1: 365Scores oranları (Bet365) yalnızca bazı ülke ayarlarında yayınlıyor
  const qs = () => 'appTypeId=5&langId=1&timezoneName=' + encodeURIComponent(TZ) + '&userCountryId=1';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pad = (n) => (n < 10 ? '0' : '') + n;

  // c: 365Scores yarışma kimliği
  const LEAGUES = [
    { id: 'tur.1', c: 78, name: 'Süper Lig', flag: 'tr' },
    { id: 'tur.2', c: 81, name: '1. Lig', flag: 'tr' },
    { id: 'eng.1', c: 7, name: 'Premier League', flag: 'en' },
    { id: 'esp.1', c: 11, name: 'LaLiga', flag: 'es' },
    { id: 'ita.1', c: 17, name: 'Serie A', flag: 'it' },
    { id: 'ger.1', c: 25, name: 'Bundesliga', flag: 'de' },
    { id: 'fra.1', c: 35, name: 'Ligue 1', flag: 'fr' },
    { id: 'uefa.champions', c: 572, name: 'Şampiyonlar Ligi', flag: 'eu' },
    { id: 'uefa.europa', c: 573, name: 'Avrupa Ligi', flag: 'eu' },
    { id: 'uefa.europa.conf', c: 7685, name: 'Konferans Ligi', flag: 'eu' },
    { id: 'ned.1', c: 57, name: 'Eredivisie', flag: 'nl' },
    { id: 'por.1', c: 73, name: 'Liga Portugal', flag: 'pt' },
    { id: 'eng.2', c: 1, name: 'Championship', flag: 'en' },
    { id: 'ger.2', c: 26, name: '2. Bundesliga', flag: 'de' },
    { id: 'bel.1', c: 98, name: 'Belçika Pro Lig', flag: 'be' },
    { id: 'sco.1', c: 61, name: 'İskoçya Premiership', flag: 'sco' }
  ];
  const LG = {}, LC = {};
  LEAGUES.forEach((L, i) => {
    L.idx = i;
    LG[L.id] = L;
    LC[L.c] = L;
  });
  const COMPS = LEAGUES.map((L) => L.c).join(',');
  // lig başına takım ortalamaları (maç başına): şut, isabetli, korner, faul, kart, ofsayt
  const PRI = { shots: 12.4, sot: 4.3, cor: 4.9, fouls: 11.4, cards: 2.1, offs: 1.8 };
  const PRL = { 'tur.1': { fouls: 13.4, cards: 2.7 }, 'tur.2': { fouls: 13.8, cards: 2.8 }, 'esp.1': { fouls: 12.6, cards: 2.5 }, 'ita.1': { fouls: 12.8, cards: 2.3 }, 'por.1': { fouls: 13.6, cards: 2.6 } };

  /* ---------- takımlar ---------- */
  // Türk kulüpleri: ad parçası → Türkçe ad, kısaltma, renkler
  const TRT = [
    ['galatasaray', 'Galatasaray', 'GS', '#a90432', '#fdb912'], ['fenerbahce', 'Fenerbahçe', 'FB', '#163962', '#ffed00'],
    ['besiktas', 'Beşiktaş', 'BJK', '#16181a', '#ffffff'], ['trabzonspor', 'Trabzonspor', 'TS', '#7b1631', '#5aa6e0'],
    ['basaksehir', 'Başakşehir', 'İBFK', '#ff6600', '#0b1f4a'], ['goztepe', 'Göztepe', 'GÖZ', '#ffd200', '#d71920'],
    ['kasimpasa', 'Kasımpaşa', 'KAS', '#1d3d8f', '#ffffff'], ['eyupspor', 'Eyüpspor', 'EYP', '#6a2c91', '#ffd200'],
    ['rizespor', 'Çaykur Rizespor', 'RİZ', '#00843d', '#005ca9'], ['genclerbirligi', 'Gençlerbirliği', 'GEN', '#d3122f', '#16181a'],
    ['erzurum', 'Erzurumspor FK', 'ERZ', '#1c63b7', '#ffffff'], ['corum', 'Çorum FK', 'ÇOR', '#d3122f', '#16181a'],
    ['gaziantep', 'Gaziantep FK', 'GFK', '#d3122f', '#16181a'], ['kocaelispor', 'Kocaelispor', 'KOC', '#00843d', '#16181a'],
    ['konyaspor', 'Konyaspor', 'KON', '#1f9a3a', '#ffffff'], ['samsunspor', 'Samsunspor', 'SAM', '#e30a17', '#ffffff'],
    ['alanyaspor', 'Alanyaspor', 'ALA', '#f39200', '#00843d'], ['amed', 'Amedspor', 'AMD', '#00843d', '#d3122f'],
    ['antalyaspor', 'Antalyaspor', 'ANT', '#e30a17', '#ffffff'], ['kayserispor', 'Kayserispor', 'KAY', '#ffd200', '#d3122f'],
    ['sivasspor', 'Sivasspor', 'SİV', '#d3122f', '#ffffff'], ['hatayspor', 'Hatayspor', 'HTY', '#8b1e3f', '#ffffff'],
    ['bodrum', 'Bodrumspor', 'BOD', '#00843d', '#ffffff'], ['pendikspor', 'Pendikspor', 'PEN', '#e30a17', '#ffffff'],
    ['bandirmaspor', 'Bandırmaspor', 'BAN', '#e30a17', '#0b4ea2'], ['igdir', 'Iğdır FK', 'IĞD', '#0b4ea2', '#ffffff'],
    ['manisa', 'Manisa FK', 'MAN', '#0b1f4a', '#ffffff'], ['sakaryaspor', 'Sakaryaspor', 'SAK', '#00843d', '#16181a'],
    ['keciorengucu', 'Keçiörengücü', 'KEÇ', '#6a2c91', '#ffffff'], ['bursaspor', 'Bursaspor', 'BUR', '#1f9a3a', '#ffffff'],
    ['umraniye', 'Ümraniyespor', 'ÜMR', '#d3122f', '#ffffff'], ['istanbulspor', 'İstanbulspor', 'İST', '#ffd200', '#16181a'],
    // renk verilmeyenlerde 365Scores'un rengi kullanılır
    ['karagumruk', 'Fatih Karagümrük', 'FKG', '#d3122f', '#16181a'], ['muglaspor', 'Muğlaspor', 'MUĞ'], ['sariyer', 'Sarıyer', 'SAR'],
    ['vanspor', 'Vanspor FK', 'VAN'], ['boluspor', 'Boluspor', 'BOL', '#d3122f', '#ffffff'], ['erokspor', 'Esenler Erokspor', 'ERO'],
    ['mardin', 'Mardin 1969', 'MAR'], ['batman', 'Batman Petrolspor', 'BAT'], ['adanademir', 'Adana Demirspor', 'ADS', '#0b4ea2', '#5aa6e0']
  ];
  const TRMAP = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
  const fold = (s) =>
    String(s || '')
      .toLocaleLowerCase('tr-TR')
      .replace(/[çğıöşüâîû]/g, (c) => TRMAP[c])
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  function trOf(c) {
    if (Number(c.countryId) !== 12) return null;
    const n = fold(c.name);
    for (const r of TRT) if (n.indexOf(r[0]) >= 0) return r;
    return null;
  }
  // 365Scores'taki İngilizce adı Türkçe yazılan takımlar
  const TRN = { 'Bayern Munich': 'Bayern Münih', 'FC Bayern Munich': 'Bayern Münih', '1. FC Köln': 'Köln', 'FC Koln': 'Köln', 'FC Cologne': 'Köln', 'Inter Milan': 'Inter', Internazionale: 'Inter' };
  const hx = (h) => (/^#?[0-9a-f]{6}$/i.test(h || '') ? '#' + String(h).replace('#', '').toLowerCase() : '');
  function hashCol(s) {
    const P = [['#c8102e', '#ffffff'], ['#0b4ea2', '#ffffff'], ['#1f9a3a', '#ffffff'], ['#f2c200', '#16181a'], ['#6a2c91', '#ffffff'], ['#e86a10', '#16181a'], ['#14a3c7', '#ffffff'], ['#8b1e3f', '#f0bc42']];
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return P[Math.abs(h) % P.length];
  }
  const logoOf = (c) => (c.id ? 'https://imagecache.365scores.com/image/upload/f_png,w_64,h_64,c_limit,q_auto:eco,dpr_2,d_Competitors:default1.png/v' + (Number(c.imageVersion) || 1) + '/Competitors/' + Number(c.id) : '');
  const PFX = /^(fc|ac|as|sc|sv|vfb|vfl|tsg|rb|sk|kv|kaa|rsc|afc|cf|cd|ud|sd|rc|ca|club|1)$/i;
  function codeOf(c, name) {
    const s = String(c.symbolicName || '').trim();
    if (/^[A-Za-z0-9]{2,4}$/.test(s)) return s.toLocaleUpperCase('tr-TR');
    const w = name.split(/[\s.\-]+/).filter((x) => x && !PFX.test(x));
    return (w[0] || name).replace(/[^A-Za-zÇĞİÖŞÜçğıöşü0-9]/g, '').slice(0, 3).toLocaleUpperCase('tr-TR') || 'TAK';
  }
  function altCode(name) {
    const w = name.split(/\s+/).filter((x) => x && !PFX.test(x));
    return (w.length > 1 ? w[0][0] + w[1].slice(0, 2) : name.slice(0, 3)).toLocaleUpperCase('tr-TR');
  }
  function team(c, lg) {
    const raw = String(c.name || c.shortName || 'Takım');
    const tr = trOf(c);
    let c1, c2;
    if (tr && tr[3]) {
      c1 = tr[3];
      c2 = tr[4];
    } else {
      const a = hx(c.color), b = hx(c.awayColor);
      if (!a || a === '#d9d9d9') [c1, c2] = hashCol(raw);
      else {
        c1 = a;
        c2 = b && b !== a ? b : a === '#ffffff' ? '#16181a' : '#ffffff';
      }
    }
    const name = tr ? tr[1] : TRN[raw] || raw;
    return { id: String(c.id), lg, raw, name, code: tr ? tr[2] : codeOf(c, name), c1, c2, logo: logoOf(c), form: 0 };
  }
  // sim.js ile aynı forma rengi seçimi (çimle ve rakiple karışmasın)
  function rgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  function cdist(a, b) {
    const A = rgb(a), B = rgb(b);
    return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
  }
  const TURF = '#2d7f3e';
  const kit = (t) => (cdist(t.c1, TURF) < 95 ? t.c2 : t.c1);
  function kits(h, a) {
    const hc = kit(h);
    let ac = kit(a);
    if (cdist(hc, ac) < 120) ac = ac === a.c1 ? a.c2 : a.c1;
    if (cdist(hc, ac) < 120 || cdist(ac, TURF) < 95) ac = cdist(hc, '#f4f4f4') > 200 ? '#f4f4f4' : '#161616';
    return [hc, ac];
  }

  /* ---------- ağ ---------- */
  const NET = { ok: 0, err: 0, errN: 0, busy: 0, started: false, firstDone: false, lastErr: '' };
  async function getJSON(path, ms) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const tm = setTimeout(() => ctl && ctl.abort(), ms || 15000);
    NET.busy++;
    try {
      const r = await fetch(API + path + (path.indexOf('?') >= 0 ? '&' : '?') + qs(), { cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      NET.ok = Date.now();
      NET.errN = 0;
      return j;
    } catch (e) {
      NET.err = Date.now();
      NET.errN++;
      const msg = String((e && e.message) || '');
      NET.lastErr = e && e.name === 'AbortError' ? 'zaman aşımı' : /^HTTP \d+/.test(msg) ? msg : e instanceof SyntaxError ? 'bozuk yanıt' : 'bağlantı kurulamadı';
      throw e;
    } finally {
      clearTimeout(tm);
      NET.busy--;
    }
  }

  /* ---------- durum çözümleme ---------- */
  const VOID = /postpon|cancel|abandon|annul|walkover|awarded/i;
  function dispMin(s) {
    const m = /^(\d+)'?(?:\s*\+\s*(\d+))?/.exec(String(s || '').trim());
    return m ? { b: +m[1], x: m[2] ? +m[2] : 0 } : null;
  }
  const minStr = (b, x) => b + (x ? '+' + x : '') + "'";
  function parseStatus(g) {
    g = g || {};
    const grp = Number(g.statusGroup) || 0;
    const tx = String(g.statusText || ''), txt = tx + ' ' + String(g.shortStatusText || '');
    const sid = Number(g.statusId) || 0;
    const gt = Number(g.gameTime);
    const dm = dispMin(g.gameTimeDisplay) || (gt > 0 ? { b: Math.floor(gt), x: 0 } : { b: 0, x: 0 });
    const o = { grp, name: tx, b: dm.b, x: dm.x, et: false, void: VOID.test(txt), pen: false, aet: false, pg: null };
    if (o.void) o.ph = 'FT';
    else if (grp === 4 || (grp !== 2 && grp !== 3 && /ended|final|after/i.test(txt))) {
      o.ph = 'FT';
      o.aet = /after|aet|extra|penalt/i.test(txt);
    } else if (grp === 3) {
      const etx = /extra|\bET\b|penalt|overtime/i.test(txt) || (gt > 95 && !/2nd half/i.test(txt));
      if (/penalt/i.test(txt)) {
        o.ph = 'HT';
        o.et = o.pen = true;
      } else if (sid === 7 || /half ?time|^HT$|break|interval|before/i.test(tx)) {
        o.ph = 'HT';
        o.et = etx;
      } else if (etx) {
        o.ph = '2H';
        o.et = true;
      } else o.ph = sid === 8 || /2nd half/i.test(txt) || (gt > 45 && !/1st half/i.test(txt)) ? '2H' : '1H';
    } else o.ph = 'pre';
    const live = o.ph === '1H' || o.ph === '2H';
    o.min = live ? Math.max(1, o.b + o.x) : o.ph === 'HT' ? (o.et ? 90 : 45) : o.ph === 'FT' ? 90 : 0;
    o.disp = live ? minStr(Math.max(1, o.b), o.x) : o.ph === 'HT' ? (o.pen ? 'Pen.' : o.et ? 'Ara' : 'DA') : o.ph === 'FT' ? (o.void ? (/postpon|delay/i.test(txt) ? 'Ert.' : 'İpt.') : o.aet ? 'UZ' : 'MS') : '';
    o.rank = o.ph === 'pre' ? 0 : o.ph === '1H' ? 1 : o.ph === 'HT' ? (o.et ? 4 : 2) : o.ph === '2H' ? (o.et ? 5 : 3) : 9;
    o.ord = o.rank * 1000 + o.min;
    // saniyeli saat yalnız maç ayrıntısında gelir
    const pg = g.preciseGameTime;
    if (live && pg && Number.isFinite(Number(pg.minutes))) o.pg = { sec: Number(pg.minutes) * 60 + (Number(pg.seconds) || 0), run: !!pg.autoProgress };
    return o;
  }

  /* ---------- istatistik ---------- */
  const SID = {
    10: 'pos', 76: 'xg', 3: 'shots', 4: 'sot', 5: 'offt', 6: 'blk', 8: 'cor', 9: 'offs', 12: 'fouls', 1: 'yc', 2: 'rc', 23: 'saves', 21: 'pas', 19: 'apas',
    13: 'fk', 15: 'thr', 14: 'gk', 11: 'att', 52: 'crs', 51: 'tk', 41: 'int', 40: 'clr', 29: 'subs', 25: 'post', 24: 'bigc', 146: 'sib', 46: 'kp'
  };
  const SNAME = { 'dangerous attacks': 'dang' };
  const CK = ['goals', 'shots', 'sot', 'offt', 'blk', 'cor', 'fouls', 'yc', 'rc', 'offs', 'saves', 'pas', 'apas', 'tk', 'etk', 'int', 'clr', 'crs', 'acrs', 'pkg', 'pks', 'subs', 'pens', 'xg', 'att', 'dang', 'fk', 'thr', 'gk', 'post', 'bigc', 'sib', 'kp', 'pos'];
  function parseStats(arr, hid, aid) {
    const o = [{}, {}];
    if (!Array.isArray(arr)) return o;
    for (const x of arr) {
      if (!x || typeof x !== 'object') continue;
      const T = String(x.competitorId) === hid ? 0 : String(x.competitorId) === aid ? 1 : -1;
      if (T < 0) continue;
      const k = SID[x.id] || SNAME[String(x.name || '').toLowerCase()];
      if (!k) continue;
      const v = String(x.value == null ? '' : x.value);
      const fr = /^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/.exec(v);
      if (fr) {
        if (k === 'crs') {
          o[T].crs = +fr[2];
          o[T].acrs = +fr[1];
        } else if (k === 'tk') {
          o[T].tk = +fr[2];
          o[T].etk = +fr[1];
        } else o[T][k] = +fr[1];
        continue;
      }
      const n = parseFloat(v.replace(',', '.'));
      if (Number.isFinite(n)) o[T][k] = n;
    }
    return o;
  }
  function cnt() {
    const o = {};
    CK.forEach((k) => (o[k] = [0, 0]));
    return o;
  }

  /* ---------- oranlar ---------- */
  // 365Scores bahis türü → uygulamadaki pazar (alt/üst için istatistik ve dönem)
  const LT = { 1: '1x2', 14: 'dc', 3: 'ou:goals:0', 12: 'btts', 5: 'ht', 9: 'ou:goals:1', 137: 'ou:cor:0', 139: 'ou:sot:0', 141: 'ou:cards:0' };
  const PK = { Over: 'Üst', Under: 'Alt', Yes: 'Var', No: 'Yok' };
  function parseLines(lines) {
    const out = {};
    let prov = '';
    for (const l of Array.isArray(lines) ? lines : []) {
      if (!l || typeof l !== 'object' || l.isConcluded) continue;
      const lt = LT[l.lineTypeId];
      if (!lt) continue;
      let key = lt;
      if (lt.indexOf('ou:') === 0) {
        const L = parseFloat(l.internalOptionValue);
        if (!(L > 0 && L < 60 && Math.abs((L % 1) - 0.5) < 1e-9)) continue;
        key = lt + ':' + L;
      }
      const o = {};
      let n = 0;
      for (const op of Array.isArray(l.options) ? l.options : []) {
        const v = op && op.rate && Number(op.rate.decimal);
        if (!(v > 1 && v < 1000)) continue;
        o[PK[op.name] || String(op.name)] = v;
        n++;
      }
      if (n < 2) continue;
      // marjı akla yatkın olmayan (eksik ya da askıdaki) çizgiler alınmaz; çifte şansta kesinleşen seçenek fiyatsız gelir
      const s = Object.keys(o).reduce((a, k) => a + 1 / o[k], 0) / (lt === 'dc' ? 2 : 1);
      if (!(lt === 'dc' && n === 2) && !(s > 0.98 && s < 1.35)) continue;
      out[key] = o;
      if (!prov && l.bookmaker && l.bookmaker.name) prov = String(l.bookmaker.name);
    }
    return { lines: out, prov: prov || 'Bet365' };
  }
  const ODDS_AGE = { live: 150e3, pre: 45 * 60e3 };
  function oddsSrcs(m, live, now) {
    const ph = live ? 'live' : 'pre';
    return [m.oddsGame, m.oddsDay].filter((O) => O && O.ph === ph && now - O.at < ODDS_AGE[ph] && !(live && m.scAt > O.sigAt - 3000)).sort((a, b) => b.at - a.at);
  }
  // model için ana oranlar: maç sonucu ve dengeye en yakın gol çizgisi
  function fitSrc(m, live, now) {
    const X = oddsSrcs(m, live, now);
    if (!X.length) return null;
    const r = { prov: X[0].prov, h: 0, d: 0, a: 0, line: 0, ov: 0, un: 0, state: null, sig: '', sigAt: 0 };
    for (const O of X) {
      const l = O.lines['1x2'];
      if (l && l['1'] && l.X && l['2']) {
        r.h = l['1'];
        r.d = l.X;
        r.a = l['2'];
        r.state = O.state;
        r.sigAt = O.sigAt;
        break;
      }
    }
    for (const O of X) {
      let best = null;
      for (const k in O.lines) {
        const mm = /^ou:goals:0:(\d+\.5)$/.exec(k);
        const L = O.lines[k];
        if (!mm || !(L['Üst'] > 1 && L.Alt > 1)) continue;
        const d = Math.abs(L['Üst'] - L.Alt);
        if (!best || d < best.d) best = { d, line: +mm[1], ov: L['Üst'], un: L.Alt };
      }
      if (best) {
        r.line = best.line;
        r.ov = best.ov;
        r.un = best.un;
        if (!r.state) {
          r.state = O.state;
          r.sigAt = O.sigAt;
        }
        break;
      }
    }
    if (!r.h && !r.line) return null;
    r.sig = [r.h, r.d, r.a, r.line, r.ov, r.un].join(',');
    return r;
  }

  /* ---------- Poisson modeli (sim.js ile aynı yapı) ---------- */
  function remain(ph, mn) {
    switch (ph) {
      case 'pre':
        return [1, 47.5 / 97.5];
      case '1H': {
        const r1 = Math.max(0.25, 47.5 - mn);
        return [(r1 + 50) / 97.5, r1 / 97.5];
      }
      case 'HT':
        return [50 / 97.5, 0];
      case '2H':
        return [Math.max(0.25, 95 - mn) / 97.5, 0];
      default:
        return [0, 0];
    }
  }
  const redF = (red, T) => Math.pow(0.6885, red[T]) * Math.pow(1.236, red[1 - T]);
  function pois(mu, n) {
    const p = [Math.exp(-mu)];
    for (let i = 1; i <= n; i++) p[i] = (p[i - 1] * mu) / i;
    return p;
  }
  function pOverN(cur, mu, line) {
    const need = Math.floor(line - cur);
    if (need < 0) return 1;
    let s = 0, p = Math.exp(-mu);
    for (let i = 0; i <= need; i++) {
      s += p;
      p = (p * mu) / (i + 1);
    }
    return clamp(1 - s, 0, 1);
  }
  function res3(P, Q, h, a) {
    let p1 = 0, px = 0, p2 = 0, bt = 0, sum = 0;
    for (let i = 0; i < P.length; i++)
      for (let j = 0; j < Q.length; j++) {
        const p = P[i] * Q[j];
        sum += p;
        const H = h + i, A = a + j;
        if (H > A) p1 += p;
        else if (H === A) px += p;
        else p2 += p;
        if (H > 0 && A > 0) bt += p;
      }
    return [p1 / sum, px / sum, p2 / sum, bt / sum];
  }
  // kalan gol beklentilerini (ev, deplasman) piyasa olasılıklarına uydur
  function fitMu(o, sc) {
    let P = null, PO = null;
    if (o.h) {
      const a = 1 / o.h, b = 1 / o.d, c = 1 / o.a, s = a + b + c;
      P = [a / s, b / s, c / s];
    }
    if (o.line) {
      const a = 1 / o.ov, b = 1 / o.un;
      PO = a / (a + b);
    }
    if (!P && PO === null) return null;
    const err = (mt, sh) => {
      const mh = mt * sh, ma = mt * (1 - sh);
      let e = 0;
      if (P) {
        const r = res3(pois(mh, 10), pois(ma, 10), sc[0], sc[1]);
        e += (r[0] - P[0]) ** 2 + (r[1] - P[1]) ** 2 + (r[2] - P[2]) ** 2;
      }
      if (PO !== null) e += 1.5 * (pOverN(sc[0] + sc[1], mt, o.line) - PO) ** 2;
      return e;
    };
    let best = [1.4, 0.55], be = 1e9;
    for (let mt = 0.05; mt <= 6.01; mt += 0.1)
      for (let sh = 0.05; sh <= 0.951; sh += 0.05) {
        const e = err(mt, P ? sh : 0.55);
        if (e < be) {
          be = e;
          best = [mt, P ? sh : 0.55];
        }
        if (!P) break;
      }
    const [m0, s0] = best;
    for (let mt = Math.max(0.02, m0 - 0.1); mt <= m0 + 0.1; mt += 0.01)
      for (let sh = Math.max(0.02, s0 - 0.05); sh <= Math.min(0.98, s0 + 0.05); sh += 0.005) {
        const e = err(mt, P ? sh : s0);
        if (e < be) {
          be = e;
          best = [mt, P ? sh : s0];
        }
        if (!P) break;
      }
    return [best[0] * best[1], best[0] * (1 - best[1])];
  }

  /* ---------- maçlar ---------- */
  const M = new Map();
  const sideOf = (m, tid) => (tid == null ? -1 : String(tid) === m.home.id ? 0 : String(tid) === m.away.id ? 1 : -1);
  const scoreOf = (v) => {
    const n = Number(v);
    return n > 0 ? Math.round(n) : 0;
  };
  function ensure(g) {
    const L = g && LC[g.competitionId];
    if (!L || !g.id) return null;
    const id = L.id + ':' + g.id;
    let m = M.get(id);
    const hc = g.homeCompetitor, ac = g.awayCompetitor;
    if (!hc || !ac || !hc.id || !ac.id) return m || null;
    if (!m) {
      const home = team(hc, L.id), away = team(ac, L.id);
      if (home.code === away.code) {
        home.code = altCode(home.name);
        away.code = altCode(away.name);
      }
      m = {
        id, eid: String(g.id), lg: L.id, L, home, away, t: [home, away], ko: Date.parse(g.startTime) || Date.now(), form: 0,
        status: parseStatus(null), stAt: 0, sc: [0, 0], sbS: [{}, {}], sbAt: 0, sumS: null, sumAt: 0, sumTry: 0, sumFails: 0,
        sbKeys: [], sumKeys: null, lines: null, shots: null, pbp: false, pg: null, detAt: 0, detTry: 0, detFails: 0, betTry: 0, betFails: 0,
        ev: [], seen: new Set(), base: null, lastAt: 0, built: false,
        oddsDay: null, oddsGame: null, preSrc: null, lam: [1.42, 1.13], lamSrc: 'prior', fitSig: '',
        rate: [{}, {}], q: [0.5, 0.5], pacc: [0, 0],
        susp: -1e15, scAt: -1e15, ftSeen: 0, v: 0
      };
      m.kit = kits(home, away);
      M.set(id, m);
    } else if (g.startTime) m.ko = Date.parse(g.startTime) || m.ko;
    return m;
  }
  function setStatus(m, stt, sc, at) {
    const prevPh = m.status.ph, prev = m.sc.slice();
    if (stt.ord < m.status.ord && m.stAt && at - m.stAt < 120000) return false;
    m.status = stt;
    m.stAt = at;
    if (sc && (sc[0] !== prev[0] || sc[1] !== prev[1])) {
      m.sc = sc;
      if (m.built) {
        m.scAt = at;
        if (sc[0] + sc[1] > prev[0] + prev[1]) m.susp = at;
      }
    }
    if (stt.ph === 'FT' && prevPh !== 'FT') m.ftSeen = m.built && prevPh !== 'pre' ? at : m.ko + 112 * 60e3;
    return true;
  }
  const clkOf = (S) => (S.ph === '1H' || S.ph === '2H' ? (S.min - 0.5) * 60 : S.ph === 'HT' ? (S.et ? 5400 : 2700) : S.ph === 'FT' ? 5400 : 0);
  const redOf = (m) => [0, 1].map((T) => Math.max((m.st && m.st.red[T]) || 0, m.sbS[T].rc || 0));
  function takeOdds(m, slot, lines, at) {
    const ph = m.status.ph;
    if (ph === 'FT') {
      m[slot] = null;
      return;
    }
    const P = parseLines(lines);
    if (!Object.keys(P.lines).length) return;
    const kind = ph === 'pre' ? 'pre' : 'live';
    const sig = JSON.stringify(P.lines);
    const prev = m[slot];
    const same = prev && prev.sig === sig && prev.ph === kind;
    m[slot] = {
      lines: P.lines, prov: P.prov, ph: kind, at, sig, sigAt: same ? prev.sigAt : at,
      state: same && prev.state ? prev.state : { ph, clk: m.pg && m.pg.ph === ph ? m.pg.sec : clkOf(m.status), sc: m.sc.slice(), red: redOf(m) }
    };
    if (kind === 'pre') m.preSrc = fitSrc(m, false, at) || m.preSrc;
  }

  /* ---------- önemli olaylar ---------- */
  function perOf(sid, gt, ad) {
    if (sid === 6) return 1;
    if (sid === 8) return 2;
    if (gt <= 45) return 1;
    if (gt <= 90) return 2;
    return gt <= 105 ? 3 : 4;
  }
  const plName = (m, id) => (id != null && m.pl ? m.pl[id] || '' : '');
  function keysFrom(m, evs) {
    const out = [];
    const yel = new Set();
    const list = evs.filter((e) => e && e.eventType);
    list.forEach((e) => /yellow/i.test(e.eventType.name || '') && yel.add(e.playerId + '|' + e.gameTime + '|' + e.addedTime));
    for (const e of list) {
      const nm = String(e.eventType.name || ''), sub = String(e.eventType.subTypeName || '');
      const gt = Number(e.gameTime) || 0, ad = Number(e.addedTime) || 0;
      const x0 = Array.isArray(e.extraPlayers) ? e.extraPlayers[0] : null;
      const base = { s: sideOf(m, e.competitorId), c: Math.max(0, (gt + ad) * 60 - 30), p: perOf(Number(e.statusId), gt, ad), dm: minStr(Math.max(1, Math.floor(gt)), ad), wc: 0, pl: plName(m, e.playerId), as: plName(m, x0) };
      if (/^goal$/i.test(nm)) out.push(Object.assign(base, { t: 'goal', pen: /penalt/i.test(sub), og: /own/i.test(sub) }));
      else if (/red card/i.test(nm)) out.push(Object.assign(base, { t: 'rc', y2: /second|2nd/i.test(sub) || yel.has(e.playerId + '|' + e.gameTime + '|' + e.addedTime) }));
      else if (/yellow card/i.test(nm)) out.push(Object.assign(base, { t: 'yc' }));
      else if (/substitut/i.test(nm)) out.push(Object.assign(base, { t: 'sub' }));
      else if (/penalt/i.test(nm) && /miss|saved/i.test(nm + ' ' + sub)) out.push(Object.assign(base, { t: 'penmiss', saved: /saved/i.test(nm + ' ' + sub) }));
    }
    return out;
  }
  // aynı dakikadaki aynı tür olaylar sırayla numaralanır; kimlik kaynaktan bağımsız ve kalıcıdır
  function mergeKeys(m) {
    const out = [], seen = {};
    const all = (m.sumKeys || []).concat(m.sumKeys ? [] : m.sbKeys);
    for (const k of all) {
      const b = k.t + k.s + 'p' + k.p + k.dm;
      seen[b] = (seen[b] || 0) + 1;
      out.push(Object.assign({ id: b + '#' + seen[b] }, k));
    }
    out.sort((a, b) => a.p - b.p || a.c - b.c);
    return out;
  }
  // kendi kalesine golde takım alanı kimi gösteriyor, skora bakarak düzelt
  function fixGoals(keys, sc) {
    const g = keys.filter((k) => k.t === 'goal' && k.s >= 0);
    const tally = () => {
      const t = [0, 0];
      g.forEach((k) => t[k.s]++);
      return t;
    };
    const t = tally();
    if ((t[0] !== sc[0] || t[1] !== sc[1]) && g.some((k) => k.og)) {
      g.forEach((k) => k.og && (k.s = 1 - k.s));
      const t2 = tally();
      if (t2[0] !== sc[0] || t2[1] !== sc[1]) g.forEach((k) => k.og && (k.s = 1 - k.s));
    }
    const run = [0, 0];
    keys.forEach((k) => {
      if (k.t === 'goal' && k.s >= 0) {
        run[k.s]++;
        k.sc = run.slice();
      }
    });
  }
  // yarı skorları: devre arası aşamasındaki skor
  function linesFrom(g, S, sc) {
    if (S.ph === 'pre') return null;
    if (S.ph === '1H') return [[sc[0]], [sc[1]]];
    const st = (Array.isArray(g.stages) ? g.stages : []).find((x) => x && x.id === 7);
    const h = st && Number(st.homeCompetitorScore), a = st && Number(st.awayCompetitorScore);
    if (!(h >= 0 && a >= 0)) return null;
    return [[h, sc[0] - h], [a, sc[1] - a]];
  }

  /* ---------- saha olayları ---------- */
  const MOMW = { sot: 5, shot: 4, post: 4, blk: 3, cor: 2.5, goal: 8, pen: 5 };
  function toPitch(s, fx, fy) {
    if (!Number.isFinite(fx) || !Number.isFinite(fy)) return [null, null];
    const x = clamp(fx, 0, 100) * 1.05, y = clamp(fy, 0, 100) * 0.68;
    return s === 0 ? [x, y] : [105 - x, 68 - y];
  }
  // şut haritası: konum, şutu atan takımın hücum yönüne göre (side: kaleye doğru 0–100, line: en 0–100)
  function shotsFrom(m, ce) {
    const evs = ce && Array.isArray(ce.events) ? ce.events : null;
    if (!evs) return null;
    const subs = {};
    (Array.isArray(ce.eventSubTypes) ? ce.eventSubTypes : []).forEach((x) => x && (subs[x.value] = String(x.name || '')));
    const out = [];
    evs.forEach((x, i) => {
      if (!x || typeof x !== 'object') return;
      const s = x.competitorNum === 1 ? 0 : x.competitorNum === 2 ? 1 : -1;
      if (s < 0) return;
      const on = String((x.outcome && x.outcome.name) || '').toLowerCase();
      const t = /goal/.test(on) ? 'goal' : /save|target/.test(on) ? 'sot' : /block/.test(on) ? 'blk' : /wood|post|bar/.test(on) ? 'post' : 'shot';
      const d = dispMin(x.time) || { b: 0, x: 0 };
      const p = x.status === 6 ? 1 : x.status === 8 ? 2 : perOf(0, d.b, d.x);
      let xy = toPitch(s, Number(x.side), Number(x.line));
      if (t === 'goal') {
        const gy = Number(x.outcome && x.outcome.y);
        xy = toPitch(s, 99.6, Number.isFinite(gy) ? 44.6 + clamp(gy, 0, 100) * 0.108 : 50);
      }
      const sub = subs[x.subType] || '';
      out.push({
        id: 'c' + (x.key || p + '-' + d.b + '-' + s + '-' + i), t, s, c: Math.max(0, (d.b + d.x) * 60 - 30), p, dm: minStr(Math.max(1, d.b), d.x),
        x: xy[0], y: xy[1], k: /penalt/i.test(sub) ? 'pen' : /head/i.test(String(x.bodyPart || '')) ? 'head' : /free kick/i.test(sub) ? 'fk' : '', seq: i,
        xg: Number(x.xg) > 0 ? Number(x.xg) : 0, pl: plName(m, x.playerId)
      });
    });
    return out;
  }
  // sabit "rastgele" sayı: aynı maç ve olay için hep aynı konum
  function hr(a, b) {
    let h = 2166136261;
    const s = a + '|' + b;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return ((h >>> 0) % 1000) / 1000;
  }
  function synth(m, t, s, n, now, st) {
    const u = (k) => hr(m.eid, t + s + n + k);
    let fx, fy;
    switch (t) {
      case 'sot':
        fx = 86 + 9 * u(1);
        fy = 34 + 32 * u(2);
        break;
      case 'shot':
        fx = 78 + 14 * u(1);
        fy = 18 + 64 * u(2);
        break;
      case 'blk':
        fx = 82 + 10 * u(1);
        fy = 26 + 48 * u(2);
        break;
      case 'cor':
        fx = 99.4;
        fy = u(1) < 0.5 ? 1 : 99;
        break;
      case 'off':
        fx = 72 + 18 * u(1);
        fy = 10 + 80 * u(2);
        break;
      case 'foul':
        // faul yapan takımın kendi yarısında
        fx = 22 + 40 * u(1);
        fy = 8 + 84 * u(2);
        break;
      case 'thr':
        fx = 12 + 76 * u(1);
        fy = u(2) < 0.5 ? 0.6 : 99.4;
        break;
      case 'gk':
        fx = 5.5;
        fy = 38 + 24 * u(2);
        break;
      default:
        fx = 50;
        fy = 50;
    }
    const xy = toPitch(s, fx, fy);
    return { id: 's' + t + s + n, t, s, c: st.clk, p: st.ph === '2H' ? 2 : 1, dm: st.disp, x: xy[0], y: xy[1], k: '', syn: 1, at: 0 };
  }

  /* ---------- yeniden kurma ---------- */
  function rebuild(m, now) {
    const S = m.status;
    const st = {
      ph: S.ph, et: S.et, void: S.void, disp: S.disp, min: S.min, x: (now - m.ko) / 1000, sec: null,
      clk: clkOf(S), sc: m.sc.slice(), red: [0, 0], cnt: [cnt(), cnt(), cnt()], keys: [], mom: new Float32Array(100), momOk: false, i: 0, pos: null, susp: m.susp, live: true
    };
    // istatistikler: ayrıntılı istatistik ve gün akışındaki kırmızı kart sayısının büyüğü
    const A = m.sbS, B = m.sumS;
    const C0 = st.cnt[0];
    for (let T = 0; T < 2; T++) {
      for (const k of CK) {
        if (k === 'pos' || k === 'goals') continue;
        const a = A[T][k], b = B ? B[T][k] : undefined;
        C0[k][T] = Math.max(Number.isFinite(a) ? a : 0, Number.isFinite(b) ? b : 0);
      }
      C0.goals[T] = st.sc[T];
    }
    if (B && Number.isFinite(B[0].pos) && Number.isFinite(B[1].pos) && B[0].pos + B[1].pos > 0) st.pos = [B[0].pos, B[1].pos];
    // önemli olaylar
    const keys = mergeKeys(m);
    fixGoals(keys, st.sc);
    const kn = [0, 0], yel = [0, 0], subs = [0, 0];
    keys.forEach((k) => {
      if (k.s < 0) return;
      if (k.t === 'rc') kn[k.s]++;
      if (k.t === 'yc') yel[k.s]++;
      if (k.t === 'sub') subs[k.s]++;
      if (k.t === 'goal' && k.pen) C0.pens[k.s]++;
      if (k.t === 'penmiss') C0.pens[k.s]++;
      const P = k.p === 1 ? 1 : k.p === 2 ? 2 : 0;
      if (P && (k.t === 'goal' || k.t === 'yc' || k.t === 'rc')) st.cnt[P][k.t === 'goal' ? 'goals' : k.t][k.s]++;
    });
    for (let T = 0; T < 2; T++) {
      C0.rc[T] = Math.max(C0.rc[T], kn[T]);
      C0.yc[T] = Math.max(C0.yc[T], yel[T]);
      C0.subs[T] = Math.max(C0.subs[T], subs[T]);
      st.red[T] = C0.rc[T];
      if (!(B && Number.isFinite(B[T].offt))) C0.offt[T] = Math.max(0, C0.shots[T] - C0.sot[T] - C0.blk[T]);
    }
    const lt = m.lines && [0, 1].map((T) => m.lines[T].reduce((a, v) => a + v, 0));
    if (lt && lt[0] === st.sc[0] && lt[1] === st.sc[1]) {
      for (let P = 1; P <= 2; P++) for (let T = 0; T < 2; T++) st.cnt[P].goals[T] = m.lines[T][P - 1] || 0;
    }
    const g1 = st.cnt[1].goals;
    // devre arası ve maç sonu, uzatma dakikalarındaki olaylardan sonra gelir
    const endOf = (p, c0) => keys.reduce((a, k) => (k.p === p && k.c >= a ? k.c + 1 : a), c0);
    const lp = keys.reduce((a, k) => Math.max(a, k.p), 2);
    if (S.ph !== 'pre' && S.ph !== '1H') keys.push({ id: 'ht', t: 'ht', s: -1, c: endOf(1, 2700), p: 1, dm: 'DA', sc: g1.slice(), wc: 0 });
    if (S.ph === 'FT' && !S.void) keys.push({ id: 'ft', t: 'ft', s: -1, c: endOf(lp, lp > 2 ? 0 : 5400), p: lp, dm: S.disp, sc: st.sc.slice(), wc: 0 });
    keys.sort((a, b) => a.p - b.p || a.c - b.c || (a.t === 'ht' || a.t === 'ft' ? 1 : 0) - (b.t === 'ht' || b.t === 'ft' ? 1 : 0));
    keys.forEach((k) => {
      k.w = k.p === 1 ? k.c : k.c + 1080;
    });
    const lg = keys.filter((k) => k.t === 'goal').pop();
    if (lg && m.scAt > 0) lg.w = Math.max(lg.w, (m.scAt - m.ko) / 1000);
    st.keys = keys;
    const rn = st.red[0] + st.red[1];
    if (m.built && rn > (m.lastRed || 0)) m.susp = now;
    m.lastRed = rn;
    // 90 dakika skoru (uzatmaya giden maçlarda maç sonucu bahsi için)
    if (keys.some((k) => k.p >= 3)) {
      const s90 = [0, 0];
      keys.forEach((k) => k.t === 'goal' && k.s >= 0 && k.p <= 2 && s90[k.s]++);
      st.sc90 = s90;
    }
    m.st = st;
    tick(m, st, now);
    // saha olayları
    buildEvents(m, st, now);
    // momentum: şut haritası olan maçlarda şut ve kornerlerden
    if (m.pbp) {
      st.momOk = true;
      for (const e of m.ev) {
        const w = MOMW[e.t];
        if (!w || e.s < 0) continue;
        const bi = e.p === 1 ? Math.min(49, (e.c / 60) | 0) : e.p === 2 ? 50 + Math.min(49, Math.max(0, ((e.c - 2700) / 60) | 0)) : -1;
        if (bi >= 0) st.mom[bi] += e.s === 0 ? w : -w;
      }
    }
    model(m, st, now);
    m.v++;
  }
  // saniyeli maç saati: son ayrıntıdaki saatten ileri sayar (en çok 150 sn)
  function tick(m, st, now) {
    const S = m.status;
    st.sec = null;
    st.disp = S.disp;
    st.min = S.min;
    st.clk = clkOf(S);
    if (!(S.ph === '1H' || S.ph === '2H')) return;
    const pg = m.pg;
    if (!pg || pg.ph !== S.ph || now - pg.at > 180e3) return;
    let sec = pg.sec + (pg.run ? clamp((now - pg.at) / 1000, 0, 150) : 0);
    const dm = (S.b + S.x - 1) * 60;
    if (dm > sec + 45) sec = dm;
    const base = S.ph === '1H' ? 45 : S.et ? (sec < 105 * 60 ? 105 : 120) : 90;
    const mn = Math.floor(sec / 60) + 1;
    st.sec = sec;
    st.clk = sec;
    st.min = mn;
    st.disp = mn > base ? base + '+' + (mn - base) + "'" : mn + "'";
  }
  const DELTA = [['cor', 'cor'], ['fouls', 'foul'], ['offs', 'off'], ['thr', 'thr'], ['gk', 'gk']];
  function buildEvents(m, st, now) {
    // ilk kurulumda ve ayrıntılar ilk kez geldiğinde olaylar geçmiş sayılır (sahada yeniden oynatılmaz)
    const hist = !m.built || (m.detAt > 0 && !m.detIn);
    const add = [];
    const queue = (e) => {
      if (hist) e.at = 0;
      else {
        e.at = Math.max(now, m.lastAt + 3500);
        if (e.at - now > 16000) e.at = now + 16000;
        m.lastAt = e.at;
      }
    };
    const push = (e) => {
      if (m.seen.has(e.id)) return;
      m.seen.add(e.id);
      queue(e);
      add.push(e);
    };
    // gerçek olaylar: konumlu şutlar ve önemli olaylar
    const shots = m.shots || [];
    if (shots.length) m.pbp = true;
    const real = shots.slice();
    for (const k of st.keys) {
      if (k.s < 0 || (k.t !== 'goal' && k.t !== 'yc' && k.t !== 'rc' && k.t !== 'sub' && k.t !== 'penmiss')) continue;
      if (k.t === 'goal' && !k.og && shots.some((e) => e.t === 'goal' && e.s === k.s && e.p === k.p && Math.abs(e.c - k.c) <= 150)) continue;
      const xy = k.t === 'goal' ? toPitch(k.s, 99.6, 50) : [null, null];
      real.push({ id: 'k' + k.id, t: k.t === 'penmiss' ? 'pmiss' : k.t, s: k.s, c: k.c, p: k.p, dm: k.dm, x: xy[0], y: xy[1], k: k.pen ? 'pen' : '', y2: k.y2, seq: 0, pl: k.pl || '' });
    }
    real.sort((a, b) => a.p - b.p || a.c - b.c || a.seq - b.seq);
    real.forEach(push);
    // iki güncelleme arasındaki istatistik artışları (konumu yaklaşık)
    const C0 = st.cnt[0];
    const tot = {};
    DELTA.forEach(([k]) => (tot[k] = C0[k].slice()));
    ['shots', 'sot', 'blk'].forEach((k) => (tot[k] = C0[k].slice()));
    if (m.base && !hist && m.sumAt && (st.ph === '1H' || st.ph === '2H')) {
      for (let T = 0; T < 2; T++) {
        const mk = (t, d, n0) => {
          for (let i = 0; i < Math.min(3, d); i++) push(synth(m, t, T, n0 + i, now, st));
        };
        if (!shots.length) {
          const goalsNew = add.filter((e) => e.t === 'goal' && e.s === T).length;
          const dSot = Math.max(0, tot.sot[T] - m.base.sot[T] - goalsNew);
          const dBlk = Math.max(0, tot.blk[T] - m.base.blk[T]);
          mk('sot', dSot, tot.sot[T]);
          mk('blk', dBlk, tot.blk[T]);
          mk('shot', Math.max(0, tot.shots[T] - m.base.shots[T] - goalsNew - dSot - dBlk), tot.shots[T]);
        }
        DELTA.forEach(([k, t]) => mk(t, Math.max(0, tot[k][T] - m.base[k][T]), tot[k][T]));
      }
    }
    if (m.sumAt) m.base = tot;
    if (add.length) {
      m.ev = m.ev.concat(add);
      // geçmiş olaylar önde ve maç zamanına göre, yeniler gösterilecekleri sırayla
      m.ev.sort((a, b) => a.at - b.at || a.p - b.p || a.c - b.c);
      if (m.ev.length > 240) m.ev = m.ev.slice(-240);
    }
    if (m.detAt) m.detIn = true;
    m.built = true;
  }

  /* ---------- oran modeli ---------- */
  function model(m, st, now) {
    const live = st.ph === '1H' || st.ph === '2H' || st.ph === 'HT';
    let src = live ? fitSrc(m, true, now) : null;
    let ms = src && src.state;
    if (!src || !ms) {
      src = st.ph === 'pre' ? fitSrc(m, false, now) || m.preSrc : m.preSrc;
      ms = { ph: 'pre', clk: 0, sc: [0, 0], red: [0, 0] };
    }
    const sig = src ? src.sig + '|' + src.sigAt + '|' + ms.ph : '';
    if (sig !== m.fitSig) {
      m.fitSig = sig;
      const r = src ? remain(ms.ph, ms.clk / 60)[0] : 0;
      const mu = src && r > 0.08 ? fitMu(src, ms.sc) : null;
      if (mu) {
        m.lam = [clamp(mu[0] / r / redF(ms.red, 0), 0.05, 5), clamp(mu[1] / r / redF(ms.red, 1), 0.05, 5)];
        m.lamSrc = ms.ph === 'pre' ? 'pre' : 'live';
      }
    }
    const q0 = m.lam[0] / (m.lam[0] + m.lam[1]);
    m.q = [q0, 1 - q0];
    const r = remain(st.ph, st.clk / 60)[0];
    const e = clamp(1 - r, 0, 1);
    const W = 0.35;
    const pr = Object.assign({}, PRI, PRL[m.lg] || {});
    m.rate = [0, 1].map((T) => {
      const q = m.q[T];
      const o = { goals: m.lam[T] };
      for (const k of ['shots', 'sot', 'cor', 'offs']) o[k] = (pr[k] * (0.55 + 0.9 * q) * W + count(st, k, T, 0)) / (W + e);
      for (const k of ['fouls', 'cards']) o[k] = (pr[k] * (1.1 - 0.2 * q) * W + count(st, k, T, 0)) / (W + e);
      return o;
    });
    const C0 = st.cnt[0];
    m.pacc = [0, 1].map((T) => (C0.pas[T] ? Math.round((C0.apas[T] / C0.pas[T]) * 100) : 0));
  }

  /* ---------- sim.js ile aynı arayüz ---------- */
  function count(st, stat, side, per) {
    const C = st.cnt[per || 0];
    const g = (k) => (side === 2 ? C[k][0] + C[k][1] : C[k][side]);
    return stat === 'cards' ? g('yc') + g('rc') : g(stat);
  }
  function stateAt(m, now) {
    const st = m.st;
    st.x = (now - m.ko) / 1000;
    st.now = now;
    tick(m, st, now);
    let i = m.ev.length;
    while (i > 0 && m.ev[i - 1].at > now) i--;
    st.i = i;
    return st;
  }
  function poss(st) {
    return st.pos ? st.pos.slice() : [0, 0];
  }
  function probs(m, st) {
    const key = m.v + ':' + st.ph + ':' + st.min;
    if (st._pk === key) return st._pr;
    const [r, r1] = remain(st.ph, st.clk / 60);
    const f = [redF(st.red, 0), redF(st.red, 1)];
    const mu = [m.lam[0] * r * f[0], m.lam[1] * r * f[1]];
    const mu1 = [m.lam[0] * r1 * f[0], m.lam[1] * r1 * f[1]];
    const a = res3(pois(mu[0], 12), pois(mu[1], 12), st.sc[0], st.sc[1]);
    const g1 = st.cnt[1].goals;
    const b = res3(pois(mu1[0], 10), pois(mu1[1], 10), g1[0], g1[1]);
    st._pk = key;
    st._pr = { r, r1, mu, mu1, p1: a[0], px: a[1], p2: a[2], bt: a[3], h1: b[0], hx: b[1], h2: b[2] };
    return st._pr;
  }
  // korner, kart ve isabetli şutta piyasada gerçek çizgi varsa kalan beklenti ondan çıkarılır;
  // böylece ≈ oranlar gerçek çizgiyle tutarlı olur
  function mktMu(m, st, stat) {
    const live = st.ph === '1H' || st.ph === '2H' || st.ph === 'HT';
    if (!live && st.ph !== 'pre') return null;
    const X = oddsSrcs(m, live, st.now || Date.now());
    if (!X.length) return null;
    const pre = 'ou:' + stat + ':0:';
    let best = null;
    for (const k in X[0].lines) {
      if (k.indexOf(pre) !== 0) continue;
      const L = X[0].lines[k];
      if (!(L['Üst'] > 1 && L.Alt > 1)) continue;
      const d = Math.abs(Math.log(L['Üst'] / L.Alt));
      if (!best || d < best.d) best = { d, line: +k.slice(pre.length), p: 1 / L['Üst'] / (1 / L['Üst'] + 1 / L.Alt) };
    }
    if (!best) return null;
    const cur = count(st, stat, 2, 0);
    if (best.line < cur) return null;
    let lo = 0.01, hi = 60;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (pOverN(cur, mid, best.line) < best.p) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  function pOver(m, st, stat, side, per, line) {
    const pr = probs(m, st);
    const cur = count(st, stat, side, per);
    let mu;
    if (stat === 'goals') {
      const Mu = per === 1 ? pr.mu1 : pr.mu;
      mu = side === 2 ? Mu[0] + Mu[1] : Mu[side];
    } else {
      const fr = per === 1 ? pr.r1 : pr.r;
      const rt = (T) => m.rate[T][stat] * fr;
      const key = m.v + ':' + st.min + ':' + stat;
      if (per === 0 && !(m._mk && m._mk.k === key)) m._mk = { k: key, mu: mktMu(m, st, stat) };
      const mm = per === 0 ? m._mk.mu : null;
      if (mm != null) mu = side === 2 ? mm : (mm * rt(side)) / Math.max(1e-9, rt(0) + rt(1));
      else mu = side === 2 ? rt(0) + rt(1) : rt(side);
    }
    return pOverN(cur, mu, line);
  }
  // istatistik bahisleri, istatistikler gelene kadar sonuçlanmaz ve modelle fiyatlanmaz
  const statWait = (m, st, s) => s.mk === 'ou' && s.stat !== 'goals' && st.ph !== 'pre' && !(m.sumAt || (s.stat === 'cards' && m.detAt));
  function evalSel(m, st, s) {
    if (st.void) return { st: 'void' };
    const ph = st.ph, ft = ph === 'FT', h1 = ph === 'HT' || ph === '2H' || ft;
    const sc = st.sc90 || st.sc;
    switch (s.mk) {
      case '1x2':
      case 'dc': {
        if (!ft && !(st.et && st.sc90)) return { st: 'open' };
        const r = sc[0] > sc[1] ? '1' : sc[0] === sc[1] ? 'X' : '2';
        return { st: s.pick.indexOf(r) >= 0 ? 'won' : 'lost' };
      }
      case 'ht': {
        if (!h1) return { st: 'open' };
        const g = st.cnt[1].goals;
        const r = g[0] > g[1] ? '1' : g[0] === g[1] ? 'X' : '2';
        return { st: s.pick === r ? 'won' : 'lost' };
      }
      case 'btts': {
        if (sc[0] > 0 && sc[1] > 0) return { st: s.pick === 'Var' ? 'won' : 'lost' };
        if (ft || st.et) return { st: s.pick === 'Yok' ? 'won' : 'lost' };
        return { st: 'open' };
      }
      case 'ou': {
        const v = s.stat === 'goals' && s.per === 0 && st.sc90 ? (s.side === 2 ? sc[0] + sc[1] : sc[s.side]) : count(st, s.stat, s.side, s.per);
        const done = s.per === 1 ? h1 : ft || (st.et && !!st.sc90);
        const need = Math.floor(s.line) + 1;
        if (statWait(m, st, s)) return { st: 'open', v, need };
        if (v > s.line) return { st: s.pick === 'Üst' ? 'won' : 'lost', v, need };
        if (done) return { st: s.pick === 'Alt' ? 'won' : 'lost', v, need };
        return { st: 'open', v, need };
      }
    }
    return { st: 'open' };
  }
  function selProb(m, st, s) {
    const pr = probs(m, st);
    switch (s.mk) {
      case '1x2':
        return s.pick === '1' ? pr.p1 : s.pick === 'X' ? pr.px : pr.p2;
      case 'dc':
        return s.pick === '1X' ? pr.p1 + pr.px : s.pick === '12' ? pr.p1 + pr.p2 : pr.px + pr.p2;
      case 'btts':
        return s.pick === 'Var' ? pr.bt : 1 - pr.bt;
      case 'ht':
        return s.pick === '1' ? pr.h1 : s.pick === 'X' ? pr.hx : pr.h2;
      case 'ou': {
        const po = pOver(m, st, s.stat, s.side, s.per, s.line);
        return s.pick === 'Üst' ? po : 1 - po;
      }
    }
    return 0;
  }
  const MARGIN = { '1x2': 0.065, dc: 0.05, btts: 0.055, ht: 0.07, ou: 0.06 };
  function toOdd(p, mg) {
    if (!(p > 0.015) || p > 0.94) return 0;
    let o = 1 / (p * (1 + mg));
    if (o < 1.01) return 0;
    if (o < 2) o = Math.round(o * 100) / 100;
    else if (o < 4) o = Math.round(o * 20) / 20;
    else if (o < 10) o = Math.round(o * 10) / 10;
    else if (o < 20) o = Math.round(o * 2) / 2;
    else o = Math.min(100, Math.round(o));
    return o;
  }
  // piyasadan gelen gerçek oran (yoksa 0)
  function realOdd(m, st, s) {
    const live = st.ph === '1H' || st.ph === '2H' || st.ph === 'HT';
    if (!live && st.ph !== 'pre') return 0;
    const key = s.mk === 'ou' ? (s.side === 2 ? 'ou:' + s.stat + ':' + (s.per || 0) + ':' + s.line : '') : s.mk;
    if (!key) return 0;
    const X = oddsSrcs(m, live, st.now || Date.now()).filter((O) => O.lines[key]);
    const v = X.length ? X[0].lines[key][s.pick] : 0;
    return v >= 1.02 ? v : 0;
  }
  function real(m, st, s) {
    return realOdd(m, st, s) > 0;
  }
  // bahis şirketinin dengeye en yakın toplam gol çizgisi (yoksa 0)
  function mainLine(m, st) {
    const live = st.ph === '1H' || st.ph === '2H' || st.ph === 'HT';
    if (!live && st.ph !== 'pre') return 0;
    const r = fitSrc(m, live, st.now || Date.now());
    return r && r.line ? r.line : 0;
  }
  // > 0: oran, 0: kapalı, -1: askıda (gol ya da kırmızı kart sonrası kısa süre)
  function oddOf(m, st, s) {
    if (st.ph === 'FT' || st.et) return 0;
    if ((s.mk === 'ht' || (s.mk === 'ou' && s.per === 1)) && st.ph !== 'pre' && st.ph !== '1H') return 0;
    if (s.mk === 'ou' && s.per === 1 && s.stat !== 'goals') return 0;
    if (evalSel(m, st, s).st !== 'open') return 0;
    if ((st.now || Date.now()) - m.susp < 30000) return -1;
    const rv = realOdd(m, st, s);
    if (rv) return rv;
    if (statWait(m, st, s)) return -1;
    return toOdd(selProb(m, st, s), MARGIN[s.mk] || 0.06);
  }
  function ftAt(m) {
    return m.ftSeen || m.ko + 112 * 60e3;
  }

  /* ---------- yükleme ve yenileme ---------- */
  const FEEDS = new Map();
  const WANT = { focus: new Set(), all: new Set() };
  const LAZY = new Map();
  const ymd = (d) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  const dmy = (s) => s.slice(6, 8) + '/' + s.slice(4, 6) + '/' + s.slice(0, 4);
  function dayStart(t) {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function days(now) {
    const out = [];
    const h = new Date(now).getHours();
    const add = (k) => {
      const d = new Date(dayStart(now));
      d.setDate(d.getDate() + k);
      out.push(ymd(d));
    };
    if (h < 6) add(-1);
    add(0);
    if (h >= 18 || (NET.firstDone && !upcoming(now))) add(1);
    return out;
  }
  function upcoming(now) {
    const end = dayStart(now) + 86400e3;
    for (const m of M.values()) if (m.status.ph !== 'FT' && m.ko < end && m.ko > now - 6 * 3600e3) return true;
    return false;
  }
  function span(now) {
    const ds = days(now);
    const first = ds[0], last = ds[ds.length - 1];
    const p = (s) => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)).getTime();
    return [p(first) + (first < ymd(new Date(now)) ? 18 * 3600e3 : 0), p(last) + 86400e3];
  }
  // gün akışı ya da maç ayrıntısı (full)
  function applyGame(g, at, full) {
    const m = ensure(g);
    if (!m) return null;
    const stt = parseStatus(g);
    const sc = [scoreOf(g.homeCompetitor.score), scoreOf(g.awayCompetitor.score)];
    setStatus(m, stt, stt.ph === 'pre' ? [0, 0] : sc, at);
    const rc = [Number(g.homeCompetitor.redCards) || 0, Number(g.awayCompetitor.redCards) || 0];
    if (!full || rc[0] || rc[1]) {
      m.sbS = [{}, {}];
      for (let T = 0; T < 2; T++) if (rc[T] > 0) m.sbS[T].rc = rc[T];
      m.sbAt = at;
    }
    if (g.odds) takeOdds(m, 'oddsDay', [g.odds], at);
    if (full) {
      m.detAt = at;
      m.pg = stt.pg ? { sec: stt.pg.sec, run: stt.pg.run, at, ph: stt.ph } : null;
      if (Array.isArray(g.members)) {
        const pl = {};
        g.members.forEach((x) => x && x.id != null && (pl[x.id] = String(x.shortName || x.name || '')));
        m.pl = pl;
      }
      if (Array.isArray(g.events)) m.sumKeys = keysFrom(m, g.events);
      else if (!m.sumKeys) m.sumKeys = [];
      m.lines = linesFrom(g, m.status, m.sc);
      const sh = shotsFrom(m, g.chartEvents);
      if (sh) m.shots = sh;
    }
    return m;
  }
  function applyStats(m, j, at) {
    const arr = j && Array.isArray(j.statistics) ? j.statistics : null;
    if (!arr) return;
    m.sumS = parseStats(arr, m.home.id, m.away.id);
    m.sumAt = at;
  }
  function applyBets(m, j, at) {
    const lines = j && Array.isArray(j.lines) ? j.lines.filter((l) => l && String(l.gameId) === m.eid) : [];
    if (lines.length) takeOdds(m, 'oddsGame', lines, at);
    else if (m.oddsGame && at - m.oddsGame.at > 60e3) m.oddsGame = null;
  }
  // beklenmedik veri: o maçı atla, konsolda bir kez söyle
  let badN = 0;
  function badData(e) {
    if (badN++ < 3 && typeof console !== 'undefined') console.warn('365Scores verisinde beklenmedik alan; maç atlandı.', e);
  }
  async function loadDay(f) {
    try {
      const j = await getJSON('games/?competitions=' + COMPS + '&startDate=' + dmy(f.d) + '&endDate=' + dmy(f.d) + '&showOdds=true');
      const at = Date.now();
      const gs = j && Array.isArray(j.games) ? j.games : [];
      let live = false, soon = false;
      for (const g of gs) {
        try {
          const m = applyGame(g, at, false);
          if (!m) continue;
          const ph = m.status.ph;
          if (ph === '1H' || ph === '2H' || ph === 'HT') live = true;
          if (ph === 'pre' && m.ko - at < 20 * 60e3) soon = true;
          rebuild(m, at);
        } catch (e) {
          badData(e);
        }
      }
      f.ok = at;
      f.fails = 0;
      f.n = gs.length;
      const today = f.d === ymd(new Date(at));
      f.next = at + (live ? 15e3 : soon ? 30e3 : today ? 3 * 60e3 : 10 * 60e3);
    } catch (e) {
      f.fails = (f.fails || 0) + 1;
      // saat dilimi adı kabul edilmezse UTC ile dene
      if (/HTTP 4\d\d/.test(String(e && e.message)) && TZ !== 'UTC' && !f.ok) TZ = 'UTC';
      f.next = Date.now() + Math.min(120e3, 8e3 * Math.pow(2, f.fails - 1));
    }
  }
  async function loadDetail(m) {
    m.detTry = Date.now();
    try {
      const [j, s] = await Promise.all([getJSON('game/?gameId=' + m.eid), m.status.ph === 'pre' ? null : getJSON('game/stats/?games=' + m.eid).catch(() => null)]);
      const at = Date.now();
      if (j && j.game) applyGame(j.game, at, true);
      if (s) applyStats(m, s, at);
      rebuild(m, at);
      m.detFails = 0;
    } catch (e) {
      m.detFails = (m.detFails || 0) + 1;
    }
  }
  async function loadBets(m) {
    m.betTry = Date.now();
    try {
      const j = await getJSON('bets/lines/?games=' + m.eid);
      const at = Date.now();
      applyBets(m, j, at);
      rebuild(m, at);
      m.betFails = 0;
    } catch (e) {
      m.betFails = (m.betFails || 0) + 1;
    }
  }
  async function loadLazy(eid) {
    try {
      const j = await getJSON('game/?gameId=' + eid);
      const at = Date.now();
      const m = j && j.game ? applyGame(j.game, at, true) : null;
      if (m) {
        rebuild(m, at);
        m.detTry = at;
      }
    } catch (e) {}
  }
  const backoff = (n) => Math.min(120e3, 10e3 * Math.pow(2, n || 0) - 10e3);
  function detDue(m, now) {
    if (m.detBusy) return false;
    const focus = WANT.focus.has(m.id), want = focus || WANT.all.has(m.id);
    if (!want || now - m.detTry < backoff(m.detFails)) return false;
    const ph = m.status.ph;
    if (ph === 'pre') return !m.detTry && focus;
    if (ph === 'FT') return !m.detAt || m.detAt < ftAt(m) + 60e3 ? now - m.detTry > 30e3 : false;
    return now - m.detTry > (focus ? 12e3 : 30e3);
  }
  function betDue(m, now) {
    if (m.betBusy) return false;
    const focus = WANT.focus.has(m.id), want = focus || WANT.all.has(m.id);
    if (!want || now - m.betTry < backoff(m.betFails)) return false;
    const ph = m.status.ph;
    if (ph === 'FT' || m.status.et) return false;
    if (ph === 'pre') return m.ko - now < 36 * 3600e3 && now - m.betTry > (focus ? 120e3 : 300e3);
    return now - m.betTry > (focus ? 20e3 : 60e3);
  }
  const MAXQ = 6;
  function pump() {
    const now = Date.now();
    const ds = days(now);
    const keep = new Set(ds);
    for (const d of ds) if (!FEEDS.has(d)) FEEDS.set(d, { d, next: 0, busy: false, fails: 0, ok: 0 });
    for (const k of Array.from(FEEDS.keys())) if (!keep.has(k)) FEEDS.delete(k);
    let q = NET.busy;
    for (const f of FEEDS.values()) {
      if (q >= MAXQ) break;
      if (f.busy || now < f.next) continue;
      f.busy = true;
      q++;
      loadDay(f).finally(() => (f.busy = false));
    }
    for (const m of M.values()) {
      if (q >= MAXQ) break;
      if (detDue(m, now)) {
        m.detBusy = true;
        q += m.status.ph === 'pre' ? 1 : 2;
        loadDetail(m).finally(() => (m.detBusy = false));
      }
      if (q < MAXQ && betDue(m, now)) {
        m.betBusy = true;
        q++;
        loadBets(m).finally(() => (m.betBusy = false));
      }
    }
    for (const [id, L] of LAZY) {
      if (q >= MAXQ) break;
      if (L.busy || now - L.at < 5 * 60e3 || M.has(id)) continue;
      L.busy = true;
      L.at = now;
      q++;
      loadLazy(L.eid).finally(() => (L.busy = false));
    }
  }
  let started = null;
  function start() {
    if (started) return started;
    NET.started = true;
    started = new Promise((resolve, reject) => {
      pump();
      const stop = MP.every ? MP.every(pump, 1000) : ((t) => () => clearInterval(t))(setInterval(pump, 1000));
      const fail = () => {
        stop();
        reject(new Error('no-data'));
      };
      const t0 = Date.now();
      const check = setInterval(() => {
        const fs = Array.from(FEEDS.values());
        const done = fs.filter((f) => f.ok || f.fails).length;
        const ok = fs.filter((f) => f.ok).length;
        const tooLong = Date.now() - t0 > 14000;
        if ((done === fs.length && fs.length && (ok || fs.every((f) => f.fails >= 2))) || (tooLong && ok)) {
          clearInterval(check);
          NET.firstDone = true;
          if (ok) resolve({ ok, total: fs.length });
          else fail();
        } else if (tooLong) {
          clearInterval(check);
          fail();
        }
      }, 250);
    });
    return started;
  }
  function want(focus, all) {
    WANT.focus = new Set(focus);
    WANT.all = new Set(all);
  }
  const ID_RE = /^([a-z0-9.]+):(\d{3,12})$/;
  function getMatch(id) {
    const m = M.get(id);
    if (m) return m;
    const p = ID_RE.exec(String(id || ''));
    if (!p || !LG[p[1]]) return null;
    if (!LAZY.has(id)) LAZY.set(id, { eid: p[2], at: 0, busy: false });
    return null;
  }
  function list(now) {
    const [a, b] = span(now);
    const out = [];
    for (const m of M.values()) {
      if (m.status.void && now - m.ko > 3 * 3600e3) continue;
      const ph = m.status.ph;
      const live = ph === '1H' || ph === '2H' || ph === 'HT';
      if (live || (m.ko >= a && m.ko < b)) out.push(m);
    }
    return out;
  }
  function status() {
    const now = Date.now();
    return { ok: NET.ok, err: NET.err, errN: NET.errN, age: NET.ok ? now - NET.ok : Infinity, busy: NET.busy, lastErr: NET.lastErr };
  }
  function isValidId(id) {
    const p = ID_RE.exec(String(id || ''));
    return !!(p && LG[p[1]]);
  }
  function srcOf(m, st) {
    const live = st.ph === '1H' || st.ph === '2H' || st.ph === 'HT';
    if (!live && st.ph !== 'pre') return '';
    const X = oddsSrcs(m, live, st.now || Date.now());
    return X.length ? X[0].prov : '';
  }

  MP.live = {
    LIVE: true, SRC: '365Scores', LEAGUES, STAT: SIM.STAT, PICKS: SIM.PICKS, selKey: SIM.selKey, grpKey: SIM.grpKey, parseKey: SIM.parseKey, valid: SIM.valid, selLabel: SIM.selLabel,
    start, want, status, list, getMatch, isValidId, stateAt, poss, count, probs, oddOf, real, srcOf, mainLine, evalSel, selProb, ftAt,
    _M: M, _parseStatus: parseStatus, _parseLines: parseLines, _fitMu: fitMu, _applyGame: applyGame, _applyStats: applyStats, _applyBets: applyBets, _rebuild: rebuild, _feeds: FEEDS
  };
})(typeof window !== 'undefined' ? window : globalThis);
