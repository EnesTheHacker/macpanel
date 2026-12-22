/* Olasılık hesabı.
   1) Oranlardaki bahis payı ayıklanır.  2) Kalan ihtimallere en iyi uyan gol beklentisi bulunur
   (ev, deplasman, ilk yarı payı, düşük skor düzeltmesi).  3) Her bahsin ihtimali tek skor tablosundan okunur. */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {}), M = () => MT.markets;
  const N = 11, HN = 7; // gol tabloları: maç 0-10, yarı 0-6
  const FACT = [1]; for (let i = 1; i < 20; i++) FACT[i] = FACT[i - 1] * i;
  const pois = (l, n) => { const r = new Float64Array(n), e = Math.exp(-l); let p = 1; for (let i = 0; i < n; i++) { r[i] = (e * p) / FACT[i]; p *= l; } return r; };

  // Bahis payını ayıkla: 1/oran değerlerinin k. kuvvetleri toplamı 1 olacak şekilde
  function fair(odds) {
    const q = odds.map((o) => (o > 1 ? 1 / o : 0)); if (q.some((x) => !x)) return null;
    const sum = q.reduce((a, b) => a + b, 0); if (sum < 1.0001) return q.map((x) => x / sum);
    let lo = 1, hi = 6;
    for (let i = 0; i < 40; i++) { const k = (lo + hi) / 2; let t = 0; for (const x of q) t += Math.pow(x, k); if (t > 1) lo = k; else hi = k; }
    const k = (lo + hi) / 2, r = q.map((x) => Math.pow(x, k)), t = r.reduce((a, b) => a + b, 0);
    return r.map((x) => x / t);
  }

  /* İddaa'da pay yüksek (ortalama %22). Payın tamamını kuvvetle ayıklamak favoriyi olduğundan güçlü,
     düz oranlamak zayıf gösteriyor; 60 maçta dünya bürolarına en yakın sonucu bu karışım verdi (ortalama hata 1 puan). */
  function fairI(odds) { const a = fair(odds); if (!a) return null; const s = odds.reduce((t, o) => t + 1 / o, 0); return a.map((x, i) => 0.3 * x + 0.7 * (1 / odds[i] / s)); }

  const tau = (h, a, lh, la, r) => (h === 0 && a === 0 ? 1 - lh * la * r : h === 0 && a === 1 ? 1 + lh * r : h === 1 && a === 0 ? 1 + la * r : h === 1 && a === 1 ? 1 - r : 1);
  function table(lh, la, rho, n) {
    const p = pois(lh, n), q = pois(la, n), t = new Float64Array(n * n); let s = 0;
    for (let h = 0; h < n; h++) for (let a = 0; a < n; a++) { const v = p[h] * q[a] * Math.max(0.01, tau(h, a, lh, la, rho)); t[h * n + a] = v; s += v; }
    for (let i = 0; i < t.length; i++) t[i] /= s; return t;
  }
  function sums(t, n) {
    const r = { w: [0, 0, 0], tot: new Float64Array(2 * n), h: new Float64Array(n), a: new Float64Array(n), gg: 0 };
    for (let h = 0; h < n; h++) for (let a = 0; a < n; a++) { const v = t[h * n + a]; r.w[h > a ? 0 : h === a ? 1 : 2] += v; r.tot[h + a] += v; r.h[h] += v; r.a[a] += v; if (h && a) r.gg += v; }
    return r;
  }
  const over = (d, L) => { let u = 0; for (let i = 0; i < d.length; i++) if (i > L) u += d[i]; return u; };
  // Tam ve çeyrek çizgilerde iade payı düşülmüş "üst" ihtimali (0-1)
  const overAsian = (d, L) => { const one = (x) => { let o = 0, u = 0; for (let i = 0; i < d.length; i++) { if (i > x) o += d[i]; else if (i < x) u += d[i]; } return [o, u]; }; const f = Math.abs(L * 4) % 2 === 1 ? [L - 0.25, L + 0.25] : [L]; let o = 0, u = 0; f.forEach((x) => { const r = one(x); o += r[0]; u += r[1]; }); return o / (o + u); };

  /* Hedefler: [tür, çizgi, ihtimal, ağırlık] listesine gol beklentisi oturt.
     Dört bilinmeyen: ev golü, dep golü, ilk yarı payı, düşük skor düzeltmesi */
  function residuals(x, T) {
    const lh = Math.exp(x[0]), la = Math.exp(x[1]), s = x[2], rho = x[3];
    const F = sums(table(lh, la, rho, N), N); let H = null;
    const out = [];
    for (const [k, L, p, wt] of T) {
      if (k > 9 && !H) H = sums(table(lh * s, la * s, rho * 0.8, HN), HN);
      const D = k > 9 ? H : F, kk = k % 10;
      const m = kk < 3 ? D.w[kk] : kk === 3 ? over(D.tot, L) : kk === 4 ? D.gg : kk === 5 ? over(D.h, L) : kk === 6 ? over(D.a, L) : overAsian(D.tot, L);
      out.push(((m - p) / Math.sqrt(Math.max(0.02, p * (1 - p)))) * wt);
    }
    out.push((s - 0.445) * 14, (rho + 0.05) * 3); // önsel: çoğu ligde gollerin %44-45'i ilk yarıda
    return out;
  }
  const ERR = (r) => r.reduce((a, b) => a + b * b, 0);
  function solve(T, x0) {
    let x = x0 || [Math.log(1.4), Math.log(1.15), 0.445, -0.05], r = residuals(x, T), e = ERR(r), mu = 0.01;
    for (let it = 0; it < 24; it++) {
      const J = [0, 1, 2, 3].map((k) => { const h = k < 2 ? 1e-4 : 1e-4, y = x.slice(); y[k] += h; const q = residuals(y, T); return q.map((v, i) => (v - r[i]) / h); });
      const A = [], b = [];
      for (let i = 0; i < 4; i++) { A.push([0, 1, 2, 3].map((j) => J[i].reduce((s, v, q) => s + v * J[j][q], 0))); b.push(-J[i].reduce((s, v, q) => s + v * r[q], 0)); }
      let ok = false;
      for (let t = 0; t < 6; t++) {
        const d = lin(A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + mu) + 1e-9 : v))), b.slice()), y = x.map((v, i) => v + d[i]);
        y[0] = Math.min(1.9, Math.max(-3, y[0])); y[1] = Math.min(1.9, Math.max(-3, y[1])); y[2] = Math.min(0.6, Math.max(0.3, y[2])); y[3] = Math.min(0.2, Math.max(-0.3, y[3]));
        const q = residuals(y, T), f = ERR(q);
        if (f < e) { const gain = e - f; x = y; r = q; e = f; mu = Math.max(1e-5, mu / 5); ok = gain > 1e-9; break; }
        mu *= 6;
      }
      if (!ok) break;
    }
    return { lh: Math.exp(x[0]), la: Math.exp(x[1]), s: x[2], rho: x[3], err: Math.sqrt(e / T.length) };
  }
  function lin(A, b) { // 4x4 Gauss
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
      for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; }
    }
    for (let i = n - 1; i >= 0; i--) { for (let j = i + 1; j < n; j++) b[i] -= A[i][j] * b[j]; b[i] /= A[i][i]; }
    return b;
  }

  // İddaa pazarlarından hedef listesi (mk: açık, tanınan pazarlar; val: seçenek -> oran)
  function targets(mk, val) {
    const T = [], two = { AU: 3, IYAU: 13, EAU: 5, DAU: 6 }, wt = { AU: 1, IYAU: 0.7, EAU: 0.6, DAU: 0.6 };
    for (const m of mk) {
      if (!m.known || !m.open) continue;
      const o = m.outs.map(val);
      if ((m.key === 'MS' || m.key === 'IYS') && o.length === 3) { const f = fairI(o); if (f) f.forEach((p, i) => T.push([(m.key === 'MS' ? 0 : 10) + i, null, p, m.key === 'MS' ? 1.2 : 0.5])); }
      else if (two[m.key] && o.length === 2 && (m.line * 2) % 2 === 1) { const f = fairI(o); if (f) T.push([two[m.key], m.line, f[1], wt[m.key]]); }
      else if (m.key === 'KG' && o.length === 2) { const f = fairI(o); if (f) T.push([4, null, f[0], 0.8]); }
    }
    return T;
  }

  /* Skor tablosu (ilk yarı + ikinci yarı). prob(key, no, line, n) her skor bahsinin ihtimalini verir */
  function joint(x) {
    const a = pois(x.lh * x.s, 7), b = pois(x.la * x.s, 7), c = pois(x.lh * (1 - x.s), 8), d = pois(x.la * (1 - x.s), 8);
    const P = new Float64Array(3136); let sum = 0, q = 0;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) for (let k = 0; k < 8; k++) for (let l = 0; l < 8; l++, q++) {
      const p = a[i] * b[j] * c[k] * d[l] * Math.max(0.01, tau(i + k, j + l, x.lh, x.la, x.rho)); if (p < 1e-9) continue;
      P[q] = p; sum += p;
    }
    return { x, prob(key, no, line, n) { const I = hits(key, no, line, n); if (!I) return null; let t = 0; for (let z = 0; z < I.length; z++) t += P[I[z]]; return t / sum; } };
  }
  // Bir bahsi tutturan skorların sıra numaraları. Bütün maçlarda aynıdır, bir kez bulunur
  const HIT = new Map();
  function hits(key, no, line, n) {
    const f = M().score(key); if (!f) return null; const id = key + '|' + no + '|' + line + '|' + n; let r = HIT.get(id); if (r) return r;
    const L = []; let q = 0; for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) for (let k = 0; k < 8; k++) for (let l = 0; l < 8; l++, q++) if (f(no, line, i, j, i + k, j + l, n)) L.push(q);
    if (HIT.size > 800) HIT.clear(); r = Uint16Array.from(L); HIT.set(id, r); return r;
  }

  // Dış piyasa (en çok 8 büro): iade düşülmüş ihtimaller -> hedef listesi
  function targetsExt(markets) {
    const T = [], by = {}; (markets || []).forEach((k) => { by[k.key] = k.rows || []; });
    const med = (a) => { a = a.slice().sort((x, y) => x - y); const n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
    const F = []; for (const r of by['1x2'] || []) { const o = [+r.home, +r.draw, +r.away]; if (o.every((v) => v > 1.005)) { const s = o.reduce((t, v) => t + 1 / v, 0); if (s > 1 && s < 1.2) { const f = fair(o); F.push(f); if (/pinnacle/i.test(r.company)) F.push(f, f); } } }
    if (F.length < 3) return null;
    const m = [0, 1, 2].map((i) => med(F.map((f) => f[i]))), s = m[0] + m[1] + m[2]; m.forEach((p, i) => T.push([i, null, p / s, 1.2]));
    let n = 0;
    for (const r of by.ou || []) { const L = +r.line, o = 1 + +r.over, u = 1 + +r.under; if (!(L >= 0.5 && L <= 7) || !(o > 1.05 && u > 1.05)) continue; const q = 1 / o + 1 / u; if (q < 1 || q > 1.15) continue; const f = fair([o, u]); if (f[0] < 0.2 || f[0] > 0.8) continue; const pin = /pinnacle/i.test(r.company); T.push([7, L, f[0], pin ? 0.8 : 0.4]); n++; }
    return n ? T : null;
  }

  MT.model = { fair, fairI, solve, targets, targetsExt, joint, table, sums, over };
})(typeof window !== 'undefined' ? window : globalThis);
