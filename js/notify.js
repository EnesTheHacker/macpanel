/* Haberlerin gösterilmesi: sayfadaki kutu, tarayıcı bildirimi, gol sesi. Android uygulamasında bildirimleri
   arka plandaki izleyici gönderir; sayfa yalnızca ekrandaki kutuyu gösterir. */
(function (g) {
  'use strict';
  const MT = g.MT, U = MT.util, F = MT.feed, V = MT.view, WT = MT.watch, S = V.S, doc = document;
  const NT = { has: typeof g.Notification === 'function', sw: null, unseen: 0, base: doc.title, lock: null };
  const SW = (() => { try { return navigator.serviceWorker || null; } catch (e) { return null; } })(); // bazı ortamlarda yok ya da erişim hatası verir
  const secure = /^https?:$/.test(location.protocol) && g.isSecureContext !== false;
  const APP = MT.APP = { port: null, st: null }; // Android uygulamasıyla bağlantı
  const app = () => MT.INAPP || !!APP.port, box = []; const tell = (o) => { if (APP.port) APP.port.postMessage(JSON.stringify(o)); else if (box.length < 20) box.push(o); };
  // Durum çubuğu ve alt çubuk, sayfanın o anki renkleriyle aynı olsun
  const colors = () => { if (!app()) return; const c = getComputedStyle(doc.documentElement), v = (k) => c.getPropertyValue(k).trim(); tell({ c: 'col', top: v('--gr'), bot: v('--pa'), dark: c.colorScheme === 'dark' ? 1 : 0 }); };
  const perm = () => (app() ? (APP.st && APP.st.perm ? 'granted' : 'default') : NT.has ? Notification.permission : 'denied');
  const on = () => !!S.ntf.on && perm() === 'granted' && !MT.DEMO;
  function sw() { if (NT.swp) return NT.swp; if (!secure || !SW || MT.DEMO || app()) return Promise.resolve(null); NT.swp = SW.register('sw.js').then(() => SW.ready).then((r) => (NT.sw = r)).catch(() => null); return NT.swp; }

  function system(ev) {
    if (app()) return; if (doc.hidden) { NT.unseen++; doc.title = '(' + NT.unseen + ') ' + NT.base; }
    if (!on() || (!doc.hidden && doc.hasFocus())) return; const tt = (ev.sub ? ev.sub + ': ' : '') + ev.title, o = { body: ev.body + (ev.more ? '\n' + ev.more : ''), tag: 'mp:' + ev.tag, data: { id: ev.id }, lang: 'tr', silent: !!ev.quiet, icon: ev.icon || 'img/icon-192.png', badge: 'img/icon-192.png' };
    const plain = () => { try { const n = new Notification(tt, o); n.onclick = () => { n.close(); g.focus(); if (ev.id) location.hash = 'm=' + ev.id; }; } catch (e) {} };
    if (NT.sw && NT.sw.showNotification) NT.sw.showNotification(tt, o).catch(plain); else plain();
  }
  let ac = null; // gol sesi: iki kısa nota
  function beep() { if (!S.ntf.sound) return; try { ac = ac || new (g.AudioContext || g.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); [[660, 0], [990, 0.13]].forEach(([f, t]) => { const o = ac.createOscillator(), v = ac.createGain(), s = ac.currentTime + t; o.frequency.value = f; o.type = 'triangle'; v.gain.setValueAtTime(0.0001, s); v.gain.exponentialRampToValueAtTime(0.18, s + 0.02); v.gain.exponentialRampToValueAtTime(0.0001, s + 0.28); o.connect(v).connect(ac.destination); o.start(s); o.stop(s + 0.3); }); } catch (e) {} }

  function emit(ev) {
    if (ev.goal && ev.id) S.flash.set(ev.id, Date.now() + 6000); const m = ev.id && F.get(ev.id);
    if (!ev.quiet || ev.ch === 'tip') MT.app.toast((ev.sub && !ev.quiet ? ev.sub + ': ' : '') + ev.title + ' · ' + ev.body, { act: ev.ch === 'kupon' ? 'Kuponu gör' : m ? 'Maça git' : '', fn: () => { location.hash = ev.ch === 'kupon' ? 'kupon' : 'm=' + ev.id; }, ms: ev.ch === 'tip' ? 14000 : 9000, cls: ev.goal ? 'goal' : ev.ch === 'tip' ? 'tipt' : '' });
    if (ev.goal) beep(); system(ev);
  }
  function check() {
    WT.matches(S, emit); // tavsiye: sitede bu sayfa, uygulamada arka plan üretir
    WT.tips({ ntf: S.ntf, rec: S.lrec, issue: !app() && on() && S.ntf.tips !== false, keep: (r) => { if (!app()) U.store.set('lrec', r); } }, app() ? () => {} : emit);
  }

  function enable(cb) {
    const t = MT.app.toast; if (MT.DEMO) return t('Bildirimler yalnızca sitenin kendi adresinde çalışır.', { ms: 8000 });
    if (app()) { S.ntf.on = true; U.store.set('ntf', S.ntf); tell({ c: 'on' }); if (cb) cb(); return; }
    if (!NT.has) return t(/iP(hone|ad|od)/.test(navigator.userAgent) ? "iPhone'da bildirim için siteyi Ana Ekrana Ekle ile kurman gerekir. Kurmadan da haberler site açıkken ekranda görünür." : 'Bu tarayıcı bildirim gösteremiyor; haberler site açıkken ekranda görünür.', { ms: 9000 });
    const fin = (p) => { S.ntf.on = p === 'granted'; U.store.set('ntf', S.ntf); if (S.ntf.on) { sw(); lock(); t('Bildirimler açık. Canlı tavsiyeler, favori ve kupon maçların için haber gelir; site bir sekmede açık kalmalı.', { ms: 9000 }); } else t(p === 'denied' ? 'Bildirim izni kapalı. Adres çubuğundaki site ayarlarından izin verip tekrar dene.' : 'Bildirim izni verilmedi.', { ms: 8000 }); if (cb) cb(); };
    if (perm() !== 'default') return fin(perm()); let d = false; const one = (p) => { if (!d) { d = true; fin(p); } }; try { const r = Notification.requestPermission(one); if (r && r.then) r.then(one, () => one(perm())); } catch (e) { one(perm()); }
  }
  function disable() { S.ntf.on = false; U.store.set('ntf', S.ntf); tell({ c: 'off' }); lock(); }
  // Bildirim açıkken tarayıcının arka plandaki sekmeyi dondurmasını zorlaştırır
  function lock() { if (app()) return; const want = on(); if (want && !NT.lock && navigator.locks) { NT.lock = 1; navigator.locks.request('mt3-' + Math.random().toString(36).slice(2), () => new Promise((r) => { NT.lock = r; })).catch(() => { NT.lock = null; }); } else if (!want && typeof NT.lock === 'function') { NT.lock(); NT.lock = null; } }
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) { NT.unseen = 0; doc.title = NT.base; } });
  if (SW) SW.addEventListener('message', (e) => { if (e.data && e.data.mp === 'open' && e.data.id) location.hash = 'm=' + e.data.id; });
  // Uygulama, sayfa açılınca bir kanal gönderir. Kaynağı olmayan mesajı yalnızca uygulamanın kendisi atabilir.
  g.addEventListener('message', (e) => {
    if (e.data !== 'macpanel' || e.source || !e.ports || !e.ports[0]) return; APP.port = e.ports[0]; doc.documentElement.classList.add('app');
    APP.port.onmessage = (x) => { let d; try { d = JSON.parse(x.data); } catch (y) { return; } if (d.st) { APP.st = d.st; if (S.ntf.on !== !!d.st.on) { S.ntf.on = !!d.st.on; U.store.set('ntf', S.ntf); } if (MT.app) { MT.app.appState(); MT.app.render(); } } if (d.go) location.hash = d.go; if (d.say && MT.app) MT.app.toast(d.say, { ms: 8000 }); }; tell({ c: 'hi' }); colors(); box.splice(0).forEach(tell);
  });
  MT.notify = { colors, check, enable, disable, on, perm, emit, beep, lock, app, tell, init: () => { if (on()) { sw(); lock(); } } };
})(window);
