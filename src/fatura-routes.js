const router = require('express').Router();
const { getDb } = process.env.DATABASE_URL
  ? require('./database-pg')
  : (process.env.RAILWAY_ENVIRONMENT || process.env.PORT ? require('./database-web') : require('./database'));

// Auth middleware
router.use((req, res, next) => {
  if (!req.session || !req.session.userId) return res.status(401).json({ hata: 'Giriş gerekli' });
  next();
});

const uid = () => req => req.session.userId;

// ─── DB SCHEMA KURULUM ───────────────────────────────────────────────────────
async function setupFaturaDb() {
  const db = await getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS fatura_musteriler (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS faturalar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici_id INTEGER NOT NULL,
      fatura_no TEXT NOT NULL UNIQUE,
      musteri_id INTEGER,
      duzenleme_tarihi TEXT NOT NULL,
      vade_tarihi TEXT,
      ara_toplam REAL DEFAULT 0,
      kdv_tutari REAL DEFAULT 0,
      toplam REAL DEFAULT 0,
      odenen REAL DEFAULT 0,
      kalan REAL DEFAULT 0,
      durum TEXT DEFAULT 'taslak',
      notlar TEXT,
      aktif INTEGER DEFAULT 1,
      olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS fatura_kalemleri (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fatura_id INTEGER NOT NULL,
      urun_adi TEXT NOT NULL,
      miktar REAL DEFAULT 1,
      birim_fiyat REAL DEFAULT 0,
      indirim_oran REAL DEFAULT 0,
      kdv_oran REAL DEFAULT 18,
      satir_toplam REAL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS fatura_odemeler (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fatura_id INTEGER NOT NULL,
      tutar REAL NOT NULL,
      odeme_tarihi TEXT NOT NULL,
      odeme_yontemi TEXT DEFAULT 'nakit',
      odeme_notu TEXT,
      olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
  // Migrations
  try { db.exec("ALTER TABLE faturalar ADD COLUMN musteri_adi_snapshot TEXT"); } catch(e) {}
}
setupFaturaDb().catch(console.error);

// Sonraki fatura no üret
async function sonrakiFaturaNo(db, userId) {
  const yil = new Date().getFullYear();
  const son = db.prepare(
    "SELECT fatura_no FROM faturalar WHERE kullanici_id=? AND fatura_no LIKE ? ORDER BY id DESC LIMIT 1"
  ).get(userId, `FTR-${yil}-%`);
  if (!son) return `FTR-${yil}-000001`;
  const parcalar = son.fatura_no.split('-');
  const sonSayi = parseInt(parcalar[2] || '0') + 1;
  return `FTR-${yil}-${String(sonSayi).padStart(6, '0')}`;
}

// ─── MÜŞTERİLER ─────────────────────────────────────────────────────────────
router.get('/musteriler', async (req, res) => {
  try {
    const db = await getDb();
    const { ara } = req.query;
    let sql = 'SELECT * FROM fatura_musteriler WHERE kullanici_id=? AND aktif=1';
    const params = [req.session.userId];
    if (ara) { sql += ' AND (ad LIKE ? OR firma_adi LIKE ? OR telefon LIKE ? OR vergi_no LIKE ?)'; const s=`%${ara}%`; params.push(s,s,s,s); }
    sql += ' ORDER BY ad ASC';
    res.json(db.prepare(sql).all(...params));
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

router.post('/musteriler', async (req, res) => {
  try {
    const db = await getDb();
    const { ad, firma_adi, telefon, email, adres, vergi_dairesi, vergi_no, notlar } = req.body;
    if (!ad) return res.status(400).json({ hata: 'Ad zorunlu' });
    const r = db.prepare(
      'INSERT INTO fatura_musteriler (kullanici_id,ad,firma_adi,telefon,email,adres,vergi_dairesi,vergi_no,notlar) VALUES (?,?,?,?,?,?,?,?,?)'
    ).run(req.session.userId, ad, firma_adi||null, telefon||null, email||null, adres||null, vergi_dairesi||null, vergi_no||null, notlar||null);
    res.json({ ok: true, id: r.lastInsertRowid });
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

router.put('/musteriler/:id', async (req, res) => {
  try {
    const db = await getDb();
    const { ad, firma_adi, telefon, email, adres, vergi_dairesi, vergi_no, notlar } = req.body;
    db.prepare(
      'UPDATE fatura_musteriler SET ad=?,firma_adi=?,telefon=?,email=?,adres=?,vergi_dairesi=?,vergi_no=?,notlar=? WHERE id=? AND kullanici_id=?'
    ).run(ad, firma_adi||null, telefon||null, email||null, adres||null, vergi_dairesi||null, vergi_no||null, notlar||null, req.params.id, req.session.userId);
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

router.delete('/musteriler/:id', async (req, res) => {
  try {
    const db = await getDb();
    db.prepare('UPDATE fatura_musteriler SET aktif=0 WHERE id=? AND kullanici_id=?').run(req.params.id, req.session.userId);
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

// ─── FATURALAR ───────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const db = await getDb();
    const { durum, musteri_id, baslangic, bitis, ara } = req.query;
    let sql = `SELECT f.*, m.ad as musteri_adi_obj, m.firma_adi FROM faturalar f
      LEFT JOIN fatura_musteriler m ON m.id=f.musteri_id
      WHERE f.kullanici_id=? AND f.aktif=1`;
    const params = [req.session.userId];
    if (durum) { sql += ' AND f.durum=?'; params.push(durum); }
    if (musteri_id) { sql += ' AND f.musteri_id=?'; params.push(musteri_id); }
    if (baslangic) { sql += ' AND f.duzenleme_tarihi>=?'; params.push(baslangic); }
    if (bitis) { sql += ' AND f.duzenleme_tarihi<=?'; params.push(bitis); }
    if (ara) { sql += ' AND (f.fatura_no LIKE ? OR m.ad LIKE ? OR m.firma_adi LIKE ?)'; const s=`%${ara}%`; params.push(s,s,s); }
    sql += ' ORDER BY f.id DESC';
    res.json(db.prepare(sql).all(...params));
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const db = await getDb();
    const f = db.prepare(`SELECT f.*, m.ad as musteri_adi_obj, m.firma_adi, m.telefon as m_tel,
      m.email as m_email, m.adres as m_adres, m.vergi_dairesi, m.vergi_no
      FROM faturalar f LEFT JOIN fatura_musteriler m ON m.id=f.musteri_id
      WHERE f.id=? AND f.kullanici_id=?`).get(req.params.id, req.session.userId);
    if (!f) return res.status(404).json({ hata: 'Bulunamadı' });
    const kalemler = db.prepare('SELECT * FROM fatura_kalemleri WHERE fatura_id=? ORDER BY id').all(req.params.id);
    const odemeler = db.prepare('SELECT * FROM fatura_odemeler WHERE fatura_id=? ORDER BY odeme_tarihi DESC').all(req.params.id);
    res.json({ ...f, kalemler, odemeler });
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const db = await getDb();
    const { musteri_id, duzenleme_tarihi, vade_tarihi, kalemler, notlar, durum } = req.body;
    if (!duzenleme_tarihi) return res.status(400).json({ hata: 'Düzenleme tarihi zorunlu' });
    if (!kalemler || !kalemler.length) return res.status(400).json({ hata: 'En az bir kalem zorunlu' });

    const fatura_no = await sonrakiFaturaNo(db, req.session.userId);

    let ara_toplam = 0, kdv_tutari = 0;
    kalemler.forEach(k => {
      const indirimli = k.birim_fiyat * k.miktar * (1 - (k.indirim_oran || 0) / 100);
      const kdv = indirimli * ((k.kdv_oran || 18) / 100);
      ara_toplam += indirimli;
      kdv_tutari += kdv;
      k._toplam = indirimli + kdv;
    });
    const toplam = ara_toplam + kdv_tutari;

    // Müşteri snapshot
    let musteri_adi_snapshot = null;
    if (musteri_id) {
      const m = db.prepare('SELECT ad, firma_adi FROM fatura_musteriler WHERE id=?').get(musteri_id);
      musteri_adi_snapshot = m ? (m.firma_adi || m.ad) : null;
    }

    const r = db.prepare(
      `INSERT INTO faturalar (kullanici_id,fatura_no,musteri_id,musteri_adi_snapshot,duzenleme_tarihi,vade_tarihi,ara_toplam,kdv_tutari,toplam,odenen,kalan,durum,notlar)
       VALUES (?,?,?,?,?,?,?,?,?,0,?,?,?)`
    ).run(req.session.userId, fatura_no, musteri_id||null, musteri_adi_snapshot, duzenleme_tarihi, vade_tarihi||null, ara_toplam, kdv_tutari, toplam, toplam, durum||'kesildi', notlar||null);

    const fatura_id = r.lastInsertRowid;
    kalemler.forEach(k => {
      db.prepare(
        'INSERT INTO fatura_kalemleri (fatura_id,urun_adi,miktar,birim_fiyat,indirim_oran,kdv_oran,satir_toplam) VALUES (?,?,?,?,?,?,?)'
      ).run(fatura_id, k.urun_adi, k.miktar||1, k.birim_fiyat||0, k.indirim_oran||0, k.kdv_oran||18, k._toplam||0);
    });

    res.json({ ok: true, id: fatura_id, fatura_no });
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

router.put('/:id/durum', async (req, res) => {
  try {
    const db = await getDb();
    const { durum } = req.body;
    const gecerli = ['taslak','kesildi','kismi-odendi','odendi','iptal'];
    if (!gecerli.includes(durum)) return res.status(400).json({ hata: 'Geçersiz durum' });
    db.prepare('UPDATE faturalar SET durum=? WHERE id=? AND kullanici_id=?').run(durum, req.params.id, req.session.userId);
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    const db = await getDb();
    db.prepare('UPDATE faturalar SET aktif=0 WHERE id=? AND kullanici_id=?').run(req.params.id, req.session.userId);
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

// ─── ÖDEMELER ────────────────────────────────────────────────────────────────
router.post('/:id/odeme', async (req, res) => {
  try {
    const db = await getDb();
    const { tutar, odeme_tarihi, odeme_yontemi, not } = req.body;
    if (!tutar || !odeme_tarihi) return res.status(400).json({ hata: 'Tutar ve tarih zorunlu' });
    const fatura = db.prepare('SELECT * FROM faturalar WHERE id=? AND kullanici_id=?').get(req.params.id, req.session.userId);
    if (!fatura) return res.status(404).json({ hata: 'Fatura bulunamadı' });
    db.prepare('INSERT INTO fatura_odemeler (fatura_id,tutar,odeme_tarihi,odeme_yontemi,odeme_notu) VALUES (?,?,?,?,?)')
      .run(req.params.id, tutar, odeme_tarihi, odeme_yontemi||'nakit', not||null);
    // Kalan hesapla
    const toplam_odenen_row = db.prepare('SELECT SUM(tutar) as s FROM fatura_odemeler WHERE fatura_id=?').get(req.params.id);
    const yeni_odenen = toplam_odenen_row.s || 0;
    const yeni_kalan = Math.max(0, fatura.toplam - yeni_odenen);
    const yeni_durum = yeni_kalan <= 0 ? 'odendi' : yeni_odenen > 0 ? 'kismi-odendi' : 'kesildi';
    db.prepare('UPDATE faturalar SET odenen=?,kalan=?,durum=? WHERE id=?').run(yeni_odenen, yeni_kalan, yeni_durum, req.params.id);
    res.json({ ok: true, odenen: yeni_odenen, kalan: yeni_kalan, durum: yeni_durum });
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

// ─── ÖZET / RAPORLAR ─────────────────────────────────────────────────────────
router.get('/rapor/ozet', async (req, res) => {
  try {
    const db = await getDb();
    const uid = req.session.userId;
    const bugun = new Date().toISOString().slice(0,10);
    const ay = new Date().toISOString().slice(0,7);
    const yil = new Date().getFullYear().toString();

    const gunluk = db.prepare(`SELECT COALESCE(SUM(toplam),0) as t FROM faturalar WHERE kullanici_id=? AND duzenleme_tarihi=? AND aktif=1`).get(uid, bugun);
    const aylik = db.prepare(`SELECT COALESCE(SUM(toplam),0) as t FROM faturalar WHERE kullanici_id=? AND duzenleme_tarihi LIKE ? AND aktif=1`).get(uid, `${ay}%`);
    const yillik = db.prepare(`SELECT COALESCE(SUM(toplam),0) as t FROM faturalar WHERE kullanici_id=? AND duzenleme_tarihi LIKE ? AND aktif=1`).get(uid, `${yil}%`);
    const bekleyen = db.prepare(`SELECT COALESCE(SUM(kalan),0) as t, COUNT(*) as c FROM faturalar WHERE kullanici_id=? AND durum IN ('kesildi','kismi-odendi') AND aktif=1`).get(uid);
    const toplam_fatura = db.prepare(`SELECT COUNT(*) as c FROM faturalar WHERE kullanici_id=? AND aktif=1`).get(uid);
    const en_cok = db.prepare(`SELECT m.ad, m.firma_adi, COUNT(f.id) as sayisi, COALESCE(SUM(f.toplam),0) as toplam
      FROM faturalar f LEFT JOIN fatura_musteriler m ON m.id=f.musteri_id
      WHERE f.kullanici_id=? AND f.aktif=1 GROUP BY f.musteri_id ORDER BY toplam DESC LIMIT 5`).all(uid);

    res.json({ gunluk: gunluk.t, aylik: aylik.t, yillik: yillik.t, bekleyen_tutar: bekleyen.t, bekleyen_sayi: bekleyen.c, toplam_fatura: toplam_fatura.c, en_cok });
  } catch(e) { res.status(500).json({ hata: e.message }); }
});

module.exports = router;
