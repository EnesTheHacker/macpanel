/* Android uygulamasının arka plan izleyicisi. Ekranı yoktur; ayarları ve kuponları uygulamayla ortak
   depodan okur, haber çıkınca App.post ile telefona bildirim gönderir. */
(function () {
  'use strict';
  const MT = window.MT, U = MT.util, F = MT.feed, LT = MT.livetips, WT = MT.watch, CP = MT.coupon, A = window.App, get = U.store.get, put = U.store.set, now = () => Date.now(), boot = now();
  const NTF = { on: true, coupon: true, tips: true, freq: 'orta', night: false };
  const call = (f, ...x) => { try { if (A && A[f]) return A[f](...x); } catch (e) { console.error(e); } return null; };
  const emit = (ev) => call('post', JSON.stringify(ev));
  let bayi = false; MT.price = (o) => (bayi ? o.odd || o.w : o.w || o.odd);

  // Telefon izleyiciyi kapatıp açarsa kaldığı yerden devam etsin: son görülen skorlar saklanır
  const K0 = get('wst', null); if (K0 && now() - K0.t < 1200000) K0.w.forEach(([k, v]) => WT.W.set(k, v)); let ws = '', wt0 = 0;
  function keepSeen() { const s = JSON.stringify(Array.from(WT.W)); if (s === ws && now() - wt0 < 300000) return; ws = s; wt0 = now(); put('wst', { t: now(), w: Array.from(WT.W) }); }

  // Kupon sonuçları: uygulama ekranı kapalıyken de yazılır, ekran açılınca kupona işlenir
  const kres = get('kres', {});
  function coupons(e) {
    let ch = false; const ids = {}; e.saved.forEach((c) => { ids[c.id] = 1; const x = kres[c.id]; if (x) c.legs.forEach((l, i) => { if (!l.res && x[i]) { l.res = x[i][0]; l.fs = x[i][1]; } }); if (x && x.done && !c.done) c.done = x.done; });
    const sig = (c) => c.legs.map((l) => l.res || '').join() + '|' + (c.done || ''), was = e.saved.map(sig); CP.settle(e.saved, (c, st) => { const x = CP.text(c, st); emit({ ch: 'kupon', tag: 'k' + c.id + st, id: '', title: x.title, body: x.body }); });
    e.saved.forEach((c, i) => { if (sig(c) === was[i]) return; const x = (kres[c.id] = {}); c.legs.forEach((l, j) => { if (l.res) x[j] = [l.res, l.fs || '']; }); if (c.done) x.done = c.done; ch = true; });
    Object.keys(kres).forEach((k) => { if (!ids[k]) { delete kres[k]; ch = true; } }); if (ch) put('kres', kres);
    e.saved.forEach((c) => c.legs.forEach((l) => { if (!l.res && l.ko * 1000 < now()) F.want.days.add(U.day(l.ko)); }));
  }
  // Tavsiyede sahadaki istatistik de yazsın: en iyi birkaç canlı maçın ayrıntısını al
  let dt = 0; function details() { if (now() - dt < 60000) return; dt = now(); LT.list().slice(0, 4).forEach((c) => { if (c.m.ss) F.ssDetail(c.m, 60000); }); }
  // Maç öncesi beklenti dünya oranlarıyla birlikte hesaplansın: başlamasına 1 saatten az kalan maçlar
  let wt = 0; function warm() { if (now() - wt < 20000 || !F.paired()) return; wt = now(); const t = now() / 1000, L = []; F.M.forEach((m) => { if (m.ss && F.phase(m) === 'pre' && m.ko - t < 3600 && m.ko - t > -60 && !m.wm) L.push(m); }); L.sort((a, b) => a.ko - b.ko).slice(0, 3).forEach((m) => { m.wm = 1; F.ssDetail(m, 1800000); }); }

  let last = ''; const status = (s) => { if (s !== last) { last = s; call('status', s); } };
  const plan = (sec) => call('plan', Math.round(sec)); // 0: telefon uyumasın; n: n saniye sonra uyandır
  function step() {
    call('beat'); const old = now() - F.net.idd.ok; if (!F.net.idd.ok) { if (F.net.idd.fails > 1) { status('Bağlantı bekleniyor'); plan(600); } return; } if (!F.ready()) return;
    bayi = get('price', 'w') === 'odd'; const ntf = Object.assign({}, NTF, get('ntf', {})), tipsOn = ntf.tips !== false, e = { favs: get('favs', {}), saved: get('saved', []), ntf, rec: get('lrec', []), issue: tipsOn, keep: (r) => put('lrec', r) };
    F.want.days.clear(); e.rec.forEach((r) => { if (!r.res && r.ko * 1000 < now()) F.want.days.add(U.day(r.ko)); });
    try { WT.matches(e, emit); keepSeen(); } catch (x) { console.error(x); } try { coupons(e); } catch (x) { console.error(x); } try { if (tipsOn) { warm(); details(); } WT.tips(e, emit); } catch (x) { console.error(x); }
    let live = 0, mine = 0, nx = 0; const t = now() / 1000, seen = WT.watched(e); F.M.forEach((m) => { const p = F.phase(m); if (p === 'live') { live++; if (seen.has(m.id)) mine++; } else if (p === 'pre' && m.ko > t && (!nx || m.ko < nx)) nx = m.ko; });
    if (old > 120000) status('Bağlantı yok, yeniden deneniyor'); else status(live ? live + ' canlı maç izleniyor' : nx ? 'Sıradaki maç ' + (U.day(nx) === U.today() ? '' : U.dayName(U.day(nx)) + ' ') + U.hm(nx) : 'Canlı maç yok');
    if (old > 600000) return plan(600); if (tipsOn ? live : mine) return plan(0);
    if (!live && now() - boot > 12 * 3600000) { location.reload(); return; } const s = nx ? nx - t : 3600; plan(Math.max(60, Math.min(3600, s > 900 ? s - 600 : s))); // maçtan 10 dakika önce ve başlarken bak
  }
  MT.bg = { step, emit, wake: () => { F.net.ss.fails = 0; F.kick(); } };
  F.start(); U.every(step, 10000); F.on(() => { if (!step.w) step.w = setTimeout(() => { step.w = 0; step(); }, 500); }); call('beat');
})();
