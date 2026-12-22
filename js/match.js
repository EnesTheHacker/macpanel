/* İki kaynaktaki aynı maçı bulur: başlama saati + iki takımın adı.
   Emin olunamayan maç eşleşmez; yanlış maçın istatistiğini göstermektense hiç göstermeyiz. */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {});
  const CH = { ı: 'i', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ß: 'ss', æ: 'ae', œ: 'oe', ə: 'e', '’': '', "'": '', '`': '', ʻ: '' };
  // Türkçe / kısa yazımlar -> uluslararası yazım (kelime bazında)
  const AL = {
    lizbon: 'lisbon', sporting: 'sporting', munih: 'munich', muenchen: 'munich', munchen: 'munich', mgladbach: 'monchengladbach', gladbach: 'monchengladbach', koln: 'cologne', koeln: 'cologne',
    marsilya: 'marseille', viyana: 'wien', vienna: 'wien', zurih: 'zurich', zuerich: 'zurich', cenevre: 'geneve', brugge: 'bruges', brugges: 'bruges', anvers: 'antwerp', antwerpen: 'antwerp', kopenhag: 'kobenhavn', copenhagen: 'kobenhavn',
    moskova: 'moskva', moscow: 'moskva', kiev: 'kyiv', kyjiv: 'kyiv', donetsk: 'donetsk', sahtar: 'shakhtar', shaktar: 'shakhtar', bukres: 'bucuresti', bucharest: 'bucuresti', belgrad: 'beograd', belgrade: 'beograd', yildiz: 'zvezda', kizilyildiz: 'zvezda', star: 'zvezda', sofya: 'sofia',
    selanik: 'thessaloniki', prag: 'praha', prague: 'praha', varsova: 'warszawa', warsaw: 'warszawa', krakov: 'krakow', bilbao: 'athletic', ath: 'athletic', atl: 'atletico', atletico: 'atletico', madrid: 'madrid', sevilya: 'sevilla', napoli: 'napoli', roma: 'roma', floransa: 'fiorentina', cenova: 'genoa', inter: 'inter', internazionale: 'inter',
    utd: 'united', ut: 'united', wed: 'wednesday', weds: 'wednesday', nottm: 'nottingham', notts: 'notts', wolves: 'wolverhampton', spurs: 'tottenham', qpr: 'queens', psg: 'paris', g: 'g', st: 'saint', sint: 'saint', san: 'san', scp: 'sporting',
    ny: 'york', ksk: 'ksk', ahli: 'ahly', ahly: 'ahly', ittihad: 'ittihad', etehad: 'ittihad', ettihad: 'ittihad', itihad: 'ittihad', nasser: 'nassr', nasr: 'nassr', naser: 'nassr', shabab: 'shabab', chabab: 'shabab', faysali: 'faisaly', faisali: 'faisaly', mokawloon: 'mokawloon', arab: 'arab',
  };
  const PHR = [[/\br\.? casablanca\b/g, 'raja'], [/\braja club athletic\b/g, 'raja'], [/\bbank (el |al )?ahly\b/g, 'national bank egypt'], [/\bunion sportive?\b/g, 'us'], [/\bentente sportive?\b/g, 'es'], [/\bjeunesse sportive?\b/g, 'js'], [/\bws wanderers\b/g, 'western sydney wanderers'], [/\bb\.? ?dortmund\b/g, 'borussia dortmund'], [/\bman\.? (utd|united)\b/g, 'manchester united'], [/\bman\.? city\b/g, 'manchester city'], [/\bkizil ?yildiz\b/g, 'crvena zvezda'], [/\bred star\b/g, 'crvena zvezda'], [/\bparis (sg|saint germain|st\.? germain)\b/g, 'paris'], [/\bathletic (club|bilbao)\b/g, 'athletic'], [/\bsporting (cp|lizbon|lisbon|clube)\b/g, 'sporting lisbon'], [/\binter milan\b/g, 'inter'], [/\bac milan\b/g, 'milan'], [/\bas roma\b/g, 'roma'], [/\bfc copenhagen\b/g, 'kobenhavn'], [/\bprofessional game\b/g, '']];
  const DROP = new Set('fc cf sc afc ac as sk fk bk ks nk hk sv vfb vfl tsv tsg ssv us ss cd ca cs ud rc sd ad ec ff if ik il kf fsv club clube club de da do del la le el al the of calcio futbol football futebol kulubu kulup spor sport sports sporting1 jk pfc tc 1 01 04 05 07 08 09 1899 1900 1903 1904 1905 1907 1909 1932 team belediyesi belediye bld deportivo1 cp ac ssc usc acs csm cfr fcsb1 kv krc rsc k scsc mfk msk tj pfk gks mks lks rks sportive sportif sportiva sportivo deportiva athletique athletic1 association associazione faaliyetler faaliyetleri kulubleri persatuan sepakbola sepak bola indonesia clb cong the1 zob gencler rezerv youth'.split(' '));
  const WEAK = new Set('united city town sporting real atletico deportivo dinamo dynamo racing athletic rovers wanderers county albion union nacional central young boys women youth hapoel maccabi beitar olympique lokomotiv spartak zenit independiente estudiantes national police army bank'.split(' '));

  function flags(raw) {
    const s = ' ' + raw.toLowerCase() + ' '; let f = '';
    if (/\(k\)|\(w\)|\bkad[ıi]n|women|\bfem\b|femen|（w）|\bladies\b|\(f\)/.test(s)) f += 'w';
    const u = /\bu[- ]?(\d\d)\b/.exec(s) || /\((\d\d)\)/.exec(s); let t = u ? 'u' + u[1] : '';
    if (!t && /\s(youth|gençler|genç|juvenil|primavera)\s/.test(s)) t = 'y';
    if (!t && /\s(b|ii|2|res\.?|reserves?|rezerv|castilla|promises)\s/.test(s.replace(/[()]/g, ' '))) t = 'b';
    return f + '|' + t;
  }
  function norm(raw) {
    let s = String(raw || '').replace(/İ/g, 'i').toLowerCase().replace(/[ıøłđðþßæœə’'`ʻ]/g, (c) => CH[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    s = s.replace(/（w）|\(k\)|\(w\)|\(f\)/g, ' ').replace(/\bu[- ]?\d\d\b/g, ' ').replace(/\b(women|kadinlar|kadin|ladies|fem|femenino|feminino|reserves?|res|ii|castilla)\b/g, ' ').replace(/\(.*?\)/g, ' ').replace(/[.\-_/&,+]/g, ' ').replace(/\s+/g, ' ').trim();
    PHR.forEach(([r, t]) => { s = s.replace(r, t); });
    const all = s.split(/[^a-z0-9]+/).filter(Boolean).map((t) => AL[t] || t).filter((t) => t !== 'b' && t !== '2' && !/^\d{4}$/.test(t));
    const t = all.filter((x) => !DROP.has(x)); return t.length ? t : all;
  }
  // Kategori uyumu: kadın/erkek kesin aynı olmalı; "Youth" yazan takım U19-U23 ya da rezerv olabilir
  function same(a, b) {
    if (a === b) return true; const [w, t] = a.split('|'), [x, u] = b.split('|'); if (w !== x || !t || !u) return false;
    return t === 'y' || u === 'y' || (t === 'b' && u[0] === 'u') || (u === 'b' && t[0] === 'u');
  }
  const memo = new Map();
  const key = (raw) => { let v = memo.get(raw); if (!v) { v = { t: norm(raw), f: flags(String(raw || '')) }; memo.set(raw, v); if (memo.size > 6000) memo.clear(); } return v; };

  function lev(a, b) { // en çok 2 fark aranır
    if (Math.abs(a.length - b.length) > 2) return 3; let p = []; for (let j = 0; j <= b.length; j++) p[j] = j;
    for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length];
  }
  function word(a, b) { // iki kelime aynı mı: 0-1
    if (a === b) return 1; if (/^(al|el)..../.test(a) && !/^(al|el)..../.test(b)) a = a.slice(2); else if (/^(al|el)..../.test(b) && !/^(al|el)..../.test(a)) b = b.slice(2);
    if (a === b) return 0.95; const s = a.length < b.length ? a : b, l = s === a ? b : a;
    if (s.length === 1) return l[0] === s ? 0.5 : 0;
    if (s.length >= 4 && l.startsWith(s)) return 0.92; if (s.length >= 3 && s.length < 4 && l.startsWith(s)) return 0.7;
    if (s.length >= 5) { const d = lev(a, b); if (d === 1) return 0.88; if (d === 2 && s.length >= 7) return 0.78; }
    if (s.length >= 5 && l.includes(s)) return 0.75; return 0;
  }
  const wt = (t) => (WEAK.has(t) ? 0.35 : 1) * Math.min(8, Math.max(2, t.length));
  function sim(x, y) {
    const A = key(x).t, B = key(y).t; if (!A.length || !B.length) return 0;
    const ja = A.join(''), jb = B.join(''); if (ja === jb) return 1;
    const used = new Set(); let hit = 0, W = 0, V = 0; A.forEach((t) => { W += wt(t); }); B.forEach((t) => { V += wt(t); });
    A.forEach((t) => { let bi = -1, bv = 0; B.forEach((u, i) => { if (used.has(i)) return; const v = word(t, u); if (v > bv) { bv = v; bi = i; } }); if (bi >= 0) { used.add(bi); hit += bv * (wt(t) + wt(B[bi])); } });
    let r = hit / (W + V);
    if (r < 0.8 && ja.length >= 6 && jb.length >= 6 && lev(ja, jb) <= 2) r = Math.max(r, 0.85); // bitişik/ayrı yazım
    // kısaltma: "CSM" gibi baş harfler
    const ini = (T) => T.map((t) => t[0]).join(''); if (r < 0.6 && ((A.length === 1 && A[0].length >= 3 && A[0] === ini(B)) || (B.length === 1 && B[0].length >= 3 && B[0] === ini(A)))) r = 0.6;
    return r;
  }

  /* m: {home, away, ko (sn)}; list: [{home, away, ko, …}]
     Dönen: {x, swap, score} ya da null */
  function find(m, list, opt) {
    const slack = (opt && opt.slack) || 900; let best = null, second = 0;
    const fh = key(m.home).f, fa = key(m.away).f;
    for (const x of list) {
      const dt = Math.abs(x.ko - m.ko); if (dt > slack) continue;
      const xh = key(x.home).f, xa = key(x.away).f, base = dt === 0 ? 0 : dt <= 300 ? 0.02 : 0.06;
      for (const sw of [false, true]) {
        if (sw ? !same(fh, xa) || !same(fa, xh) : !same(fh, xh) || !same(fa, xa)) continue; // kadın / U21 / B takımı farklıysa aynı maç değildir
        const xc = x.country === 'Hong Kong, China' ? 'China' : x.country, cc = m.country && xc ? m.country === xc : null; // ülke de tutmalı
        const p = sim(m.home, sw ? x.away : x.home); if (p < 0.12 && !(cc === true && dt === 0)) continue; // ev sahibi hiç benzemiyorsa ikinci takıma bakmaya gerek yok
        const q = sim(m.away, sw ? x.home : x.away), hi = Math.max(p, q), lo = Math.min(p, q);
        if (cc === false && hi + lo < 1.7) continue;
        const ok = (p >= 0.5 && q >= 0.5) || (hi >= 0.8 && lo >= 0.3) || (hi >= 0.95 && lo >= 0.12 && dt <= 300) || (cc === true && hi >= 0.85 && dt === 0);
        if (!ok) continue; const sc = (p + q) / 2 - base - (sw ? 0.05 : 0);
        const twin = best && best.swap === sw && key(best.x.home).t.join() === key(x.home).t.join() && key(best.x.away).t.join() === key(x.away).t.join(); // listede iki kez yazılmış aynı maç
        if (twin) { if (sc > best.score || (sc > best.score - 0.03 && x.rank > best.x.rank)) best = { x, swap: sw, score: Math.max(sc, best.score), p, q }; } else if (!best || sc > best.score) { second = best ? best.score : second; best = { x, swap: sw, score: sc, p, q }; } else if (sc > second) second = sc;
      }
    }
    if (!best || best.score - second < 0.12) return null; // iki aday birbirine yakınsa eşleştirme
    return best;
  }
  // İddaa ülke kodu + lig adı -> diğer kaynağın ülke adı
  const CN = { TR: 'Turkey', CZ: 'Czech Republic', CI: 'Ivory Coast', HK: 'China', MM: 'Myanmar', KSV: 'Kosovo', XK: 'Kosovo', NRE: 'Northern Ireland', WAL: 'Wales', SCO: 'Scotland', ENG: 'England', CD: 'Democratic Republic of the Congo', CG: 'Congo', MK: 'North Macedonia', CW: 'Curacao', BA: 'Bosnia and Herzegovina', PS: 'Palestine', KR: 'South Korea' };
  let DN = null; try { DN = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) {}
  function country(cid, league) {
    if (!cid || cid === 'INT') return null; const n = String(league || '');
    if (cid === 'GB') return /^İskoçya/.test(n) ? 'Scotland' : /^Galler/.test(n) ? 'Wales' : /^Kuzey İrlanda/.test(n) ? 'Northern Ireland' : 'England';
    if (CN[cid]) return CN[cid]; if (!/^[A-Z]{2}$/.test(cid) || !DN) return null;
    try { return DN.of(cid).replace(/&/g, 'and'); } catch (e) { return null; }
  }
  MT.match = { find, sim, norm, flags, country };
})(typeof window !== 'undefined' ? window : globalThis);
