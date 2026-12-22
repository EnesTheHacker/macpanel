/* İzleyici: favori ve kupon maçlarının olayları, kupon sonuçları ve canlı tavsiyeler.
   Site açıkken sayfada, Android uygulamasında arka planda çalışır. Olayı emit(ev) ile bildirir:
   { ch: 'tip' | 'mac' | 'kupon', tag, id: maç, sub, title, body, more, quiet, goal, icon } */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {}), U = MT.util, F = MT.feed, LT = MT.livetips, CP = MT.coupon, now = () => Date.now();
  const W = new Map(); // izlenen maç -> son görülen durum
  const rank = (m) => { const p = F.phase(m); if (p === 'done') return 9; if (p === 'stop') return 8; if (p !== 'live') return 0; const h = F.half(m); return h === 1.5 ? 2 : h === 2 ? 3 : 1; };
  const watched = (e) => { const s = new Set(Object.keys(e.favs || {})); if (e.ntf.coupon) (e.saved || []).forEach((c) => c.legs.forEach((l) => { if (!l.res) s.add(l.mid); })); return s; };
  function matches(e, emit) {
    const L = watched(e), t = now(); W.forEach((_, id) => { if (!L.has(id)) W.delete(id); });
    L.forEach((id) => {
      const m = F.get(id); if (!m) return; const s = F.score(m) || [0, 0], rk = rank(m), red = (m.sc && m.sc.rc) || [0, 0], w = W.get(id);
      if (!w) { W.set(id, { rk, s: s.slice(), red: red.slice(), low: 0 }); return; } // ilk görüşte haber verme
      const line = m.home + ' ' + s[0] + '-' + s[1] + ' ' + m.away, min = F.clock(m), pre = /\d/.test(min) ? min + ' · ' : '';
      const say = (k, title, body, o) => { o = o || {}; emit(Object.assign({ ch: 'mac', tag: m.id + ':' + k, id: m.id, title, body, icon: m.ss ? F.logo(o.i === 1 ? m.ss.al : m.ss.hl, 80) : '' }, o)); };
      if (rk > w.rk && w.rk === 0 && rk < 8) say('ko', 'Maç başladı', m.home + ' - ' + m.away);
      for (let i = 0; i < 2; i++) if (s[i] > w.s[i]) { say('g' + i + s[i], 'GOL! ' + (i ? m.away : m.home), pre + line, { i, goal: true }); w.s[i] = s[i]; w.low = 0; }
      if (s[0] < w.s[0] || s[1] < w.s[1]) { if (!w.low) w.low = t; else if (t - w.low > 25000) { say('x' + w.s.join(''), 'Gol iptal edildi', line); w.s = s.slice(); w.low = 0; } } else w.low = 0;
      for (let i = 0; i < 2; i++) if (red[i] > w.red[i]) { say('r' + i + red[i], 'Kırmızı kart: ' + (i ? m.away : m.home), pre + line, { i }); w.red[i] = red[i]; }
      if (rk > w.rk) { if (rk === 2) say('ht', 'Devre arası', line); else if (rk === 3 && w.rk > 0) say('2h', 'İkinci yarı başladı', line); else if (rk === 9) say('ft', 'Maç bitti', line); else if (rk === 8) say('st', F.clock(m), m.home + ' - ' + m.away); w.rk = rk; }
    });
  }
  // Canlı tavsiyeler. e.rec: verilmiş tavsiyeler (yeniden eskiye); değiştiyse e.keep(rec) çağrılır
  let pt = 0;
  function tips(e, emit) {
    const t = now(); if (t - pt > 45000 || !pt) { pt = LT.keepPrior() ? t - 40000 : t; } const R = e.rec; let ch = false;
    LT.settle(R).forEach((r) => { ch = true; if (e.ntf.res !== false) { emit(Object.assign({ ch: 'tip', tag: 't' + r.id, id: r.mid, quiet: true }, LT.done(r))); } });
    const saat = +U.hm(t / 1000).slice(0, 2), gece = e.ntf.night && saat >= 1 && saat < 8;
    if (e.issue && !gece) { const c = LT.next(R, e.ntf.freq); if (c) { const r = LT.rec(c), x = LT.text(r); R.unshift(r); ch = true; emit({ ch: 'tip', tag: 't' + r.id, id: r.mid, sub: x.sub, title: x.title, body: x.body, more: x.more + ' ' + LT.why(c).map((y) => y.t).join(' '), icon: c.m.ss ? F.logo(c.m.ss.hl, 80) : '' }); } }
    if (R.length > 200) { R.length = 200; ch = true; } if (ch) e.keep(R);
  }
  MT.watch = { matches, tips, watched, W, couponText: CP.text };
})(typeof window !== 'undefined' ? window : globalThis);
