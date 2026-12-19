/* Gerçek maç verisi. ESPN'in herkese açık skor servisinden (site.api.espn.com) bugünün maçlarını,
   skor ve dakikayı, takım istatistiklerini, önemli olayları ve DraftKings oranlarını çeker.
   app.js bu modülü sim.js ile aynı arayüzle kullanır (MP.live). Piyasa oranı olmayan bahisler için
   oranlar, gerçek orana uydurulan bir Poisson modelinden hesaplanır ve arayüzde ≈ ile ayrılır. */
(function (G) {
  'use strict';
  const MP = G.MP || (G.MP = {});
  const SIM = MP.sim;
  if (!SIM) return;
  const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pad = (n) => (n < 10 ? '0' : '') + n;

  const LEAGUES = [
    { id: 'tur.1', name: 'Süper Lig', flag: 'tr' },
    { id: 'eng.1', name: 'Premier League', flag: 'en' },
    { id: 'esp.1', name: 'LaLiga', flag: 'es' },
    { id: 'ita.1', name: 'Serie A', flag: 'it' },
    { id: 'ger.1', name: 'Bundesliga', flag: 'de' },
    { id: 'fra.1', name: 'Ligue 1', flag: 'fr' },
    { id: 'uefa.champions', name: 'Şampiyonlar Ligi', flag: 'eu' },
    { id: 'uefa.europa', name: 'Avrupa Ligi', flag: 'eu' },
    { id: 'uefa.europa.conf', name: 'Konferans Ligi', flag: 'eu' },
    { id: 'ned.1', name: 'Eredivisie', flag: 'nl' },
    { id: 'por.1', name: 'Liga Portugal', flag: 'pt' },
    { id: 'eng.2', name: 'Championship', flag: 'en' },
    { id: 'ger.2', name: '2. Bundesliga', flag: 'de' },
    { id: 'bel.1', name: 'Belçika Pro Lig', flag: 'be' },
    { id: 'sco.1', name: 'İskoçya Premiership', flag: 'sco' }
  ];
  const LG = {};
  LEAGUES.forEach((L, i) => {
    L.idx = i;
    LG[L.id] = L;
  });
  // lig başına takım ortalamaları (maç başına): şut, isabetli, korner, faul, kart, ofsayt
  const PRI = { shots: 12.4, sot: 4.3, cor: 4.9, fouls: 11.4, cards: 2.1, offs: 1.8 };
  const PRL = { 'tur.1': { fouls: 13.4, cards: 2.7 }, 'esp.1': { fouls: 12.6, cards: 2.5 }, 'ita.1': { fouls: 12.8, cards: 2.3 }, 'por.1': { fouls: 13.6, cards: 2.6 } };

  /* ---------- takımlar ---------- */
  // Süper Lig: ESPN kimliği → Türkçe ad, kısaltma, renkler
  const TRT = {
    432: ['Galatasaray', 'GS', '#a90432', '#fdb912'], 436: ['Fenerbahçe', 'FB', '#163962', '#ffed00'],
    1895: ['Beşiktaş', 'BJK', '#16181a', '#ffffff'], 997: ['Trabzonspor', 'TS', '#7b1631', '#5aa6e0'],
    7914: ['Başakşehir', 'İBFK', '#ff6600', '#0b1f4a'], 789: ['Göztepe', 'GÖZ', '#ffd200', '#d71920'],
    6870: ['Kasımpaşa', 'KAS', '#1d3d8f', '#ffffff'], 20729: ['Eyüpspor', 'EYP', '#6a2c91', '#ffd200'],
    7656: ['Çaykur Rizespor', 'RİZ', '#00843d', '#005ca9'], 996: ['Gençlerbirliği', 'GEN', '#d3122f', '#16181a'],
    19267: ['Erzurumspor FK', 'ERZ', '#1c63b7', '#ffffff'], 132334: ['Çorum FK', 'ÇOR', '#d3122f', '#16181a'],
    20070: ['Gaziantep FK', 'GFK', '#d3122f', '#16181a'], 995: ['Kocaelispor', 'KOC', '#00843d', '#16181a'],
    7648: ['Konyaspor', 'KON', '#1f9a3a', '#ffffff'], 11429: ['Samsunspor', 'SAM', '#e30a17', '#ffffff'],
    9078: ['Alanyaspor', 'ALA', '#f39200', '#00843d'], 132335: ['Amedspor', 'AMD', '#00843d', '#d3122f'],
    5297: ['Antalyaspor', 'ANT', '#e30a17', '#ffffff'], 7660: ['Kayserispor', 'KAY', '#ffd200', '#d3122f'],
    5299: ['Sivasspor', 'SİV', '#d3122f', '#ffffff'], 18496: ['Hatayspor', 'HTY', '#8b1e3f', '#ffffff'],
    11431: ['Bodrum FK', 'BOD', '#00843d', '#ffffff']
  };
  // ESPN'deki İngilizce adı Türkçe yazılan takımlar
  const TRN = { Fenerbahce: 'Fenerbahçe', Besiktas: 'Beşiktaş', 'Istanbul Basaksehir': 'Başakşehir', Goztepe: 'Göztepe', 'Bayern Munich': 'Bayern Münih', 'FC Cologne': 'Köln', Internazionale: 'Inter' };
  const hexOk = (h) => /^[0-9a-f]{6}$/i.test(h || '');
  function hashCol(s) {
    const P = [['#c8102e', '#ffffff'], ['#0b4ea2', '#ffffff'], ['#1f9a3a', '#ffffff'], ['#f2c200', '#16181a'], ['#6a2c91', '#ffffff'], ['#e86a10', '#16181a'], ['#14a3c7', '#ffffff'], ['#8b1e3f', '#f0bc42']];
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return P[Math.abs(h) % P.length];
  }
  function logoOf(t) {
    const u = t.logo || (Array.isArray(t.logos) && t.logos[0] && t.logos[0].href) || '';
    const p = /^https:\/\/a\.espncdn\.com(\/i\/teamlogos\/[a-z0-9/_-]+\.png)$/i.exec(u);
    return p ? 'https://a.espncdn.com/combiner/i?img=' + p[1] + '&h=80&w=80' : '';
  }
  function team(tt, lg) {
    const id = String(tt.id || '');
    const tr = TRT[id];
    const raw = String(tt.displayName || tt.name || 'Takım');
    let c1, c2;
    if (tr) {
      c1 = tr[2];
      c2 = tr[3];
    } else {
      const a = hexOk(tt.color) ? '#' + tt.color.toLowerCase() : '', b = hexOk(tt.alternateColor) ? '#' + tt.alternateColor.toLowerCase() : '';
      const ph = !a || (a === '#000000' && (!b || b === '#000000' || b === '#c60000')) || a === b;
      if (ph) [c1, c2] = hashCol(raw);
      else {
        c1 = a;
        c2 = b && b !== a ? b : a === '#ffffff' ? '#16181a' : '#ffffff';
      }
    }
    return {
      id, lg, espn: raw, name: tr ? tr[0] : TRN[raw] || raw, code: tr ? tr[1] : String(tt.abbreviation || raw.slice(0, 3)).toLocaleUpperCase('tr-TR').slice(0, 4),
      c1, c2, logo: logoOf(tt), form: 0
    };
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
  const NET = { ok: 0, err: 0, errN: 0, busy: 0, started: false, firstDone: false };
  async function getJSON(path, ms) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const tm = setTimeout(() => ctl && ctl.abort(), ms || 15000);
    NET.busy++;
    try {
      const r = await fetch(BASE + path, { cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      NET.ok = Date.now();
      NET.errN = 0;
      return j;
    } catch (e) {
      NET.err = Date.now();
      NET.errN++;
      throw e;
    } finally {
      clearTimeout(tm);
      NET.busy--;
    }
  }

  /* ---------- durum çözümleme ---------- */
  const OFF = /POSTPONED|CANCELED|CANCELLED|ABANDONED|FORFEIT/;
  function dispMin(s) {
    const m = /^(\d+)'?(?:\s*\+\s*(\d+))?/.exec(String(s || ''));
    return m ? { b: +m[1], x: m[2] ? +m[2] : 0 } : null;
  }
  const minStr = (b, x) => b + (x ? '+' + x : '') + "'";
  function parseStatus(s) {
    s = s || {};
    const ty = s.type || {};
    const name = String(ty.name || '');
    const state = ty.state || 'pre';
    const per = Number(s.period) || 0;
    const dm = dispMin(s.displayClock) || { b: Math.floor((Number(s.clock) || 0) / 60), x: 0 };
    const o = { state, name, per, b: dm.b, x: dm.x, et: false, void: OFF.test(name), detail: String(ty.shortDetail || ty.detail || '') };
    if (o.void) o.ph = 'FT';
    else if (state === 'pre') o.ph = 'pre';
    else if (state === 'post') o.ph = 'FT';
    else if (/HALFTIME/.test(name)) o.ph = 'HT';
    else if (/END_OF_REGULATION|END_OF_EXTRA|BREAK|SHOOTOUT|PENALTIES/.test(name)) {
      o.ph = 'HT';
      o.et = true;
    } else if (per >= 3 || /OVERTIME|EXTRA_TIME/.test(name)) {
      o.ph = '2H';
      o.et = true;
    } else o.ph = per === 2 ? '2H' : '1H';
    const live = o.ph === '1H' || o.ph === '2H';
    o.min = live ? Math.max(1, o.b + o.x) : o.ph === 'HT' ? 45 : o.ph === 'FT' ? 90 : 0;
    o.disp = live ? minStr(Math.max(1, o.b), o.x) : o.ph === 'HT' ? (o.et ? 'Ara' : 'DA') : o.ph === 'FT' ? (o.void ? (/POSTPONED/.test(name) ? 'Ert.' : 'İpt.') : /AET|PEN/.test(o.detail) ? 'UZ' : 'MS') : '';
    o.rank = o.ph === 'pre' ? 0 : o.ph === '1H' ? 1 : o.ph === 'HT' ? (o.et ? 4 : 2) : o.ph === '2H' ? (o.et ? 5 : 3) : 9;
    o.ord = o.rank * 1000 + o.min;
    return o;
  }

  /* ---------- istatistik ---------- */
  const SK = {
    totalShots: 'shots', shotsOnTarget: 'sot', wonCorners: 'cor', foulsCommitted: 'fouls', yellowCards: 'yc', redCards: 'rc', offsides: 'offs',
    saves: 'saves', blockedShots: 'blk', possessionPct: 'pos', totalPasses: 'pas', accuratePasses: 'apas', totalTackles: 'tk', effectiveTackles: 'etk',
    interceptions: 'int', totalClearance: 'clr', totalCrosses: 'crs', accurateCrosses: 'acrs', penaltyKickGoals: 'pkg', penaltyKickShots: 'pks'
  };
  const CK = ['goals', 'shots', 'sot', 'offt', 'blk', 'cor', 'fouls', 'yc', 'rc', 'offs', 'saves', 'pas', 'apas', 'tk', 'etk', 'int', 'clr', 'crs', 'acrs', 'pkg', 'pks', 'subs', 'pens', 'xg', 'att', 'dang', 'fk', 'thr', 'gk', 'pos'];
  function parseStats(arr) {
    const o = {};
    if (!Array.isArray(arr)) return o;
    for (const x of arr) {
      const k = x && SK[x.name];
      if (!k) continue;
      const v = parseFloat(x.displayValue);
      if (Number.isFinite(v)) o[k] = v;
    }
    return o;
  }
  function cnt() {
    const o = {};
    CK.forEach((k) => (o[k] = [0, 0]));
    return o;
  }

  /* ---------- oranlar ---------- */
  function dec(s) {
    const v = parseFloat(String(s == null ? '' : s).replace('+', ''));
    if (!Number.isFinite(v) || Math.abs(v) < 100) return 0;
    const d = v > 0 ? 1 + v / 100 : 1 + 100 / -v;
    return Math.round(d * 100) / 100;
  }
  function parseOdds(arr) {
    const list = Array.isArray(arr) ? arr.filter((x) => x && typeof x === 'object') : [];
    if (!list.length) return null;
    const o = list.sort((a, b) => ((a.provider && a.provider.priority) || 9) - ((b.provider && b.provider.priority) || 9))[0];
    if (!o) return null;
    const prov = (o.provider && (o.provider.displayName || o.provider.name)) || 'Bahis şirketi';
    const side = (x, live) => x && (live ? x.current || x.live : x.close || x.open);
    const grab = (live) => {
      const ml = o.moneyline || {}, tt = o.total || {};
      const g = (x) => {
        const v = side(x, live);
        return v ? dec(v.odds) : 0;
      };
      const r = { prov, h: g(ml.home), d: g(ml.draw), a: g(ml.away), line: 0, ov: 0, un: 0 };
      const ov = side(tt.over, live), un = side(tt.under, live);
      if (ov && un) {
        const L = parseFloat(String(ov.line || '').replace(/^[ou]/i, ''));
        if (Number.isFinite(L) && Math.abs((L % 1) - 0.5) < 1e-9 && L > 0 && L < 15) {
          r.line = L;
          r.ov = dec(ov.odds);
          r.un = dec(un.odds);
        }
      }
      const s3 = r.h > 1 && r.d > 1 && r.a > 1 ? 1 / r.h + 1 / r.d + 1 / r.a : 0;
      if (!(s3 > 1 && s3 < 1.3)) r.h = r.d = r.a = 0;
      const s2 = r.ov > 1 && r.un > 1 ? 1 / r.ov + 1 / r.un : 0;
      if (!(s2 > 1 && s2 < 1.25)) r.line = r.ov = r.un = 0;
      return r.h || r.line ? r : null;
    };
    return { pre: grab(false), live: grab(true) };
  }
  const oddSig = (o) => (o ? [o.h, o.d, o.a, o.line, o.ov, o.un].join(',') : '');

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
  const sideByName = (m, nm) => {
    if (!nm) return -1;
    nm = String(nm);
    return nm === m.home.espn ? 0 : nm === m.away.espn ? 1 : -1;
  };
  function sides(comp) {
    const cs = ((comp && comp.competitors) || []).filter((c) => c && typeof c === 'object');
    return [cs.find((c) => c.homeAway === 'home') || cs[0], cs.find((c) => c.homeAway === 'away') || cs[1]];
  }
  function ensure(lg, eid, comp, date) {
    const id = lg + ':' + eid;
    let m = M.get(id);
    const [hc, ac] = sides(comp);
    if (!hc || !ac || !hc.team || !ac.team) return m || null;
    if (!m) {
      const home = team(hc.team, lg), away = team(ac.team, lg);
      m = {
        id, eid: String(eid), lg, L: LG[lg], home, away, t: [home, away], ko: Date.parse(date) || Date.now(), form: 0,
        status: parseStatus(null), stAt: 0, sc: [0, 0], sbS: [{}, {}], sbAt: 0, sumS: null, sumAt: 0, sumTry: 0,
        sbKeys: [], sumKeys: null, lines: null, plays: null, pbp: false,
        ev: [], seen: new Set(), base: null, lastAt: 0, built: false,
        pre: null, mk: null, mkSig: '', mkAt: 0, lam: [1.42, 1.13], lamSrc: 'prior', fitSig: '',
        rate: [{}, {}], q: [0.5, 0.5], pacc: [0, 0],
        susp: -1e15, scAt: -1e15, ftSeen: 0, v: 0
      };
      m.kit = kits(home, away);
      M.set(id, m);
    } else if (date) m.ko = Date.parse(date) || m.ko;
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

  /* ---------- önemli olaylar ---------- */
  function perOf(dv, p) {
    if (p) return p;
    const d = dispMin(dv);
    if (!d) return 1;
    if (d.b === 45 && d.x) return 1;
    if (d.b === 90 && d.x) return 2;
    return d.b <= 45 ? 1 : d.b <= 90 ? 2 : d.b <= 105 ? 3 : 4;
  }
  function keyFromSum(m, k) {
    const ty = String((k.type && k.type.type) || '');
    const txt = String(k.text || '') + ' ' + String(k.shortText || '');
    const s = sideOf(m, k.team && k.team.id);
    const dv = k.clock && k.clock.displayValue;
    const base = { s, c: Number(k.clock && k.clock.value) || 0, p: perOf(dv, k.period && k.period.number), dm: dmText(dv), wc: Date.parse(k.wallclock) || 0 };
    if (k.scoringPlay || /^goal|own-goal|penalty---scored/.test(ty)) return Object.assign(base, { t: 'goal', pen: /penalty/i.test(ty) || /penalty/i.test(k.shortText || ''), og: /own/i.test(ty) });
    if (/red-card/.test(ty)) return Object.assign(base, { t: 'rc', y2: /second yellow/i.test(txt) });
    if (/yellow-card/.test(ty)) return Object.assign(base, /second yellow/i.test(txt) ? { t: 'rc', y2: true } : { t: 'yc' });
    if (/substitution/.test(ty)) return Object.assign(base, { t: 'sub' });
    if (/penalty---(saved|missed)/.test(ty)) return Object.assign(base, { t: 'penmiss', saved: /saved/.test(ty) });
    return null;
  }
  function keyFromDetail(m, d) {
    const dv = d.clock && d.clock.displayValue;
    const base = { s: sideOf(m, d.team && d.team.id), c: Number(d.clock && d.clock.value) || 0, p: perOf(dv, 0), dm: dmText(dv), wc: 0 };
    if (d.scoringPlay) return Object.assign(base, { t: 'goal', pen: !!d.penaltyKick, og: !!d.ownGoal });
    if (d.redCard) return Object.assign(base, { t: 'rc' });
    if (d.yellowCard) return Object.assign(base, { t: 'yc' });
    return null;
  }
  function dmText(dv) {
    const d = dispMin(dv);
    return d ? minStr(d.b, d.x) : '';
  }
  // özet (daha ayrıntılı) ile skor tablosundaki olayları birleştir; aynı olay iki kez sayılmaz
  const kid = (k) => k.t + k.s + 'p' + k.p + k.dm;
  function mergeKeys(m) {
    const out = [], have = new Set();
    const add = (k) => {
      const id = kid(k);
      if (have.has(id)) return;
      have.add(id);
      out.push(Object.assign({ id }, k));
    };
    const fresh = m.sumKeys && m.sumAt >= m.sbAt - 30e3;
    if (m.sumKeys) m.sumKeys.forEach((k) => (fresh || k.t === 'sub' || k.t === 'penmiss') && add(k));
    m.sbKeys.forEach(add);
    if (m.sumKeys && !fresh) m.sumKeys.forEach(add);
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
    let t = tally();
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

  /* ---------- saha olayları ---------- */
  const PT = { 'shot-on-target': 'sot', 'shot-off-target': 'shot', 'shot-blocked': 'blk', 'shot-hit-woodwork': 'post', 'corner-awarded': 'cor', offside: 'off', 'yellow-card': 'yc', 'red-card': 'rc', substitution: 'sub', foul: 'foul', 'penalty---saved': 'pmiss', 'penalty---missed': 'pmiss' };
  const MOMW = { sot: 5, shot: 4, post: 4, blk: 3, cor: 2.5, goal: 8, pen: 5 };
  function toPitch(s, fx, fy) {
    if (!Number.isFinite(fx) || !Number.isFinite(fy)) return [null, null];
    const x = clamp(fx, 0, 100) * 1.05, y = clamp(fy, 0, 100) * 0.68;
    return s === 0 ? [x, y] : [105 - x, 68 - y];
  }
  function playsFrom(m, comm) {
    if (!Array.isArray(comm)) return null;
    const out = [], ids = new Set();
    let pos = 0;
    for (const c of comm) {
      const p = c && c.play;
      if (!p || !p.type) continue;
      const pid = 'p' + (p.id || c.sequence);
      if (ids.has(pid)) continue;
      const ty = String(p.type.type || '');
      const txt = String(p.text || c.text || '');
      let t = PT[ty];
      if (/^goal|own-goal|penalty---scored/.test(ty)) t = 'goal';
      if (!t) continue;
      if (t === 'foul' && !/^foul by/i.test(txt)) continue;
      let s = sideByName(m, p.team && p.team.displayName);
      if (t === 'foul') {
        const mm = /\(([^()]+)\)\.?\s*$/.exec(txt);
        if (mm && sideByName(m, mm[1]) >= 0) s = sideByName(m, mm[1]);
      }
      if (s < 0) continue;
      ids.add(pid);
      const fx = Number(p.fieldPositionX), fy = Number(p.fieldPositionY);
      if (Number.isFinite(fx) && (fx || fy)) pos++;
      let xy = toPitch(s, fx, fy);
      if (t === 'goal') xy = toPitch(s, 99.6, Number.isFinite(Number(p.goalPositionY)) ? 44.6 + Number(p.goalPositionY) * 0.11 : 50);
      if (t === 'cor' && xy[0] !== null) xy = toPitch(s, 99.4, fy < 50 ? 1 : 99);
      const dv = p.clock && p.clock.displayValue;
      out.push({
        id: pid, t, s, c: Number(p.clock && p.clock.value) || 0, p: perOf(dv, p.period && p.period.number), dm: dmText(dv),
        x: xy[0], y: xy[1], k: /penalty/.test(ty) ? 'pen' : /header/.test(ty) ? 'head' : /free-kick/.test(ty) ? 'fk' : '', seq: Number(c.sequence) || 0, wc: Date.parse(p.wallclock) || 0
      });
    }
    return pos >= 3 ? out : null;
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
      default:
        fx = 50;
        fy = 50;
    }
    const xy = toPitch(s, fx, fy);
    return { id: 's' + t + s + n, t, s, c: st.clk, p: st.ph === '2H' ? 2 : 1, dm: st.disp, x: xy[0], y: xy[1], k: '', syn: 1, at: 0 };
  }

  /* ---------- yeniden kurma ---------- */
  const DELTA = [['sot', 'sot'], ['blk', 'blk'], ['cor', 'cor'], ['fouls', 'foul'], ['offs', 'off']];
  function rebuild(m, now) {
    const S = m.status;
    const st = {
      ph: S.ph, et: S.et, void: S.void, disp: S.disp, min: S.min, x: (now - m.ko) / 1000,
      clk: S.ph === '1H' || S.ph === '2H' ? (S.min - 0.5) * 60 : S.ph === 'HT' ? 2700 : S.ph === 'FT' ? 5400 : 0,
      sc: m.sc.slice(), red: [0, 0], cnt: [cnt(), cnt(), cnt()], keys: [], mom: new Float32Array(100), momOk: false, i: 0, pos: null, susp: m.susp, live: true
    };
    // istatistikler: sayılarda iki kaynağın büyüğü, topla oynamada yenisi
    const A = m.sbS, B = m.sumS;
    const C0 = st.cnt[0];
    for (let T = 0; T < 2; T++) {
      for (const k of CK) {
        if (k === 'pos' || k === 'goals') continue;
        const a = A[T][k], b = B ? B[T][k] : undefined;
        const v = Math.max(Number.isFinite(a) ? a : 0, Number.isFinite(b) ? b : 0);
        C0[k][T] = v;
      }
      C0.goals[T] = st.sc[T];
    }
    const pa = A[0].pos, pb = B && B[0].pos;
    const pv = B && Number.isFinite(pb) && (m.sumAt >= m.sbAt || !Number.isFinite(pa)) ? [pb, B[1].pos] : Number.isFinite(pa) ? [pa, A[1].pos] : null;
    if (pv && pv[0] + pv[1] > 0) st.pos = pv;
    // önemli olaylar
    const keys = mergeKeys(m);
    fixGoals(keys, st.sc);
    const kn = [0, 0], yel = [0, 0];
    keys.forEach((k) => {
      if (k.s < 0) return;
      if (k.t === 'rc') kn[k.s]++;
      if (k.t === 'yc') yel[k.s]++;
      if (k.t === 'sub') C0.subs[k.s]++;
      if (k.t === 'goal' && k.pen) C0.pens[k.s]++;
      if (k.t === 'penmiss') C0.pens[k.s]++;
      const P = k.p === 1 ? 1 : k.p === 2 ? 2 : 0;
      if (P && (k.t === 'goal' || k.t === 'yc' || k.t === 'rc')) st.cnt[P][k.t === 'goal' ? 'goals' : k.t][k.s]++;
    });
    for (let T = 0; T < 2; T++) {
      C0.rc[T] = Math.max(C0.rc[T], kn[T]);
      C0.yc[T] = Math.max(C0.yc[T], yel[T]);
      st.red[T] = C0.rc[T];
    }
    const lt = m.lines && [0, 1].map((T) => m.lines[T].reduce((a, v) => a + v, 0));
    if (lt && lt[0] === st.sc[0] && lt[1] === st.sc[1]) {
      for (let P = 1; P <= 2; P++) for (let T = 0; T < 2; T++) st.cnt[P].goals[T] = m.lines[T][P - 1] || 0;
    }
    C0.offt = [0, 1].map((T) => Math.max(0, C0.shots[T] - C0.sot[T] - C0.blk[T]));
    const g1 = st.cnt[1].goals;
    if (S.ph !== 'pre' && S.ph !== '1H') keys.push({ id: 'ht', t: 'ht', s: -1, c: 2700, p: 1, dm: 'DA', sc: g1.slice(), wc: 0 });
    if (S.ph === 'FT' && !S.void) keys.push({ id: 'ft', t: 'ft', s: -1, c: 5400, p: 2, dm: S.disp, sc: st.sc.slice(), wc: 0 });
    keys.sort((a, b) => a.p - b.p || a.c - b.c || (a.t === 'ht' || a.t === 'ft' ? 1 : 0) - (b.t === 'ht' || b.t === 'ft' ? 1 : 0));
    keys.forEach((k) => {
      k.w = k.wc ? (k.wc - m.ko) / 1000 : k.p === 1 ? k.c : k.c + 1080;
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
    // saha olayları
    buildEvents(m, st, now);
    // momentum
    if (m.pbp) {
      st.momOk = true;
      for (const e of m.ev) {
        const w = MOMW[e.t];
        if (!w || e.s < 0) continue;
        const bi = e.p === 1 ? Math.min(49, (e.c / 60) | 0) : e.p === 2 ? 50 + Math.min(49, Math.max(0, ((e.c - 2700) / 60) | 0)) : -1;
        if (bi >= 0) st.mom[bi] += e.s === 0 ? w : -w;
      }
    }
    m.st = st;
    model(m, st);
    m.v++;
  }
  function buildEvents(m, st, now) {
    // ilk yüklemede ve bir kaynak ilk kez geldiğinde olaylar geçmiş sayılır (sahada yeniden oynatılmaz)
    const initial = !m.built || (m.plays && !m.playsIn);
    const init = !m.built || (m.sumKeys && !m.keysIn);
    const seenAdd = (e) => {
      if (m.seen.has(e.id)) return false;
      m.seen.add(e.id);
      return true;
    };
    const queue = (e) => {
      if (initial) e.at = 0;
      else {
        const gap = 3500;
        e.at = Math.max(now, m.lastAt + gap);
        if (e.at - now > 16000) e.at = now + 16000;
        m.lastAt = e.at;
      }
    };
    if (m.plays) {
      m.pbp = true;
      const old = new Map(m.ev.map((e) => [e.id, e]));
      const list = m.plays.slice().sort((a, b) => a.p - b.p || a.c - b.c || a.seq - b.seq);
      const out = [];
      for (const e of list) {
        const o = old.get(e.id);
        if (o) {
          out.push(o);
          continue;
        }
        if (seenAdd(e)) queue(e);
        else e.at = 0;
        out.push(e);
      }
      m.ev = out.slice(-240);
      m.playsIn = true;
    } else {
      // konum verisi olmayan liglerde: önemli olaylar + iki güncelleme arasındaki istatistik artışları
      const add = [];
      for (const k of st.keys) {
        if (k.t !== 'goal' && k.t !== 'yc' && k.t !== 'rc' && k.t !== 'sub' && k.t !== 'penmiss') continue;
        if (k.s < 0 || m.seen.has('k' + k.id)) continue;
        m.seen.add('k' + k.id);
        if (init) {
          if (k.t !== 'sub') add.push({ id: 'k' + k.id, t: k.t === 'penmiss' ? 'pmiss' : k.t, s: k.s, c: k.c, p: k.p, dm: k.dm, x: null, y: null, k: k.pen ? 'pen' : '', y2: k.y2, at: 0 });
          continue;
        }
        let xy = [null, null];
        if (k.t === 'goal') xy = toPitch(k.og ? 1 - k.s : k.s, 99.6, 50);
        const e = { id: 'k' + k.id, t: k.t === 'penmiss' ? 'pmiss' : k.t, s: k.s, c: k.c, p: k.p, dm: k.dm, x: xy[0], y: xy[1], k: k.pen ? 'pen' : '', y2: k.y2 };
        queue(e);
        add.push(e);
      }
      const C0 = st.cnt[0];
      const tot = {};
      DELTA.forEach(([k]) => (tot[k] = C0[k].slice()));
      tot.shots = C0.shots.slice();
      if (m.base && !init && (st.ph === '1H' || st.ph === '2H')) {
        for (let T = 0; T < 2; T++) {
          const goalsNew = add.filter((e) => e.t === 'goal' && e.s === T).length;
          const dSot = Math.max(0, tot.sot[T] - m.base.sot[T] - goalsNew);
          const dBlk = Math.max(0, tot.blk[T] - m.base.blk[T]);
          const dShot = Math.max(0, tot.shots[T] - m.base.shots[T] - goalsNew - dSot - dBlk);
          const mk = (t, d, n0) => {
            for (let i = 0; i < Math.min(3, d); i++) {
              const e = synth(m, t, T, n0 + i, now, st);
              queue(e);
              add.push(e);
            }
          };
          mk('sot', dSot, tot.sot[T]);
          mk('blk', dBlk, tot.blk[T]);
          mk('shot', dShot, tot.shots[T]);
          mk('cor', Math.max(0, tot.cor[T] - m.base.cor[T]), tot.cor[T]);
          mk('foul', Math.max(0, tot.fouls[T] - m.base.fouls[T]), tot.fouls[T]);
          mk('off', Math.max(0, tot.offs[T] - m.base.offs[T]), tot.offs[T]);
        }
      }
      m.base = tot;
      if (add.length) m.ev = m.ev.concat(add).slice(-160);
    }
    if (m.sumKeys) m.keysIn = true;
    m.built = true;
  }

  /* ---------- oran modeli ---------- */
  function model(m, st) {
    const live = st.ph === '1H' || st.ph === '2H' || st.ph === 'HT';
    const src = live && m.mk && !stale(m) ? m.mk : m.pre;
    if (m.mk && m.mkAt !== m.mkStAt) {
      // oranın değiştiği andaki maç durumu: model bu duruma göre uydurulur
      m.mkStAt = m.mkAt;
      m.mkState = { ph: st.ph, clk: st.clk, sc: st.sc.slice(), red: st.red.slice() };
    }
    const sig = (src ? oddSig(src) : '') + '|' + (src === m.mk ? m.mkAt : 'pre');
    if (sig !== m.fitSig) {
      m.fitSig = sig;
      const ms = src === m.mk && m.mkState ? m.mkState : { ph: 'pre', clk: 0, sc: [0, 0], red: [0, 0] };
      const ph = ms.ph, sc = ms.sc, red = ms.red;
      const r = remain(ph, ms.clk / 60)[0];
      const mu = src && r > 0.08 ? fitMu(src, sc) : null;
      if (mu) {
        m.lam = [clamp(mu[0] / r / redF(red, 0), 0.05, 5), clamp(mu[1] / r / redF(red, 1), 0.05, 5)];
        m.lamSrc = src === m.mk ? 'live' : 'pre';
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
  // gol sonrası piyasa oranı henüz güncellenmediyse eski oran kullanılmaz
  const stale = (m) => m.scAt > m.mkAt - 3000;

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
      mu = side === 2 ? rt(0) + rt(1) : rt(side);
    }
    return pOverN(cur, mu, line);
  }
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
    const o = live ? (m.mk && !stale(m) ? m.mk : null) : st.ph === 'pre' ? m.pre : null;
    if (!o) return 0;
    let v = 0;
    if (s.mk === '1x2' && o.h) v = s.pick === '1' ? o.h : s.pick === 'X' ? o.d : o.a;
    else if (s.mk === 'ou' && s.stat === 'goals' && s.side === 2 && s.per === 0 && o.line && s.line === o.line) v = s.pick === 'Üst' ? o.ov : o.un;
    return v >= 1.02 ? v : 0;
  }
  function real(m, st, s) {
    return realOdd(m, st, s) > 0;
  }
  // > 0: oran, 0: kapalı, -1: askıda (gol sonrası kısa süre)
  function oddOf(m, st, s) {
    if (st.ph === 'FT' || st.et) return 0;
    if ((s.mk === 'ht' || (s.mk === 'ou' && s.per === 1)) && st.ph !== 'pre' && st.ph !== '1H') return 0;
    if (s.mk === 'ou' && s.per === 1 && s.stat !== 'goals') return 0;
    if (evalSel(m, st, s).st !== 'open') return 0;
    if ((st.now || Date.now()) - m.susp < 30000) return -1;
    const rv = realOdd(m, st, s);
    if (rv) return rv;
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
  function dayStart(t) {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function days(now) {
    const out = [];
    const d0 = new Date(now);
    const h = d0.getHours();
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
  function applyEvent(lg, ev, at) {
    const comp = ev && ev.competitions && ev.competitions[0];
    if (!comp) return null;
    const m = ensure(lg, ev.id, comp, ev.date);
    if (!m) return null;
    const [hc, ac] = sides(comp);
    if (!hc || !ac) return null;
    const stt = parseStatus(ev.status || comp.status);
    const sc = [parseInt(hc.score, 10) || 0, parseInt(ac.score, 10) || 0];
    setStatus(m, stt, stt.ph === 'pre' ? [0, 0] : sc, at);
    m.sbS = [parseStats(hc.statistics), parseStats(ac.statistics)];
    m.sbAt = at;
    m.sbKeys = (Array.isArray(comp.details) ? comp.details : []).filter(Boolean).map((d) => keyFromDetail(m, d)).filter(Boolean);
    takeOdds(m, comp.odds, at);
    return m;
  }
  function takeOdds(m, arr, at) {
    const o = parseOdds(arr);
    if (!o) return;
    if (o.pre) m.pre = o.pre;
    const live = m.status.ph === '1H' || m.status.ph === '2H' || m.status.ph === 'HT';
    const L = live ? o.live : null;
    const sig = oddSig(L);
    if (sig !== m.mkSig) {
      m.mkSig = sig;
      m.mkAt = at;
    }
    m.mk = L;
  }
  function applySummary(lg, eid, j, at) {
    const hd = j && j.header && j.header.competitions && j.header.competitions[0];
    if (!hd) return null;
    const m = ensure(lg, eid, hd, hd.date);
    if (!m) return null;
    const [hc, ac] = sides(hd);
    if (!hc || !ac) return null;
    const stt = parseStatus(hd.status);
    const sc = [parseInt(hc.score, 10) || 0, parseInt(ac.score, 10) || 0];
    setStatus(m, stt, stt.ph === 'pre' ? [0, 0] : sc, at);
    const ln = (c) => (Array.isArray(c.linescores) ? c.linescores.map((x) => parseInt(x.displayValue, 10) || 0) : null);
    const lh = ln(hc), la = ln(ac);
    m.lines = lh && la && lh.length && la.length ? [lh, la] : null;
    const bt = ((j.boxscore && j.boxscore.teams) || []).filter(Boolean);
    const bh = bt.find((t) => t.homeAway === 'home' || (t.team && String(t.team.id) === m.home.id));
    const ba = bt.find((t) => t.homeAway === 'away' || (t.team && String(t.team.id) === m.away.id));
    if (bh && ba) m.sumS = [parseStats(bh.statistics), parseStats(ba.statistics)];
    if (Array.isArray(j.keyEvents)) m.sumKeys = j.keyEvents.filter(Boolean).map((k) => keyFromSum(m, k)).filter(Boolean);
    m.plays = playsFrom(m, j.commentary);
    if (j.pickcenter || j.odds) {
      // özet "live" alanını kullanır; skor tablosuyla aynı biçime çevir
      const src = (j.pickcenter && j.pickcenter.length ? j.pickcenter : j.odds) || [];
      const conv = (Array.isArray(src) ? src : []).filter((o) => o && typeof o === 'object').map((o) => {
        const fix = (x) => (x ? { open: x.open, close: x.close, current: x.live || x.current } : x);
        const ml = o.moneyline || {}, tt = o.total || {};
        return Object.assign({}, o, { moneyline: { home: fix(ml.home), draw: fix(ml.draw), away: fix(ml.away) }, total: { over: fix(tt.over), under: fix(tt.under) } });
      });
      if (!(m.sbAt && at - m.sbAt < 40000)) takeOdds(m, conv, at);
    }
    m.sumAt = at;
    return m;
  }
  function feedKey(lg, d) {
    return lg + '|' + d;
  }
  async function loadFeed(f) {
    const at0 = Date.now();
    try {
      const j = await getJSON(f.lg + '/scoreboard?dates=' + f.d + '&limit=200');
      const at = Date.now();
      const evs = j && Array.isArray(j.events) ? j.events : [];
      let live = false, soon = false;
      for (const ev of evs) {
        try {
          const m = applyEvent(f.lg, ev, at);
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
      f.n = evs.length;
      const today = f.d === ymd(new Date(at));
      f.next = at + (live ? 20e3 : soon ? 30e3 : today ? 5 * 60e3 : 15 * 60e3);
    } catch (e) {
      f.fails = (f.fails || 0) + 1;
      f.next = Date.now() + Math.min(120e3, 8e3 * Math.pow(2, f.fails - 1));
    }
    return Date.now() - at0;
  }
  // beklenmedik veri: o maçı atla, konsolda bir kez söyle
  let badN = 0;
  function badData(e) {
    if (badN++ < 3 && typeof console !== 'undefined') console.warn('ESPN verisinde beklenmedik alan; maç atlandı.', e);
  }
  async function loadSummary(m) {
    m.sumTry = Date.now();
    try {
      const j = await getJSON(m.lg + '/summary?event=' + m.eid);
      const at = Date.now();
      applySummary(m.lg, m.eid, j, at);
      rebuild(m, at);
      m.sumFails = 0;
    } catch (e) {
      m.sumFails = (m.sumFails || 0) + 1;
    }
  }
  async function loadLazy(lg, eid) {
    try {
      const j = await getJSON(lg + '/summary?event=' + eid);
      const at = Date.now();
      const m = applySummary(lg, eid, j, at);
      if (m) {
        rebuild(m, at);
        m.sumTry = at;
      }
    } catch (e) {}
  }
  function sumDue(m, now) {
    if (m.sumBusy) return false;
    const ph = m.status.ph;
    const focus = WANT.focus.has(m.id), want = focus || WANT.all.has(m.id);
    if (!want) return false;
    const back = Math.min(120e3, 10e3 * Math.pow(2, m.sumFails || 0) - 10e3);
    if (now - m.sumTry < back) return false;
    if (ph === 'pre') return false;
    if (ph === 'FT') return !m.sumAt || m.sumAt < ftAt(m) + 60e3 ? now - m.sumTry > 30e3 : false;
    return now - m.sumTry > (focus ? 15e3 : 45e3);
  }
  const MAXQ = 6;
  function pump() {
    const now = Date.now();
    const ds = days(now);
    const keep = new Set();
    for (const L of LEAGUES)
      for (const d of ds) {
        const k = feedKey(L.id, d);
        keep.add(k);
        if (!FEEDS.has(k)) FEEDS.set(k, { lg: L.id, d, next: 0, busy: false, fails: 0, ok: 0 });
      }
    for (const k of Array.from(FEEDS.keys())) if (!keep.has(k)) FEEDS.delete(k);
    let q = NET.busy;
    for (const f of FEEDS.values()) {
      if (q >= MAXQ) break;
      if (f.busy || now < f.next) continue;
      f.busy = true;
      q++;
      loadFeed(f).finally(() => (f.busy = false));
    }
    for (const m of M.values()) {
      if (q >= MAXQ) break;
      if (!sumDue(m, now)) continue;
      m.sumBusy = true;
      q++;
      loadSummary(m).finally(() => (m.sumBusy = false));
    }
    for (const [id, L] of LAZY) {
      if (q >= MAXQ) break;
      if (L.busy || now - L.at < 5 * 60e3 || M.has(id)) continue;
      L.busy = true;
      L.at = now;
      q++;
      loadLazy(L.lg, L.eid).finally(() => (L.busy = false));
    }
  }
  let started = null;
  function start() {
    if (started) return started;
    NET.started = true;
    started = new Promise((resolve, reject) => {
      pump();
      setInterval(pump, 1000);
      const t0 = Date.now();
      const check = setInterval(() => {
        const fs = Array.from(FEEDS.values());
        const done = fs.filter((f) => f.ok || f.fails).length;
        const ok = fs.filter((f) => f.ok).length;
        const tooLong = Date.now() - t0 > 14000;
        if ((done === fs.length && fs.length) || (tooLong && ok)) {
          clearInterval(check);
          NET.firstDone = true;
          if (ok) resolve({ ok, total: fs.length });
          else reject(new Error('no-data'));
        } else if (tooLong || (fs.length && fs.every((f) => f.fails >= 2))) {
          clearInterval(check);
          reject(new Error('no-data'));
        }
      }, 250);
    });
    return started;
  }
  function want(focus, all) {
    WANT.focus = new Set(focus);
    WANT.all = new Set(all);
  }
  function getMatch(id) {
    const m = M.get(id);
    if (m) return m;
    const p = /^([a-z0-9.]+):(\d{3,12})$/.exec(String(id || ''));
    if (!p || !LG[p[1]]) return null;
    if (!LAZY.has(id)) LAZY.set(id, { lg: p[1], eid: p[2], at: 0, busy: false });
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
    return { ok: NET.ok, err: NET.err, errN: NET.errN, age: NET.ok ? now - NET.ok : Infinity, busy: NET.busy };
  }
  function isValidId(id) {
    const p = /^([a-z0-9.]+):(\d{3,12})$/.exec(String(id || ''));
    return !!(p && LG[p[1]]);
  }
  function srcOf(m, st, s) {
    const live = st.ph === '1H' || st.ph === '2H' || st.ph === 'HT';
    const o = live ? (m.mk && !stale(m) ? m.mk : null) : m.pre;
    return o ? o.prov : '';
  }

  MP.live = {
    LIVE: true, LEAGUES, STAT: SIM.STAT, PICKS: SIM.PICKS, selKey: SIM.selKey, grpKey: SIM.grpKey, parseKey: SIM.parseKey, valid: SIM.valid, selLabel: SIM.selLabel,
    start, want, status, list, getMatch, isValidId, stateAt, poss, count, probs, oddOf, real, srcOf, evalSel, selProb, ftAt,
    _M: M, _parseStatus: parseStatus, _parseOdds: parseOdds, _fitMu: fitMu, _applyEvent: applyEvent, _applySummary: applySummary, _rebuild: rebuild, _feeds: FEEDS
  };
})(typeof window !== 'undefined' ? window : globalThis);
