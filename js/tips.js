/* Tavsiyeler. Her maç için üç ayrı sepetten bahis seçer (güvenli, dengeli, sürpriz) ve nedenini yazar.
   Seçim ölçütü: ihtimal + İddaa'nın en az pay aldığı oran + iki takımın formu. */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {}), Q = MT.model, MK = MT.markets, F = MT.feed, U = MT.util;
  // Bakılan bahisler. 0.5 çizgileri bilerek yok: oranı düşük, bilgisi az.
  const WANT = { MS: [1, 3], CS: [1, 3], AU: [1, 2], KG: [1, 2], IYAU: [1, 2], EAU: [1, 2], DAU: [1, 2], HND: [1, 3], IYS: [1, 3] };
  // Sepetler: [ad, en az oran, en çok oran, en az ihtimal, ihtimalin ağırlığı]
  const KIND = { safe: ['Güvenli', 1.25, 1.62, 0.55, 1], mid: ['Dengeli', 1.62, 2.15, 0.4, 0.5], high: ['Sürpriz', 2.15, 4, 0.22, 0.3] };
  const memo = new Map(), price = (o) => (MT.price ? MT.price(o) : o.w || o.odd);
  const formOf = (m) => { const f = m.ss && m.ss.hs && F.H.get(m.ss.hs + '|' + m.ss.as); return f && f.h && f.a ? f : null; };

  // Maçın gol beklentisi: İddaa'dan bir, dünya bürolarından bir hesap
  function fit(m) {
    const b = m.p, ext = m.ss && F.D.get(m.ss.id), sig = b.v + '|' + (ext && ext.odds ? ext.at : 0), c = memo.get(m.id); if (c && c.sig === sig) return c;
    const T = Q.targets(Array.from(b.ids.values()), (o) => o.odd), r = { sig, own: null, ext: null };
    if (T.length >= 6) { const x = Q.solve(T); if (x.err < 0.13) r.own = Q.joint(x); }
    if (r.own && ext && ext.odds) { const E = Q.targetsExt(ext.odds.map((k) => (ext.swap ? flip(k) : k))); if (E) { const y = Q.solve(E), a = r.own.x; if (y.err < 0.14 && Math.abs(y.lh - a.lh) < 1 && Math.abs(y.la - a.la) < 1) { y.s = a.s; r.ext = Q.joint(y); } } }
    if (!T.length && ext && ext.odds) { const E = Q.targetsExt(ext.odds.map((k) => (ext.swap ? flip(k) : k))); if (E) { const y = Q.solve(E); if (y.err < 0.16) { r.ext = Q.joint(y); r.world = true; } } }
    memo.set(m.id, r); return r;
  }
  /* Hesap sırası: bir maçın hesabı kısa sürer ama yüzlercesi art arda yapılınca telefon ekranı donar.
     Maçlar sıraya alınır, aralarda ekrana ve dokunuşlara yer bırakılır. */
  const Qu = new Set(), ends = new Set(); let qt = 0, due = 0, hurry = false;
  const sigOf = (m) => { const ext = m.ss && F.D.get(m.ss.id); return m.p.v + '|' + (ext && ext.odds ? ext.at : 0); }, stale = (m) => { const c = memo.get(m.id); return !c || c.sig !== sigOf(m); };
  const known = (m) => memo.has(m.id);
  // Sayaç çok geç çaldıysa ekran kapalıdır (telefon sayaçları kısar): o zaman parçalar uzun olabilir. Kullanıcı sonucu bekliyorsa ara kısalır
  const plan = () => { const w = hurry ? 8 : 25; due = performance.now() + w; qt = setTimeout(slice, w); };
  function slice() {
    const t = performance.now(), lim = t - due > 400 ? 60 : hurry ? 14 : 7;
    for (const m of Qu) { Qu.delete(m); if (F.phase(m) === 'pre') { try { fit(m); cands(m); } catch (e) { memo.set(m.id, { sig: sigOf(m), own: null, ext: null }); console.error(e); } } if (performance.now() - t > lim) break; }
    if (Qu.size) plan(); else { qt = 0; hurry = false; ends.forEach((f) => f()); }
  }
  function queue(L, now) { L.forEach((m) => { if (stale(m)) Qu.add(m); }); if (now && Qu.size) hurry = true; if (Qu.size && !qt) plan(); return Qu.size; }
  const dayList = (day) => { const L = [], t = Date.now() / 1000; F.M.forEach((m) => { if (m.pid && m.ko - t >= 30 && U.day(m.ko) === day && F.phase(m) === 'pre') L.push(m); }); return L.sort((a, b) => a.ko - b.ko); };
  const prep = (day, now) => queue(dayList(day), now); // günün maçlarını sıraya al
  const ready = (day) => dayList(day).every(known);
  const flip = (k) => ({ key: k.key, rows: (k.rows || []).map((r) => (k.key === '1x2' ? { company: r.company, home: r.away, draw: r.draw, away: r.home } : r)) });
  // Bir seçeneğin ihtimali (0-1); dünya bürolarının oranı varsa ağırlık onda
  function prob(m, key, no, line, n) { const f = fit(m); if (!f.own) return f.ext ? f.ext.prob(key, no, line, n) : null; const a = f.own.prob(key, no, line, n); if (a == null || !f.ext) return a; return 0.35 * a + 0.65 * f.ext.prob(key, no, line, n); }
  function info(m) {
    const f = fit(m); if (!f.own && !f.ext) return null; if (f.info) return f.info; const x = (f.own || f.ext).x, y = f.ext ? f.ext.x : null, mix = (k) => (y ? 0.35 * x[k] + 0.65 * y[k] : x[k]), p = (k, n, l) => prob(m, k, n, l);
    const t = Q.table(mix('lh'), mix('la'), mix('rho'), 8), S = []; for (let h = 0; h < 8; h++) for (let a = 0; a < 8; a++) S.push([h, a, t[h * 8 + a]]); S.sort((u, v) => v[2] - u[2]);
    return (f.info = { lh: mix('lh'), la: mix('la'), ms: [p('MS', 1), p('MS', 2), p('MS', 3)], o15: p('AU', 2, 1.5), o25: p('AU', 2, 2.5), o35: p('AU', 2, 3.5), kg: p('KG', 1), sc: S.slice(0, 4), ext: !!y, world: !!f.world });
  }
  // İddaa'nın oran açmadığı maçta dünya bürolarının oranlarından hesaplanan adil oran (ekranda ≈ ile)
