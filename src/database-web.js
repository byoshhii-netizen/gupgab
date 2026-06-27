// Web/Railway ortamı için database — Electron bağımlılığı yok
const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

function getDataDir() {
  // Öncelik sırası:
  // 1. DATA_DIR env variable (Railway Volume için /data)
  // 2. /data klasörü varsa ve yazılabilirse (Railway Volume otomatik mount)
  // 3. Proje içi data klasörü (fallback)
  if (process.env.DATA_DIR) {
    return process.env.DATA_DIR;
  }
  // Railway volume otomatik /data'ya mount edilir
  try {
    if (fs.existsSync('/data')) {
      fs.accessSync('/data', fs.constants.W_OK);
      console.log('[DB] Railway Volume bulundu: /data');
      return '/data';
    }
  } catch(e) {}
  // Fallback: proje içi data klasörü
  return path.join(__dirname, '..', 'data');
}

const dataDir = getDataDir();
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const DB_PATH = path.join(dataDir, 'defterdar-yonetim.db');

let saveTimer = null;
function scheduleSave(sqlDb) {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const data = sqlDb.export();
      fs.writeFileSync(DB_PATH, Buffer.from(data));
    } catch (e) {
      console.error('[DB] Kayit hatasi:', e.message);
      console.error('[DB] DB_PATH:', DB_PATH);
      console.error('[DB] DATA_DIR:', process.env.DATA_DIR || 'yok');
    }
  }, 1000);
}

class Statement {
  constructor(sqlDb, sql) {
    this._sqlDb = sqlDb;
    this._sql = sql;
  }
  run(...params) {
    this._sqlDb.run(this._sql, params.length ? params : []);
    scheduleSave(this._sqlDb);
    const rows = this._sqlDb.exec('SELECT last_insert_rowid() as id');
    const lastId = rows.length > 0 ? rows[0].values[0][0] : 0;
    return { changes: this._sqlDb.getRowsModified(), lastInsertRowid: lastId };
  }
  get(...params) {
    const stmt = this._sqlDb.prepare(this._sql);
    try {
      stmt.bind(params.length ? params : []);
      if (stmt.step()) return stmt.getAsObject();
      return undefined;
    } finally { stmt.free(); }
  }
  all(...params) {
    const stmt = this._sqlDb.prepare(this._sql);
    const results = [];
    try {
      stmt.bind(params.length ? params : []);
      while (stmt.step()) results.push(stmt.getAsObject());
    } finally { stmt.free(); }
    return results;
  }
}

