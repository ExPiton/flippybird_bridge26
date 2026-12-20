// Uçan Blok — bütün ayarlanabilir sayılar ve metinler burada.
// Yönetici panelinden değiştirilen ayarlar bu varsayılanların üstüne yazılır
// (bkz. buildSettings). Bu dosyayı değiştirip sayfayı yenilemek yeterli.

export const STORAGE_KEY = 'ucanblok:v1';
export const BACKUP_KEY = 'ucanblok:v1:backup';
export const SCHEMA_VERSION = 2;

/** Yönetici panelinin PIN'i. */
export const ADMIN_PIN = '2626';

/** Mantıksal oyun alanı (dikey 9:16). */
export const WORLD = {
  width: 540,
  height: 960,
  groundHeight: 90,
};

/**
 * Yönetici panelinden değiştirilebilen ayarların varsayılanları.
 * Oyun her yeni turda bu değerleri okur.
 */
export const DEFAULT_SETTINGS = {
  physics: {
    gravity: 1800,          // px/s²
    jumpVelocity: -560,     // px/s, zıplayınca dikey hız bu değere eşitlenir
    maxFallSpeed: 900,      // px/s
    playerX: 150,           // karakterin x konumu
    hitRadius: 22,          // karakterin çarpışma dairesi (küp merkezinde)
  },
  difficulty: {
    speedStart: 180,        // px/s
    speedPerPoint: 5,       // her geçilen engelde eklenen hız
    speedMax: 270,
    obstacleSpacing: 300,   // engeller arası yatay mesafe
    gapStart: 260,          // boşluk yüksekliği
    gapShrink: 5,           // her gapShrinkEvery puanda bu kadar daralır
    gapShrinkEvery: 5,
    gapMin: 200,
    gapMarginTop: 200,      // boşluk merkezinin tavana en yakın konumu
    gapMarginBottom: 200,   // boşluk merkezinin zemine en yakın konumu
    gapMaxDelta: 220,       // ardışık iki boşluk merkezi arasındaki en büyük fark
    columnHalfWidth: 35,    // sütun çarpışma dikdörtgeninin yarı genişliği
  },
  // Ödüller puan eşiğiyle anında verilir (stok bitene kadar, ilk gelen alır).
  // Eşikler etkinlik ekibinin kararı (20 / 70 / 90). Simülasyonun önerisi 30 / 80 / 100 idi;
  // ayrıntı ve stok tahmini: docs/PLAN.md, tools/esik-simulasyonu.mjs.
  prizes: {
    mousepad: 50,             // stok
    mousepadThreshold: 20,    // bir turda bu kadar blok → mousepad
    hat: 9,
    hatThreshold: 55,
    mouse: 5,
    mouseThreshold: 70,
    thermos: 3,
    thermosThreshold: 90,
    allowStacking: true,      // açık: farklı ödüller ayrı turlarda toplanabilir; kapalı: kişi başı tek ödül
  },
  // Katılım şartları: X hesabını takip + WhatsApp grubuna katılma (QR kodlarıyla gösterilir).
  requirements: {
    enabled: true,
    xHandle: 'anaublockchain',  // @ olmadan
    whatsappUrl: 'https://chat.whatsapp.com/GnNd9TcagSoHldGiOONpXo?mode=gi_t', // boşsa QR yerine "ekipten iste" yazar
  },
  playsPerPlayer: 1,          // herkesin tek hakkı var; yönetici panelinden +1 hak verilebilir
  sound: true,
};

/** Ödüller, değerliden ucuza. */
export const PRIZE_IDS = ['thermos', 'mouse', 'hat', 'mousepad'];

/**
 * Zorluk seviyeleri: oyunun hızı/boşlukları ve ödül eşikleri birlikte değişir.
 * Kolay ve Zor eşikleri oyuncu simülasyonuyla hesaplandı; Normal, varsayılan eşiklerdir (20/70/90).
 * Yönetici panelinden seçilir.
 */
