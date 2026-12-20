# Uçan Blok

Anadolu Blockchain'in Bridge'26 standı için tek tuşla oynanan bir oyun. Blokkuş'u zıplatıp küp sütunlarının arasındaki boşluklardan geçir: her geçilen sütun 1 blok. Belli bir blok sayısına ulaşan, stok bitene kadar ödülünü anında kazanır. Katılım şartı: X'te @anaublockchain'i takip etmek ve WhatsApp grubuna katılmak.

- İnternet gerekmez. Dışarıya hiçbir istek atılmaz; yazı tipi ve görseller `assets/` klasöründe.
- Kurulum yok: saf HTML, CSS ve JavaScript. `npm install` gerekmez.
- Bütün veriler yalnızca bu bilgisayardaki tarayıcıda tutulur (localStorage).

---

## 1. Çalıştırma

Oyun bir web sunucusu üzerinden açılmalı. `index.html` dosyasına çift tıklayınca (`file://`) **çalışmaz**: tarayıcı, modül dosyalarını diskten doğrudan yüklemeye izin vermez.

Proje klasöründe bir terminal aç ve aşağıdakilerden **birini** çalıştır. Sonra Chrome'da <http://localhost:3000> adresini aç.

**A) Node ile (stant için önerilen, internetsiz çalışır)**

```bash
node serve.mjs
```

Node 18 veya üstü yeterli. Projeyle gelen `serve.mjs` hiçbir paket indirmez. Başka bir port istersen: `node serve.mjs 8080`.

**B) `npx serve` ile**

```bash
npx serve .
```

İlk çalıştırmada `serve` paketini indirdiği için bir kez internet ister. Varsayılan port 3000'dir.

**C) Python ile**

```bash
python3 -m http.server 3000
```

Windows'ta komut `python -m http.server 3000` olabilir.

> **Önemli: Her gün aynı adresi ve aynı Chrome profilini kullan.** Tarayıcı verileri adrese göre ayrı tutar: `http://localhost:3000`, `http://127.0.0.1:3000` ve `http://localhost:8080` üç ayrı depodur. Adres ya da profil değişirse veriler silinmez ama oyun boş açılır. Eski adrese dönünce geri gelirler.

---

## 2. Stantta kiosk modu (tam ekran, adres çubuğu yok)

Önce sunucuyu başlat (1. bölüm). Sonra Chrome'u kiosk modunda aç.

**macOS**

```bash
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --kiosk --user-data-dir="$HOME/ucanblok-chrome" http://localhost:3000
```

**Windows (PowerShell)**

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --user-data-dir="C:\ucanblok-chrome" http://localhost:3000
```

**Kısa hali** (Chrome PATH'teyse): `chrome --kiosk http://localhost:3000`

- `--user-data-dir` oyuna ayrı bir Chrome profili açar. Chrome zaten açıkken de kiosk modunun çalışmasını sağlar, kişisel sekmeler ve eklentiler karışmaz. **Oyunun verileri bu profilde durur.** Etkinlik boyunca hep aynı komutu kullan.
- Dokunmatik ekranda yakınlaştırmayı ve kaydırarak geri gitmeyi kapatmak için komuta `--disable-pinch --overscroll-history-navigation=0` ekleyebilirsin.
- Kiosk modundan çıkmak için macOS'ta **Cmd+Q**, Windows'ta **Alt+F4** kullan.
- Kiosk modu dışında tam ekrana geçmek için oyunda **F** tuşuna bas.
- Ses, tarayıcı kuralı gereği ilk dokunuştan sonra başlar.

---

## 3. Uyku modunu ve ekran koruyucuyu kapat

**macOS**

- Etkinlik boyunca bir terminal sekmesinde şunu açık bırak (durdurmak için Ctrl+C):

  ```bash
  caffeinate -dimsu
  ```