class DbWrapper {
  constructor(sqlDb) { this._sqlDb = sqlDb; }
  prepare(sql) { return new Statement(this._sqlDb, sql); }
  exec(sql) { this._sqlDb.run(sql); scheduleSave(this._sqlDb); }
  pragma(str) { try { this._sqlDb.run(`PRAGMA ${str}`); } catch (e) {} }
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS organizasyonlar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kullanici_id INTEGER NOT NULL DEFAULT 0,
    ad TEXT NOT NULL,
    yil INTEGER NOT NULL,
    max_kurban INTEGER NOT NULL,
    buyukbas_hisse_fiyati REAL NOT NULL DEFAULT 0,
    kucukbas_hisse_fiyati REAL NOT NULL DEFAULT 0,
    aciklama TEXT,
    aktif INTEGER DEFAULT 1,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS kurbanlar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizasyon_id INTEGER NOT NULL,
    kurban_no INTEGER NOT NULL,
    tur TEXT NOT NULL,
    kurban_turu TEXT DEFAULT 'Udhiye',
    kesen_kisi TEXT,
    kucukbas_sayi INTEGER DEFAULT 1,
    kupe_no TEXT,
    alis_fiyati REAL DEFAULT 0,
    toplam_hisse INTEGER NOT NULL,
    kesildi INTEGER DEFAULT 0,
    kesim_tarihi TEXT,
    aciklama TEXT,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS hisseler (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kurban_id INTEGER NOT NULL,
    hisse_no INTEGER NOT NULL,
    bagisci_adi TEXT,
    bagisci_telefon TEXT,
    bagisci_kategori TEXT DEFAULT 'Genel Bağışçı',
    kimin_adina TEXT,
    kimin_adina_telefon TEXT,
    odeme_durumu TEXT DEFAULT 'bekliyor',
    video_ister INTEGER DEFAULT 0,
    aciklama TEXT,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS cop_kutusu (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tur TEXT NOT NULL,
    veri TEXT NOT NULL,
    silme_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS kullanicilar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kullanici_adi TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    sifre_hash TEXT NOT NULL,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS kullanici_ayarlar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kullanici_id INTEGER NOT NULL UNIQUE,
    logo_data TEXT,
    bayrak_data TEXT,
    kurulum_tamamlandi INTEGER DEFAULT 0,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS ayarlar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kullanici_id INTEGER NOT NULL UNIQUE,
    logo_data TEXT,
    bayrak_data TEXT,
    kurulum_tamamlandi INTEGER DEFAULT 0,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS destek_talepleri (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kullanici_id INTEGER NOT NULL,
    baslik TEXT NOT NULL,
    icerik TEXT NOT NULL,
    durum TEXT DEFAULT 'bekliyor',
    okundu INTEGER DEFAULT 0,
    admin_cevap TEXT,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP,
    guncelleme DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sistem_ayarlari (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    anahtar TEXT NOT NULL UNIQUE,
    deger TEXT,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`;

let _db = null;

async function getDb() {
  if (_db) return _db;
  const SQL = await initSqlJs();
  let sqlDb;
  if (fs.existsSync(DB_PATH)) {
    sqlDb = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    sqlDb = new SQL.Database();
  }
  sqlDb.run('PRAGMA foreign_keys = ON');
  SCHEMA.split(';').map(s => s.trim()).filter(Boolean).forEach(s => sqlDb.run(s));
  try { sqlDb.run("ALTER TABLE kurbanlar ADD COLUMN kurban_turu TEXT DEFAULT 'Udhiye'"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE kurbanlar ADD COLUMN kesen_kisi TEXT"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE kurbanlar ADD COLUMN kucukbas_sayi INTEGER DEFAULT 1"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE organizasyonlar ADD COLUMN kullanici_id INTEGER NOT NULL DEFAULT 0"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE ayarlar ADD COLUMN icder_sifre TEXT DEFAULT '571571'"); } catch(e) {}
  
  // Varsayılan kullanıcı oluştur (web için)
  try {
    const userCheck = sqlDb.exec('SELECT id FROM kullanicilar WHERE id=1');
    if (!userCheck || userCheck.length === 0) {
      sqlDb.run("INSERT INTO kullanicilar (id, kullanici_adi, email, sifre_hash) VALUES (1, 'admin', 'admin@defterdar.com', 'dummy')");
    }
  } catch(e) {}
  
  // Varsayılan ayarlar oluştur
  try {
    const ayarCheck = sqlDb.exec('SELECT id FROM kullanici_ayarlar WHERE kullanici_id=1');
    if (!ayarCheck || ayarCheck.length === 0) {
      sqlDb.run("INSERT INTO kullanici_ayarlar (kullanici_id, kurulum_tamamlandi) VALUES (1, 0)");
    }
  } catch(e) {}
  
  try {
    const ayarCheck2 = sqlDb.exec('SELECT id FROM ayarlar WHERE kullanici_id=1');
    if (!ayarCheck2 || ayarCheck2.length === 0) {
      sqlDb.run("INSERT INTO ayarlar (kullanici_id, kurulum_tamamlandi, icder_sifre) VALUES (1, 0, '571571')");
    }
  } catch(e) {}
  
  // Sistem ayarlarını başlat
  try {
    const sistemCheck = sqlDb.exec("SELECT id FROM sistem_ayarlari WHERE anahtar='sistem_modu'");
    if (!sistemCheck || sistemCheck.length === 0) {
      sqlDb.run("INSERT INTO sistem_ayarlari (anahtar, deger) VALUES ('sistem_modu', 'acik')");
      sqlDb.run("INSERT INTO sistem_ayarlari (anahtar, deger) VALUES ('sistem_notu', '')");
      sqlDb.run("INSERT INTO sistem_ayarlari (anahtar, deger) VALUES ('admin_sifre', 'BeYA0411')");
    }
  } catch(e) {}
  
  // Mod ve feature flag sistemi
  try { sqlDb.run("ALTER TABLE kullanicilar ADD COLUMN sistem_modu TEXT DEFAULT 'dernek'"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE kullanicilar ADD COLUMN aktif_moduller TEXT DEFAULT '{}'"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE kullanicilar ADD COLUMN sektor_sablonu TEXT DEFAULT 'dernek'"); } catch(e) {}
  // Kuruluş tipi
  try { sqlDb.run("ALTER TABLE kullanicilar ADD COLUMN kurulus_tipi TEXT DEFAULT ''"); } catch(e) {}
  // Plan sistemi (demo/pro/plus)
  try { sqlDb.run("ALTER TABLE kullanicilar ADD COLUMN plan TEXT DEFAULT 'demo'"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE kullanicilar ADD COLUMN kayit_ip TEXT DEFAULT ''"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE kullanicilar ADD COLUMN son_ip TEXT DEFAULT ''"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE kullanicilar ADD COLUMN son_giris DATETIME"); } catch(e) {}
  // Aktivasyon kodları tablosu
  try { sqlDb.run(`CREATE TABLE IF NOT EXISTS aktivasyon_kodlar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kod TEXT UNIQUE NOT NULL,
    plan TEXT NOT NULL,
    kullanildi INTEGER DEFAULT 0,
    kullanici_id INTEGER,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP,
    kullanim_tarihi DATETIME
  )`); } catch(e) {}
  // Cari hesaplar tablosu
  try { sqlDb.run(`CREATE TABLE IF NOT EXISTS cari_hesaplar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kullanici_id INTEGER NOT NULL,
    tip TEXT NOT NULL DEFAULT 'musteri',
    kod TEXT,
    ad TEXT NOT NULL,
    soyad TEXT,
    sirket_unvani TEXT,
    vergi_dairesi TEXT,
    vergi_no TEXT,
    tc_no TEXT,
    telefon TEXT,
    email TEXT,
    adres TEXT,
    fatura_adresi TEXT,
    sevk_adresi TEXT,
    risk_limiti REAL DEFAULT 0,
    vade_gun INTEGER DEFAULT 30,
    odeme_sekli TEXT DEFAULT 'pesin',
    kan_grubu TEXT,
    meslek TEXT,
    egitim_durumu TEXT,
    uyelik_basvuru_tarihi TEXT,
    uyelik_karar_no TEXT,
    aidat_durumu TEXT DEFAULT 'aktif',
    bagis_ilgi_alanlari TEXT,
    toplam_bagis REAL DEFAULT 0,
    notlar TEXT,
    aktif INTEGER DEFAULT 1,
    olusturma DATETIME DEFAULT CURRENT_TIMESTAMP,
    guncelleme DATETIME DEFAULT CURRENT_TIMESTAMP
  )`); } catch(e) {}
  // Feature flags tablosu
  try { sqlDb.run(`CREATE TABLE IF NOT EXISTS feature_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kullanici_id INTEGER NOT NULL,
    modul TEXT NOT NULL,
    aktif INTEGER DEFAULT 0,
    UNIQUE(kullanici_id, modul)
  )`); } catch(e) {}
  // Audit trail tablosu
  try { sqlDb.run(`CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kullanici_id INTEGER,
    kullanici_adi TEXT,
    ip TEXT,
    islem TEXT NOT NULL,
    tablo TEXT,
    kayit_id INTEGER,
    eski_deger TEXT,
    yeni_deger TEXT,
    tarih DATETIME DEFAULT CURRENT_TIMESTAMP
  )`); } catch(e) {}
  // kurbanlar tablosuna fiyat kolonu ekle
  try { sqlDb.run("ALTER TABLE kurbanlar ADD COLUMN fiyat REAL DEFAULT 0"); } catch(e) {}
  try { sqlDb.run("UPDATE kurbanlar SET fiyat = alis_fiyati WHERE fiyat IS NULL OR fiyat = 0"); } catch(e) {}
  // hisseler tablosuna kurban_turu kolonu ekle (her hisse için ayrı kurban türü)
  try { sqlDb.run("ALTER TABLE hisseler ADD COLUMN kurban_turu TEXT DEFAULT 'Udhiye'"); } catch(e) {}
  // hisseler tablosuna vekalet_onay kolonu ekle
  try { sqlDb.run("ALTER TABLE hisseler ADD COLUMN vekalet_onay INTEGER DEFAULT 0"); } catch(e) {}
  // hisseler tablosuna vekalet_tarihi kolonu ekle
  try { sqlDb.run("ALTER TABLE hisseler ADD COLUMN vekalet_tarihi DATETIME"); } catch(e) {}
  // hisseler tablosuna video_url kolonu ekle
  try { sqlDb.run("ALTER TABLE hisseler ADD COLUMN video_url TEXT"); } catch(e) {}
  try { sqlDb.run("ALTER TABLE hisseler ADD COLUMN video_public_id TEXT"); } catch(e) {}
  // oto_yedek_loglar tablosu
  try { sqlDb.run("CREATE TABLE IF NOT EXISTS oto_yedek_loglar (id INTEGER PRIMARY KEY AUTOINCREMENT, dosya_adi TEXT NOT NULL, boyut INTEGER DEFAULT 0, tarih DATETIME DEFAULT CURRENT_TIMESTAMP, durum TEXT DEFAULT 'basarili')"); } catch(e) {}
  // ozel_kategoriler tablosu - admin panelinden yönetilebilir kategoriler
  try { sqlDb.run("CREATE TABLE IF NOT EXISTS ozel_kategoriler (id INTEGER PRIMARY KEY AUTOINCREMENT, kategori_adi TEXT UNIQUE NOT NULL, kategori_tipi TEXT DEFAULT 'bagisci', aktif INTEGER DEFAULT 1, olusturma DATETIME DEFAULT CURRENT_TIMESTAMP)"); } catch(e) {}
  // ozel_filtreler tablosu - admin panelinden yönetilebilir filtreler
  try { sqlDb.run("CREATE TABLE IF NOT EXISTS ozel_filtreler (id INTEGER PRIMARY KEY AUTOINCREMENT, filtre_adi TEXT NOT NULL, filtre_tipi TEXT NOT NULL, filtre_degeri TEXT, aktif INTEGER DEFAULT 1, olusturma DATETIME DEFAULT CURRENT_TIMESTAMP)"); } catch(e) {}
  // giris_logosu tablosu - giriş sayfası logo yönetimi
  try { sqlDb.run("CREATE TABLE IF NOT EXISTS giris_logosu (id INTEGER PRIMARY KEY AUTOINCREMENT, logo_data TEXT, aktif INTEGER DEFAULT 1, olusturma DATETIME DEFAULT CURRENT_TIMESTAMP)"); } catch(e) {}
  // Personel tabloları
  try { sqlDb.run("CREATE TABLE IF NOT EXISTS personeller (id INTEGER PRIMARY KEY AUTOINCREMENT, ad TEXT NOT NULL, soyad TEXT NOT NULL, tc_no TEXT, dogum_tarihi TEXT, telefon TEXT, email TEXT, adres TEXT, pozisyon TEXT, departman TEXT, ise_baslama TEXT, maas REAL DEFAULT 0, iban TEXT, banka TEXT, acil_kisi TEXT, acil_telefon TEXT, fotograf TEXT, notlar TEXT, aktif INTEGER DEFAULT 1, olusturma DATETIME DEFAULT CURRENT_TIMESTAMP)"); } catch(e) {}
  try { sqlDb.run("CREATE TABLE IF NOT EXISTS personel_devamsizlik (id INTEGER PRIMARY KEY AUTOINCREMENT, personel_id INTEGER NOT NULL, tarih TEXT NOT NULL, tur TEXT DEFAULT 'gelmedi', aciklama TEXT, olusturma DATETIME DEFAULT CURRENT_TIMESTAMP)"); } catch(e) {}
  try { sqlDb.run("CREATE TABLE IF NOT EXISTS personel_avans (id INTEGER PRIMARY KEY AUTOINCREMENT, personel_id INTEGER NOT NULL, miktar REAL NOT NULL, tarih TEXT NOT NULL, aciklama TEXT, odendi INTEGER DEFAULT 0, olusturma DATETIME DEFAULT CURRENT_TIMESTAMP)"); } catch(e) {}
  try { sqlDb.run("CREATE TABLE IF NOT EXISTS personel_maas (id INTEGER PRIMARY KEY AUTOINCREMENT, personel_id INTEGER NOT NULL, ay TEXT NOT NULL, maas REAL NOT NULL, odendi INTEGER DEFAULT 0, odeme_tarihi TEXT, aciklama TEXT, olusturma DATETIME DEFAULT CURRENT_TIMESTAMP)"); } catch(e) {}
  try { sqlDb.run("CREATE TABLE IF NOT EXISTS personel_notlar (id INTEGER PRIMARY KEY AUTOINCREMENT, personel_id INTEGER NOT NULL, tur TEXT DEFAULT 'genel', baslik TEXT, icerik TEXT NOT NULL, olusturma DATETIME DEFAULT CURRENT_TIMESTAMP)"); } catch(e) {}
  
  const data = sqlDb.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
  _db = new DbWrapper(sqlDb);
  return _db;
}

module.exports = { getDb };
