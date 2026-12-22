/* Veri katmanı.
   İddaa (resmî bülten ve sonuç servisi): maçlar, bütün oranlar, canlı skor, dakika, korner, kart.
   SportScore: saha görüntüsü, topla oynama, şut, gol atanlar, form, puan durumu, logo.
   Skorda tek söz sahibi İddaa'dır; ikinci kaynak düşse de bülten ve skorlar çalışır. */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {}), U = MT.util, MK = MT.markets, Q = MT.match;
  const S = 'https://sportsbookv2.iddaa.com/sportsbook', T = 'https://statisticsv2.iddaa.com', P = 'https://sportscore.com/api';

  const AK = new Map(); // birleşen maçların eski numaraları
  const M = new Map(), byEv = new Map(), byBri = new Map(), C = new Map();
  const net = { idd: { ok: 0, err: '', fails: 0 }, ss: { ok: 0, err: '', fails: 0 } };
  const subs = new Set(); let dirty = false, rev = 0;
  const now = () => Date.now();
  const hidden = () => !!MT.BG || (typeof document !== 'undefined' && document.hidden);
  const emit = () => { rev++; subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); };
  const touch = () => { if (dirty) return; dirty = true; setTimeout(() => { dirty = false; emit(); }, 30); };

  function get(url, ms, cache) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 15000);
    return fetch(url, { signal: c.signal, credentials: 'omit', cache: cache || 'no-store' })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch((e) => { throw e && e.name === 'AbortError' ? new Error('zaman aşımı') : /^HTTP/.test(e && e.message) ? e : new Error('bağlantı yok'); })
      .finally(() => clearTimeout(t));
  }
  const idd = (url) => get(url).then((j) => { if (!j || j.isSuccess === false || j.data == null) throw new Error((j && j.error && j.error.code) || 'boş yanıt'); net.idd.ok = now(); net.idd.err = ''; net.idd.fails = 0; return j.data; }, (e) => { net.idd.fails++; net.idd.err = e.message; throw e; });

  // ---------- maç kaydı ----------
  const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
  function blank(id) { return { id, bri: 0, pid: null, lid: null, home: '', away: '', ci: null, ko: 0, mbs: null, oc: 0, il: false, ph: null, s: null, sc: null, live: false, p: box(), l: box(), pct: null, ss: null, log: [], seen: {} }; }
  let bv = 0; // oranlar gerçekten değişince artan sayı: aynı oranlar için hesap yinelenmez
  function box() { return { ids: new Map(), by: {}, at: 0, full: 0, v: ++bv }; }
  function join(a, b) { // aynı maç iki kez açılmışsa birleştir
    if (a === b) return a; ['pid', 'lid', 'bri', 'mbs', 'ko', 'ci', 'home', 'away'].forEach((k) => { if (!a[k]) a[k] = b[k]; });
    if (!a.l.ids.size) a.l = b.l; if (!a.p.ids.size) a.p = b.p; if (!a.sc || (b.sc && b.sc.t > a.sc.t)) { a.sc = b.sc || a.sc; a.s = b.sc ? b.s : a.s; }
    byEv.forEach((v, k) => { if (v === b) byEv.set(k, a); }); byBri.forEach((v, k) => { if (v === b) byBri.set(k, a); }); M.delete(b.id); [b.id].concat(b.alias || []).forEach((i) => AK.set(i, a)); a.alias = (a.alias || []).concat(b.id, b.alias || []); return a;
  }
  function find(bri, ids) {
    let m = bri ? byBri.get(String(bri)) : null;
    ids.forEach((i) => { const x = i && byEv.get(String(i)); if (x) m = m ? join(m, x) : x; });
    if (!m) { m = blank(bri ? 'b' + bri : 'i' + ids.find(Boolean)); M.set(m.id, m); }
    if (bri) { m.bri = bri; byBri.set(String(bri), m); } ids.forEach((i) => i && byEv.set(String(i), m)); return m;
  }

  // ---------- oranlar ----------
  let NAMES = MT.MARKET_NAMES || {};
  function setMarkets(b, raw, full) {
    const t = now(), keep = new Map();
    raw.forEach((r) => {
      const k = MK.parse(r, NAMES), old = b.ids.get(k.id); k.at = t; k.det = full ? true : old ? old.det : false;
      if (old) k.outs.forEach((o) => { const q = old.outs.find((x) => x.no === o.no); if (!q) return; if (q.odd > 1 && o.odd > 1 && q.odd !== o.odd) { o.mv = o.odd > q.odd ? 1 : -1; o.mt = t; b.mt = t; o.from = q.odd; } else if (q.mt) { o.mv = q.mv; o.mt = q.mt; o.from = q.from; } });
      keep.set(k.id, k);
    });
    if (!full) b.ids.forEach((k, id) => { if (!keep.has(id) && k.det && b.full && t - b.full < 180000) keep.set(id, k); }); // ayrıntıdan gelenler bir süre daha geçerli
    if (!alike(b.ids, keep)) b.v = ++bv; b.ids = keep; b.at = t; if (full) b.full = t;
    const by = {}; keep.forEach((k) => { (by[k.key] = by[k.key] || []).push(k); });
    Object.keys(by).forEach((k) => by[k].sort((x, y) => (Array.isArray(x.line) ? 0 : (x.line || 0) - (y.line || 0)))); b.by = by;
  }
  function alike(A, B) {
    if (A.size !== B.size) return false;
    for (const [id, k] of B) { const o = A.get(id); if (!o || o.open !== k.open || o.key !== k.key || o.mbs !== k.mbs || String(o.line) !== String(k.line) || o.outs.length !== k.outs.length) return false; for (let i = 0; i < k.outs.length; i++) { const x = o.outs[i], y = k.outs[i]; if (x.no !== y.no || x.odd !== y.odd || x.w !== y.w) return false; } }
    return true;
  }
  const shut = (b) => { b.ids.forEach((x) => { x.open = false; }); b.gone = true; b.v = ++bv; };
  const side = (m) => (phase(m) === 'live' ? m.l : m.p);
  function mk(m, key, line, b) { const L = (b || side(m)).by[key]; if (!L) return null; if (line === undefined) return L.find((k) => k.open) || L[0]; return L.find((k) => (Array.isArray(k.line) ? String(k.line) === String(line) : k.line === line)) || null; }

  function upsert(e, live) {
    if (e.sid !== 1) return; const m = find(e.bri, [e.i]);
    if (!live || !m.home) { m.home = clean(e.hn) || m.home; m.away = clean(e.an) || m.away; } m.ko = e.d; if (live) { m.lid = String(e.i); if (!m.ci) m.ci = String(e.ci); } else { m.pid = String(e.i); m.ci = String(e.ci); }
    if (!live || m.mbs == null) m.mbs = e.mbc; if (!live) m.oc = e.oc; m.il = m.il || !!e.il;
    setMarkets(live ? m.l : m.p, e.m || [], false); return m;
  }

  // ---------- skor ----------
  // s: 2 ilk yarı, 4 devre arası, 3 ikinci yarı; 5, 6, 10, 12 bitti. 49 gibi ara kodlarda yarı, dakikadan anlaşılır.
  const DONE = new Set([5, 6, 10, 12]);
  const halfOf = (s, n) => (s === 2 ? 1 : s === 4 ? 1.5 : s === 3 ? 2 : n == null ? 0 : n < 45 ? 1 : n === 45 ? 1.5 : 2);
  const pr = (s, k) => (s.ht && s.at && (s.ht[k] != null || s.at[k] != null) ? [+s.ht[k] || 0, +s.at[k] || 0] : null);
  function setScore(m, s, final) {
    const o = m.sc, c = pr(s, 'c') || pr(s, 'r'); if (!c) return;
    if (o && !final && s.t && o.t && s.t < o.t) { ['co', 'hco', 'yc', 'rc'].forEach((k) => { if (!o[k] && pr(s, k)) o[k] = pr(s, k); }); return; }
    const n = { t: s.t || (o ? o.t : 0), at: now(), h: c[0], a: c[1], r: pr(s, 'r'), ht: pr(s, 'ht'), et: pr(s, 'et'), pe: pr(s, 'pe'), co: pr(s, 'co'), hco: pr(s, 'hco'), yc: pr(s, 'yc'), rc: pr(s, 'rc'), min: s.min == null ? null : +s.min, sec: s.sec == null ? null : +s.sec };
    if (o) ['ht', 'co', 'hco', 'yc', 'rc', 'pe', 'et'].forEach((k) => { if (!n[k]) n[k] = o[k]; });
    if (o && n.min == null && !final) n.min = o.min;
    // devre skorunu kendimiz de not alalım: canlı akışta ayrı gelmeyebiliyor
    const hf = halfOf(s.s, n.min); n.mb = hf === 1.5 ? [n.h, n.a] : o ? o.mb : null;
    if (!n.ht && s.s === 4) n.ht = [n.h, n.a]; if (!n.ht && s.s === 3) n.ht = n.mb || (n.h + n.a === 0 ? [0, 0] : null);
    if (n.ht && s.s === 2) n.ht = null;
    if (o && (o.h !== n.h || o.a !== n.a) && !final) m.log.push({ at: now(), min: n.min, h: n.h, a: n.a });
    m.sc = n; m.s = s.s;
  }
  // İddaa bu maçın canlı skorunu vermiyorsa ikinci kaynağın skoru gösterilir (kupon sonuçlandırmada kullanılmaz)
  const alt = (m) => (!m.sc && m.ss && m.ss.sc && (m.ss.st === 'live' || m.ss.st === 'finished') ? m.ss : null);
  const score = (m) => (m.sc ? [m.sc.h, m.sc.a] : alt(m) ? alt(m).sc : null);
  function phase(m) {
    if (m.ph === 3) return 'stop';
    if (m.ph === 2 || (m.s != null && DONE.has(m.s))) return 'done';
    if (m.sc) return 'live'; const z = alt(m); if (z) return z.st === 'live' ? 'live' : 'done';
    if (m.ss && /postpon|cancel|cut off|abandon/i.test(m.ss.tx || '')) return 'stop'; if (m.ph === 1) return now() / 1000 - m.ko < 9000 ? 'live' : 'wait';
    return now() / 1000 > m.ko + 300 ? 'wait' : 'pre';
  }
  // Ekranda görünen süre: "37'", "45+2'", "DA", "MS"
  function clock(m) {
    const p = phase(m); if (p === 'pre') return U.hm(m.ko); if (p === 'done') return m.sc && m.sc.pe && m.sc.pe[0] + m.sc.pe[1] > 0 ? 'Pen.' : 'MS'; if (p === 'stop') { const x = (m.ss && m.ss.tx) || ''; return /postpon/i.test(x) ? 'Ertelendi' : /cancel/i.test(x) ? 'İptal' : 'Yarıda kaldı'; } if (p === 'wait') return m.ss && /delay/i.test(m.ss.tx || '') ? 'Gecikiyor' : 'Bekleniyor';
    const z = alt(m); if (z) { if (/half.?time|^ht$|break/i.test(z.tx)) return 'DA'; if (!(z.min >= 0)) return 'Canlı'; if (/1st/.test(z.tx) && z.min > 45) return "45+'"; return z.min > 90 ? "90+'" : Math.max(1, z.min) + "'"; }
    const n = m.sc && m.sc.min, hf = halfOf(m.s, n); if (hf === 1.5) return 'DA'; if (n == null) return 'Canlı';
    if (hf === 1 && n > 45) return '45+' + (n - 45) + "'"; if (hf === 2 && n > 90) return n > 105 && m.sc.et ? n + "'" : '90+' + (n - 90) + "'"; return Math.max(1, n) + "'";
  }
  // Sonuçlandırma için durum
  function state(m) {
    const p = phase(m), s = m.sc; if (!s) { const z = alt(m); if (z && z.st === 'live') return { phase: 'live', half: /1st/.test(z.tx) ? 1 : 2, h: z.sc[0], a: z.sc[1], h1: null, a1: null, goals: null }; return { phase: p === 'stop' ? 'stop' : p === 'done' ? 'done' : 'pre', half: 1 }; }
    const done = p === 'done', reg = done && s.r ? s.r : [s.h, s.a], first = !done && m.s !== 3 && m.s !== 4 && halfOf(m.s, s.min) < 2; // devre bitti kodu gelmeden ilk yarı bahsi kapanmaz
    return { phase: done ? 'done' : p === 'stop' ? 'stop' : 'live', half: first ? 1 : 2, h: reg[0], a: reg[1], h1: s.ht ? s.ht[0] : null, a1: s.ht ? s.ht[1] : null, co: s.co, hco: s.hco, yc: s.yc, rc: s.rc, goals: goals(m) };
  }
  function goals(m) {
    const d = m.ss && D.get(m.ss.id); if (d && d.inc) { const G = d.inc.filter((x) => x.goal && x.min <= 90 + 30).map((x) => x.side); if (m.sc && G.length === m.sc.h + m.sc.a) return G; }
    if (!m.log.length || !m.sc) return null; const r = []; let h = 0, a = 0; for (const x of m.log) { if (x.h === h + 1 && x.a === a) r.push('h'); else if (x.a === a + 1 && x.h === h) r.push('a'); else return null; h = x.h; a = x.a; } return h === m.sc.h && a === m.sc.a ? r : null;
  }

  // ---------- İddaa akışları ----------
  const ver = { p: 0, l: 0 }, fullAt = { p: 0, l: 0 };
  async function loadEvents(live) {
    const k = live ? 'l' : 'p', fresh = now() - fullAt[k] < (live ? 300000 : 1200000), v = fresh ? ver[k] : 0;
    const d = await idd(S + '/events?st=1&type=' + (live ? 1 : 0) + '&version=' + v);
    const full = d.isdiff === false || !v; if (full) { // tam liste: listeden düşen maçların oranlarını kapat
      const on = new Set(d.events.map((e) => String(e.i))); M.forEach((m) => { const id = live ? m.lid : m.pid; if (id && !on.has(id)) { const b = live ? m.l : m.p; if (b.ids.size && !b.gone) shut(b); if (live) m.live = false; } });
    }
    await U.each(d.events || [], (e) => { const m = upsert(e, live); if (m) { (live ? m.l : m.p).gone = false; if (live) m.live = true; } });
    (d.rmi || []).forEach((i) => { const m = byEv.get(String(i && i.i ? i.i : i)); if (!m) return; shut(live ? m.l : m.p); if (live) m.live = false; });
    if (d.sc) Object.keys(d.sc).forEach((i) => { const s = d.sc[i]; if (s.sid && s.sid !== 1) return; const m = byEv.get(String(i)); if (m && m.ph !== 2) setScore(m, s, false); });
    ver[k] = d.version || ver[k]; if (full) fullAt[k] = now(); relink(); touch();
  }
  const days = new Map(); // gün -> {at, ids}
  async function loadDay(d) {
    const r = await idd(T + '/live-results?sportId=1&date=' + d), ids = [];
    Object.keys(r.competitions || {}).forEach((i) => { const c = r.competitions[i]; if (!C.has(String(i))) C.set(String(i), comp(c)); });
    await U.each(r.events || [], (e) => {
      const m = find(e.betradarId, [e.eventId, e.mapId]); if (!m.home) { m.home = clean(e.homeTeam); m.away = clean(e.awayTeam); } if (!m.ko) m.ko = e.eventDate; if (!m.ci) m.ci = String(e.ci);
      m.ph = e.phase; const s = (r.sc || {})[e.eventId]; if (s) setScore(m, s, e.phase === 2 || e.phase === 3); ids.push(m);
    });
    days.set(d, { at: now(), list: ids }); relink(); touch();
  }
  const comp = (c) => ({ id: String(c.i), name: clean(c.n), cc: c.cid || '', prio: c.p == null ? 99999 : c.p });
  async function loadComps() { (await idd(S + '/competitions')).forEach((c) => { if (String(c.si) === '1') C.set(String(c.i), comp(c)); }); touch(); }
  async function loadPct() {
    const [a, b] = await Promise.all([idd(S + '/outcome-play-percentages?sportType=1'), idd(S + '/played-event-percentage?sportType=1')]);
    Object.keys(a).forEach((i) => { const m = byEv.get(i); if (m) m.pct = a[i]; }); Object.keys(b).forEach((i) => { const m = byEv.get(i); if (m) m.pop = +b[i]; }); touch();
  }
  // Maçın bütün oranları
  const detP = new Map();
  function detail(m, maxAge) {
    const live = phase(m) === 'live' && m.lid, id = live ? m.lid : m.pid || m.lid, b = live ? m.l : m.p; if (!id) return Promise.resolve();
    if (b.full && now() - b.full < (maxAge || 25000)) return Promise.resolve(); if (detP.has(id)) return detP.get(id);
    const p = idd(S + '/event/' + id).then((d) => { if (d.m) { setMarkets(b, d.m, true); if (d.mbc) m.mbs = d.mbc; touch(); } }).catch(() => { b.fullErr = now(); }).finally(() => detP.delete(id)); detP.set(id, p); return p;
  }

  // ---------- SportScore ----------
  // İddaa lig no -> SportScore lig adı (yoğun günlerde günlük liste 200 maçla sınırlı olduğu için lig lig sorulur)
  const SLUG = Object.assign({ 584: 'turkish-super-league', 1980: 'turkish-first-league', 1983: 'turkish-cup', 1984: 'turkish-second-league', 1985: 'turkish-second-league', 43: 'english-premier-league', 52: 'english-football-league-championship', 24: 'english-football-league-one', 12: 'english-football-league-two', 129: 'spanish-la-liga', 1951: 'spanish-segunda-division', 143: 'italian-serie-a', 1774: 'italian-serie-b', 45: 'bundesliga', 132: 'german-bundesliga-2', 381: 'french-ligue-1', 614: 'french-ligue-2', 343: 'coupe-de-france', 322: 'netherlands-eredivisie', 681: 'netherlands-eerste-divisie', 566: 'portuguese-primeria-liga', 1897: 'liga-portugal-2', 1220: 'belgian-pro-league', 262: 'greek-super-league', 5441: 'greek-super-league', 613: 'scottish-championship', 402: 'saudi-professional-league', 5576: 'saudi-arabia-division-1', 126: 'uefa-champions-league', 46194: 'uefa-champions-league', 46195: 'uefa-europa-league', 23986: 'uefa-europa-conference-league', 1209: 'austrian-bundesliga', 1262: 'danish-superliga', 202: 'pko-bank-polski-ekstraklasa', 1258: 'czech-chance-liga', 1141: 'english-football-league-trophy', 605: 'coppa-italia', 1782: 'ea-sports-fc-supercup' }, U.store.get('slug', {}));
  const learn = {};
  const lists = new Map(); let listRev = 0; // 'gün:…', 'canli', 'lig:…' -> maç listesi
  const D = new Map(), H = new Map(), ST = new Map(); // ayrıntı, form, puan durumu
  let queue = [], run = 0;
  function ss(url, ms) { return new Promise((ok, no) => { queue.push({ url, ok, no, ms }); pump(); }); }
  function pump() {
    while (run < 3 && queue.length) {
      const j = queue.shift(); if (net.ss.fails >= 3 && now() < net.ss.until) { j.no(new Error('kapalı')); continue; } run++;
      get(P + j.url, j.ms || 15000, 'default').then((r) => { net.ss.ok = now(); net.ss.err = ''; net.ss.fails = 0; j.ok(r); }, (e) => { if (!/HTTP 4/.test(e.message)) { net.ss.fails++; net.ss.until = now() + Math.min(300000, 30000 * net.ss.fails); } net.ss.err = e.message; j.no(e); }).finally(() => { run--; pump(); });
    }
  }
  const logo = (u, z) => (u && /^https:\/\/img\.thesports\.com\//.test(u) ? u + '!w' + (z || 50) : '');
  function item(x) { const p = String(x.url || '').split('/').filter(Boolean); return { at: now(), id: p[p.length - 1] || '', home: x.home, away: x.away, ko: Date.parse(x.time) / 1000, country: x.country, cs: x.competition_slug, hl: x.home_logo, al: x.away_logo, hs: x.home_slug, as: x.away_slug, mlive: !!x.coverage_mlive, rank: x.status === 'upcoming' ? 0 : 1, st: x.status, tx: String(x.status_text || ''), min: x.live_minute == null ? null : parseInt(x.live_minute, 10), sc: x.home_score != null && x.home_score !== '' ? [+x.home_score, +x.away_score] : null }; }
  async function loadList(key, q) { const d = await ss('/v1/fixtures/?sport=football' + q + '&limit=200'); const L = (d.matches || []).map(item).filter((x) => x.id && x.ko); lists.set(key, { at: now(), list: L, full: L.length >= 200 ? L[L.length - 1].ko : 0 }); listRev++; relink(); touch(); return L; }
  let linked = '', pairing = 0;
  function relink() {
    const sig = listRev + ':' + M.size; if (sig === linked || !lists.size) return; linked = sig;
    const seen = new Set(), all = []; lists.forEach((v) => v.list.forEach((x) => { if (seen.has(x.id)) return; seen.add(x.id); all.push(x); }));
    const byId = new Map();
    const live = lists.get('canli'); if (live) { const L = new Map(live.list.map((x) => [x.id, x])); all.forEach((x, i) => { if (L.has(x.id)) all[i] = L.get(x.id); }); }
    all.sort((a, b) => a.ko - b.ko); all.forEach((x) => byId.set(x.id, x)); const ks = all.map((x) => x.ko);
    M.forEach((m) => {
      if (m.ss) { const f = byId.get(m.ss.id); if (f) Object.assign(m.ss, { at: f.at, mlive: m.ss.mlive || f.mlive, st: f.st, tx: f.tx, min: f.min, sc: m.ss.swap && f.sc ? [f.sc[1], f.sc[0]] : f.sc }); return; }
      if (!m.home || !m.ko) return; let i = lb(ks, m.ko - 900); const near = []; while (i < all.length && all[i].ko <= m.ko + 900) near.push(all[i++]); if (!near.length) return;
      if (m.rsg === psig(m, near)) return; // adaylar değişmediyse sonuç da değişmez
      if (!m.pq) { m.pq = 1; pairing++; } U.later('e' + m.id, () => { m.pq = 0; pairing--; if (!m.ss && M.get(m.id) === m) pair(m, near); if (!pairing) touch(); });
    });
  }
  const psig = (m, near) => { const c = C.get(m.ci); return m.home + '|' + m.away + '|' + (c ? c.cc + c.name : '') + '|' + (m.noss ? m.noss.size : 0) + '|' + near.map((x) => x.id).join(); };
  const paired = () => lists.size > 0 && !pairing; // eşleştirme bitti mi
  function pair(m, near) {
    m.rsg = psig(m, near); const c = C.get(m.ci), r = Q.find({ home: m.home, away: m.away, ko: m.ko, country: c ? Q.country(c.cc, c.name) : null }, near.filter((x) => !(m.noss && m.noss.has(x.id)))); if (!r) return;
    const x = r.x, w = r.swap; m.ss = { at: x.at, id: x.id, swap: w, hs: w ? x.as : x.hs, as: w ? x.hs : x.as, hl: w ? x.al : x.hl, al: w ? x.hl : x.al, cs: x.cs, mlive: x.mlive, st: x.st, tx: x.tx, min: x.min, sc: x.sc && w ? [x.sc[1], x.sc[0]] : x.sc };
    if (x.cs && m.ci && !SLUG[m.ci] && r.score > 0.9) { SLUG[m.ci] = x.cs; learn[m.ci] = x.cs; U.later('slug', () => U.store.set('slug', Object.assign(U.store.get('slug', {}), learn))); }
  }
  function lb(a, v) { let l = 0, h = a.length; while (l < h) { const q = (l + h) >> 1; if (a[q] < v) l = q + 1; else h = q; } return l; }
  // İki kaynak uzun süre farklı skor gösteriyorsa eşleşme yanlış olabilir: bağlantıyı kopar
  function audit() { M.forEach((m) => { if (!m.ss || !m.ss.sc || phase(m) !== 'live' || !m.sc) return; const same = m.ss.sc[0] === m.sc.h && m.ss.sc[1] === m.sc.a; if (same) m.ss.bad = 0; else if (!m.ss.bad) m.ss.bad = now(); else if (now() - m.ss.bad > 420000) { (m.noss = m.noss || new Set()).add(m.ss.id); D.delete(m.ss.id); m.ss = null; linked = ''; } }); }
  // Maçın SportScore kaydı yoksa ligini ayrıca sor
  const asked = new Map();
  function seek(m) { if (!m.ss) { U.rush('e' + m.id); if (m.ss) touch(); } if (m.ss || (lists.size && pairing) || !m.ci || !m.ko) return Promise.resolve(m.ss); const s = SLUG[m.ci]; if (!s) return Promise.resolve(null); const d = new Date(m.ko * 1000).toISOString().slice(0, 10), k = 'lig:' + s + ':' + d; const l = lists.get(k); if (l && now() - l.at < 1200000) return Promise.resolve(null); if (asked.has(k)) return asked.get(k); const p = loadList(k, '&competition=' + s + '&date=' + d).then(() => m.ss, () => null).finally(() => asked.delete(k)); asked.set(k, p); return p; }

  const LAB = { 'Ball Possession': ['pos', 'Topla oynama', 1], 'Shots on Target': ['on', 'İsabetli şut'], 'Shots off Target': ['off', 'İsabetsiz şut'], Attacks: ['att', 'Atak'], 'Dangerous Attacks': ['dan', 'Tehlikeli atak'], Corners: ['co', 'Korner'], 'Corner Kicks': ['co', 'Korner'], Fouls: ['fo', 'Faul'], Offsides: ['of', 'Ofsayt'], Saves: ['sv', 'Kurtarış'], 'Yellow Cards': ['yc', 'Sarı kart'], 'Red Cards': ['rc', 'Kırmızı kart'], 'Total Shots': ['sh', 'Şut'] };
  const INC = { 1: ['goal', 'Gol'], 8: ['goal', 'Penaltıdan gol'], 17: ['goal', 'Kendi kalesine gol'], 3: ['yc', 'Sarı kart'], 4: ['rc', 'Kırmızı kart'], 9: ['sub', 'Oyuncu değişikliği'], 16: ['miss', 'Penaltı kaçtı'], 28: ['var', 'VAR incelemesi'], 29: ['so', 'Seri penaltı: gol'], 30: ['sox', 'Seri penaltı: kaçtı'] };
  const F = { 'Penalty goal': 1, 'Own goal': 1 };
  function shape(x, w) {
    const sd = (s) => ((s === 'home') !== w ? 'h' : 'a'), two = (h, a) => (w ? [a, h] : [h, a]);
    const stats = (x.stats || []).filter((s) => LAB[s.label]).map((s) => { const l = LAB[s.label], v = two(+s.home || 0, +s.away || 0); return { k: l[0], n: l[1], pct: !!l[2], h: v[0], a: v[1] }; });
    const inc = (x.incidents || []).filter((i) => INC[i.type_id]).map((i) => { const t = INC[i.type_id], sc = i.home_score != null ? two(i.home_score, i.away_score) : null; return { min: +i.time || 0, k: t[0], n: t[1], sp: !!F[i.type], goal: t[0] === 'goal', side: sd(i.side), who: clean(i.player), on: clean(i.player_in), off: clean(i.player_out), sc }; });
    const ht = x.home_ht_score != null && x.home_ht_score !== '' ? two(+x.home_ht_score, +x.away_ht_score) : null, L = x.lineups && (x.lineups.home_xi || []).length ? x.lineups : null;
    const pl = (a) => (a || []).map((p) => ({ n: clean(p.name), no: p.number, pos: p.position, cap: !!p.captain }));
    return { at: now(), stats, inc, ht, venue: clean([x.venue, x.venue_city].filter(Boolean).join(', ')), ref: x.referee && typeof x.referee === 'object' ? clean(x.referee.name) : clean(x.referee), round: clean(x.round), odds: /^(upcoming|finished)$/.test(x.status) ? (x.odds && x.odds.markets) || null : null, swap: w,
      xi: L ? { h: pl(w ? L.away_xi : L.home_xi), a: pl(w ? L.home_xi : L.away_xi), hs: pl(w ? L.away_subs : L.home_subs), as: pl(w ? L.home_subs : L.away_subs), hf: clean(w ? L.away_formation : L.home_formation), af: clean(w ? L.home_formation : L.away_formation), sure: !!L.confirmed } : null };
  }
  const wait = new Map();
  // Form ve maç öncesi bilgiler tarayıcıda da saklanır; sayfa yenilenince baştan sorulmaz
  const PC = U.store.get('cache', {}), LIFE = { h: 6 * 3600000, d: 1800000 }; Object.keys(PC).forEach((k) => { const o = PC[k]; if (!o || !(now() - o.at < LIFE[k[0]])) delete PC[k]; else (k[0] === 'h' ? H : D).set(k.slice(1), o); });
  let pt = 0; const stash = (k, r) => { if (k[0] === 's' || (k[0] === 'd' && (r.inc.length || r.stats.length))) return; PC[k] = r; if (pt) return; pt = setTimeout(() => { pt = 0; const K = Object.keys(PC).filter((x) => (now() - PC[x].at < LIFE[x[0]] ? true : (delete PC[x], false))).sort((a, b) => PC[a].at - PC[b].at); K.slice(0, Math.max(0, K.length - 260)).forEach((x) => delete PC[x]); U.store.set('cache', PC); }, 20000); };
  const once = (map, k, age, fn) => { const o = map.get(k); if (o && now() - o.at < age) return Promise.resolve(o); const w = (map === D ? 'd' : map === H ? 'h' : 's') + k; if (wait.has(w)) return wait.get(w); const p = fn().then((r) => { r.at = now(); map.set(k, r); stash(w, r); touch(); return r; }).catch(() => o || null).finally(() => wait.delete(w)); wait.set(w, p); return p; };
  const ssDetail = (m, age) => (m.ss ? once(D, m.ss.id, age || 55000, () => ss('/widget/match/?sport=football&id=' + encodeURIComponent(m.ss.id)).then((r) => { const x = r.match || r; if (!x || !x.home) throw new Error('boş'); const r1 = shape(x, m.ss.swap), o = D.get(m.ss.id); if (!r1.odds && o && o.odds) r1.odds = o.odds; return r1; })) : Promise.resolve(null));
  function ssForm(m) {
    if (!m.ss || !m.ss.hs || !m.ss.as) return Promise.resolve(null); const a = m.ss.hs, b = m.ss.as;
    return once(H, a + '|' + b, 6 * 3600000, () => ss('/v1/h2h/?team1=' + encodeURIComponent(a) + '&team2=' + encodeURIComponent(b)).then((r) => {
      const tr = (s) => (s && s.trends && s.trends.played ? s.trends : null), per = (s) => (s && s.periods ? s.periods : null);
      return { h: tr(r.team1_stats), a: tr(r.team2_stats), hp: per(r.team1_stats), ap: per(r.team2_stats), sum: r.summary || null, meet: (r.matches || []).filter((x) => x.status === 'finished' && x.home_score != null && x.home_score !== '').slice(0, 20).map((x) => ({ ko: Date.parse(x.time) / 1000, home: x.home, away: x.away, h: +x.home_score, a: +x.away_score, comp: x.competition, mine: x.home_slug === a })) };
    }));
  }
  const ssTeam = (slug) => (slug ? once(H, 't:' + slug, 6 * 3600000, () => ss('/widget/team/?sport=football&slug=' + encodeURIComponent(slug) + '&limit=30').then((r) => ({ list: (r.matches || r.results || r.last_matches || []).filter((x) => x.status === 'finished' && x.home_score != null && x.home_score !== '').map((x) => ({ ko: Date.parse(x.time) / 1000, home: x.home, away: x.away, h: +x.home_score, a: +x.away_score, comp: x.competition, mine: x.home_slug === slug })).sort((p, q) => q.ko - p.ko) }))) : Promise.resolve(null));
  const ssTable = (m) => (m.ss && m.ss.cs ? once(ST, m.ss.cs, 1800000, () => ss('/widget/standings/?sport=football&slug=' + encodeURIComponent(m.ss.cs)).then((r) => ({ name: r.competition, tables: (r.tables || []).map((t) => ({ g: clean(t.group), rows: (t.rows || []).map((x) => ({ pos: x.pos, team: x.team, slug: x.team_slug, logo: x.team_logo, p: x.p, w: x.w, d: x.d, l: x.l, gf: x.gf, ga: x.ga, pts: x.pts, form: x.form || '' })) })).filter((t) => t.rows.length) }))) : Promise.resolve(null));
  const tracker = (m) => (m.ss && m.ss.mlive ? P + '/widget/tracker/?sport=football&id=' + encodeURIComponent(m.ss.id) : '');

  const fresh = (o, age) => !!o && now() - o.at < age;
  const canSeek = (m) => { const s = SLUG[m.ci]; if (!s) return false; const l = lists.get('lig:' + s + ':' + new Date(m.ko * 1000).toISOString().slice(0, 10)); return !l || now() - l.at > 1800000; };
  // Bugünün ve yarının maçları, izlenen lig önce
  const near = () => { const t = now() / 1000, L = []; M.forEach((m) => { if (m.ko > t - 7200 && m.ko < t + 100000 && phase(m) !== 'done') L.push(m); }); const pr = (m) => { const c = C.get(m.ci); return (c ? (c.cc === 'TR' ? c.prio - 1000 : c.prio) : 99999) + (m.ko - t) / 3600; }; return L.sort((a, b) => pr(a) - pr(b)); };

  // ---------- zamanlayıcı ----------
  const liveCount = () => { let n = 0; M.forEach((m) => { if (phase(m) === 'live') n++; }); return n; };
  let fillWork = true;
  const J = [];
  const job = (name, iv, fn, when) => J.push({ name, iv, fn, when, next: 0, busy: false, fails: 0 });
  const want = { days: new Set() }; // arayüzün istediği ek günler
  function setup() {
    job('live', () => (hidden() ? 20000 : 9000), () => loadEvents(true));
    job('pre', () => (hidden() ? 180000 : 45000), () => loadEvents(false));
    job('day', () => (liveCount() ? (MT.BG ? 120000 : 30000) : MT.BG ? 300000 : 90000), async () => { const t = U.today(); await loadDay(t); const y = U.shift(t, -1); let need = false; M.forEach((m) => { if (U.day(m.ko) === y && /live|wait/.test(phase(m))) need = true; }); if (need || !days.has(y)) await loadDay(y); });
    job('days', () => 60000, async () => { for (const d of want.days) { const o = days.get(d), t = U.today(); if (d === t || d < U.shift(t, -3)) continue; if (!o || now() - o.at > (d < t ? 900000 : 600000)) await loadDay(d).catch(() => {}); } });
    job('comps', () => 6 * 3600000, loadComps); job('pct', () => 600000, loadPct, () => !MT.BG);
    const lk = (n) => { const d = new Date(now() + n * 864e5).toISOString().slice(0, 10); return ['gün:' + d, '&date=' + d]; };
    job('ssday', () => 900000, async () => { for (const n of [0, 1]) { const [k, q] = lk(n); await loadList(k, q); } if (new Date().getUTCHours() < 4) { const [k, q] = lk(-1); await loadList(k, q); } });
    // İkinci kaynakta eşi bulunamayan maçlar: ligini ayrıca sor. İddaa'nın oran açmadığı maçlar: dünya oranlarını al.
    job('fill', () => (hidden() ? 120000 : fillWork ? 1200 : 15000), async () => {
      const L = near(), w = L.filter((x) => x.ss && !x.p.ids.size && phase(x) === 'pre' && !fresh(D.get(x.ss.id), 1800000) && (x.wt || 0) < now() - 600000).slice(0, 4), q = L.find((x) => !x.ss && canSeek(x)); fillWork = w.length > 0 || !!q;
      w.forEach((x) => { x.wt = now(); }); await Promise.all(w.map((x) => ssDetail(x, 1800000)).concat(q ? [seek(q)] : []));
    }, paired);
    job('sslive', () => (MT.BG ? 80000 : hidden() ? 180000 : 60000), async () => { await loadList('canli', '&status=live'); audit(); }, () => liveCount() > 0 || want.pulse);
  }
  function tick() { if (MT.INAPP && !MT.BG && document.hidden) return; const t = now(); J.forEach((j) => { if (j.busy || t < j.next || (j.when && !j.when())) return; j.busy = true; Promise.resolve().then(j.fn).then(() => { j.fails = 0; j.next = now() + j.iv(); }, () => { j.fails++; j.next = now() + Math.min(120000, 4000 * Math.pow(2, Math.min(5, j.fails - 1))); touch(); }).finally(() => { j.busy = false; }); }); }
  const kick = (n) => { J.forEach((j) => { if (!n || j.name === n) j.next = 0; }); tick(); };
  let started = false;
  function start() { if (started) return; started = true; setup(); tick(); U.every(tick, 1000); if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) { kick('live'); kick('day'); } }); if (g.addEventListener) g.addEventListener('online', () => { net.ss.fails = 0; kick(); }); }

  MT.feed = { M, C, D, H, ST, net, days, want, start, kick, on: (f) => { subs.add(f); return () => subs.delete(f); }, rev: () => rev, ready: () => fullAt.p > 0 && fullAt.l > 0, get: (id) => M.get(id) || AK.get(id) || null, byEvent: (i) => byEv.get(String(i)) || null, phase, clock, state, score, alt, half: (m) => halfOf(m.s, m.sc && m.sc.min), mk, side, detail, loadDay, seek, ssDetail, ssForm, ssTeam, ssTable, tracker, logo, liveCount, SLUG, paired, _: { upsert, setScore, loadEvents, relink, lists, item, shape, setMarkets, job: J, loadList, comp } };
})(typeof window !== 'undefined' ? window : globalThis);
