# Uçan Blok — uygulama planı

## Mimari

- **Saf mantık (DOM yok, test edilebilir):**
  - `src/config.js` — bütün sayılar, metinler, küfür listesi; yönetici ayarlarını varsayılanların üstüne bindiren `buildSettings()`.
  - `src/game.js` — sabit adımlı (1/120 sn) fizik, sütun üretimi, çarpışma, skor, bekleme ekranı için otomatik pilot.
  - `src/prizes.js` — takma ad doğrulama, küfür filtresi, ödül kodu, oynama hakkı, sıralama, mousepad, yarışmayı bitirme / geri alma.
  - `src/effects.js` — parçacıklar, ekran sarsıntısı, küp yağmuru (saf veri).
- **Tarayıcı katmanı:** `render.js` (Canvas 2D, SVG'ler bir kez offscreen canvas'a rasterize edilir), `input.js`, `audio.js` (WebAudio sentez), `store.js` (localStorage, yedek, CSV/JSON), `ui.js` (ekranlar ve paneller), `admin.js`, `main.js` (ekran akışı ve döngü).
- Bütün yazılar DOM'da (skor dahil), çünkü canvas `font-stretch: 118%` çizemiyor. Canvas'ta yalnızca grafik var.

## Varsayımlar

1. Kit içindeki `PROMPT.md` Downloads'takinden yeni ve görsellerle uyumlu (viewBox 162×124, küp merkezi (112, 74), `player-happy`, "Blokkuş"). Onu esas aldım.
2. **Boşluk sınırı** = bordo uç küpün yan köşelerinden geçen çizgi. Uç küpün sivri ucu boşluğa 23 px taşar ama çarpışmaya katılmaz (affedici).
3. **Hak, tur bitince düşer.** Oyun sırasında sayfa yenilenirse hiçbir şey kaydedilmez, hak gitmez.
4. **Kayıtlı oyuncu** takma adıyla büyük/küçük harf farkı gözetmeden bulunur ("Ayşe" = "AYŞE"). Yanlışlıkla aynı adı seçen yeni biri için "Bu sen misin?" sorusu çıkar.
5. Liderlik tablosuna en az bir tur oynamış ve diskalifiye edilmemiş oyuncular girer. Eşitlikte en iyi skora önce ulaşan üstte (sonradan aynı skoru tekrar yapmak sırayı değiştirmez).
6. ~~Sıralama ödülleri (1–3 termos, 4–8 mouse).~~ Kaldırıldı: bütün ödüller artık puan eşiğiyle verilir (aşağıya bakın).
7. ~~`allowStacking: false` iken yarışma sonunda mousepad iadesi.~~ Kaldırıldı: `allowStacking: false` artık "kişi başı tek ödül" demek.
8. Bir oyuncu silinirse teslim edilmiş ödülleri stoğa dönmez, teslim bekleyenler döner.
9. Yarışma bitince yeni tur oynanmaz, final ekranı açık kalır ("Geri al" ile yarışma yeniden açılır).
10. Test modunda kayıt atlanır, doğrudan oyun açılır, hiçbir şey kaydedilmez. Test modu yenilemede korunur, ekranda "TEST MODU" yazar.
11. Ödül ekranı ekip "Tamam"a basana kadar (en fazla 90 sn) açık kalır, sonra oyun sonu ekranına geçer.
12. Kayıt ekranında 60 sn, başlamadan bekleyen oyunda 45 sn işlem olmazsa bekleme ekranına dönülür (hak düşmez).
13. Yönetici panelinden değiştirilen ayarlar `config.js` değerlerinin üstüne "fark" olarak kaydedilir; "Varsayılanlara dön" farkları siler.
14. CSV ayırıcısı noktalı virgül (Türkçe Excel varsayılanı) + UTF-8 BOM. Formül enjeksiyonuna karşı `= + - @` ile başlayan hücreler kaçışlanır.
15. Ses tercihi de verinin içinde saklanır, yönetici panelindeki "ses" ayarıyla aynı şeydir.
16. Zemine, kaydığı görülsün diye çok soluk bir desen ekledim (önizlemede düz).

## Değişiklik: eşik ödülleri ve katılım şartları

İstek: katılım şartı X'te @anaublockchain'i takip etmek ve WhatsApp grubuna katılmak; belli bir puanı geçenlere ödül doğrudan verilsin, eşikler oyunun zorluğuna göre ayarlansın.

### Ödüller

