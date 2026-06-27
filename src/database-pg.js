// PostgreSQL database katmanı — sql.js'in DbWrapper interface'ini birebir taklit eder
// Tüm routes'larda db.prepare().get/all/run() kullanımı değişmeden çalışır
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL &&
    (process.env.DATABASE_URL.includes('railway') || process.env.DATABASE_URL.includes('supabase') || process.env.DATABASE_URL.includes('neon'))
    ? { rejectUnauthorized: false }
    : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[PG] Beklenmedik pool hatası:', err.message);
});

// ─── SQL DÖNÜŞÜM ARAÇLARI ─────────────────────────────────────────────────────

// ? → $1, $2, ... dönüşümü
function toPostgresParams(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

// Tablo adından UPSERT conflict sütununu bul
const UPSERT_CONFLICT_COLS = {
  sistem_ayarlari: 'anahtar',
  aktivasyon_kodlar: 'kod',
  ozel_kategoriler: 'kategori_adi',
  feature_flags: 'kullanici_id, modul',
  ayarlar: 'kullanici_id',
  kullanici_ayarlar: 'kullanici_id',
};

// INSERT OR REPLACE için tablo isminden ON CONFLICT üret
function buildUpsertSuffix(sql, tableGuess) {
  const conflictCol = UPSERT_CONFLICT_COLS[tableGuess];
  if (conflictCol) {
    return ` ON CONFLICT (${conflictCol}) DO UPDATE SET ` +
      // Tüm kolonları "col=excluded.col" olarak güncelle — deger sütunu için basit heuristic
      'deger=EXCLUDED.deger';
  }
  return ' ON CONFLICT DO NOTHING';
}

// INSERT tablosunu SQL'den çıkar
function extractTableName(sql) {
  const m = sql.match(/INSERT\s+INTO\s+(\w+)/i);
  return m ? m[1].toLowerCase() : '';
}

// SQLite özel sözdizimlerini PostgreSQL'e çevir
function convertSql(sql) {
  return sql
    // Tip dönüşümleri
    .replace(/INTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT/gi, 'SERIAL PRIMARY KEY')
    .replace(/\bDATETIME\b/gi, 'TIMESTAMP')
    .replace(/\bREAL\b/gi, 'DOUBLE PRECISION')
    .replace(/CURRENT_TIMESTAMP/gi, 'NOW()')
    // strftime dönüşümleri
    .replace(/strftime\s*\(\s*'%Y-%m'\s*,\s*([\w.]+)\s*\)/gi, "TO_CHAR($1, 'YYYY-MM')")
    .replace(/strftime\s*\(\s*'%Y'\s*,\s*([\w.]+)\s*\)/gi, "TO_CHAR($1, 'YYYY')")
    .replace(/strftime\s*\(\s*'%Y-%m-%d'\s*,\s*([\w.]+)\s*\)/gi, "TO_CHAR($1, 'YYYY-MM-DD')")
    .replace(/strftime\s*\(\s*'%s'\s*,\s*'now'\s*\)\s*\*\s*1000/gi, "EXTRACT(EPOCH FROM NOW())::BIGINT * 1000")
    // INSERT OR IGNORE → §IGNORE§ marker
    .replace(/INSERT\s+OR\s+IGNORE\s+INTO/gi, 'INSERT INTO §IGNORE§')
    // INSERT OR REPLACE → §REPLACE§ marker
    .replace(/INSERT\s+OR\s+REPLACE\s+INTO/gi, 'INSERT INTO §REPLACE§')
    .trim();
}

// Parametre dizisini düzleştir
function flatParams(params) {
  if (!params || params.length === 0) return [];
  if (params.length === 1 && Array.isArray(params[0])) return params[0];
  return params;
}


// ─── STATEMENT SINIFI ─────────────────────────────────────────────────────────

class Statement {
  constructor(originalSql) {
    this._orig = originalSql;
    this._converted = convertSql(originalSql);
  }

  _buildSql(isInsert) {
    let sql = this._converted;
    const isIgnore = sql.includes('§IGNORE§');
    const isReplace = sql.includes('§REPLACE§');

    // Marker'ları temizle ve tablo adını al
    sql = sql.replace('§IGNORE§', '').replace('§REPLACE§', '');
    const tableName = extractTableName(sql);

    if (isInsert) {
      if (!sql.toUpperCase().includes('RETURNING')) {
        if (isIgnore) {
          sql = sql.trim() + ' ON CONFLICT DO NOTHING RETURNING id';
        } else if (isReplace) {
          const upsert = buildUpsertSuffix(sql, tableName);
          sql = sql.trim() + upsert + ' RETURNING id';
        } else {
          sql = sql.trim() + ' RETURNING id';
        }
      } else if (isIgnore) {
        sql = sql.replace(/ RETURNING id$/i, '') + ' ON CONFLICT DO NOTHING RETURNING id';
      } else if (isReplace) {
        const upsert = buildUpsertSuffix(sql, tableName);
        sql = sql.replace(/ RETURNING id$/i, '') + upsert + ' RETURNING id';
      }
    } else if (isIgnore) {
      sql = sql.trim() + ' ON CONFLICT DO NOTHING';
    } else if (isReplace) {
      const upsert = buildUpsertSuffix(sql, tableName);
      sql = sql.trim() + upsert;
    }

    return toPostgresParams(sql);
  }

  run(...params) {
    const fp = flatParams(params);
    const isInsert = this._converted.trim().toUpperCase().startsWith('INSERT');
    const pgSql = this._buildSql(isInsert);

    return pool.query(pgSql, fp).then(r => ({
      changes: r.rowCount || 0,
      lastInsertRowid: r.rows?.[0]?.id || 0
    })).catch(e => {
      if (e.code === '23505') return { changes: 0, lastInsertRowid: 0 }; // unique violation
      console.error('[PG] run hata:', e.message, '\nSQL:', pgSql, '\nParams:', fp);
      throw e;
    });
  }

  get(...params) {
    const fp = flatParams(params);
    let sql = this._converted
      .replace('§IGNORE§', '').replace('§REPLACE§', '');
    sql = toPostgresParams(sql);
    return pool.query(sql, fp)
      .then(r => r.rows[0] || undefined)
      .catch(e => {
        console.error('[PG] get hata:', e.message, '\nSQL:', sql);
        return undefined;
      });
  }

  all(...params) {
    const fp = flatParams(params);
    let sql = this._converted
      .replace('§IGNORE§', '').replace('§REPLACE§', '');
    sql = toPostgresParams(sql);
    return pool.query(sql, fp)
      .then(r => r.rows)
      .catch(e => {
        console.error('[PG] all hata:', e.message, '\nSQL:', sql);
        return [];
      });
  }
}


// ─── DB WRAPPER ───────────────────────────────────────────────────────────────

class DbWrapper {
  prepare(sql) {
    return new Statement(sql);
  }

  async exec(sql) {
    // Birden fazla ifade varsa ayrı ayrı çalıştır
    const stmts = convertSql(sql)
      .replace('§IGNORE§', '').replace('§REPLACE§', '')
      .split(';')
      .map(s => s.trim())
      .filter(Boolean);
    for (const s of stmts) {
      try {
        await pool.query(s);
      } catch(e) {
        if (!e.message.includes('already exists') && !e.message.includes('duplicate')) {
          console.error('[PG] exec hata:', e.message, '\nSQL:', s);
        }
      }
    }
  }

  pragma() {} // PostgreSQL'de pragma yok
}


// ─── SCHEMA ───────────────────────────────────────────────────────────────────

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS kullanicilar (
  id SERIAL PRIMARY KEY,
  kullanici_adi TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  sifre_hash TEXT NOT NULL,
  sistem_modu TEXT DEFAULT 'dernek',
  aktif_moduller TEXT DEFAULT '{}',
  sektor_sablonu TEXT DEFAULT 'dernek',
  kurulus_tipi TEXT DEFAULT '',
  plan TEXT DEFAULT 'demo',
  kayit_ip TEXT DEFAULT '',
  son_ip TEXT DEFAULT '',
  son_giris TIMESTAMP,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organizasyonlar (
  id SERIAL PRIMARY KEY,
  kullanici_id INTEGER NOT NULL DEFAULT 0,
  ad TEXT NOT NULL,
  yil INTEGER NOT NULL,
  max_kurban INTEGER NOT NULL,
  buyukbas_hisse_fiyati DOUBLE PRECISION NOT NULL DEFAULT 0,
  kucukbas_hisse_fiyati DOUBLE PRECISION NOT NULL DEFAULT 0,
  aciklama TEXT,
  aktif INTEGER DEFAULT 1,
  silindi INTEGER DEFAULT 0,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kurbanlar (
  id SERIAL PRIMARY KEY,
  organizasyon_id INTEGER NOT NULL,
  kurban_no INTEGER NOT NULL,
  tur TEXT NOT NULL,
  kurban_turu TEXT DEFAULT 'Udhiye',
  kesen_kisi TEXT,
  kucukbas_sayi INTEGER DEFAULT 1,
  kupe_no TEXT,
  alis_fiyati DOUBLE PRECISION DEFAULT 0,
  fiyat DOUBLE PRECISION DEFAULT 0,
  toplam_hisse INTEGER NOT NULL,
  kesildi INTEGER DEFAULT 0,
  kesim_tarihi TEXT,
  aciklama TEXT,
  silindi INTEGER DEFAULT 0,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hisseler (
  id SERIAL PRIMARY KEY,
  kurban_id INTEGER NOT NULL,
  hisse_no INTEGER NOT NULL,
  bagisci_adi TEXT,
  bagisci_telefon TEXT,
  bagisci_kategori TEXT DEFAULT 'Genel Bağışçı',
  kimin_adina TEXT,
  kimin_adina_telefon TEXT,
  odeme_durumu TEXT DEFAULT 'bekliyor',
  video_ister INTEGER DEFAULT 0,
  kurban_turu TEXT DEFAULT 'Udhiye',
  vekalet_onay INTEGER DEFAULT 0,
  vekalet_tarihi TIMESTAMP,
  video_url TEXT,
  video_public_id TEXT,
  aciklama TEXT,
  olusturma TIMESTAMP DEFAULT NOW()
);
`;


const SCHEMA_SQL2 = `
CREATE TABLE IF NOT EXISTS cop_kutusu (
  id SERIAL PRIMARY KEY,
  tur TEXT NOT NULL,
  veri TEXT NOT NULL,
  silme_tarihi TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ayarlar (
  id SERIAL PRIMARY KEY,
  kullanici_id INTEGER NOT NULL UNIQUE,
  logo_data TEXT,
  bayrak_data TEXT,
  kurulum_tamamlandi INTEGER DEFAULT 0,
  icder_sifre TEXT DEFAULT '571571',
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS destek_talepleri (
  id SERIAL PRIMARY KEY,
  kullanici_id INTEGER NOT NULL,
  baslik TEXT NOT NULL,
  icerik TEXT NOT NULL,
  durum TEXT DEFAULT 'bekliyor',
  okundu INTEGER DEFAULT 0,
  admin_cevap TEXT,
  olusturma TIMESTAMP DEFAULT NOW(),
  guncelleme TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sistem_ayarlari (
  id SERIAL PRIMARY KEY,
  anahtar TEXT NOT NULL UNIQUE,
  deger TEXT,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS aktivasyon_kodlar (
  id SERIAL PRIMARY KEY,
  kod TEXT UNIQUE NOT NULL,
  plan TEXT NOT NULL,
  kullanildi INTEGER DEFAULT 0,
  kullanici_id INTEGER,
  olusturma TIMESTAMP DEFAULT NOW(),
  kullanim_tarihi TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ozel_kategoriler (
  id SERIAL PRIMARY KEY,
  kategori_adi TEXT UNIQUE NOT NULL,
  kategori_tipi TEXT DEFAULT 'bagisci',
  aktif INTEGER DEFAULT 1,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ozel_filtreler (
  id SERIAL PRIMARY KEY,
  filtre_adi TEXT NOT NULL,
  filtre_tipi TEXT NOT NULL,
  filtre_degeri TEXT,
  aktif INTEGER DEFAULT 1,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS giris_logosu (
  id SERIAL PRIMARY KEY,
  logo_data TEXT,
  aktif INTEGER DEFAULT 1,
  olusturma TIMESTAMP DEFAULT NOW()
);
`;


const SCHEMA_SQL3 = `
CREATE TABLE IF NOT EXISTS personeller (
  id SERIAL PRIMARY KEY,
  ad TEXT NOT NULL,
  soyad TEXT NOT NULL,
  tc_no TEXT,
  dogum_tarihi TEXT,
  telefon TEXT,
  email TEXT,
  adres TEXT,
  pozisyon TEXT,
  departman TEXT,
  ise_baslama TEXT,
  maas DOUBLE PRECISION DEFAULT 0,
  iban TEXT,
  banka TEXT,
  acil_kisi TEXT,
  acil_telefon TEXT,
  fotograf TEXT,
  notlar TEXT,
  aktif INTEGER DEFAULT 1,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS personel_devamsizlik (
  id SERIAL PRIMARY KEY,
  personel_id INTEGER NOT NULL,
  tarih TEXT NOT NULL,
  tur TEXT DEFAULT 'gelmedi',
  aciklama TEXT,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS personel_avans (
  id SERIAL PRIMARY KEY,
  personel_id INTEGER NOT NULL,
  miktar DOUBLE PRECISION NOT NULL,
  tarih TEXT NOT NULL,
  aciklama TEXT,
  odendi INTEGER DEFAULT 0,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS personel_maas (
  id SERIAL PRIMARY KEY,
  personel_id INTEGER NOT NULL,
  ay TEXT NOT NULL,
  maas DOUBLE PRECISION NOT NULL,
  odendi INTEGER DEFAULT 0,
  odeme_tarihi TEXT,
  aciklama TEXT,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS personel_notlar (
  id SERIAL PRIMARY KEY,
  personel_id INTEGER NOT NULL,
  tur TEXT DEFAULT 'genel',
  baslik TEXT,
  icerik TEXT NOT NULL,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kasa_hareketleri (
  id SERIAL PRIMARY KEY,
  tarih TEXT NOT NULL,
  tur TEXT NOT NULL DEFAULT 'giris',
  kategori TEXT,
  aciklama TEXT NOT NULL,
  tutar DOUBLE PRECISION NOT NULL,
  belge_data TEXT,
  belge_adi TEXT,
  personel_id INTEGER,
  organizasyon_id INTEGER,
  silindi INTEGER DEFAULT 0,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kasa_gider_kalemleri (
  id SERIAL PRIMARY KEY,
  ad TEXT NOT NULL,
  kategori TEXT,
  varsayilan_tutar DOUBLE PRECISION DEFAULT 0,
  aktif INTEGER DEFAULT 1,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kasa_gelir_kalemleri (
  id SERIAL PRIMARY KEY,
  ad TEXT NOT NULL,
  kategori TEXT,
  varsayilan_tutar DOUBLE PRECISION DEFAULT 0,
  aktif INTEGER DEFAULT 1,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS oto_yedek_loglar (
  id SERIAL PRIMARY KEY,
  dosya_adi TEXT NOT NULL,
  boyut INTEGER DEFAULT 0,
  tarih TIMESTAMP DEFAULT NOW(),
  durum TEXT DEFAULT 'basarili'
);

CREATE TABLE IF NOT EXISTS feature_flags (
  id SERIAL PRIMARY KEY,
  kullanici_id INTEGER NOT NULL,
  modul TEXT NOT NULL,
  aktif INTEGER DEFAULT 0,
  UNIQUE(kullanici_id, modul)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  kullanici_id INTEGER,
  kullanici_adi TEXT,
  ip TEXT,
  islem TEXT NOT NULL,
  tablo TEXT,
  kayit_id INTEGER,
  eski_deger TEXT,
  yeni_deger TEXT,
  tarih TIMESTAMP DEFAULT NOW()
);
`;


const SCHEMA_SQL4 = `
CREATE TABLE IF NOT EXISTS cari_hesaplar (
  id SERIAL PRIMARY KEY,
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
  risk_limiti DOUBLE PRECISION DEFAULT 0,
  vade_gun INTEGER DEFAULT 30,
  odeme_sekli TEXT DEFAULT 'pesin',
  kan_grubu TEXT,
  meslek TEXT,
  egitim_durumu TEXT,
  uyelik_basvuru_tarihi TEXT,
  uyelik_karar_no TEXT,
  aidat_durumu TEXT DEFAULT 'aktif',
  bagis_ilgi_alanlari TEXT,
  toplam_bagis DOUBLE PRECISION DEFAULT 0,
  notlar TEXT,
  aktif INTEGER DEFAULT 1,
  silindi INTEGER DEFAULT 0,
  olusturma TIMESTAMP DEFAULT NOW(),
  guncelleme TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fatura_musteriler (
  id SERIAL PRIMARY KEY,
  kullanici_id INTEGER NOT NULL,
  ad TEXT NOT NULL,
  firma_adi TEXT,
  telefon TEXT,
  email TEXT,
  adres TEXT,
  vergi_dairesi TEXT,
  vergi_no TEXT,
  notlar TEXT,
  aktif INTEGER DEFAULT 1,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS faturalar (
  id SERIAL PRIMARY KEY,
  kullanici_id INTEGER NOT NULL,
  fatura_no TEXT NOT NULL UNIQUE,
  musteri_id INTEGER,
  musteri_adi_snapshot TEXT,
  duzenleme_tarihi TEXT NOT NULL,
  vade_tarihi TEXT,
  ara_toplam DOUBLE PRECISION DEFAULT 0,
  kdv_tutari DOUBLE PRECISION DEFAULT 0,
  toplam DOUBLE PRECISION DEFAULT 0,
  odenen DOUBLE PRECISION DEFAULT 0,
  kalan DOUBLE PRECISION DEFAULT 0,
  durum TEXT DEFAULT 'taslak',
  notlar TEXT,
  aktif INTEGER DEFAULT 1,
  olusturma TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fatura_kalemleri (
  id SERIAL PRIMARY KEY,
  fatura_id INTEGER NOT NULL,
  urun_adi TEXT NOT NULL,
  miktar DOUBLE PRECISION DEFAULT 1,
  birim_fiyat DOUBLE PRECISION DEFAULT 0,
  indirim_oran DOUBLE PRECISION DEFAULT 0,
  kdv_oran DOUBLE PRECISION DEFAULT 18,
  satir_toplam DOUBLE PRECISION DEFAULT 0
);

CREATE TABLE IF NOT EXISTS fatura_odemeler (
  id SERIAL PRIMARY KEY,
  fatura_id INTEGER NOT NULL,
  tutar DOUBLE PRECISION NOT NULL,
  odeme_tarihi TEXT NOT NULL,
  odeme_yontemi TEXT DEFAULT 'nakit',
  odeme_notu TEXT,
  olusturma TIMESTAMP DEFAULT NOW()
);
`;


// ─── INIT ─────────────────────────────────────────────────────────────────────

let _db = null;

async function runSchema(sql) {
  const stmts = sql.split(';').map(s => s.trim()).filter(Boolean);
  for (const s of stmts) {
    try {
      await pool.query(s);
    } catch(e) {
      if (!e.message.includes('already exists')) {
        console.error('[PG] Schema hatası:', e.message.substring(0, 120));
      }
    }
  }
}

async function getDb() {
  if (_db) return _db;

  console.log('[PG] PostgreSQL bağlantısı kuruluyor...');

  // Schema oluştur
  await runSchema(SCHEMA_SQL);
  await runSchema(SCHEMA_SQL2);
  await runSchema(SCHEMA_SQL3);
  await runSchema(SCHEMA_SQL4);

  // Güvenli: silindi kolonu yoksa ekle (migration)
  const migrations = [
    'ALTER TABLE organizasyonlar ADD COLUMN IF NOT EXISTS silindi INTEGER DEFAULT 0',
    'ALTER TABLE kurbanlar ADD COLUMN IF NOT EXISTS silindi INTEGER DEFAULT 0',
    'ALTER TABLE kasa_hareketleri ADD COLUMN IF NOT EXISTS silindi INTEGER DEFAULT 0',
    'ALTER TABLE cari_hesaplar ADD COLUMN IF NOT EXISTS silindi INTEGER DEFAULT 0',
    'ALTER TABLE faturalar ADD COLUMN IF NOT EXISTS musteri_adi_snapshot TEXT',
    'ALTER TABLE kullanicilar ADD COLUMN IF NOT EXISTS sistem_modu TEXT DEFAULT \'dernek\'',
    'ALTER TABLE kullanicilar ADD COLUMN IF NOT EXISTS aktif_moduller TEXT DEFAULT \'{}\'',
    'ALTER TABLE kullanicilar ADD COLUMN IF NOT EXISTS sektor_sablonu TEXT DEFAULT \'dernek\'',
    'ALTER TABLE kullanicilar ADD COLUMN IF NOT EXISTS kurulus_tipi TEXT DEFAULT \'\'',
    'ALTER TABLE kullanicilar ADD COLUMN IF NOT EXISTS plan TEXT DEFAULT \'demo\'',
    'ALTER TABLE kullanicilar ADD COLUMN IF NOT EXISTS kayit_ip TEXT DEFAULT \'\'',
    'ALTER TABLE kullanicilar ADD COLUMN IF NOT EXISTS son_ip TEXT DEFAULT \'\'',
    'ALTER TABLE kullanicilar ADD COLUMN IF NOT EXISTS son_giris TIMESTAMP',
  ];
  for (const m of migrations) {
    try { await pool.query(m); } catch(e) {}
  }

  // Varsayılan sistem ayarları (ON CONFLICT DO NOTHING ile güvenli)
  const defaults = [
    ['sistem_modu', 'acik'],
    ['sistem_notu', ''],
    ['admin_sifre', 'BeYA0411'],
    ['oto_yedek_aktif', '1'],
    ['oto_yedek_dakika', '10'],
    ['personel_sifre', '5586Persona'],
    ['personel_sifre_aktif', '1'],
  ];
  for (const [anahtar, deger] of defaults) {
    await pool.query(
      'INSERT INTO sistem_ayarlari (anahtar, deger) VALUES ($1, $2) ON CONFLICT (anahtar) DO NOTHING',
      [anahtar, deger]
    );
  }

  // Varsayılan ayarlar kaydı
  await pool.query(
    'INSERT INTO ayarlar (kullanici_id, kurulum_tamamlandi) VALUES (1, 0) ON CONFLICT (kullanici_id) DO NOTHING'
  ).catch(() => {});

  // Varsayılan kasa kalemleri
  try {
    const { rows } = await pool.query('SELECT COUNT(*) as c FROM kasa_gider_kalemleri WHERE aktif=1');
    if (parseInt(rows[0].c) === 0) {
      const giderler = [
        ['Ofis Kirası','kira'],['Elektrik Faturası','fatura'],['Su Faturası','fatura'],
        ['İnternet Faturası','fatura'],['Yakıt','yakıt'],['Kırtasiye','kırtasiye'],
        ['Temizlik Malzemesi','temizlik'],['Yemek / İkram','yemek'],['Ulaşım','ulaşım'],
        ['Bakım / Onarım','diger'],['Diğer Gider','diger']
      ];
      for (const [ad, kat] of giderler) {
        await pool.query('INSERT INTO kasa_gider_kalemleri (ad, kategori) VALUES ($1, $2)', [ad, kat]);
      }
    }
  } catch(e) {}

  try {
    const { rows } = await pool.query('SELECT COUNT(*) as c FROM kasa_gelir_kalemleri WHERE aktif=1');
    if (parseInt(rows[0].c) === 0) {
      const gelirler = [
        ['Bağış Geliri','bagis'],['Kurban Organizasyonu','organizasyon'],
        ['Su Kuyusu Organizasyonu','organizasyon'],['Kira Geliri','kira_geliri'],
        ['Hibe / Destek','hibe'],['Proje Geliri','diger'],['Diğer Gelir','diger']
      ];
      for (const [ad, kat] of gelirler) {
        await pool.query('INSERT INTO kasa_gelir_kalemleri (ad, kategori) VALUES ($1, $2)', [ad, kat]);
      }
    }
  } catch(e) {}

  console.log('✅ PostgreSQL veritabanı hazır');
  _db = new DbWrapper();
  return _db;
}

module.exports = { getDb, pool };