- Ayrıca şu ayarları yap:
  - **Sistem Ayarları → Kilit Ekranı**: "Etkin değilken ekran koruyucuyu başlat" ve "Etkin değilken ekranı kapat" seçeneklerini **Hiçbir zaman** yap.
  - **Sistem Ayarları → Enerji** (dizüstünde **Pil → Seçenekler**): ekran kapalıyken uykuyu engelle.

**Windows**

- **Ayarlar → Sistem → Güç ve pil → Ekran ve uyku** altında, prize takılıyken bütün süreleri **Hiçbir zaman** yap.
- Aynı ayarı yönetici olarak açılmış bir komut satırından da yapabilirsin:

  ```powershell
  powercfg /change monitor-timeout-ac 0
  powercfg /change standby-timeout-ac 0
  ```

Bilgisayarı prize takılı tut. Bildirimleri de kapat (macOS: Rahatsız Etmeyin, Windows: Odaklanma yardımı).

---

## 4. Oyun akışı ve kurallar

1. **Bekleme ekranı:** Kimse oynamıyorken Blokkuş kendi kendine uçar. Ekrana dokunan ya da Boşluk'a basan oyunu başlatır.
2. **Katılım şartları:**
   - İki QR kodu gösterilir: X'te @anaublockchain hesabını takip et, WhatsApp grubuna katıl.
   - Ziyaretçi telefonuyla ikisini de yapar ve **İKİSİNİ DE YAPTIM**'a basar.
   - Aynı iki QR, sağ panelde sürekli durur; sırada bekleyenler önceden halledebilir.
3. **Kayıt:**
   - Ziyaretçi bir takma ad yazar (2–16 karakter; uygunsuz kelimeler reddedilir).
   - İsterse X kullanıcı adını yazar (isteğe bağlı). Yazarsa ekip ödül verirken takibi bununla da kontrol edebilir.
   - Onay kutusunu işaretler.
   - Telefon, e-posta ya da gerçek ad istenmez.
4. **Ödül kodu:** Her oyuncuya 4 haneli bir kod verilir. Ödül teslim alırken bu kodu ekibe gösterir.
5. **Oyun:**
   - Boşluk, tıklama ya da dokunma Blokkuş'u zıplatır.
   - Geçilen her sütun 1 bloktur.
   - Oyun ilerledikçe hızlanır ve boşluklar daralır.
6. **Oyun sonu ekranı:**
   - Skor, en iyi skor, sıra, kalan hak, ödül kodu ve sonraki hedef ("90 blok → Termos") görünür.
   - "Tekrar oyna" ile oyuncu kalan hakkını hemen kullanabilir.
   - 15 saniye dokunulmazsa ekran bekleme ekranına döner.
7. **Geri gelen oyuncu:** Aynı takma adı yazınca (büyük/küçük harf fark etmez) "Sen misin?" diye sorulur ve kalan hakkı gösterilir.

**Kurallar:**

- Her oyuncunun **tek oynama hakkı** vardır; oyun sonunda "Tekrar oyna" düğmesi çıkmaz. Aynı takma adla geri gelen oyuncuya "hakkın bitti" denir. Gerekirse ekip yönetici panelinden ek hak verebilir (Oyuncular → +1 hak) ya da Ayarlar'dan hak sayısını artırabilir.
- Hak, tur bittiğinde düşer. Oyun sırasında sayfa yenilenirse ya da elektrik giderse **hak gitmez**.
- Sıralamada oyuncunun en iyi skoru sayılır. Eşitlikte o skora **önce ulaşan** üstte yer alır.

**Ödüller (varsayılan, yönetici panelinden değiştirilebilir)**

Ödüller puan eşiğiyle **anında** verilir. Stok bitene kadar eşiği ilk geçen alır.

| Ödül | Tek turda kaç blok | Adet |
| --- | --- | --- |
| Termos | 90 | 3 |
| Mouse | 70 | 5 |
| Şapka | 55 | 9 |
| Mousepad | 20 | 50 |