17. **Üç ödül de eşikle, anında verilir.** Stok bitene kadar eşiği ilk geçen alır. Liderlik tablosu ve final ekranı gösteri için kalır; sıralamaya göre ödül yok.
18. **Bir turda tek ödül:** ulaşılan, stokta olan, oyuncunun henüz almadığı en değerli ödül. Değerli olanın stoğu bitmişse bir alttaki verilir.
19. `allowStacking: true` (varsayılan): farklı ödüller ayrı turlarda toplanabilir, aynı ödül iki kez alınamaz. `false`: kişi başı tek ödül.
20. Diskalifiye edilen oyuncunun teslim edilmemiş ödülü stoğa döner; diskalifiye kaldırılınca geri gelir.
21. "Sonraki hedef", oyuncunun en iyi skorunun üstündeki ilk açık eşiktir.
22. **Eşikler simülasyonla seçildi** (`tools/esik-simulasyonu.mjs`):
    - Oyuncu modeli: kusursuz pilotun "zıpla" kararını insan gecikmeli uygular. Gecikme N(0,6σ, σ), her zıplamada hedefe N(0, 220σ px) algı hatası.
    - Kitle: σ log-normal dağılır. Dört varyant denendi (medyan σ 0,075–0,09; yayılım 0,35–0,45; ilk tur medyan skoru 2–4). Her ziyaretçi 3 tur oynar, sonraki turlarda %8 öğrenir.
    - Hedef: ~300 oyuncuda stok yetsin. Mousepad oyuncuların ≈%16,7'sine (50/300), mouse ≈%1,7'sine (5/300), termos ≈%1'ine (3/300).
    - Sonuçlar (dört varyantın aralığı): Normal 22–34 / 62–88 / 73–108, Kolay 28–44 / 63–100 / 75–157, Zor 15–22 / 34–44 / 38–47.
    - Yuvarlanmış eşikler: **Kolay 40/90/120, Normal 30/80/100, Zor 20/40/50** (mousepad/mouse/termos). Termos, mouse'tan belirgin şekilde zor olsun diye üst uca yakın seçildi.
    - Model gerçek ziyaretçilerin yerini tutmaz. Yönetici panelindeki "Eşikler ve stok" tablosu gerçek dağılımı gösterir; eşikler gün içinde değiştirilebilir.
    - **Sonradan değişti:** etkinlik ekibi Normal eşiklerini **20 / 70 / 90** yaptı; Normal seviyesi de buna göre güncellendi. Bu eşiklerde simülasyona göre stoklar ~150–250. oyuncuda biter (`node tools/esik-simulasyonu.mjs normal stok`). Kolay ve Zor seviyeleri simülasyon değerlerinde kaldı.
23. Zorluk seviyesi seçilince hız/boşluk ayarları ve bütün ödül eşikleri birlikte değişir. Elle değiştirilince seviye "Özel" görünür.

### Katılım şartları

24. Şartlar doğrulanamaz (internet yok, X/WhatsApp'a bağlanmıyoruz). Ziyaretçi QR'ları okutup "İKİSİNİ DE YAPTIM"a basar; **ekip ödül teslim ederken** telefonundan kontrol eder.
25. X kullanıcı adı **isteğe bağlı** (önce zorunluydu, ekip isteğiyle değişti). Takip, ödül tesliminde oyuncunun telefonundan kontrol edilir.
26. X hesabı `anaublockchain` (kullanıcının yazdığı gibi; aramada doğrulanamadı). WhatsApp grup bağlantısı `config.js` içinde varsayılan olarak tanımlı; yönetici panelinden değiştirilebilir, boşken QR yerine "bağlantıyı ekipten iste" yazar.
27. QR kodları internetsiz, `src/qr.js` ile üretilir (bayt modu, hata düzeltme M, sürüm 1–10 → 213 karaktere kadar bağlantı).
28. Şartlar ayarlardan kapatılabilir; kapalıyken QR ekranı atlanır.
29. Kayıt şeması 2'ye çıktı. Şema 1 kayıtları açılışta taşınır: `mousepad` → `prizes.mousepad`, sıralama ödülü alanları atılır, mousepad iade sayacı korunur.
30. **Şapka (9 adet) eklendi.** Değer sırası stok sayısına göre varsayıldı: mousepad < şapka < mouse < termos. Eşikler simülasyonla: Normal **55** (diğer ödüllerle aynı hızda, ~135–375. oyuncuda biter), Kolay **75**, Zor **35** (~300 oyuncuda %3). Şapkadan önce kaydedilmiş veriler açılınca şapka stoğu tam (9) başlar; şema sürümü değişmedi.
31. **Herkesin tek hakkı var** (ekip isteği; önce 3'tü). Oyun sonunda "Tekrar oyna" çıkmaz. Yönetici "+1 hak" verebilir. Eşikler değişmedi; tek hakla eşiği geçen oyuncu oranı düşer (Normal'de mousepad ≈%7–14, şapka ≈%0,6–3, mouse ≈%0,1–1,7, termos ≈%0–0,8), stoklar daha geç biter. `tools/esik-simulasyonu.mjs` artık ayardaki hak sayısını kullanır.
