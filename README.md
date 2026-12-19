# MaçPanel

Canlı maç takip paneli: aynı anda bir ila altı maçı sahada izle, istatistikleri gör, skor listesindeki oranlara dokunarak sanal kupon hazırla.

**Site:** https://enesthehacker.github.io/macpanel/

## Neler var

- **Gerçek maçlar:** Bugünün maçları 365Scores'un herkese açık servisinden gelir: skor, saniyeli maç saati, topla oynama, gol beklentisi (xG), şut, isabetli şut, korner, faul, kart, ofsayt, atak, pas, taç, kale vuruşu, goller, kartlar ve oyuncu değişiklikleri. İzlenen maçlar 12-20 saniyede bir yenilenir.
- **Saha görünümü:** Şutlar 365Scores'un şut haritasından gelir; top, şutun sahada atıldığı yerde gösterilir. Korner, faul, taç ve ofsayt istatistik değişimlerinden çıkarılır; bunların yeri yaklaşıktır.
- **Oranlar:** İşaretsiz oranlar Bet365'in 365Scores'ta yayınlanan oranlarıdır: maç sonucu, çifte şans, gol alt/üst, karşılıklı gol, ilk yarı ve bazı maçlarda korner, kart ve isabetli şut alt/üst. ≈ işaretli oranlar bu oranlara uydurulan modelden hesaplanır; bir bahis sitesinin oranı değildir.
- **Hedef takibi:** "Başakşehir isabetli şut 5.5 Üst" gibi hedefler ilerleme çubuğuyla takip edilir.
- **Favoriler ve bildirim:** Maçın yanındaki yıldızla favorilere ekle; favori maçlar listenin en üstünde durur. Gol (gerçek veride oyuncu adıyla), kırmızı kart, gol iptali, devre arası, ikinci yarı ve maç sonunda haber verir. Zil düğmesiyle sistem bildirimleri açılır: site bir sekmede açık kaldıkça arka planda da bildirim gelir; sekme kapalıyken gelmez. Telefonlarda çoğunlukla yalnızca site ekrandayken çalışır.
- **Tema:** Cihazın temasını izler; ay/güneş düğmesiyle değiştirilebilir. OBS için adresin sonuna `?tema=koyu` ekle.
- **Sanal kupon:** Seçimleri topla, istersen kendi bahis sitendeki oranı yaz, kaydet. Kuponlar sanaldır: para yatırılmaz, yalnızca tarayıcında saklanır.

## Ligler

Süper Lig, 1. Lig, Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Şampiyonlar Ligi, Avrupa Ligi, Konferans Ligi, Eredivisie, Liga Portugal, Championship, 2. Bundesliga, Belçika Pro Lig, İskoçya Premiership.

## Kullanım

- **Tarayıcıda:** Yukarıdaki site bağlantısını aç.
- **Yayında (OBS):** Kaynak ekle > Tarayıcı > URL olarak site bağlantısını yaz (koyu tema için `https://enesthehacker.github.io/macpanel/?tema=koyu`). Genişlik 1920, yükseklik 1080 iyi sonuç verir.
- **Kendi bilgisayarında:** Depoyu indir (Code > Download ZIP), çıkar ve `index.html` dosyasına çift tıkla. Kurulum gerekmez.
- **Simülasyon:** Adresin sonuna `#sim` eklersen gerçek veri yerine simülasyon açılır.

## Notlar

- Veri TV yayınından 15-60 saniye geride olabilir.
- 365Scores'a ulaşılamazsa site simülasyona geçer; üstteki uyarı nedenini de yazar (ör. HTTP 403). "Yeniden dene" tekrar bağlanır.
- 365Scores ve Bet365 ile bir bağlantısı yoktur. 365Scores'un bu servisi resmî olarak belgelenmemiştir; ileride değişirse veri gelmeyebilir.
