/* Ekran parçaları: durumdan HTML üretir. Dışarıdan gelen her metin E() ile kaçırılır. */
(function (g) {
  'use strict';
  const MT = g.MT, U = MT.util, F = MT.feed, K = MT.markets, TP = MT.tips, E = U.esc, S = (MT.S = {});
  const ic = (n, c) => '<svg class="i' + (c ? ' ' + c : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
  const NOL = { id: '0', name: 'Diğer maçlar', cc: '', prio: 99999 };
  const lig = (m) => F.C.get(m.ci) || NOL, lo = (c) => (c.cc === 'TR' ? c.prio - 2000 : c.prio);
  const CC = { ENG: 'GB-ENG', SCO: 'GB-SCT', WAL: 'GB-WLS', NRE: 'GB-NIR', KSV: 'XK' };
  function flag(c) { let k = c.cc || ''; if (k === 'GB') k = /^İskoç/.test(c.name) ? 'SCO' : /^Galler/.test(c.name) ? 'WAL' : /^Kuzey İrl/.test(c.name) ? 'NRE' : 'ENG'; k = CC[k] || k; return '<i class="fl' + (/^[A-Z]{2}(-[A-Z]{3})?$/.test(k) ? ' fl-' + k : ' fl-int') + '"></i>'; }
  const live = (m) => F.phase(m) === 'live', over = (m) => /done|stop/.test(F.phase(m));
  const logo = (u, n) => { const s = F.logo(u, 80); return s ? '<img class="lg" src="' + E(s) + '" alt="" loading="lazy" width="44" height="44" data-f="' + E((n || '?').slice(0, 1)) + '">' : '<span class="lg nl">' + E((n || '?').slice(0, 1)) + '</span>'; };

  // ---------- oran hücresi ----------
  const lineOf = (k) => (k.known ? k.line : k.sov), outOf = (k, no) => k.outs.find((o) => o.no === no);
  const isSel = (m, key, line, no, n) => { const s = S.sel && S.sel.get(m.id); return !!s && s.key === key && String(s.line) === String(line) && s.no === no && (!s.t || s.n === n); };
  function cell(m, k, no, lab) {
    const o = k && outOf(k, no); if (!o) return '<i class="o n"></i>'; const v = TP.price(o), L = lab == null ? '' : '<small>' + E(lab) + '</small>'; if (!k.open || !(v > 1.001)) return '<i class="o x"' + (k.open ? ' title="İddaa bu seçeneğe 1.00 veriyor; oynanamaz"' : '') + '>' + L + '<b>' + (k.open ? '1.00' : '–') + '</b></i>';
    const on = isSel(m, k.key, lineOf(k), no, o.n), mv = o.mt && Date.now() - o.mt < 120000 ? (o.mv > 0 ? ' up' : ' dn') : '';
    return '<button type="button" class="o' + (on ? ' on' : '') + mv + '" data-a="pick" data-m="' + m.id + '" data-mk="' + k.id + '" data-n="' + no + '" aria-pressed="' + on + '" aria-label="' + E((k.known ? K.pick(k.key, no, k.line, o.n) : k.name + ': ' + o.n) + ', oran ' + U.odd(v)) + '">' + L + '<b>' + U.odd(v) + '</b></button>';
  }
  const wtx = (v) => '≈' + (v >= 100 ? '100+' : v >= 10 ? v : v >= 4 ? v.toFixed(1) : v.toFixed(2));
  function wcell(m, key, no, line, lab) { const v = TP.world(m, key, no, line), L = lab == null ? '' : '<small>' + E(lab) + '</small>'; if (!v) return '<i class="o n"></i>'; if (v >= 100) return '<i class="o w x">' + L + '<b>100+</b></i>'; const on = isSel(m, key, line == null ? null : line, no); return '<button type="button" class="o w' + (on ? ' on' : '') + '" data-a="pickw" data-m="' + m.id + '" data-key="' + key + '" data-n="' + no + '" data-l="' + (line == null ? '' : line) + '" aria-pressed="' + on + '" aria-label="' + E(K.pick(key, no, line) + ', hesaplanan oran ' + U.odd(v)) + '">' + L + '<b>' + wtx(v) + '</b></button>'; }

  // ---------- bülten sütunları ----------
  const COLS = {
    ana: ['Ana oranlar', [['MS'], ['CS'], ['AU', 1.5], ['AU', 2.5], ['AU', 3.5], ['KG']]],
    gol: ['Alt / Üst', [['AU', 1.5], ['AU', 2.5], ['AU', 3.5], ['IYAU', 0.5], ['IYAU', 1.5], ['EAU', 1.5], ['DAU', 1.5]]],
    yari: ['Yarılar', [['IYS'], ['IYC'], ['IYAU', 0.5], ['IYAU', 1.5], ['IYKG'], ['Y2S']]],
    taraf: ['Handikap ve takım', [['HND', '*'], ['EAU', 0.5], ['EAU', 1.5], ['EAU', 2.5], ['DAU', 0.5], ['DAU', 1.5]]],
    toplam: ['Toplam gol', [['TG'], ['KG'], ['TC'], ['CGY'], ['AU', 2.5]]],
    live: ['Canlı', [['MS'], ['KAL', '*'], ['AU', '*'], ['AU', '**'], ['SIR', '*'], ['KG']]],
  };
  const HEAD = { MS: 'Maç sonucu', CS: 'Çifte şans', KG: 'Karşılıklı gol', IYS: 'İlk yarı', IYC: 'İY çifte şans', IYKG: 'İY karş. gol', Y2S: 'İkinci yarı', HND: 'Handikap', TG: 'Toplam gol', TC: 'Tek / Çift', CGY: 'Çok gol olan yarı', KAL: 'Kalan süre', SIR: 'Sıradaki gol' };
  const headOf = (d) => (d[0] === 'AU' ? (d[1] === '*' ? 'Alt / Üst' : d[1] === '**' ? 'Alt / Üst' : d[1] + ' gol') : d[0] === 'IYAU' ? 'İY ' + d[1] : d[0] === 'EAU' ? 'Ev ' + d[1] : d[0] === 'DAU' ? 'Dep ' + d[1] : HEAD[d[0]]);
  const SUB = { SIR: ['1', 'Yok', '2'], CGY: ['1Y', 'Eşit', '2Y'], TG: ['0-1', '2-3', '4-5', '6+'] };
  const sub = (key) => SUB[key] || K.T[key][4], auto = (d) => d[1] === '*' || d[1] === '**';
  // '*' : en dengeli çizgi, '**' : ikinci en dengeli çizgi
  function pickLine(m, d) {
    if (!auto(d)) return F.mk(m, d[0], d[1]); const L = (F.side(m).by[d[0]] || []).filter((k) => k.open); if (!L.length) return null;
    const bal = (k) => { const v = k.outs.map(TP.price).filter((x) => x > 1); return v.length < 2 ? 9 : Math.abs(1 / v[0] - 1 / v[v.length - 1]); };
    const R = d[0] === 'AU' ? L.slice().sort((a, b) => bal(a) - bal(b)) : L; return R[d[1] === '**' ? 1 : 0] || null;
  }
  const lcls = (d) => (typeof d[1] === 'number' ? ' l' + d[1] * 10 : d[1] === '**' ? ' a2' : '');
  const lineTx = (k) => (k.key === 'HND' ? K.hnd(k.line) : k.key === 'KAL' || k.key === 'KAL1' ? k.line.join('-') : k.key === 'SIR' ? k.line + '.' : String(k.line));
  function group(m, d) {
    const n = sub(d[0]).length, k = pickLine(m, d), a = auto(d) ? '<em class="ln">' + (k ? E(lineTx(k)) : '') + '</em>' : ''; let h = '';
    const w = !m.p.ids.size && F.phase(m) === 'pre'; for (let i = 1; i <= n; i++) h += k ? cell(m, k, i) : w && !auto(d) ? wcell(m, d[0], i, d[1]) : '<i class="o n"></i>';
    return '<div class="og g' + n + (a ? ' ga' : '') + ' k-' + d[0] + lcls(d) + '">' + a + h + '</div>';
  }
  // Telefon: yalnızca var olan oranlar, etiketleriyle
  const SHORT = { MS: ['1', 'X', '2'], CS: ['1X', '12', 'X2'], KG: ['KG Var', 'KG Yok'], IYS: ['İY 1', 'İY X', 'İY 2'], IYC: ['İY 1X', 'İY 12', 'İY X2'], IYKG: ['İY KG V', 'İY KG Y'], Y2S: ['2Y 1', '2Y X', '2Y 2'], TC: ['Tek', 'Çift'], TG: ['0-1 gol', '2-3 gol', '4-5 gol', '6+ gol'], CGY: ['1. yarı', 'Eşit', '2. yarı'] };
  const AUL = { AU: '', IYAU: 'İY ', EAU: 'Ev ', DAU: 'Dep ' };
  const slab = (key, line, no) => (key in AUL ? AUL[key] + line + (no === 1 ? ' A' : ' Ü') : key === 'HND' ? K.hnd(line) + ' ' + ['1', 'X', '2'][no - 1] : key === 'KAL' ? 'Kalan ' + ['1', 'X', '2'][no - 1] : key === 'SIR' ? line + '.gol ' + ['1', 'yok', '2'][no - 1] : (SHORT[key] || sub(key))[no - 1]);
  function flat(m, grp) {
    const D = grp === 'ana' ? [['MS'], ['CS'], ['AU', 1.5], ['AU', 2.5], ['AU', 3.5], ['KG'], ['IYAU', 1.5], ['IYAU', 0.5]] : COLS[grp][1], w = !m.p.ids.size && F.phase(m) === 'pre'; const out = [];
    for (const d of D) { const k = pickLine(m, d), n = sub(d[0]).length; if (!k && !(w && !auto(d))) continue; if (grp === 'ana' && d[0] === 'IYAU' && out.length % 6 === 0) continue; for (let i = 1; i <= n; i++) out.push(k ? cell(m, k, i, slab(d[0], k.line, i)) : wcell(m, d[0], i, d[1], slab(d[0], d[1], i))); }
    return out.join('');
  }

  function quick(m) { if (m.l.gone || !m.l.ids.size) return ''; const D = [['MS'], ['AU', '*'], ['KG']].map((d) => [d, pickLine(m, d)]); if (!D.some((x) => x[1])) return ''; return '<div class="po">' + D.map(([d, k]) => sub(d[0]).map((_, i) => (k ? cell(m, k, i + 1, slab(d[0], k.line, i + 1)) : '<i class="o n"></i>')).join('')).join('') + '</div>'; }

  // ---------- maç satırı ----------
  const star = (m) => '<button type="button" class="st' + (S.favs[m.id] ? ' on' : '') + '" data-a="fav" data-m="' + m.id + '" aria-pressed="' + !!S.favs[m.id] + '" aria-label="' + E(m.home + ' - ' + m.away) + ' favori">' + ic('star') + '</button>';
  const mbs = (m) => (m.mbs && !over(m) ? '<i class="mbs b' + m.mbs + '" title="MBS ' + m.mbs + ': kuponda en az ' + m.mbs + ' maç">' + m.mbs + '</i>' : '<i class="mbs e"></i>');
  const reds = (m, i) => { const r = m.sc && m.sc.rc && m.sc.rc[i]; return r ? '<i class="rc" title="Kırmızı kart">' + r + '</i>' : ''; };
  function teams(m) { const s = F.score(m), w = s && over(m) ? Math.sign(s[0] - s[1]) : 0; return '<a class="tm" href="#m=' + m.id + '"><span class="tn' + (w > 0 ? ' win' : '') + '">' + E(m.home) + reds(m, 0) + '</span><b class="sc">' + (s ? s[0] : '') + '</b><span class="tn' + (w < 0 ? ' win' : '') + '">' + E(m.away) + reds(m, 1) + '</span><b class="sc">' + (s ? s[1] : '') + '</b></a>'; }
  function clock(m, day) { const t = E(F.clock(m)), p = F.phase(m); return '<a class="tt ' + p + '" href="#m=' + m.id + '" tabindex="-1">' + (day && p === 'pre' ? '<small>' + E(U.dayName(U.day(m.ko))) + '</small>' : '') + t + '</a>'; }
  const more = (m) => { const n = live(m) ? m.l.ids.size : m.p.gone ? 0 : m.oc || m.p.ids.size; return n ? '<button type="button" class="mo" data-a="more" data-m="' + m.id + '" aria-expanded="' + S.open.has(m.id) + '" aria-label="' + E(m.home + ' - ' + m.away) + ' bütün oranlar">+' + n + ic('down') + '</button>' : '<a class="mo q" href="#m=' + m.id + '" aria-label="Maç sayfası">' + (S.wide ? '' : 'Maç sayfası') + ic('down', 'rt') + '</a>'; };
  const wnote = (m) => '<a class="mo wq" href="#m=' + m.id + '" title="İddaa bu maça oran açmadı. ≈ işaretliler dünya bürolarının oranlarından hesaplandı.">İddaa’da oran yok</a>';
  function outcome(m) { // biten maçın özeti
    const z = F.state(m), s = m.sc, h = [], t = (a, b) => h.push('<span><small>' + a + '</small><b>' + E(b) + '</b></span>'); if (F.phase(m) === 'stop') return '<div class="res"><span><b>' + E(F.clock(m)) + '</b></span></div>'; if (z.h == null) return '<div class="res"><span><small>Skor gelmedi</small></span></div>';
    t('MS', z.h > z.a ? '1' : z.h < z.a ? '2' : 'X'); if (z.h1 != null) t('İY', z.h1 + '-' + z.a1); t('2.5', z.h + z.a > 2 ? 'Üst' : 'Alt'); t('KG', z.h && z.a ? 'Var' : 'Yok'); if (s && s.co) t('Korner', s.co[0] + '-' + s.co[1]); if (s && s.yc) t('Kart', s.yc[0] + s.rc[0] + '-' + (s.yc[1] + s.rc[1])); return '<div class="res">' + h.join('') + '</div>';
  }
  const noOdds = (m) => { const p = F.phase(m); if (p === 'live') return m.l.gone || !m.l.ids.size ? 'Canlı oran yok' : ''; if (p === 'wait') return m.ss ? 'Canlı skor bekleniyor' : 'Maç başladı, skor henüz gelmedi'; return m.p.ids.size ? '' : 'İddaa bu maça oran açmadı'; };
  // Değişmeyen maçın satırı yeniden üretilmez; satırda görünen her şey imzaya girer
  function row(m, grp, o) {
    const s = m.sc, x = m.ss, d = x && F.D.get(x.id), sl = S.sel && S.sel.get(m.id), t = Date.now(), mv = Math.max(m.p.mt || 0, m.l.mt || 0), day = o && o.day;
    const sig = [grp, S.wide, day ? U.dayName(U.day(m.ko)) : '', F.phase(m), F.clock(m), m.home, m.away, m.p.v, m.l.v, m.oc, m.mbs, m.s, s ? [s.h, s.a, s.r, s.ht, s.co, s.yc, s.rc].join(';') : '', x ? x.id + ';' + x.st + ';' + x.sc : '', d ? d.at : 0, S.open.has(m.id), !!S.favs[m.id], sl ? [sl.key, sl.line, sl.no, sl.t, sl.n].join(';') : '', MT.priceKey, t - mv < 135000 ? Math.floor(t / 10000) : 0].join('|');
    const c = rowC.get(m); if (c && c.sig === sig) return c.h; const h = row0(m, grp, o); rowC.set(m, { sig, h }); return h;
  }
  const rowC = new WeakMap();
  function row0(m, grp, o) {
    const p = F.phase(m), done = over(m), op = S.open.has(m.id), g2 = p === 'live' ? 'live' : grp, w = !m.p.ids.size && p === 'pre' && TP.fit(m).world, no = done ? '' : noOdds(m), day = o && o.day;
    if (S.wide) return '<div class="r ' + p + (op ? ' op' : '') + '">' + star(m) + clock(m, day) + mbs(m) + teams(m) + (done ? outcome(m) : no && !w ? '<div class="res no"><span>' + no + '</span></div>' : '<div class="odds">' + COLS[g2][1].map((d) => group(m, d)).join('') + '</div>') + (w ? wnote(m) : more(m)) + (op ? '<div class="xp">' + markets(m, 'hepsi') + '</div>' : '') + '</div>';
    return '<div class="r c ' + p + (op ? ' op' : '') + '"><div class="ch">' + clock(m, day) + teams(m) + '<span class="cr">' + mbs(m) + star(m) + '</span></div>' + (done ? outcome(m) : no && !w ? '<div class="res no"><span>' + no + '</span></div>' : (w ? '<p class="wn">İddaa oran açmadı; ≈ dünya bürolarından hesaplandı</p>' : '') + '<div class="fx">' + flat(m, g2) + '</div>') + (done || (no && !w) ? '' : more(m)) + (op ? '<div class="xp">' + markets(m, 'hepsi') + '</div>' : '') + '</div>';
  }
  const colHead = (grp) => '<div class="r hd" aria-hidden="true"><i></i><span>Saat</span><span title="En az maç sayısı">MBS</span><span>Maç</span><div class="odds">' + COLS[grp][1].map((d) => { const s = sub(d[0]); return '<div class="og g' + s.length + (auto(d) ? ' ga' : '') + ' k-' + d[0] + lcls(d) + '"><strong>' + headOf(d) + '</strong>' + (auto(d) ? '<em class="ln"></em>' : '') + s.map((x) => '<span>' + E(x) + '</span>').join('') + '</div>'; }).join('') + '</div><span>Tümü</span></div>';
  const ligHead = (c, n) => '<h2 class="lh">' + flag(c) + '<span>' + E(c.name) + '</span><small>' + n + ' maç</small></h2>';

  // ---------- bir maçın bütün oranları ----------
  const base = (key, m) => K.T[key][1].replace(/^1 /, m.home + ' ').replace(/^2 /, m.away + ' '), ORD = Object.keys(K.T), LAD = /^(AU|IYAU|EAU|DAU|EIY|DIY|HND|KRN|KRI|KRE|KRD|KRT|SIR)$/;
  function markets(m, sel) {
    const b = F.side(m), G = {}; b.ids.forEach((k) => { if (!k.open && !live(m)) return; (G[k.group] = G[k.group] || []).push(k); }); let h = '';
    if (!b.ids.size) { const no = noOdds(m); if (!TP.fit(m).world) return '<p class="em">' + (no || 'Bu maç için açık bahis yok') + '.</p>'; return '<p class="em">İddaa bu maça oran açmadı. ≈ işaretliler dünya bürolarının oranlarından hesaplanan adil oranlardır.</p><div class="mks">' + [['MS'], ['CS'], ['AU', 1.5], ['AU', 2.5], ['AU', 3.5], ['KG'], ['IYS'], ['IYAU', 1.5]].map((d) => '<div class="mk"><h4>' + E(d[1] ? headOf(d) + ' Alt / Üst' : HEAD[d[0]]).replace(' gol Alt', ' Alt') + '</h4><div class="ms m' + sub(d[0]).length + '">' + sub(d[0]).map((x, i) => wcell(m, d[0], i + 1, d[1], x)).join('') + '</div></div>').join('') + '</div>'; }
    K.GROUPS.forEach(([gk, gn]) => {
      const L = G[gk]; if (!L || (sel && sel !== 'hepsi' && sel !== gk)) return; L.sort((x, y) => ORD.indexOf(x.key) - ORD.indexOf(y.key) || (x.line || 0) - (y.line || 0)); const seen = new Set(); let q = '';
      L.forEach((k) => {
        if (k.known && LAD.test(k.key)) { if (seen.has(k.key)) return; seen.add(k.key); const R = L.filter((x) => x.key === k.key), s = k.key === 'SIR' ? ['1', 'Olmaz', '2'] : K.T[k.key][4]; q += '<div class="mk ld"><h4>' + E(base(k.key, m)) + '</h4><div class="lt n' + s.length + '"><i></i>' + s.map((x) => '<span>' + E(x) + '</span>').join('') + R.map((x) => '<em>' + E(lineTx(x)) + '</em>' + s.map((_, i) => cell(m, x, i + 1)).join('')).join('') + '</div></div>'; return; }
        const n = k.outs.length; q += '<div class="mk' + (n > 9 ? ' wd' : '') + '"><h4>' + E(k.known ? K.title(k, m) : k.name) + '</h4><div class="ms m' + (n > 9 ? 'x' : n) + '">' + k.outs.map((o) => cell(m, k, o.no, K.outName(k, o))).join('') + '</div></div>';
      }); h += '<section class="mg0"><h3>' + E(gn) + '</h3><div class="mks">' + q + '</div></section>';
    });
    return h || '<p class="em">Bahisler şu an kapalı.</p>';
  }
  const groupsOf = (m) => { const s = new Set(); F.side(m).ids.forEach((k) => { if (k.open || live(m)) s.add(k.group); }); return K.GROUPS.filter((x) => s.has(x[0])); };

  // ---------- istatistik, olay, form, kadro, puan ----------
  function stats(m) {
    const d = m.ss && F.D.get(m.ss.id), s = m.sc, R = new Map(); if (d) d.stats.forEach((x) => R.set(x.k, x)); const put = (k, n, v) => { if (v) R.set(k, { k, n, h: v[0], a: v[1] }); };
    if (s) { put('co', 'Korner', s.co); put('yc', 'Sarı kart', s.yc); put('rc', 'Kırmızı kart', s.rc); } if (R.has('on') && R.has('off') && !R.has('sh')) { const a = R.get('on'), b = R.get('off'); R.set('sh', { k: 'sh', n: 'Şut', h: a.h + b.h, a: a.a + b.a }); }
    return ['pos', 'sh', 'on', 'off', 'dan', 'att', 'co', 'fo', 'of', 'sv', 'yc', 'rc'].filter((k) => R.has(k)).map((k) => R.get(k)).filter((x) => x.k !== 'pos' || x.h + x.a > 0);
  }
  function statBars(m, few) { const L = stats(m).filter((x) => !few || /^(pos|sh|on|dan|co|yc)$/.test(x.k)); if (!L.length) return ''; return '<div class="sb">' + L.map((x) => { const t = x.h + x.a, p = t ? (100 * x.h) / t : 50; return '<div class="sr"><b>' + (x.pct ? '%' : '') + x.h + '</b><span>' + E(x.n) + '</span><b>' + (x.pct ? '%' : '') + x.a + '</b><i class="bar' + (t ? '' : ' z') + '"><u style="width:' + p.toFixed(1) + '%"></u></i></div>'; }).join('') + '</div>'; }
  function events(m) {
    const d = m.ss && F.D.get(m.ss.id); let L = d ? d.inc.filter((x) => x.k !== 'var' || x.who) : []; if (!L.length && m.log.length) L = m.log.map((x, i) => ({ min: x.min || 0, k: 'goal', n: 'Gol', side: x.h > (i ? m.log[i - 1].h : 0) ? 'h' : 'a', who: '', sc: [x.h, x.a] })); if (!L.length) return '';
    const I = (x) => (x.k === 'goal' || x.k === 'so' ? ic('ball', 'g') : x.k === 'yc' ? '<i class="cd y"></i>' : x.k === 'rc' ? '<i class="cd r"></i>' : x.k === 'sub' ? ic('swap') : ic('x'));
    return '<ol class="ev">' + L.slice().reverse().map((x) => '<li class="' + x.side + '"><b>' + x.min + "'</b>" + I(x) + '<span>' + (x.k === 'sub' ? (x.on ? '<strong>' + E(x.on) + '</strong> girdi' : 'Değişiklik') + (x.off ? ', ' + E(x.off) + ' çıktı' : '') : (x.who ? '<strong>' + E(x.who) + '</strong> ' : '') + (x.k === 'goal' && !x.sp && x.who ? '' : E(x.n))) + '</span>' + (x.sc && (x.k === 'goal' || x.k === 'so') ? '<em>' + x.sc[0] + '-' + x.sc[1] + '</em>' : '') + '</li>').join('') + '</ol>';
  }
  const wdl = (x) => { const d = x.mine ? x.h - x.a : x.a - x.h; return d > 0 ? ['G', 'w'] : d < 0 ? ['M', 'l'] : ['B', 'd']; };
  const mline = (x, one, H, A) => { const r = one ? wdl(x) : null, hn = one ? (x.mine ? H : x.home) : x.mine ? H : A, an = one ? (x.mine ? x.away : H) : x.mine ? A : H; return '<li><small>' + E(U.dayNum(U.day(x.ko)).replace(/([a-zçğıöşü]{3})[a-zçğıöşü]*$/i, '$1')) + " '" + U.day(x.ko).slice(2, 4) + '</small><span>' + E(hn) + '</span><b>' + x.h + '-' + x.a + '</b><span>' + E(an) + '</span>' + (r ? '<i class="fr ' + r[1] + '">' + r[0] + '</i>' : '') + '</li>'; };
  function form(m) {
    if (!m.ss) return '<p class="em">Bu maç ikinci kaynakta bulunamadı; form bilgisi yok.</p>'; const f = F.H.get(m.ss.hs + '|' + m.ss.as), a = F.H.get('t:' + m.ss.hs), b = F.H.get('t:' + m.ss.as); if (!f) return '<p class="em">Form bilgisi yükleniyor…</p>';
    const T = (n, x, t) => '<div class="fm"><h4>' + E(n) + '</h4>' + (x ? '<p class="ft"><b>' + x.w + '</b> galibiyet <b>' + x.d + '</b> beraberlik <b>' + x.l + '</b> yenilgi</p><p class="ft">Gol: <b>' + x.gf + '</b> attı, <b>' + x.ga + '</b> yedi. 2.5 üst: <b>' + x.over25 + '/' + x.played + '</b>. Karşılıklı gol: <b>' + x.btts + '/' + x.played + '</b></p>' : '<p class="ft">Son maç verisi yok.</p>') + (t && t.list.length ? '<ul class="ml">' + t.list.slice(0, 6).map((y) => mline(y, 1, n)).join('') + '</ul>' : '') + '</div>';
    return '<div class="fg">' + T(m.home, f.h, a) + T(m.away, f.a, b) + '</div>' + (f.meet.length ? '<div class="fm"><h4>Aralarındaki maçlar</h4>' + (f.sum ? '<p class="ft">' + f.sum.meetings + ' maç: ' + E(m.home) + ' <b>' + f.sum.team1_wins + '</b>, beraberlik <b>' + f.sum.draws + '</b>, ' + E(m.away) + ' <b>' + f.sum.team2_wins + '</b></p>' : '') + '<ul class="ml">' + f.meet.slice(0, 8).map((y) => mline(y, 0, m.home, m.away)).join('') + '</ul></div>' : '');
  }
  function squad(m) {
    const d = m.ss && F.D.get(m.ss.id), x = d && d.xi; if (!x) return '<p class="em">Kadrolar henüz açıklanmadı.</p>'; const P = (L) => '<ul class="xi">' + L.map((p) => '<li><b>' + (p.no == null ? '' : E(p.no)) + '</b>' + E(p.n) + (p.cap ? ' <small>(K)</small>' : '') + '</li>').join('') + '</ul>';
    return (x.sure ? '' : '<p class="em">Tahmini kadro.</p>') + '<div class="fg">' + [[m.home, x.h, x.hs, x.hf], [m.away, x.a, x.as, x.af]].map((t) => '<div class="fm"><h4>' + E(t[0]) + (t[3] ? ' <small>' + E(t[3]) + '</small>' : '') + '</h4>' + P(t[1]) + (t[2].length ? '<h5>Yedekler</h5>' + P(t[2]) : '') + '</div>').join('') + '</div>';
  }
  function table(m) {
    const t = m.ss && F.ST.get(m.ss.cs); if (!m.ss) return '<p class="em">Bu maç ikinci kaynakta bulunamadı; puan durumu yok.</p>'; if (!t) return '<p class="em">Puan durumu yükleniyor…</p>'; if (!t.tables.length) return '<p class="em">Bu turnuvanın puan durumu yok.</p>'; const me = new Set([m.ss.hs, m.ss.as]), W = t.tables.filter((x) => x.rows.some((r) => me.has(r.slug)));
    return (W.length ? W : t.tables.slice(0, 1)).map((x) => '<div class="tw"><table class="pt"><caption>' + E(x.g || lig(m).name) + '</caption><thead><tr><th>#</th><th>Takım</th><th>O</th><th>G</th><th>B</th><th>M</th><th>Gol</th><th>P</th></tr></thead><tbody>' + x.rows.map((r) => '<tr' + (me.has(r.slug) ? ' class="me"' : '') + '><td>' + E(r.pos) + '</td><td>' + E(r.team) + '</td><td>' + r.p + '</td><td>' + r.w + '</td><td>' + r.d + '</td><td>' + r.l + '</td><td>' + r.gf + '-' + r.ga + '</td><td><b>' + r.pts + '</b></td></tr>').join('') + '</tbody></table></div>').join('');
  }

  // ---------- saha görüntüsü ----------
  /* Animasyonlu saha penceresi dışarıdan gelen ağır bir sayfadır. Android uygulamasında ekranla aynı işlem sırasını
     paylaşır ve takılınca uygulamayı da dondurur; bu yüzden orada gömülmez, tek dokunuşla tarayıcıda açılır.
     Sitede gömülür; sayfayı yavaşlattığı görülürse (S.slow) kendiliğinden açılmaz. */
  const framed = (m) => !MT.INAPP && (!S.slow || S.slowOk === m.ss.id);
  const track = (m, id) => { const u = F.tracker(m); return u && framed(m) ? '<div class="trk" data-k="' + id + '-' + m.ss.id + '" data-keep><iframe title="' + E(m.home + ' - ' + m.away) + ' canlı saha görüntüsü" src="' + E(u) + '" loading="lazy" sandbox="allow-scripts allow-same-origin" referrerpolicy="origin"></iframe></div>' : ''; };

  // Saha görüntüsü yoksa aynı yerde şu anki ihtimaller
  function anim(m) { const u = F.tracker(m); if (!u) return ''; return '<div class="anm">' + (MT.INAPP ? '<a class="btn pri" href="' + E(u) + '">' + ic('pitch') + 'Saha animasyonunu aç</a><small>Tarayıcıda açılır</small>' : '<button type="button" class="btn pri" data-a="anm" data-v="' + E(m.ss.id) + '">' + ic('pitch') + 'Saha animasyonunu aç</button><small>Sayfayı yavaşlattığı için kendiliğinden açılmıyor</small>') + '</div>'; }
  function noTrack(m, k) {
    const x = MT.livetips.calc(m), an = anim(m), h = '<div class="trk no" data-k="' + k + '">'; if (!x) return h + (an || '<p>Bu maçın saha görüntüsü yok.</p>') + '</div>'; const P = [1, 2, 3].map((n) => x.book.prob('MS', n, null));
    return h + '<div class="np"><small>Maç sonucu ihtimali</small><div class="np3">' + [m.home, 'Beraberlik', m.away].map((n, i) => '<span><b>' + U.pct(P[i]) + '</b>' + E(n) + '</span>').join('') + '</div><i class="npb">' + P.map((v) => '<u style="width:' + (100 * v).toFixed(1) + '%"></u>').join('') + '</i><p>Kalan sürede beklenen gol: <b>' + TP.f1(x.left) + '</b>. Bir gol daha olma ihtimali: <b>' + U.pct(x.book.more()) + '</b></p>' + an + '</div></div>';
  }

  // ---------- tavsiye ----------
  const pickTx = (c) => K.pick(c.key, c.no, c.line, c.n);
  function tipBtn(c, big) { const on = isSel(c.m, c.key, c.line, c.no, c.n); return '<button type="button" class="o add' + (on ? ' on' : '') + (big ? ' big' : '') + '" data-a="tip" data-m="' + c.m.id + '" data-mk="' + c.mid + '" data-n="' + c.no + '" aria-pressed="' + on + '" aria-label="' + E(pickTx(c) + ', oran ' + U.odd(c.odd) + (on ? ', kuponda' : ', kupona ekle')) + '"><b>' + U.odd(c.odd) + '</b><small>' + (on ? 'Kuponda' : 'Ekle') + '</small></button>'; }
  const chance = (c) => '<div class="pb"><i style="width:' + (100 * c.p).toFixed(0) + '%"></i></div><p class="pp"><b>' + U.pct(c.p) + '</b> ihtimal <span>Adil oran ' + U.odd(1 / c.p) + '</span></p>';
  const reasons = (c) => { const L = TP.why(c); return L.length ? '<ul class="wy">' + L.map((r) => '<li class="' + (r.s > 0 ? 'p' : r.s < 0 ? 'n' : '') + '">' + (r.s > 0 ? ic('check') : r.s < 0 ? ic('x') : '<i class="dt"></i>') + '<span>' + E(r.t) + '</span></li>').join('') + '</ul>' : '<p class="wy0">Takımların form bilgisi yok; bu tavsiye yalnızca oranlara dayanıyor.</p>'; };
  const tipCard = (c) => { const m = c.m, l = lig(m); return '<article class="tip"><header><b>' + U.hm(m.ko) + '</b>' + flag(l) + '<span>' + E(l.name) + '</span>' + mbs(m) + star(m) + '</header><a class="tv" href="#m=' + m.id + '">' + E(m.home) + ' <i>–</i> ' + E(m.away) + '</a><div class="tb"><div><strong>' + E(pickTx(c)) + '</strong><span>' + E(K.say(c.key, c.no, c.line, m, c.n)) + '</span></div>' + tipBtn(c, 1) + '</div>' + chance(c) + reasons(c) + '</article>'; };

  const pts = (L) => '<ul class="wy">' + L.map((r) => '<li class="' + (r.s > 0 ? 'p' : r.s < 0 ? 'n' : '') + '">' + (r.s > 0 ? ic('check') : r.s < 0 ? ic('x') : '<i class="dt"></i>') + '<span>' + E(r.t) + '</span></li>').join('') + '</ul>';
  const liveCard = (c, inn) => { const m = c.m, l = lig(m), s = F.score(m) || ['', '']; return '<article class="tip lv' + (inn ? ' in' : '') + '" data-k="lc' + m.id + '"><header><b class="lvm">' + E(F.clock(m)) + '</b>' + flag(l) + '<span>' + E(l.name) + '</span>' + mbs(m) + star(m) + '</header><a class="tv" href="#m=' + m.id + '">' + E(m.home) + ' <b>' + s[0] + '-' + s[1] + '</b> ' + E(m.away) + '</a><div class="tb"><div><strong>' + E(pickTx(c)) + '</strong><span>' + E(K.say(c.key, c.no, c.line, m, c.n)) + '</span></div>' + tipBtn(c, 1) + '</div>' + chance(c) + pts(MT.livetips.why(c)) + '</article>'; };

  // ---------- kupon ----------
  const legTx = (l) => (l.t ? l.t + ': ' + l.n : K.pick(l.key, l.no, l.line, l.n)), RES = { won: 'Tuttu', lost: 'Yattı', open: '', manual: 'Elle işaretle', void: 'İptal' };
  MT.view = { noTrack, S, ic, lig, lo, flag, live, over, logo, cell, wcell, lineOf, outOf, isSel, COLS, row, colHead, ligHead, markets, groupsOf, stats, statBars, events, form, squad, table, track, tipBtn, tipCard, liveCard, chance, reasons, pickTx, legTx, RES, star, mbs, teams, clock, outcome, group, flat, quick, noOdds, pickLine };
})(window);