export const DIFFICULTY_PRESETS = [
  {
    id: 'kolay',
    label: 'Kolay',
    note: 'Başlangıç yavaş, boşluklar geniş. Yeni başlayanlar daha çok blok yapar, eşikler daha yüksek.',
    values: {
      'difficulty.speedStart': 160,
      'difficulty.speedPerPoint': 5,
      'difficulty.speedMax': 260,
      'difficulty.obstacleSpacing': 310,
      'difficulty.gapStart': 290,
      'difficulty.gapShrink': 5,
      'difficulty.gapShrinkEvery': 3,
      'difficulty.gapMin': 200,
      'prizes.mousepadThreshold': 40,
      'prizes.hatThreshold': 75,
      'prizes.mouseThreshold': 90,
      'prizes.thermosThreshold': 120,
    },
  },
  {
    id: 'normal',
    label: 'Normal',
    note: 'Varsayılan oyun.',
    values: {
      'difficulty.speedStart': 180,
      'difficulty.speedPerPoint': 5,
      'difficulty.speedMax': 270,
      'difficulty.obstacleSpacing': 300,
      'difficulty.gapStart': 260,
      'difficulty.gapShrink': 5,
      'difficulty.gapShrinkEvery': 5,
      'difficulty.gapMin': 200,
      'prizes.mousepadThreshold': 20,
      'prizes.hatThreshold': 55,
      'prizes.mouseThreshold': 70,
      'prizes.thermosThreshold': 90,
    },
  },
  {
    id: 'zor',
    label: 'Zor',
    note: 'Daha hızlı, boşluklar dar. Turlar kısa sürer, eşikler düşük.',
    values: {
      'difficulty.speedStart': 200,
      'difficulty.speedPerPoint': 6,
      'difficulty.speedMax': 300,
      'difficulty.obstacleSpacing': 290,
      'difficulty.gapStart': 240,
      'difficulty.gapShrink': 5,
      'difficulty.gapShrinkEvery': 4,
      'difficulty.gapMin': 180,
      'prizes.mousepadThreshold': 20,
      'prizes.hatThreshold': 35,
      'prizes.mouseThreshold': 40,
      'prizes.thermosThreshold': 50,
    },
  },
];

/** Ayarlar hangi zorluk seviyesine birebir uyuyor? Uymuyorsa null ("Özel"). */
export function matchPreset(settings) {
  for (const preset of DIFFICULTY_PRESETS) {
    if (Object.entries(preset.values).every(([path, v]) => getPath(settings, path) === v)) return preset.id;
  }
  return null;
}

/** Kodla sabit kalan (panelden değişmeyen) zamanlama ve görsel ayarlar. */
export const TUNING = {
  physicsHz: 120,
  maxFrameSeconds: 0.25,
  firstObstacleOffset: 120,   // ilk sütun ekranın sağ kenarından bu kadar ötede doğar
  readyY: 400,                // başlangıçta süzülme yüksekliği
  readyBobAmp: 9,
  readyBobSpeed: 3.2,
  capOffset: 23,              // uç küp merkezi ile boşluk sınırı arası (yan köşeler)
  cubeStep: 46,               // sütun küpleri arası dikey aralık
  playerScale: 0.8,
  flapFrameSeconds: 0.06,
  tiltUpDeg: -20,
  tiltDownDeg: 70,
  bgParallax: 0.3,
  shakeSeconds: 0.15,
  shakeAmplitude: 6,
  particlesMin: 8,
  particlesMax: 12,
  deathToScreenMs: 1000,
  gameOverIdleMs: 15000,
  gameOverInputLockMs: 1200,
  registerIdleMs: 60000,
  codeIdleMs: 60000,
  readyIdleMs: 45000,
  prizeScreenMs: 90000,
  backupIntervalMs: 5 * 60 * 1000,
  adminLongPressMs: 3000,
  demoRestartMs: 1400,
  leaderboardSize: 10,
  nickMin: 2,
  nickMax: 16,
  socialMax: 30,
};

/**
 * Basit küfür filtresi. Karşılaştırma küçük harf, Türkçe karakterler sadeleştirilmiş
 * (ş→s, ç→c, ğ→g, ö→o, ü→u) ve rakamlar harfe çevrilmiş (0→o, 1→i, 3→e, 4→a, 5→s, 7→t) hâlde yapılır.
 * - contains: takma adın içinde herhangi bir yerde geçerse engellenir.
 * - exact: takma addaki bir kelimeyle birebir aynıysa engellenir (kısa kelimeler için;
 *   "Işık", "Picasso" gibi masum adlar takılmasın diye).
 */