- Bir turda yalnızca ulaşılan **en değerli** ödül verilir. 85 blok yapan mouse alır, aynı turda mousepad almaz.
- Varsayılan ayarda bir oyuncu farklı ödülleri ayrı turlarda toplayabilir (önce mousepad, sonra mouse gibi). Aynı ödülü iki kez alamaz. Ayarlar'da bu seçenek kapatılırsa kişi başı tek ödül verilir.
- Değerli ödülün stoğu bitince, eşiğini geçen bir alttaki ödülü alır.
- Ödül kazanılınca tam ekran tebrik ekranı açılır. Oyuncu bu ekranı ekibe gösterir. Ekip ödülü verdikten sonra **Tamam**'a basar. Kimse basmazsa ekran 90 sn sonra kendiliğinden kapanır.
- Sağ paneldeki kartlar her ödülün eşiğini ve kalan stoğunu gösterir.

**Eşikler ve stok tahmini**

Termos, mouse ve mousepad eşikleri (90 / 70 / 20) etkinlik ekibinin kararı. Şapka eşiğini (55) simülasyonla, diğer ödüllerle aşağı yukarı aynı hızda bitecek şekilde seçtim. Stokların ne kadar dayanacağını tahmin etmek için insan gibi zamanlama hatası yapan sanal oyuncularla oyunu binlerce kez oynattım. Oyuncuların becerisi farklı olsun diye dört ayrı kitle denedim. Eşikler herkesin 3 hakkı varken seçildi. Artık herkesin **tek hakkı** var, bu yüzden eşiği geçen oyuncu daha az olur:

| Ödül (eşik) | Oyuncuların ne kadarı geçer (tek hakla) | Stok yaklaşık kaçıncı oyuncuda biter |
| --- | --- | --- |
| Mousepad (20) | %7–14 | 370–700 |
| Şapka (55) | %0,6–3 | 310–1500 |
| Mouse (70) | %0,1–1,7 | 290'dan sonra |
| Termos (90) | %0–0,8 | 400'den sonra |

Yani birkaç yüz ziyaretçide stokların çoğu etkinlik sonuna kadar dayanır. Ödüller hiç gitmiyorsa eşikleri düşür.

Yönetici panelinde hazır zorluk seviyeleri var:

| Zorluk seviyesi | Mousepad | Şapka | Mouse | Termos | Ne değişir |
| --- | --- | --- | --- | --- | --- |
| Kolay | 40 | 75 | 90 | 120 | Başlangıç yavaş, boşluklar geniş |
| **Normal (varsayılan)** | **20** | **55** | **70** | **90** | Şu anki oyun |
| Zor | 20 | 35 | 40 | 50 | Daha hızlı, boşluklar dar; turlar kısa sürer |

Kolay ve Zor eşikleri ~300 oyuncuda stok yetecek şekilde simülasyonla hesaplandı. Ödüllerin değer sırası: mousepad < şapka < mouse < termos.

Bunlar bir modelin sonuçları, gerçek ziyaretçiler daha iyi ya da daha kötü oynayabilir. Etkinlik başladıktan bir saat sonra yönetici panelindeki **Yarışma → Eşikler ve stok** tablosuna bak. Ödüller çok hızlı gidiyorsa eşikleri yükselt; hiç gitmiyorsa düşür.

**Klavye kısayolları**

