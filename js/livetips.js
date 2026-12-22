/* Canlı tavsiyeler: oynanan maçlardan hangi bahis öne çıkıyor?
   1) Maç başlamadan, oranlardan çıkan gol beklentisi kaydedilir.  2) Maç sürerken bu beklenti dakika, skor ve
   kırmızı karta göre ilerletilir (inplay.js), canlı oranların söylediğiyle birleştirilir.
   3) İhtimali yüksek ve oranı ihtimaline göre en az kesilmiş bahis seçilir. */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {}), U = MT.util, F = MT.feed, K = MT.markets, TP = MT.tips, I = MT.inplay, now = () => Date.now();
  const WANT = { MS: [1, 2, 3], KAL: [1, 2, 3], CS: [1, 2, 3], AU: [1, 2], KG: [1, 2], SIR: [1, 3], IYAU: [1, 2] };
  const LIVEW = 0.7; // canlı oranların ağırlığı; kalanı maç öncesi beklenti

  // ---------- maç öncesi beklenti ----------
  let PRI = U.store.get('pri', {}), ps = '';
  function keepPrior() { const late = []; // başlamasına 3 saatten az kalan maçların beklentisini yaz
    const t = now() / 1000; PRI = U.store.get('pri', PRI) || {}; Object.keys(PRI).forEach((k) => { if (t - PRI[k][2] > 4 * 3600) delete PRI[k]; });
    F.M.forEach((m) => { if (F.phase(m) !== 'pre' || m.ko - t > 3 * 3600 || m.ko - t < -120) return; if (TP.stale(m)) { late.push(m); return; } const x = TP.info(m); if (x) PRI[m.id] = [+x.lh.toFixed(3), +x.la.toFixed(3), m.ko]; });
    const s = JSON.stringify(PRI); if (s !== ps) { ps = s; U.store.set('pri', PRI); }
    TP.queue(late); return late.length; // sıradakiler birazdan yazılır
  }
  const prior = (m) => PRI[m.id] || (m.alias || []).map((a) => PRI[a]).find(Boolean) || null;

  // ---------- maçın şu anki durumu ----------
  function state(m) {
    if (F.phase(m) !== 'live' || !m.sc || m.sc.min == null) return null; const half = F.half(m); if (!half) return null; const rc = m.sc.rc || [0, 0]; if (m.sc.et || m.sc.pe || m.sc.min > 100) return null;
    return { t: m.sc.min, half, h: m.sc.h, a: m.sc.a, rh: rc[0], ra: rc[1] };
  }
  const memo = new Map();
  const sigOf = (m, st) => [m.l.v, st.t, st.half, st.h, st.a, st.rh, st.ra, prior(m) ? 1 : 0].join('|');
  function calc(m) { // birleşik beklenti
    const st = state(m); if (!st || m.l.gone || !m.l.ids.size) return null; const pr = prior(m), sig = sigOf(m, st), c = memo.get(m.id); if (c && c.sig === sig) return c.r;
    const lv = I.solve(Array.from(m.l.ids.values()), (o) => o.odd, st, pr ? [pr[0], pr[1]] : null); let r = null;
    if (lv && lv.err < 0.16) { const w = pr ? LIVEW : 1, mix = (a, b) => Math.exp(w * Math.log(a) + (1 - w) * Math.log(b)), lh = pr ? mix(lv.lh, pr[0]) : lv.lh, la = pr ? mix(lv.la, pr[1]) : lv.la, off = pr ? Math.abs(Math.log((lv.lh + lv.la) / (pr[0] + pr[1]))) : 0; r = { st, lv, pr, lh, la, off, book: I.book(lh, la, st) }; r.left = (lh + la) * I.share(st.t, st.half); }
    memo.set(m.id, { sig, r }); return r;
  }
  const NAME = { pos: 'topla oynama', sh: 'şut', on: 'isabetli şut', dan: 'tehlikeli atak' };
  function facts(m) { const d = m.ss && F.D.get(m.ss.id); if (!d || !d.stats.length || now() - d.at > 240000) return null; const R = {}; d.stats.forEach((x) => { R[x.k] = [x.h, x.a]; }); if (!R.sh && R.on && R.off) R.sh = [R.on[0] + R.off[0], R.on[1] + R.off[1]]; return R; }
  // Sahadaki üstünlük: +1 ev, -1 deplasman (tehlikeli atak ve isabetli şut)
  function push(m) { const f = facts(m); if (!f) return null; const s = (v) => (v && v[0] + v[1] >= 4 ? (v[0] - v[1]) / (v[0] + v[1]) : null), a = s(f.dan), b = s(f.on), L = [a, b].filter((x) => x != null); return L.length ? L.reduce((x, y) => x + y, 0) / L.length : null; }

  function cands(m) {
    const c = calc(m); if (!c) return []; const st = c.st, L = [], p0 = push(m); m.l.ids.forEach((k) => {
      const w = k.known && k.open && WANT[k.key]; if (!w || (k.line != null && !Array.isArray(k.line) && k.key !== 'SIR' && Math.abs(k.line) < 1)) return; if (k.key === 'KAL' && !(k.line[0] === st.h && k.line[1] === st.a)) return; if (k.key === 'KAL' && st.h === 0 && st.a === 0 && m.l.by.MS) return; // 0-0'da maç sonucuyla aynı bahis
      if (k.key === 'IYAU' && (st.half !== 1 || st.t > 36)) return; if (k.key === 'AU' && k.line < st.h + st.a) return;
      k.outs.forEach((o) => { if (!w.includes(o.no)) return; const od = TP.price(o); if (!(od >= 1.25 && od <= 2.75)) return; const p = c.book.prob(k.key, o.no, k.line); if (p == null) return; const x = { m, key: k.key, no: o.no, line: k.key === 'KAL' ? k.line : k.line, n: o.n, mid: k.id, odd: od, p, ev: p * od, mbs: k.mbs || m.mbs || 1, live: true, st, x: c, own: !!c.pr }; const up = x.key === 'AU' || x.key === 'IYAU' ? 0 : x.key === 'KG' ? 0 : x.no === 1 ? 1 : x.no === 3 ? -1 : 0; x.push = up && p0 != null ? up * p0 : null; L.push(x); });
    }); return L;
  }
  const score = (c) => Math.pow(c.p, 0.75) * Math.pow(Math.min(c.ev, 0.95), 2) * (1 + (c.push == null ? 0 : 0.08 * c.push)) * (c.own ? 1.05 : 1);
  // Maçın en iyi canlı bahsi
  function best(m) { let b = null; for (const c of cands(m)) { if (c.p < 0.5 || c.ev < 0.75 || (c.push != null && c.push < -0.35)) continue; c.s = score(c); if (!b || c.s > b.s) b = c; } return b; }
  const lsum = (m) => { const l = F.C.get(m.ci), p = l ? (l.cc === 'TR' ? 0 : l.prio) : 9999; return p < 70 ? 1.06 : p < 200 ? 1.02 : 1; };
  // Bütün canlı maçlar: hesap sırayla yapılır. Sırası gelmeyen maçta, skor aynıysa birkaç dakikalık son hesap geçerlidir
  const last = new Map(), scoreOf = (st) => [st.half, st.h, st.a, st.rh, st.ra].join(), open = (m) => (F.phase(m) === 'live' && !m.l.gone && m.l.ids.size ? state(m) : null);
  const sigAll = (m, st) => { const d = m.ss && F.D.get(m.ss.id); return sigOf(m, st) + '|' + (MT.priceKey || '') + '|' + (d ? d.at : 0); };
  const work = (m) => { const st = open(m); if (!st) return last.delete(m.id); const b = best(m); if (b) b.rank = b.s * lsum(m); last.set(m.id, { sig: sigAll(m, st), b, t: st.t, k: scoreOf(st) }); };
  const fresh = (m) => { const st = open(m), c = last.get(m.id); return !!st && !!c && c.sig === sigAll(m, st); };
  function list() {
    const L = []; F.M.forEach((m) => { const st = open(m); if (!st) return; const c = last.get(m.id); if (!c || c.sig !== sigAll(m, st)) U.later('l' + m.id, () => work(m)); if (c && c.b && c.k === scoreOf(st) && st.t - c.t < 5) L.push(c.b); });
    return L.sort((x, y) => y.rank - x.rank);
  }

  // ---------- bildirim kararı ----------
  // Sıklık: en az kaç dakikada bir, en az ihtimal, en az değer (ihtimal x oran)
  const FREQ = { az: { gap: 60, p: 0.64, ev: 0.79, day: 8 }, orta: { gap: 25, p: 0.58, ev: 0.77, day: 20 }, cok: { gap: 8, p: 0.52, ev: 0.75, day: 60 } };
  const calm = (m) => { const st = m.lt || (m.lt = {}), k = [m.sc.h, m.sc.a, (m.sc.rc || []).join()].join('|'); if (st.k !== k) { st.k = k; st.at = now(); st.first = st.seen ? 0 : 1; st.seen = 1; } return st.first || now() - st.at > 90000; }; // gol ya da kırmızı karttan sonra oranlar otursun
  const agree = (m) => !(m.ss && m.ss.sc && m.ss.st === 'live' && now() - (m.ss.at || 0) < 90000 && (m.ss.sc[0] !== m.sc.h || m.ss.sc[1] !== m.sc.a));
  const time = (st) => (st.half === 1 ? st.t >= 10 && st.t <= 45 : st.half === 1.5 || (st.t >= 46 && st.t <= 82));
  const both = (a, b, st) => { // iki bahis birlikte tutabilir mi (birbirine ters tavsiye verilmesin)
    if (/SIR|KAL/.test(a.key + b.key)) return a.key === b.key && a.no === b.no; for (let h = st.h; h < st.h + 5; h++) for (let y = st.a; y < st.a + 5; y++) { const one = (c) => { const S = K.score(c.key); return S && !/^IY/.test(c.key) ? S(c.no, c.line, 0, 0, h, y) : true; }; if (one(a) && one(b)) return true; } return false; };
  let hold = { k: '', at: 0 };
  // rec: verilmiş tavsiyeler (yeniden eskiye). Uygunsa yeni tavsiyeyi döndürür.
  function next(rec, freq) {
    const f = FREQ[freq] || FREQ.orta, t = now(), last = rec[0]; if (last && t - last.at < f.gap * 60000) return null; const d = U.today(); if (rec.filter((r) => U.day(r.at / 1000) === d).length >= f.day) return null;
    for (const c of list()) {
      if (c.p < f.p || c.ev < f.ev) continue; const m = c.m; if (!fresh(m) || !time(c.st) || t - m.l.at > 75000 || !agree(m) || !calm(m)) continue; const mine = rec.filter((r) => r.mid === m.id); if (mine.length >= 2 || mine.some((r) => t - r.at < 25 * 60000 || (r.key === c.key && String(r.line) === String(c.line)) || !both(r, c, c.st))) continue;
      const k = [m.id, c.key, c.no, c.line].join('|'); if (hold.k !== k) { hold = { k, at: t }; return null; } if (t - hold.at < 15000) return null; // iki bakışta da aynı kalmalı
      hold = { k: '', at: 0 }; return c;
    } return null;
  }
  const f1 = TP.f1, minTx = (st) => (st.half === 1.5 ? 'devre arası' : st.half === 1 && st.t > 45 ? '45+ dakika' : st.half === 2 && st.t > 90 ? '90+ dakika' : st.t + '. dakika');
  function why(c) { // tavsiyenin nedenleri
    const m = c.m, R = [], x = c.x || calc(m), f = facts(m); if (x) { R.push({ t: 'Kalan sürede beklenen gol: ' + f1(x.left) + (x.pr ? ' (maçtan önce toplam ' + f1(x.pr[0] + x.pr[1]) + ' bekleniyordu).' : '.'), s: 0 }); if (c.key === 'AU') { const need = Math.floor(c.line) + 1 - (c.st.h + c.st.a); R.push({ t: c.no === 2 ? (need === 1 ? 'Bir gol daha yeter.' : need + ' gol daha gerekiyor.') : need === 1 ? 'Gol olmazsa tutar.' : 'Kalan sürede en çok ' + (need - 1) + ' gol olursa tutar.', s: 0 }); } if (c.st.rh !== c.st.ra) R.push({ t: (c.st.rh > c.st.ra ? m.home : m.away) + ' ' + (11 - Math.max(c.st.rh, c.st.ra)) + ' kişi kaldı.', s: 0 }); }
    if (f) { const L = ['sh', 'on', 'dan'].filter((k) => f[k]).map((k) => NAME[k] + ' ' + f[k][0] + '-' + f[k][1]); if (L.length) { const s = L.join(', '); R.push({ t: s[0].toLocaleUpperCase('tr-TR') + s.slice(1) + '.', s: c.push == null ? 0 : c.push > 0.15 ? 1 : c.push < -0.15 ? -1 : 0 }); } } return R;
  }
  const rec = (c) => ({ id: now().toString(36), at: now(), mid: c.m.id, ev: c.m.lid || c.m.pid, home: c.m.home, away: c.m.away, ko: c.m.ko, ci: c.m.ci, key: c.key, no: c.no, line: c.line, n: c.n, odd: c.odd, p: +c.p.toFixed(3), t: c.st.t, half: c.st.half, sc: [c.st.h, c.st.a] });
  // Bildirim: başlıkta hangi maç, ilk satırda hangi bahis; açılınca bahsin düz cümlesi ve nedenleri
  const at = (r) => (r.half === 1.5 ? 'devre arasında' : minTx(r) + 'da');
  const text = (r) => ({ sub: 'Canlı tavsiye', title: r.home + ' ' + r.sc.join('-') + ' ' + r.away, body: K.pick(r.key, r.no, r.line, r.n) + ', oran ' + U.odd(r.odd) + ' · ihtimal ' + U.pct(r.p) + ' · ' + minTx(r), more: K.say(r.key, r.no, r.line, r, r.n) + '. Hesaba göre adil oran ' + U.odd(1 / r.p) + '.' });
  const done = (r) => ({ sub: 'Canlı tavsiye', title: (r.res === 'won' ? 'Tuttu: ' : 'Yattı: ') + K.pick(r.key, r.no, r.line, r.n) + ', oran ' + U.odd(r.odd), body: r.home + ' ' + r.fs + ' ' + r.away + '. ' + at(r)[0].toLocaleUpperCase('tr-TR') + at(r).slice(1) + ' ' + r.sc.join('-') + ' iken verilmişti.' });
  // Verilmiş tavsiyeleri sonuçlandır; değişenleri döndürür
  function settle(L) { const out = []; L.forEach((r) => { if (r.res) return; if (now() / 1000 - r.ko > 4 * 86400) { r.res = 'void'; return; } const m = F.get(r.mid) || (r.ev && F.byEvent(r.ev)); if (!m) return; const z = K.settle(r, F.state(m)); if (z !== 'won' && z !== 'lost') { r.zt = 0; return; } if (F.phase(m) !== 'done') { if (r.z !== z || !r.zt) { r.z = z; r.zt = now(); return; } if (now() - r.zt < 180000) return; } /* iptal edilen gole karşı 3 dakika bekle */ { const s = F.score(m); delete r.z; delete r.zt; r.res = z; r.fs = s ? s.join('-') : ''; out.push(r); } }); return out; }
  MT.livetips = { keepPrior, prior, state, calc, cands, best, list, next, why, rec, text, done, settle, facts, push, FREQ, minTx, _: { both, calm, time, agree } };
})(typeof window !== 'undefined' ? window : globalThis);