export const PROFANITY = {
  contains: [
    'orospu', 'orosbu', 'orspu', 'oruspu', 'yarrak', 'yarram', 'yarag', 'amcik', 'amcuk',
    'aminakoy', 'aminakoyim', 'aminakodum', 'aminikoy', 'anaskm', 'amk',
    'siktir', 'siktim', 'siktig', 'sikerim', 'siker', 'sikik', 'sikis', 'sikim', 'sikiyim',
    'pezevenk', 'pezeveng', 'kahpe', 'kaltak', 'yavsak', 'gavat', 'surtuk', 'ibne', 'ipne',
    'gotveren', 'gotlek', 'gotos', 'oglanci', 'kerhane', 'serefsiz', 'dallama',
    'fuck', 'bitch', 'cunt', 'nigger', 'nigga', 'pussy', 'whore', 'slut',
    'motherf', 'asshole', 'hitler', 'porno',
  ],
  exact: [
    'sik', 'sg', 'aq', 'amq', 'am', 'got', 'oc', 'pic', 'pust', 'yarak', 'dick', 'cock',
    'shit', 'nazi', 'ass',
  ],
};

/** Ziyaretçinin gördüğü metinler. */
export const TEXTS = {
  gameTitle: 'UÇAN BLOK',
  characterName: 'Blokkuş',
  loading: 'Yükleniyor…',
  attractCta: 'Oynamak için tıkla',
  attractSub: 'Boşluk / tıkla / dokun',
  attractPrizeLine: (threshold) => `${threshold} blok yap, ödül kazan!`,
  attractBoardButton: 'Liderlik tablosu',
  hint: 'Zıplamak için boşluk / tıkla / dokun',
  scoreLabel: 'BLOK',
  testMode: 'TEST MODU',

  registerTitle: 'KAYIT',
  nickLabel: 'Takma ad',
  nickPlaceholder: 'ör. KüpUstası',
  socialLabel: 'Instagram veya X kullanıcı adı (isteğe bağlı)',
  socialLabelX: 'X kullanıcı adın (isteğe bağlı)',
  socialPlaceholder: 'kullaniciadi',
  consent: 'Takma adım ve skorum etkinlik boyunca ekranda gösterilecek. Bilgilerim sadece bu cihazda tutulur ve etkinlikten sonra silinir.',
  consentX: 'Takma adım ve skorum etkinlik boyunca ekranda gösterilecek. X kullanıcı adımı yazarsam yalnızca takip kontrolü için kaydedilir. Bilgilerim sadece bu cihazda tutulur ve etkinlikten sonra silinir.',
  privacyNote: 'Telefon, e-posta ya da gerçek adını istemiyoruz.',
  cancel: 'Vazgeç',
  continue: 'Devam',
  returningTitle: (nick) => `Tekrar hoş geldin, ${nick}!`,
  returningAsk: 'Bu takma ad kayıtlı. Sen misin?',
  returningYes: 'Evet, benim',
  remainingPlays: (n) => `Kalan hakkın: ${n}`,
  noPlaysLeft: 'Herkesin tek oynama hakkı var ve seninkini kullandın. Teşekkürler!',
  disqualified: 'Bu takma adla oynanamıyor. Lütfen ekibe danış.',
  errors: {
    too_short: 'Takma ad en az 2 karakter olmalı.',
    too_long: 'Takma ad en fazla 16 karakter olabilir.',
    invalid_chars: 'Sadece harf, rakam, boşluk ve . _ - kullanabilirsin.',
    profane: 'Bu takma ad uygun değil, başka bir tane dene.',
    consent: 'Devam etmek için onay kutusunu işaretle.',
    social_invalid: 'Kullanıcı adında sadece harf, rakam, nokta ve alt çizgi olabilir.',
    social_too_long: 'Kullanıcı adı çok uzun.',
    social_required: 'X kullanıcı adını yaz; ödül verirken takibi kontrol edeceğiz.',
    taken: 'Bu takma ad başka bir oyuncuya ait.',
  },

  codeTitle: (nick) => `Hazırsın, ${nick}!`,
  codeLabel: 'ÖDÜL KODUN',
  codeExplain: 'Ödül kazanırsan bu kodu ekibe göstereceksin.',
  start: 'BAŞLA',

  overTitle: 'OYUN BİTTİ',
  overBest: 'En iyi skorun',
  overRank: 'Sıran',
  overRankValue: (rank, total) => `${rank}. / ${total}`,
  overRemaining: 'Kalan hak',
  overCode: 'Ödül kodun',
  overNewBest: 'YENİ REKOR!',
  overPrize: 'Ödül',
  overPrizeNew: (name) => `${name} kazandın! Teslim bekliyor`,
  overPrizeHave: (name, delivered) => `${name} (${delivered ? 'teslim edildi' : 'teslim bekliyor'})`,
  overNext: (name, threshold) => `Sonraki hedef: ${threshold} blok → ${name}`,
  overNoPlays: 'Oynama hakkın bitti. Katıldığın için teşekkürler!',
  overTestNote: 'Test modu: bu tur kaydedilmedi.',
  again: 'TEKRAR OYNA',
  againWithCount: (n) => `TEKRAR OYNA (${n})`,
  finish: 'BİTİR',
  keyHint: 'Boşluk / Enter: tekrar oyna',

  prizeCongrats: 'TEBRİKLER!',
  prizeWon: (name) => `${name.toLocaleUpperCase('tr-TR')} KAZANDIN`,
  prizeShow: 'Ödülünü almak için bu ekranı standdaki ekibe göster',
  prizeShowX: 'Ödülünü almak için bu ekranı, X takibini ve WhatsApp grubunu standdaki ekibe göster',
  prizeCodeLabel: 'ÖDÜL KODU',
  prizeOk: 'Tamam',

  finalTitle: 'FİNAL',
  finalSubtitle: 'Uçan Blok · Bridge\'26',
  finalThanks: 'Katılan herkese teşekkürler!',
  finalEmpty: 'Henüz kimse oynamadı.',

  boardTitle: 'LİDERLİK TABLOSU',
  boardEmpty: 'Henüz skor yok. İlk sen ol!',
  boardBack: 'Geri',
  boardFrozen: 'Yarışma bitti, tablo donduruldu.',
  prizesTitle: 'ÖDÜLLER',
  prizeNames: { thermos: 'Termos', mouse: 'Mouse', hat: 'Şapka', mousepad: 'Mousepad' },
  prizeTags: { thermos: 'TERMOS', mouse: 'MOUSE', hat: 'ŞAPKA', mousepad: 'MOUSEPAD' },
  prizeRule: (threshold) => `${threshold} blok`,
  prizeStock: (left, total) => `Kalan ${left}/${total}`,
  prizeSoldOut: (name) => `${name} kalmadı`,
  howTo: 'Nasıl oynanır',
  howToKeys: 'Boşluk / tıkla / dokun',

  joinTitle: 'KATILIM ŞARTLARI',
  joinIntro: 'Oynamadan önce telefonunla iki adım:',
  joinX: (handle) => `X'te @${handle} hesabını takip et`,
  joinWhatsapp: 'WhatsApp grubumuza katıl',
  joinScan: 'Kamerayla QR kodu okut',
  joinNoLink: 'Grup bağlantısını standdaki ekipten iste',
  joinCheck: 'Ödül verirken ekip takibi ve grup üyeliğini kontrol eder.',
  joinDone: 'İKİSİNİ DE YAPTIM',
  joinPanelTitle: 'KATILIM',

  muteOn: 'Sesi kapat',
  muteOff: 'Sesi aç',
};