| Tuş | Ne yapar |
| --- | --- |
| Boşluk / tık / dokunma | Zıpla, oyunu başlat |
| Enter | Başla, tekrar oyna |
| Esc | Katılım ya da kayıt ekranından ya da tablodan çık, yönetici panelini kapat |
| M | Sesi aç/kapat (tercih kaydedilir) |
| F | Tam ekran |
| Ctrl+Shift+Y | Yönetici paneli (Mac'te de **Ctrl**) |

---

## 5. Yönetici paneli

**Nasıl açılır**

- Klavyeden **Ctrl+Shift+Y** tuşlarına bas.
- Dokunmatik ekranda sağ paneldeki **Anadolu Blockchain logosuna 3 saniye** basılı tut.

**PIN** `2626`. Değiştirmek için `src/config.js` dosyasındaki `ADMIN_PIN` değerini düzenle. Arka arkaya 5 hatalı denemeden sonra panel 30 saniye kilitlenir. Panel açıkken oyun durur.

**Oyuncular**

- Takma ad, ödül kodu ya da X kullanıcı adıyla arama yapılır.
- **+1 hak:** oyuncuya ek oynama hakkı verir.
- **Termos / Mouse / Şapka / Mousepad teslim edildi:** kazandığı her ödül için ayrı düğme çıkar. Ödülü verince işaretle. Yanlışlıkla işaretlediysen tekrar basınca geri alınır.
- **Diskalifiye:** oyuncu tablodan çıkar, yeniden oynayamaz, teslim edilmemiş ödülleri stoğa döner. Geri alınabilir.
- **Sil:** oyuncuyu ve bütün turlarını kalıcı olarak siler. Teslim bekleyen ödülleri stoğa döner.

**Ödül teslim ederken kontrol et:**
1. Ekrandaki ödül kodu, paneldeki kodla aynı mı?
2. Oyuncu X'te @anaublockchain'i takip ediyor mu? (Telefonundan göstersin.)
3. WhatsApp grubunda mı? (Telefonundan göstersin.)

**Yarışma**

- **Yarışmayı bitir:**
  - Liderlik tablosu dondurulur ve yeni tur oynanamaz.
  - Ekranda en yüksek skorlu ilk 8 kişi, kazandıkları ödüllerle gösterilir.
  - Kazanılmış ödüller aynen kalır.
- **Eşikler ve stok:** her ödülün eşiği, kalan stoğu, kazanan sayısı ve en iyi skoru o eşiği geçen oyuncu sayısı. Eşikleri gün içinde ayarlamak için buna bak.
- **Ödül kazananlar:** bütün kazananlar; ödül, takma ad, X kullanıcı adı, kod, skor, zaman ve teslim düğmesiyle.
- **Geri al (yarışmayı yeniden aç):** yanlışlıkla bitirildiyse yarışmayı kaldığı yerden sürdürür.
- **Test modu:**
  - Katılım ve kayıt adımları atlanır, oyun doğrudan başlar.
  - Hiçbir tur kaydedilmez ve ödül verilmez.
  - Ekranın üstünde "TEST MODU" yazar.
  - Kurulumu denemek için kullan. **Ziyaretçiler gelmeden önce kapatmayı unutma.**

**Ayarlar**

- **Zorluk seviyesi (Kolay / Normal / Zor):** oyunun hızını, boşluklarını ve dört ödül eşiğini birlikte değiştirir. Seçip **Kaydet**'e bas.
- Her ödülün stoğu ve eşiği (blok sayısı) ayrı ayrı.
- Bir oyuncunun farklı ödülleri toplayıp toplayamayacağı.
- **Katılım şartları:**
  - Açık/kapalı. Kapalıyken QR ekranı atlanır. X kullanıcı adı her iki durumda da isteğe bağlı.
  - Takip edilecek X hesabı (varsayılan `anaublockchain`).
  - **WhatsApp grup bağlantısı.** Varsayılan olarak grubun bağlantısı tanımlı. Grup bağlantısı sıfırlanırsa yenisini buraya yapıştır. Boşken QR yerine "bağlantıyı ekipten iste" yazar. Bağlantıyı WhatsApp'ta grup bilgisi → "Bağlantı ile davet et" kısmından kopyala.
- Oyuncu başına oynama hakkı.
- Ses.
- Oyunun fiziği ve zorluğu: yerçekimi, zıplama, hız, boşluk yüksekliği ve diğerleri.

Kaydet'e basınca değişiklik hemen uygulanır. **Varsayılanlara dön**, `src/config.js` dosyasındaki değerlere geri götürür.

**Veri**

- **CSV dışa aktar:**
  - Oyuncu listesini indirir: takma ad, X kullanıcı adı, kod, en iyi skor, sıra, oynama sayısı ve her ödül için kazanma skoru, zamanı ve teslim durumu.
  - Excel'de Türkçe karakterlerle düzgün açılır (UTF-8, noktalı virgül ayraçlı).
- **JSON yedek indir:** her şeyin tam yedeğini alır.
- **JSON yedekten geri yükle:** başka bir bilgisayara taşımak ya da bir hatadan dönmek için yedeği geri yükler. Mevcut verinin yerine geçer.
- **Otomatik yedeğe dön** ve **Şimdi yedek al:**
  - Oyun her 5 dakikada bir kendi içinde otomatik yedek alır.
  - Ana kayıt bozulursa açılışta otomatik yedek kendiliğinden kullanılır.
- **Her şeyi sıfırla:**
  - Bütün verileri bu tarayıcıdan siler.
  - İki onay ve PIN ister.
  - Geri alınamaz.

**Gün içinde öneri:** Birkaç saatte bir **JSON yedek indir** ile bir kopyayı bilgisayara al.

---

## 6. Etkinlik günü kontrol listesi

1. Sunucuyu başlat (`node serve.mjs`) ve Chrome'u kiosk modunda aç.
2. Uyku modunun ve bildirimlerin kapalı olduğunu kontrol et.
3. Yönetici paneli → Yarışma → **Test modu**'nu aç, birkaç tur oyna, sonra **kapat**.
4. Yönetici paneli → Ayarlar'da:
   - Zorluk seviyesini, ödül stoklarını ve eşiklerini kontrol et.
   - WhatsApp grup bağlantısının ve X hesabının doğru olduğunu kontrol et.
5. Kendi telefonunla iki QR kodu da okut: X profili ve WhatsApp grubu açılmalı.
6. Hoparlörü ve sesi dene. Ses kapalıysa **M** tuşuna bas.
7. Gün içinde: Yarışma → **Eşikler ve stok** tablosuna arada bak; ödüller çok hızlı ya da hiç gitmiyorsa eşikleri değiştir.
8. Yarışma sonunda: Yönetici paneli → Yarışma → **Yarışmayı bitir**. Final ekranı açık kalır.

---

## 7. Etkinlik sonrası: verileri dışa aktar ve sil

Kayıt ekranında ziyaretçilere bilgilerinin **etkinlikten sonra silineceği** söyleniyor. Bu yüzden etkinlik sonunda şunları yap:

1. Yönetici paneli → **Veri** → **CSV dışa aktar**. İndirilen dosyanın Excel'de açıldığını kontrol et.
2. Aynı sekmede **JSON yedek indir**.
3. **Her şeyi sıfırla** → iki onay → PIN. Oyun tamamen boş açılır.
4. Kiosk için ayrı profil kullandıysan Chrome'u kapat ve o klasörü sil (`~/ucanblok-chrome` ya da `C:\ucanblok-chrome`).
5. İndirilen CSV ve JSON dosyalarını işin bitince sil. Paylaşman gerekirse yalnızca ödül teslimi için gereken sütunları paylaş.

---

## 8. Sorun giderme

| Belirti | Çözüm |
| --- | --- |
| Ekran boş ya da "Yükleniyor…" ekranında kalıyor | `index.html`'e çift tıklayarak değil, sunucu üzerinden (`http://localhost:3000`) aç. |
| Windows'ta Python sunucusuyla oyun açılmıyor | Bazı Windows kurulumları `.js` dosyalarını yanlış türde gönderir. `node serve.mjs` ya da `npx serve .` kullan. |
| Oyuncular ve skorlar kaybolmuş gibi | Adres (port), Chrome profili ya da gizli pencere değişmiş olabilir. Önceki adresle ve profille aç. |
| Ses gelmiyor | Önce ekrana bir kez dokun. **M** ile sesin açık olduğunu, Ayarlar'da "Ses açık" seçeneğini ve bilgisayarın ses seviyesini kontrol et. |
| Bir görsel bozuk ya da eksik | Oyun çökmez, o görselin yerine düz renkli bir kutu çizer. `assets/` klasörünün tam olduğunu kontrol et. |
| Hitbox'ları ve FPS'i görmek | Adrese `?debug` ekle: <http://localhost:3000/?debug> |

---

## 9. Geliştirici notları

**Testler** (Node 20 veya üstü):

```bash
node --test
```

Testler şunları kapsar:
- `tests/prizes.test.js`: ödül eşikleri, stok, sıralama, eşitlik bozma, zorluk seviyeleri.
- `tests/game.test.js`: oyun fiziği ve çarpışma.
- `tests/store.test.js`: kayıt, yedek, eski kayıtların taşınması, CSV.
- `tests/qr.test.js`: QR kodu üretimi. Üretilen kodlar ayrıca macOS'un ve Chrome'un QR okuyucusuyla çözülerek doğrulandı.

**Eşikleri yeniden hesaplamak** (stok, oyuncu sayısı ya da zorluk değişirse):

```bash
OYUNCU=300 node tools/esik-simulasyonu.mjs normal
```

`normal` yerine `kolay` ya da `zor` yazılabilir. Sonuç, dört farklı oyuncu kitlesi için önerilen mousepad/mouse/termos eşikleridir.

Mevcut eşiklerde stokun kaçıncı oyuncuda biteceğini görmek için:

```bash
node tools/esik-simulasyonu.mjs normal stok
```

**Dosya yapısı**

```
index.html          ekranlar ve paneller
styles.css          bütün stiller, Archivo yazı tipi
serve.mjs           bağımlılıksız yerel sunucu
src/
  config.js         ayarlar, zorluk seviyeleri, metinler, PIN, küfür listesi
  main.js           ekran akışı ve oyun döngüsü
  game.js           sabit adımlı fizik (1/120 sn), sütunlar, çarpışma, skor
  render.js         Canvas 2D çizim
  effects.js        parçacıklar, sarsıntı, küp yağmuru
  input.js          klavye, fare, dokunma
  prizes.js         oyuncu, hak, sıralama ve ödül kuralları (saf fonksiyonlar)
  store.js          localStorage, otomatik yedek, CSV/JSON
  ui.js             DOM ekranları, liderlik tablosu, ödül ve final ekranları
  admin.js          yönetici paneli
  audio.js          WebAudio ile üretilen sesler
  qr.js             internetsiz QR kodu üretici (X ve WhatsApp bağlantıları için)
tests/              node --test testleri
tools/              eşik simülasyonu
assets/             logo, karakter, blok ve arka plan görselleri, yazı tipi (değiştirilmedi)
docs/               görev tanımı (PROMPT.md), uygulama planı ve varsayımlar (PLAN.md)
```

**Veri:**

- Ana kayıt localStorage'da `ucanblok:v1` anahtarında, otomatik yedek `ucanblok:v1:backup` anahtarında durur.
- Kayıt şemasının bir sürüm numarası var (şu an 2). Eski sürüm (sıralama ödüllü) bir kayıt ya da JSON yedek açılınca kendiliğinden yeni yapıya taşınır; kazanılmış mousepad'ler korunur.

**Varsayımlar:** Görev tanımında açık kalan noktalarda verilen kararlar (hakkın ne zaman düştüğü, eşitlik kuralı, mousepad iadesi gibi) [`docs/PLAN.md`](docs/PLAN.md) dosyasında listelenmiştir.

**Lisanslar:** Archivo yazı tipi SIL Open Font License ile dağıtılır (`assets/fonts/OFL.txt`). Logo, karakter ve diğer görseller Anadolu Blockchain'e aittir.
