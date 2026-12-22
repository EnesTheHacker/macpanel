/* Android uygulamasındaki saha penceresi (SahaActivity): adresteki maçın canlı saha görüntüsünü açar.
   Görüntü dışarıdan gelen ağır bir sayfadır; ayrı pencere kendi sürecinde çalıştığı için uygulamanın ekranını yavaşlatmaz. */
(function () {
  'use strict';
  const id = new URLSearchParams(location.search).get('m') || '', box = document.getElementById('s'), tx = document.getElementById('t');
  if (!/^[\w.-]{1,80}$/.test(id)) { tx.textContent = 'Saha görüntüsü açılamadı.'; return; }
  function open() {
    if (navigator.onLine === false) { tx.textContent = 'İnternet bağlantısı yok. Bağlanınca kendiliğinden açılır.'; return; }
    tx.textContent = 'Saha görüntüsü yükleniyor…'; const f = document.createElement('iframe'); f.title = 'Canlı saha görüntüsü'; f.setAttribute('sandbox', 'allow-scripts allow-same-origin'); f.referrerPolicy = 'origin'; f.onload = () => { tx.textContent = ''; };
    f.src = 'https://sportscore.com/api/widget/tracker/?sport=football&id=' + encodeURIComponent(id); const o = box.querySelector('iframe'); if (o) o.remove(); box.appendChild(f);
  }
  window.addEventListener('online', open); open();
})();