/** Yönetici panelinde düzenlenebilen alanlar. */
export const EDITABLE_SETTINGS = [
  { group: 'Ödüller', path: 'prizes.mousepad', label: 'Mousepad stoğu', type: 'int', min: 0, max: 1000 },
  { group: 'Ödüller', path: 'prizes.mousepadThreshold', label: 'Mousepad eşiği (blok)', type: 'int', min: 1, max: 999 },
  { group: 'Ödüller', path: 'prizes.hat', label: 'Şapka stoğu', type: 'int', min: 0, max: 1000 },
  { group: 'Ödüller', path: 'prizes.hatThreshold', label: 'Şapka eşiği (blok)', type: 'int', min: 1, max: 999 },
  { group: 'Ödüller', path: 'prizes.mouse', label: 'Mouse stoğu', type: 'int', min: 0, max: 1000 },
  { group: 'Ödüller', path: 'prizes.mouseThreshold', label: 'Mouse eşiği (blok)', type: 'int', min: 1, max: 999 },
  { group: 'Ödüller', path: 'prizes.thermos', label: 'Termos stoğu', type: 'int', min: 0, max: 1000 },
  { group: 'Ödüller', path: 'prizes.thermosThreshold', label: 'Termos eşiği (blok)', type: 'int', min: 1, max: 999 },
  { group: 'Ödüller', path: 'prizes.allowStacking', label: 'Bir oyuncu farklı ödülleri ayrı turlarda toplayabilir', type: 'bool' },
  { group: 'Katılım şartları', path: 'requirements.enabled', label: 'Katılım şartlarını göster, X kullanıcı adını zorunlu tut', type: 'bool' },
  { group: 'Katılım şartları', path: 'requirements.xHandle', label: 'Takip edilecek X hesabı (@ olmadan)', type: 'text', pattern: '^[A-Za-z0-9_]{1,15}$', hint: 'Sadece harf, rakam ve alt çizgi; en fazla 15 karakter.' },
  { group: 'Katılım şartları', path: 'requirements.whatsappUrl', label: 'WhatsApp grup bağlantısı', type: 'text', pattern: '^(https://\\S{8,200})?$', hint: 'https:// ile başlamalı (ör. https://chat.whatsapp.com/...). Boş bırakılabilir.' },
  { group: 'Oyuncu', path: 'playsPerPlayer', label: 'Oyuncu başına oynama hakkı', type: 'int', min: 1, max: 100 },
  { group: 'Ses', path: 'sound', label: 'Ses açık', type: 'bool' },
  { group: 'Fizik', path: 'physics.gravity', label: 'Yerçekimi (px/s²)', type: 'num', min: 200, max: 6000 },
  { group: 'Fizik', path: 'physics.jumpVelocity', label: 'Zıplama hızı (px/s, negatif)', type: 'num', min: -2000, max: -100 },
  { group: 'Fizik', path: 'physics.maxFallSpeed', label: 'En yüksek düşüş hızı (px/s)', type: 'num', min: 100, max: 3000 },
  { group: 'Fizik', path: 'physics.playerX', label: 'Karakterin x konumu', type: 'num', min: 60, max: 400 },
  { group: 'Fizik', path: 'physics.hitRadius', label: 'Karakter çarpışma yarıçapı', type: 'num', min: 8, max: 40 },
  { group: 'Zorluk', path: 'difficulty.speedStart', label: 'Başlangıç hızı (px/s)', type: 'num', min: 50, max: 800 },
  { group: 'Zorluk', path: 'difficulty.speedPerPoint', label: 'Puan başına hız artışı', type: 'num', min: 0, max: 50 },
  { group: 'Zorluk', path: 'difficulty.speedMax', label: 'En yüksek hız (px/s)', type: 'num', min: 50, max: 1000 },
  { group: 'Zorluk', path: 'difficulty.obstacleSpacing', label: 'Engeller arası mesafe', type: 'num', min: 150, max: 800 },
  { group: 'Zorluk', path: 'difficulty.gapStart', label: 'Başlangıç boşluk yüksekliği', type: 'num', min: 100, max: 600 },
  { group: 'Zorluk', path: 'difficulty.gapShrink', label: 'Boşluk daralması', type: 'num', min: 0, max: 50 },
  { group: 'Zorluk', path: 'difficulty.gapShrinkEvery', label: 'Kaç puanda bir daralsın', type: 'int', min: 1, max: 100 },
  { group: 'Zorluk', path: 'difficulty.gapMin', label: 'En küçük boşluk', type: 'num', min: 100, max: 600 },
  { group: 'Zorluk', path: 'difficulty.gapMarginTop', label: 'Boşluk merkezi: tavandan en az', type: 'num', min: 100, max: 500 },
  { group: 'Zorluk', path: 'difficulty.gapMarginBottom', label: 'Boşluk merkezi: zeminden en az', type: 'num', min: 100, max: 500 },
  { group: 'Zorluk', path: 'difficulty.gapMaxDelta', label: 'Ardışık boşluk farkı en fazla', type: 'num', min: 0, max: 700 },
  { group: 'Zorluk', path: 'difficulty.columnHalfWidth', label: 'Sütun çarpışma yarı genişliği', type: 'num', min: 10, max: 40 },
];

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (typeof o[keys[i]] !== 'object' || o[keys[i]] === null) o[keys[i]] = {};
    o = o[keys[i]];
  }
  o[keys[keys.length - 1]] = value;
}

/**
 * Varsayılan ayarların üstüne yönetici farklarını (ör. {"physics.gravity": 1700}) uygular.
 * Bilinmeyen ya da türü uymayan farklar yok sayılır.
 */
export function buildSettings(overrides = {}) {
  const settings = structuredClone(DEFAULT_SETTINGS);
  for (const [path, value] of Object.entries(overrides || {})) {
    const current = getPath(DEFAULT_SETTINGS, path);
    if (current === undefined || typeof current === 'object') continue;
    if (typeof value !== typeof current) continue;
    if (typeof value === 'number' && !Number.isFinite(value)) continue;
    setPath(settings, path, value);
  }
  return settings;
}
