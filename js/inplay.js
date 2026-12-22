/* Canlı maç hesabı: şu anki dakika, skor ve kırmızı karta göre kalan sürede ne olur?
   Maç öncesi gol beklentisi dakika dakika ilerletilir. Etkiler bitmiş maçların gol dakikalarından ölçüldü:
   goller dakika ilerledikçe sıklaşır, öndeki takım yavaşlar, gerideki hızlanır, eksik kalan takım az atar. */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {}), Q = MT.model, MK = MT.markets, N = 7;
  // Dakikaya göre gol yoğunluğu (maç ortalaması 1); uzatmalar devre sonuna eklenir
  const X1 = 2.2, X2 = 5.5, prof = (t) => (t <= 45 ? 0.8 + 0.2 * (t / 45) : 1.0 + 0.16 * ((t - 45) / 45));
  const TOT = (() => { let s = X1 * prof(45) + X2 * 1.12; for (let t = 1; t <= 90; t++) s += prof(t); return s; })();
  // Kalan dakikalar: [yoğunluk payı] listesi. half: 1 ilk yarı, 1.5 devre arası, 2 ikinci yarı
  const known = new Map();
  function steps(t, half, to) { const k = t + '|' + half + '|' + to; let r = known.get(k); if (!r) { if (known.size > 600) known.clear(); known.set(k, (r = steps0(t, half, to))); } return r; }
  function steps0(t, half, to) {
    const r = []; if (half === 1) { for (let k = Math.floor(t) + 1; k <= 45; k++) r.push(prof(k)); const left = t < 45 ? X1 : Math.max(0.4, X1 - (t - 45)); r.push(left * prof(45)); if (to === 1) return r.map((x) => x / TOT); }
    if (to === 1) return []; for (let k = half === 2 ? Math.min(90, Math.floor(t)) + 1 : 46; k <= 90; k++) r.push(prof(k)); const e = half === 2 && t >= 90 ? Math.max(0.6, X2 - (t - 90)) : X2; for (let k = 0; k < 3; k++) r.push((e / 3) * 1.12); return r.map((x) => x / TOT);
  }
  // Skor durumuna ve eksik oyuncuya göre gol hızı çarpanı
  const lead = (d) => (d >= 2 ? 1 : d === 1 ? 0.88 : d === 0 ? 0.98 : d === -1 ? 1.08 : 1.18);
  const men = (own, opp) => Math.pow(0.62, Math.max(0, Math.min(2, own - opp))) * Math.pow(1.42, Math.max(0, Math.min(2, opp - own)));
  // st: {t, half, h, a, rh, ra}. Dönen tablo: kalan sürede (i, j) gol olma ihtimali; ng: sıradaki golü kim atar
  function grid(lh, la, st, to) {
    let P = new Float64Array(N * N), R = new Float64Array(N * N); P[0] = 1; const A = [0, 0, 0, 0, 0], B = [0, 0, 0, 0, 0], E = [0, 0, 0, 0, 0], mh = men(st.rh || 0, st.ra || 0), ma = men(st.ra || 0, st.rh || 0), ng = [0, 0, 0], d0 = st.h - st.a; let quiet = 1;
    for (const w of steps(st.t, st.half, to)) {
      for (let c = 0; c < 5; c++) { A[c] = lh * mh * lead(c - 2) * w; B[c] = la * ma * lead(2 - c) * w; E[c] = Math.exp(-(A[c] + B[c])); } // hız yalnızca skor farkına bağlı (-2 … +2)
      R.fill(0); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const p = P[i * N + j]; if (p < 1e-9) continue; const d = d0 + i - j, c = d > 2 ? 4 : d < -2 ? 0 : d + 2, a = A[c], b = B[c], s = a + b, no = E[c], one = 1 - no;
        if (!i && !j) { ng[0] += quiet * one * (a / s); ng[2] += quiet * one * (b / s); quiet *= no; }
        R[i * N + j] += p * no; if (i + 1 < N) R[(i + 1) * N + j] += p * one * (a / s); else R[i * N + j] += p * one * (a / s); if (j + 1 < N) R[i * N + j + 1] += p * one * (b / s); else R[i * N + j] += p * one * (b / s);
      } const T = P; P = R; R = T;
    }
    ng[1] = quiet; return { P, ng };
  }
  const HALF = /^(IYS|IYC|IYAU|IYKG|EIY|DIY|KAL1)$/, FULL = /^(MS|CS|AU|KG|HND|EAU|DAU|TC|KAL)$/;
  function book(lh, la, st) {
    let f = null, h = null, c = null; const full = () => (f = f || grid(lh, la, st)), first = () => (h = h || grid(lh, la, st, 1));
    return { prob(key, no, line) {
      if (key === 'SIR') return +line === st.h + st.a + 1 ? full().ng[no - 1] : null; const hf = HALF.test(key); if (!hf && !FULL.test(key)) return null; if (hf && st.half !== 1) return null;
      const S = MK.score(key); if (!S) return null; const G = (hf ? first() : full()).P; let t = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = st.h + i, y = st.a + j; if (hf ? S(no, line, x, y, x, y) : S(no, line, 0, 0, x, y)) t += G[i * N + j]; } return t;
    }, more: () => (c = c || 1 - full().P[0]) };
  }
  /* Canlı oranlara en iyi uyan gol beklentisi (iki bilinmeyen: ev, deplasman). Bahis payı önce ayıklanır. */
  function solve(mk, val, st, x0) {
    const T = []; for (const m of mk) { if (!m.known || !m.open) continue; const o = m.outs.map(val); if (!o.every((v) => v > 1.001)) continue; if (/^(MS|KAL|SIR)$/.test(m.key) && o.length === 3) { const f = Q.fairI(o); f.forEach((p, i) => T.push([m.key, m.outs[i].no, m.line, p, m.key === 'SIR' ? 0.8 : 1])); } else if (/^(AU|KG)$/.test(m.key) && o.length === 2) { const f = Q.fairI(o); T.push([m.key, m.outs[0].no, m.line, f[0], 1]); } }
    if (T.length < 3) return null; const res = (x) => { const b = book(Math.exp(x[0]), Math.exp(x[1]), st), r = []; for (const [k, n, L, p, w] of T) { const q = b.prob(k, n, L); if (q != null) r.push(((q - p) / Math.sqrt(Math.max(0.03, p * (1 - p)))) * w); } return r; }, err = (r) => r.reduce((a, v) => a + v * v, 0);
    let x = x0 ? x0.map(Math.log) : [0.4, 0.15], r = res(x), e = err(r), mu = 0.01; if (r.length < 3) return null;
    for (let k = 0; k < 14; k++) { const J = [0, 1].map((i) => { const y = x.slice(); y[i] += 1e-3; const q = res(y); return q.map((v, n) => (v - r[n]) / 1e-3); }), dot = (a, b) => a.reduce((s, v, n) => s + v * b[n], 0), A = dot(J[0], J[0]), B = dot(J[0], J[1]), C = dot(J[1], J[1]), g0 = -dot(J[0], r), g1 = -dot(J[1], r); let ok = false; for (let t = 0; t < 6; t++) { const a = A * (1 + mu) + 1e-9, c = C * (1 + mu) + 1e-9, D = a * c - B * B, y = [x[0] + (g0 * c - g1 * B) / D, x[1] + (g1 * a - g0 * B) / D].map((v) => Math.max(-3, Math.min(2, v))), q = res(y), f = err(q); if (f < e) { ok = e - f > 1e-8; x = y; r = q; e = f; mu = Math.max(1e-5, mu / 5); break; } mu *= 8; } if (!ok) break; }
    return { lh: Math.exp(x[0]), la: Math.exp(x[1]), err: Math.sqrt(e / r.length), n: r.length };
  }
  MT.inplay = { grid, book, solve, steps, lead, men, prof, TOT, share: (t, half, to) => steps(t, half, to).reduce((a, b) => a + b, 0) };
})(typeof window !== 'undefined' ? window : globalThis);
