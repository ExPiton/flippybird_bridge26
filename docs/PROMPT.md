# Uçan Blok — Bridge'26 stant oyunu (Claude Code promptu)

Sen deneyimli bir oyun ve web geliştiricisisin. Anadolu Blockchain topluluğu için, Bridge'26 etkinliğindeki standımızda ziyaretçilerin oynayacağı, Flappy Bird tarzı (tek tuşla zıplayıp engellerin arasından geçme) bir tarayıcı oyunu yapmanı istiyorum. Oyunun adı **Uçan Blok**. Bu klasörde hazır görseller (`assets/`) ve bir önizleme (`onizleme.png`) var. Önce bu dosyayı sonuna kadar oku, sonra `assets/` klasörüne ve `onizleme.png`'ye bak, ardından aşağıdaki "Çalışma sırası" bölümüne göre ilerle.

Önemli: Orijinal Flappy Bird'ün adını, karakterini, borularını, seslerini veya başka hiçbir varlığını kullanma. Sadece "tek tuşla zıpla, aralıktan geç" mekaniğini kullanıyoruz; bütün görsel kimlik bize ait.

---

## 1. Amaç ve ortam

- Oyun, stanttaki bir dizüstü bilgisayarda (yatay ekran, genelde 1920×1080) tam ekran çalışacak. Ziyaretçiler sırayla oynayacak, yanlarında ekipten biri olacak.
- Etkinlik alanında internet olmayabilir. **Oyun tamamen çevrimdışı çalışmalı.** Hiçbir CDN, harici font, analytics veya ağ isteği olmayacak.
- Ödül dağıtımı oyunun içinden yönetilecek (bkz. Bölüm 6). Elimizdeki ödüller: **3 termos, 5 mouse, 50 mousepad.**
- Oyunun dili Türkçe. Kod, değişken ve dosya adları İngilizce olabilir.

## 2. Teknik kurallar

- Saf HTML + CSS + JavaScript (ES modules), çizim için **Canvas 2D**. Framework, bundler veya npm bağımlılığı kullanma. Build adımı olmasın.
- Çalıştırma: klasörde `npx serve .` veya `python -m http.server` ile açılıp `http://localhost:...` adresinden oynanabilmeli. README'de ikisini de yaz.
- Dosya yapısı (gerekirse genişletebilirsin):

```
index.html
styles.css
src/config.js     // bütün ayarlanabilir sayılar ve metinler tek yerde
src/main.js       // açılış, ekran yönetimi
src/game.js       // oyun döngüsü, fizik, çarpışma (DOM'a dokunmayan saf mantık)
src/render.js     // canvas çizimi
src/input.js      // klavye, fare, dokunmatik
src/store.js      // localStorage kaydı, yedekleme, dışa/içe aktarma
src/prizes.js     // ödül kuralları (saf fonksiyonlar)
src/ui.js         // kayıt, oyun sonu, liderlik tablosu, yan paneller
src/admin.js      // yönetici paneli
src/audio.js      // WebAudio ile üretilen sesler
tests/prizes.test.js   // node --test ile çalışan testler
README.md         // Türkçe kurulum ve stant kullanım kılavuzu
assets/           // hazır görseller (değiştirme)
```

- Oyun mantığı (fizik, skor, ödül kuralları) render'dan ayrı, test edilebilir saf fonksiyonlar olsun.
- Sabit zaman adımlı fizik kullan (ör. 1/120 sn), çizimi `requestAnimationFrame` ile yap. Kare hızı düşse de oyun hızı değişmemeli.
- `devicePixelRatio`'yu hesaba kat, görüntü bulanık olmasın.

## 3. Görseller (`assets/`)

Bu görselleri olduğu gibi kullan, yeniden çizme. Yüklemede SVG'leri `Image` olarak yükleyip performans için bir kez offscreen canvas'a rasterize edebilirsin.