const near = (v) => (v >= 10 ? Math.round(v) : v >= 4 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
  function world(m, key, no, line) { const f = fit(m); if (!f.world) return null; const p = f.ext.prob(key, no, line); return p == null ? null : p > 0.01 ? Math.max(1.01, near(1 / p)) : 100; }

  // Form ne diyor: -1 (karşı) … +1 (destekliyor)
  function formSays(m, key, no, line) {
    const f = formOf(m); if (!f || f.h.played < 6 || f.a.played < 6) return null;
    const r = (x) => (x.w + 0.5 * x.d) / x.played, dif = r(f.h) - r(f.a), n = f.h.played, k = f.a.played, gol = (f.h.gf + f.h.ga) / n / 2 + (f.a.gf + f.a.ga) / k / 2, kg = (f.h.btts / n + f.a.btts / k) / 2;
    const c = (v) => Math.max(-1, Math.min(1, v)), eg = (f.h.gf / n + f.a.ga / k) / 2, dg = (f.a.gf / k + f.h.ga / n) / 2, up = no === 2 ? 1 : -1, ev = no === 1 ? dif : -dif;
    switch (key) {
      case 'MS': case 'IYS': case 'HND': return c(ev * 2.2 + 0.1); case 'CS': return c(ev * 1.6 + 0.35);
      case 'AU': return c(up * (gol - line - 0.1) * 0.9); case 'IYAU': return c(up * (gol * 0.45 - line + 0.1)); case 'KG': return c(-up * (kg - 0.52) * 3);
      case 'EAU': return c(up * (eg - line)); case 'DAU': return c(up * (dg - line)); default: return 0;
    }
  }

  const memoC = new Map();
  function cands(m, old) { // old: sırada bekleyen maç için son hesap yeter
    if (old) { const c = memoC.get(m.id); if (c && c.pk === (MT.priceKey || '')) return c.L; if (!known(m)) return []; }
    const f = fit(m); if (!f.own) return []; const fk = formOf(m) ? 1 : 0, sig = f.sig + '|' + fk + '|' + (MT.priceKey || ''), c = memoC.get(m.id); if (c && c.sig === sig) return c.L; const L = [];
    m.p.ids.forEach((k) => {
      const w = k.known && k.open && WANT[k.key]; if (!w || (k.line != null && Math.abs(k.line) < 1) || (k.key === 'AU' && k.line > 4.5)) return;
      k.outs.forEach((o) => { if (!w.includes(o.no)) return; const od = price(o); if (!(od >= 1.25 && od <= 4)) return; const p = prob(m, k.key, o.no, k.line, o.n); if (p == null) return; const x = { m, key: k.key, no: o.no, line: k.line, n: o.n, mid: k.id, odd: od, p, ev: p * od, mbs: k.mbs || m.mbs || 1, ext: !!f.ext }; x.form = formSays(m, k.key, o.no, k.line); L.push(x); });
    });
    memoC.set(m.id, { sig, L, pk: MT.priceKey || '' }); return L;
  }
  const kindOf = (c) => Object.keys(KIND).find((k) => c.odd >= KIND[k][1] && c.odd < KIND[k][2] && c.p >= KIND[k][3]) || null;
  // Pay ne kadar azsa (ihtimal x oran ne kadar yüksekse) puan o kadar yüksek; 1'in üstü ölçüm hatası sayılır
  function rate(c, k) { let s = Math.pow(c.p, KIND[k][4]) * Math.pow(Math.min(c.ev, 0.95), 3); if (c.form != null) s *= 1 + 0.12 * c.form; if (c.ext) s *= 1.04; if (c.key === 'HND') s *= 0.96; if (c.key === 'IYS') s *= 0.97; return s; }
  // Maçın tavsiyeleri: { safe, mid, high }
  function best(m, old) {
    if (F.phase(m) !== 'pre') return null; const r = {}, L = cands(m, old); let any = false;
    Object.keys(KIND).forEach((k) => { let b = null, bs = 0; for (const c of L) { if (kindOf(c) !== k || c.ev < 0.74 || (c.form != null && c.form < -0.35)) continue; const s = rate(c, k); if (s > bs) { bs = s; b = c; } } if (b) { r[k] = Object.assign({}, b, { kind: k, s: bs }); any = true; } });
    return any ? r : null;
  }
  const level = (p) => (p >= 0.6 ? 'yüksek' : p >= 0.45 ? 'orta' : 'düşük');

  // Sayıya gelen ekler: 7'si, 6'sı, 3'ünde
  const S1 = { 0: 'ı', 1: 'i', 2: 'si', 3: 'ü', 4: 'ü', 5: 'i', 6: 'sı', 7: 'si', 8: 'i', 9: 'u' }, S10 = { 1: 'u', 2: 'si', 3: 'u', 4: 'ı', 5: 'si', 6: 'ı', 7: 'i', 8: 'i', 9: 'ı' };
  const ek = (n) => { const s = String(n), l = s[s.length - 1]; if (n === 100) return 'ü'; return l === '0' && s.length > 1 ? S10[s[s.length - 2]] : S1[l]; };
  const nsi = (n) => n + "'" + ek(n), nde = (n) => nsi(n) + (/[ıu]$/.test(ek(n)) ? 'nda' : 'nde');
  const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace('.0', '').replace('.', ',');
  const rec = (T, x) => T + ' son ' + x.played + ' maçta ' + x.w + ' galibiyet, ' + x.d + ' beraberlik, ' + x.l + ' yenilgi aldı.';
  const gl = (T, x) => T + ' maç başına ' + f1(x.gf / x.played) + ' gol atıyor, ' + f1(x.ga / x.played) + ' gol yiyor (son ' + x.played + ' maç).';
  const mt = (T, v, n, w) => (v === n ? T + ' son ' + n + ' maçının hepsinde ' + w + '.' : v === 0 ? T + ' son ' + n + ' maçının hiçbirinde ' + w.replace(/dı$/, 'madı').replace(/tı$/, 'madı') + '.' : T + ' son ' + n + ' maçının ' + nde(v) + ' ' + w + '.');

  // Nedenler: s = 1 destekliyor, -1 karşı, 0 bilgi
  function why(c) {
    const m = c.m, R = [], f = formOf(m), H = m.home, A = m.away, put = (t, s) => R.push({ t, s: s > 0 ? 1 : s < 0 ? -1 : 0 });
    if (f) {
      const h = f.h, a = f.a, half = (v, n) => (v / n >= 0.55 ? 1 : v / n <= 0.4 ? -1 : 0);
      if (/^(MS|CS|HND|IYS)$/.test(c.key)) {
        const one = c.no === 1, x = one ? h : a, y = one ? a : h, rt = (z) => (z.w + 0.5 * z.d) / z.played; put(rec(one ? H : A, x), rt(x) >= 0.55 ? 1 : rt(x) < 0.4 ? -1 : 0); put(rec(one ? A : H, y), rt(y) <= 0.45 ? 1 : rt(y) > 0.65 ? -1 : 0);
        const s = f.sum; if (s && s.meetings >= 4) { const mine = one ? s.team1_wins : s.team2_wins, his = one ? s.team2_wins : s.team1_wins; put('Aralarındaki ' + s.meetings + ' maçta ' + H + ' ' + s.team1_wins + ', ' + A + ' ' + s.team2_wins + ' galibiyet aldı' + (s.draws ? ', ' + s.draws + ' maç berabere bitti.' : '.'), mine > his * 1.4 ? 1 : his > mine * 1.4 ? -1 : 0); }
      } else if (c.key === 'AU' && c.line === 2.5) { const o = c.no === 2, w = o ? 'en az 3 gol vardı' : 'en çok 2 gol vardı'; [[H, h], [A, a]].forEach(([T, z]) => { const v = o ? z.over25 : z.played - z.over25; put(T + ' son ' + z.played + ' maçının ' + (v === z.played ? 'hepsinde ' : v ? nde(v) + ' ' : 'hiçbirinde ') + (v ? w : w.replace('vardı', 'yoktu')) + '.', half(v, z.played)); });
      } else if (c.key === 'KG') { const o = c.no === 1; [[H, h], [A, a]].forEach(([T, z]) => { const v = o ? z.btts : z.played - z.btts; put(T + ' son ' + z.played + ' maçının ' + (v === z.played ? 'hepsinde ' : v ? nde(v) + ' ' : 'hiçbirinde ') + (o ? (v ? 'iki takım da gol attı' : 'iki takım birden gol atamadı') : v ? 'takımlardan biri gol atamadı' : 'takımlardan biri golsüz kalmadı') + '.', half(v, z.played)); });
      } else {
        const up = c.no === 2 ? 1 : -1, L = c.line, av = (z, k) => z[k] / z.played, sg = (v, x) => (v > x + 0.12 ? up : v < x - 0.12 ? -up : 0), all = (z) => (z.gf + z.ga) / z.played;
        const v = c.key === 'EAU' ? [av(h, 'gf'), av(a, 'ga')] : c.key === 'DAU' ? [av(h, 'ga'), av(a, 'gf')] : c.key === 'IYAU' ? [all(h) * 0.45, all(a) * 0.45] : [all(h), all(a)]; put(gl(H, h), sg(v[0], L)); put(gl(A, a), sg(v[1], L));
      }
      const M6 = (f.meet || []).slice(0, 6); if (M6.length >= 4 && (c.key === 'AU' || c.key === 'KG')) { const v = M6.filter((x) => MK.score(c.key)(c.no, c.line, 0, 0, x.h, x.a)).length; put('Bu bahis aralarındaki son ' + M6.length + ' maçın ' + (v === M6.length ? 'hepsinde tuttu.' : v ? nde(v) + ' tuttu.' : 'hiçbirinde tutmadı.'), half(v, M6.length)); }
    }
    const pc = m.pct && m.pct[c.mid] && Math.round(m.pct[c.mid][c.no]); if (pc >= 10) put("İddaa'da bu maça yapılan bahislerin %" + nsi(pc) + ' buna oynandı.', 0);
    return R;
  }
  // Maç yorumu: birkaç düz cümle
  function story(m) {
    const x = info(m); if (!x) return []; const [a, b, c] = x.ms, P = U.pct, R = [], H = m.home, A = m.away, t = x.lh + x.la, f = formOf(m), top = a >= c ? H : A, p = Math.max(a, c);
    R.push(p >= 0.7 ? top + ' açık favori: kazanma ihtimali ' + P(p) + '.' : p >= 0.5 ? top + ' favori: kazanma ihtimali ' + P(p) + '.' : p - Math.min(a, c) < 0.08 ? 'Başa baş bir maç: ' + H + ' ' + P(a) + ', beraberlik ' + P(b) + ', ' + A + ' ' + P(c) + '.' : top + ' bir adım önde: kazanma ihtimali ' + P(p) + ', beraberlik ' + P(b) + '.');
    R.push((t >= 3.1 ? 'Bol gollü bir maç bekleniyor' : t <= 2.2 ? 'Az gollü bir maç bekleniyor' : 'Beklenen gol sayısı ortalama') + ' (' + f1(t) + ' gol). 2.5 üst ihtimali ' + P(x.o25) + ', karşılıklı gol ihtimali ' + P(x.kg) + '.');
    if (f && f.h.played >= 6 && f.a.played >= 6) { const r = (z) => (z.w + 0.5 * z.d) / z.played, d = r(f.h) - r(f.a); R.push((Math.abs(d) < 0.12 ? 'Formlar birbirine yakın' : 'Daha formda olan ' + (d > 0 ? H : A)) + ': son 10 maçta ' + H + ' ' + f.h.w + ', ' + A + ' ' + f.a.w + ' galibiyet aldı.'); }
    return R;
  }

  /* Günün tavsiyeleri. Önce ihtimal/oran puanı, sonra maçın ne kadar takip edildiği (lig sırası, bahis çeşidi) */
  function list(day, kind) {
    const L = [], t = Date.now() / 1000; F.M.forEach((m) => { if (!m.pid || U.day(m.ko) !== day || m.ko - t < 30) return; const b = best(m, true); if (!b || !b[kind]) return; const c = F.C.get(m.ci), pr = c ? c.prio : 99999; b[kind].rank = b[kind].s * (pr < 70 ? 1.12 : pr < 130 ? 1 : 0.92) * (1 + Math.min(0.08, (m.oc || 0) / 3000)) * (m.ss ? 1 : 0.95); L.push(b[kind]); });
    return L.sort((x, y) => y.rank - x.rank);
  }
  // Hazır kuponlar: 3 ayrı maç, böylece İddaa'nın en az maç (MBS) kuralına her zaman uyar
  function coupons(day) {
    const out = [], used = new Set(); [['safe', 'İhtimali en yüksek üç bahis'], ['mid', 'Orta ihtimal, orta oran'], ['high', 'Tutması zor, getirisi yüksek']].forEach(([k, note]) => {
      const P = [], n = 3, same = {}; for (const c of list(day, k)) { if (used.has(c.m.id)) continue; const t = c.key + c.no; if ((same[t] || 0) >= 2) continue; same[t] = (same[t] || 0) + 1; P.push(c); if (P.length === n) break; }
      if (P.length < n) return; P.forEach((c) => used.add(c.m.id)); P.sort((a, b) => a.m.ko - b.m.ko); out.push({ kind: k, name: KIND[k][0], note, legs: P, odd: P.reduce((t, c) => t * c.odd, 1), p: P.reduce((t, c) => t * c.p, 1) });
    }); return out;
  }
  MT.tips = { KIND, fit, info, world, prob, cands, best, list, coupons, why, story, level, price, formOf, f1, nde, nsi, stale, queue, prep, ready, onIdle: (f) => ends.add(f), reset: () => { memoC.clear(); } };
})(typeof window !== 'undefined' ? window : globalThis);