| Dosya | Ne | Notlar |
|---|---|---|
| `player-1.svg` | Karakter, kanat aşağıda | viewBox 162×124 |
| `player-2.svg` | Karakter, kanat ortada | aynı ölçü |
| `player-3.svg` | Karakter, kanat yukarıda | aynı ölçü |
| `player-hit.svg` | Çarpınca (gözler X, gaga açık) | aynı ölçü |
| `player-happy.svg` | Mutlu hâli (gözler kapalı gülüyor) | aynı ölçü; ödül ekranında ve bekleme ekranında kullan |
| `block-column.svg` | Engel sütununun lacivert küpü | viewBox ≈ 79.7×92, küp merkezde |
| `block-cap.svg` | Sütunun boşluğa bakan ucundaki bordo küp | aynı ölçü |
| `bg-tile.svg` | Arka plan için tekrarlanan izometrik küp deseni | yatay ve dikey tekrar ettir |
| `logo-yatay-beyaz.svg` | Yatay logo (koyu zemin için) | yan panel ve başlangıç ekranı |
| `ikon-beyaz.svg` | Sadece logo ikonu | yükleme ekranı, favicon |
| `fonts/Archivo-Variable.ttf` | Marka fontu (değişken: wdth 62–125, wght 100–900) | `@font-face` ile yerelden yükle; başlıklarda `font-stretch: 118%`, `font-weight: 800` |

**Karakter:** Logomuzdaki bordo 3D küpten yapılmış bir kuş. Kararlı kaşları, iri gözleri, sarı bir gagası, tepesinde geriye yatık tüyleri, arkada küçük bir kuyruğu ve iki kanadı var (öndeki beyaz kanat çırpar, arkadaki gri kanat derinlik verir). Küpün merkezi SVG içinde (112, 74) noktasında. Oyunda karakteri küp genişliği yaklaşık 56 mantıksal piksel olacak şekilde (yaklaşık 0.8 ölçek) çiz. Uçuş animasyonu: zıplayınca 1→2→3→2 karelerini hızlıca oynat (her kare ~60 ms), havada süzülürken 2. karede kal. Karakteri dikey hıza göre döndür: yukarı çıkarken −20°, düşerken +70°'ye kadar, yumuşak geçişle. Çarpınca `player-hit` göster. Ödül ekranında ve bekleme ekranında `player-happy` hafifçe yukarı aşağı süzülsün. Karakterin adı oyunda geçecekse "Blokkuş" de.

**Engeller (borular yerine küp sütunları):** Her engel üstten sarkan bir sütun ile yerden yükselen bir sütundan oluşur, aralarında boşluk vardır. Sütunlar `block-column.svg` küplerinin üst üste dizilmesiyle yapılır:
- Küpleri dikeyde **küp yüksekliğinin yarısı (46 px)** aralıkla diz; her küp alttakinin üstüne biner.
- Çizim sırası **her zaman aşağıdan yukarıya**; böylece üstteki küp alttakinin üst yüzünü örter.
- Sütunun boşluğa bakan ucundaki küp `block-cap.svg` (bordo) olsun: sarkan sütunda en alttaki küp, yerden yükselen sütunda en üstteki küp.
- `onizleme.png` tam olarak nasıl görünmesi gerektiğini gösteriyor.

**Zemin:** Ekranın en altında koyu lacivert (#0A1834) bir şerit, üst kenarında 4 px bordo (#9E141F) çizgi. Zemin oyun hızıyla, arka plan deseni ise 0.3 katı hızla kayarak hafif bir derinlik (parallax) etkisi versin.

## 4. Oyun mekaniği

Mantıksal oyun alanı **540×960 (dikey, 9:16)**. Ekrana sığacak şekilde ölçekle; yatay ekranda oyun alanı ortada, iki yanda paneller (Bölüm 7). Aşağıdaki bütün sayılar `config.js`'te olsun, stantta deneyerek ayarlayacağız:

| Ayar | Başlangıç değeri |
|---|---|
| Yerçekimi | 1800 px/s² |
| Zıplama hızı | −560 px/s (zıplayınca dikey hız bu değere eşitlenir) |
| En yüksek düşüş hızı | 900 px/s |
| Karakterin x konumu | 150 |
| Yatay hız | 180 px/s'den başlar, her geçilen engelde +5, en fazla 270 |
| Engeller arası yatay mesafe | 300 px |
| Boşluk yüksekliği | 260 px'ten başlar, her 5 puanda −5, en az 200 |
| Boşluk merkezinin dikey konumu | rastgele; tavandan 200, zeminden 200 px uzakta; ardışık iki boşluk arasındaki fark en fazla 220 px (adil olsun) |
| Zemin yüksekliği | 90 px |

- **Kontrol:** Boşluk tuşu, sol tık veya ekrana dokunma = zıpla. Tuşa basılı tutmak tekrar tekrar zıplatmasın.
- **Çarpışma:** Karakter için küp merkezinde yarıçapı ~22 px olan bir daire. Sütunlar için, sütun merkezinden ±35 px genişliğinde dikdörtgenler; boşluk sınırları bordo uç küplerin yan köşelerinden geçen çizgi. Biraz affedici olsun; ziyaretçi "haksızlık oldu" dememeli.
- Zemine veya sütuna çarpınca oyun biter. Tavana çarpmak öldürmez, sadece karakter tavanda durur.
- **Skor:** Karakter bir sütunun merkezini geçince +1. Skor ekranın üstünde büyük yazılır (Archivo 800), altında küçük harflerle "BLOK" yazar. Her puanda sayı kısa bir "pop" animasyonu yapar.
- **Başlangıç:** Oyun başladığında karakter yerinde hafifçe süzülür, üstte "Zıplamak için boşluk / tıkla / dokun" yazar. İlk zıplamayla engeller gelmeye başlar.
- **Çarpma anı:** Kısa ekran sarsıntısı (~150 ms), karakter `player-hit` olur ve düşer, çarpma noktasından 8–12 küçük küp parçacığı dağılır. Sonra oyun sonu ekranı açılır.

## 5. Ekranlar ve akış

1. **Bekleme (attract) ekranı:** Kimse oynamıyorken gösterilir. Logo, "UÇAN BLOK" başlığı, arka planda yapay zekâ kontrollü bir karakterin kendi kendine uçtuğu bir demo, "Oynamak için tıkla" yazısı. Yan panellerde liderlik tablosu ve ödüller görünür.
2. **Kayıt ekranı:**
   - Takma ad (zorunlu, 2–16 karakter, Türkçe harfler serbest). Basit bir küfür listesiyle filtrele; listeyi `config.js`'e koy.
   - Instagram veya X kullanıcı adı (isteğe bağlı).
   - Kısa bilgilendirme ve onay kutusu: "Takma adım ve skorum etkinlik boyunca ekranda gösterilecek. Bilgilerim sadece bu cihazda tutulur ve etkinlikten sonra silinir." Telefon, e-posta veya gerçek ad isteme.
   - Daha önce kayıt olmuş biri tekrar gelirse takma adını yazınca kayıtlı oyuncu olarak devam etsin; kalan hakkını göster.
   - Her oyuncuya 4 haneli bir **ödül kodu** üret ve oyuncuya göster ("Ödül kazanırsan bu kodu ekibe göstereceksin").
3. **Oyun ekranı:** Bölüm 4.
4. **Oyun sonu ekranı:** Bu turun skoru, oyuncunun en iyi skoru, liderlik tablosundaki sırası, kalan oynama hakkı, varsa kazandığı ödül (Bölüm 6). "Tekrar oyna" (hakkı varsa) ve "Bitir" düğmeleri. 15 saniye işlem yapılmazsa bekleme ekranına dönsün.
5. **Ödül ekranı:** Ödül kazanılınca tam ekran, büyük kutlama ekranı: ödülün adı, oyuncunun takma adı ve 4 haneli kodu, "Ödülünü almak için bu ekranı standdaki ekibe göster". Kısa bir fanfar sesi ve konfeti yerine küçük küplerden oluşan bir yağmur animasyonu.
6. **Final ekranı:** Yönetici yarışmayı bitirince (Bölüm 8) ilk 8'i gösteren kürsü ekranı: 1–3 termos, 4–8 mouse.

## 6. Ödül sistemi

Bütün kurallar `prizes.js`'te saf fonksiyonlar olarak yazılsın ve testleri olsun. Bütün sayılar `config.js`'te ve yönetici panelinden değiştirilebilir olsun.

- **Mousepad (anında kazanılan ödül):** Bir oyuncu bir turda **15 blok** (eşik değeri) veya fazlasını yaptığında, stokta mousepad varsa ve bu oyuncu daha önce mousepad kazanmadıysa, mousepad kazanır. Ödül ekranı hemen açılır, stok 1 azalır, kayıt "teslim bekliyor" olarak tutulur. Stok 50 ile başlar.
- **Termos ve mouse (sıralama ödülleri):** Liderlik tablosu her oyuncunun **en iyi** skoruna göre sıralanır; bir oyuncu tabloda tek satırdır. Yönetici "Yarışmayı bitir" dediğinde tablo dondurulur. 1., 2. ve 3. sıra **termos** (3 adet), 4.–8. sıra **mouse** (5 adet) kazanır.
- **Eşitlik:** Aynı skorda, o skora daha önce ulaşan üstte olur.
- **Birden fazla ödül:** Varsayılan olarak, mousepad kazanmış biri ilk 8'e girerse termos veya mouse da alabilir (`allowStacking: true`). `false` yapılırsa ilk 8'e girenin mousepad'i iade edilmiş sayılır ve stoğa geri döner.
- **Oynama hakkı:** Her oyuncunun 3 hakkı var (ayarlanabilir). Yönetici tek tek oyunculara ek hak verebilir.
- **Yan panel:** Ödüller ve kalan stok her zaman görünür: "Termos: ilk 3 · Mouse: 4–8. sıra · Mousepad: 15 blok yapan kazanır (kalan 37/50)".
- **Stok biterse:** Mousepad stoku 0 olunca yan panelde "Mousepadler bitti" yazsın ve yeni mousepad verilmesin.

## 7. Yerleşim ve görsel tasarım

- **Renkler:** Lacivert zemin #0E2244, koyu lacivert #0A1834, bordo #9E141F, açık kırmızı vurgu #EC5F68, açık mavi metin #AFC0DD, beyaz #FFFFFF.
- **Font:** Her yerde yerel Archivo. Başlıklar ve skor `font-stretch: 118%`, `font-weight: 800`; normal metin 400–500.
- **Yatay ekranda:** Ortada 9:16 oyun alanı. Sol panelde "LİDERLİK TABLOSU" (ilk 10; 1–3 bordo "TERMOS", 4–8 lacivert "MOUSE" etiketiyle). Sağ panelde üstte logo, altında "ÖDÜLLER" kartları ve stok, en altta "Nasıl oynanır: Boşluk / tıkla / dokun". Yazılar 2 metreden okunacak büyüklükte olsun.
- **Dikey ekranda veya telefonda:** Paneller gizlenir, oyun alanı tam ekran olur; liderlik tablosuna bekleme ekranındaki bir düğmeyle ulaşılır.
- **Animasyonlar:** Kısa ve canlı olsun ama gözü yormasın. Ekran sarsıntısı ve parçacıklar abartılı olmasın.
- **Sesler:** Hepsi WebAudio ile kodla üretilsin, ses dosyası kullanılmasın: zıplama (kısa yükselen "blip"), puan (iki notalı tatlı bir zil), çarpma (kısa boğuk vuruş), ödül (3–4 notalı kısa fanfar). `M` tuşu ve ekrandaki küçük bir düğme sesi açıp kapatır; tercih kaydedilsin.
- `F` tuşu tam ekranı açıp kapatsın.

## 8. Yönetici paneli

- **Açılış:** `Ctrl+Shift+Y` ile ya da dokunmatik ekranda sağ paneldeki logoya 3 saniye basılı tutarak. PIN ister; varsayılan `2626`, `config.js`'te değiştirilebilir.
- **Ayarlar:** Ödül stokları, mousepad eşiği, oynama hakkı, fizik ve zorluk ayarları, ses açık/kapalı.
- **Oyuncu listesi:** Arama; her oyuncunun takma adı, sosyal hesabı, kodu, en iyi skoru, kalan hakkı, kazandığı ödüller ve teslim durumu.
- **Oyuncu işlemleri:** "Ek hak ver", "Ödülü teslim edildi olarak işaretle", "Diskalifiye et / sil" (onay iste).
- **Yarışma:** "Yarışmayı bitir" (tabloyu dondurur ve final ekranını açar; geri alınabilir olsun) ve "Test modu" (açıkken oynanan turlar kaydedilmez ve ödül verilmez; ekranda "TEST MODU" yazar).
- **Veri:** "CSV dışa aktar" (oyuncular ve ödüller), "JSON yedek indir", "JSON yedekten geri yükle", "Her şeyi sıfırla" (iki kez onay ve PIN iste).

## 9. Kayıt ve güvenilirlik

- Bütün veriler `localStorage`'da `ucanblok:v1` anahtarıyla, şema sürümüyle birlikte tutulsun. Her değişiklikte hemen kaydet.
- Her 5 dakikada bir `ucanblok:v1:backup` anahtarına yedek al.
- Sayfa yenilenirse veya tarayıcı kapanıp açılırsa hiçbir oyuncu, skor veya ödül kaybolmasın.
- Yarıda kalan tur (oyun sırasında sayfa yenilendiyse) hak düşürmesin.
- Konsolda hata olmasın. Bir görsel yüklenemezse oyun çökmesin; yerine düz renkli bir kutu çizip devam etsin.

## 10. Çalışma sırası

1. Bu dosyayı ve `assets/` klasörünü incele. Bana kısa bir uygulama planı yaz. Belirsiz bir şey varsa makul bir varsayım yap ve plana yaz; benden onay beklemeden devam et.
2. Önce oyun hissini yap: döngü, fizik, karakter, sütunlar, çarpışma, skor. Oyunun akıcı ve adil hissettirdiğinden emin ol.
3. Ekran akışını ekle: bekleme, kayıt, oyun sonu, ödül, final.
4. Ödül sistemini ve testlerini yaz (`node --test` ile çalışsın).
5. Yönetici panelini ve kayıt/yedekleme sistemini ekle.
6. Görsel cila: yan paneller, animasyonlar, sesler.
7. Aşağıdaki kabul listesini tek tek kontrol et, testleri çalıştır, bulduğun hataları düzelt.
8. Türkçe `README.md` yaz: nasıl çalıştırılır, stantta Chrome'da kiosk modunda nasıl açılır (`chrome --kiosk http://localhost:3000`), bilgisayarın uyku modunun nasıl kapatılır, yönetici paneli nasıl kullanılır, etkinlik sonunda verilerin nasıl dışa aktarılıp silineceği.

## 11. Kabul listesi

- [ ] İnternet bağlantısı kapalıyken oyun açılıyor ve oynanıyor; ağ sekmesinde dış istek yok.
- [ ] 60 FPS'de akıcı; kare hızı düşse de oyun hızı aynı kalıyor.
- [ ] Boşluk, tık ve dokunma ile zıplanıyor; basılı tutmak tekrar zıplatmıyor.
- [ ] Sütunlar `onizleme.png`'deki gibi görünüyor: küpler doğru sırayla üst üste, uçlarda bordo küp.
- [ ] Çarpışma adil; karakter sütuna gerçekten değmeden ölmüyor.
- [ ] 15 blok yapan yeni bir oyuncu mousepad kazanıyor, stok azalıyor; aynı oyuncu ikinci mousepad'i alamıyor; stok 0 iken kimse kazanamıyor.
- [ ] Liderlik tablosunda her oyuncu tek satır ve en iyi skoruyla; eşitlikte önce ulaşan üstte.
- [ ] "Yarışmayı bitir" sonrası ilk 3 termos, 4–8 mouse olarak doğru gösteriliyor; geri alınabiliyor.
- [ ] Oynama hakkı doğru düşüyor; yönetici ek hak verebiliyor.
- [ ] Sayfa yenilenince bütün veriler yerinde; JSON yedekten geri yükleme çalışıyor; CSV Excel'de Türkçe karakterleri düzgün gösteriyor (UTF-8 BOM ekle).
- [ ] Test modunda oynanan turlar kaydedilmiyor.
- [ ] 1920×1080 yatay ekranda ve telefonda dikey ekranda düzgün görünüyor.
- [ ] Bütün metinler Türkçe ve yazım hatası yok.
- [ ] `node --test` ile bütün testler geçiyor.
