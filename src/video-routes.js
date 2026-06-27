/**
 * İÇDER Kurban Video Sistemi — API Route'ları
 * /api/videolar/* altında çalışır
 * icderrr-clone'un kendi DB'sini kullanır
 */
const router = require('express').Router();

const ac = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function getDb() {
  const mod = process.env.DATABASE_URL
    ? require('./database-pg')
    : (process.env.RAILWAY_ENVIRONMENT || process.env.PORT ? require('./database-web') : require('./database'));
  return mod.getDb();
}

// ─── ADMIN KONTROL ────────────────────────────────────────────────────────────
function adminKontrol(req, res, next) {
  // Ana admin oturumu veya video kontrol oturumu kabul edilir
  if (req.session.adminGiris || req.session.videoKontrolGiris) return next();
  res.status(401).json({ hata: 'Yetkisiz' });
}

// ─── YARDIMCI ─────────────────────────────────────────────────────────────────
function normalizeTelefon(t) {
  if (!t) return null;
  t = t.replace(/\D/g, '');
  if (t.startsWith('90')) t = t.slice(2);
  if (t.startsWith('0'))  t = t.slice(1);
  return t ? '+90' + t : null;
}

function normTR(s) {
  if (!s) return '';
  return s.toLowerCase()
    .replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ş/g,'s')
    .replace(/ı/g,'i').replace(/ö/g,'o').replace(/ç/g,'c')
    .replace(/Ğ/g,'g').replace(/Ü/g,'u').replace(/Ş/g,'s')
    .replace(/İ/g,'i').replace(/Ö/g,'o').replace(/Ç/g,'c');
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({length: m+1}, (_,i) => [i]);
  for (let j=0; j<=n; j++) dp[0][j]=j;
  for (let i=1; i<=m; i++)
    for (let j=1; j<=n; j++)
      dp[i][j] = a[i-1]===b[j-1] ? dp[i-1][j-1] : 1+Math.min(dp[i-1][j],dp[i][j-1],dp[i-1][j-1]);
  return dp[m][n];
}

function fuzzyScore(query, target) {
  if (!query || !target) return 0;
  const q = normTR(query.trim()), t = normTR(target.trim());
  if (!q || !t) return 0;
  if (t === q) return 100;
  if (t.includes(q)) return 90;
  const qw = q.split(/\s+/), tw = t.split(/\s+/);
  let wm = 0;
  qw.forEach(qword => tw.forEach(tword => {
    if (tword.includes(qword) || qword.includes(tword)) wm++;
    else { const d = levenshtein(qword, tword); if (Math.max(qword.length,tword.length)>0 && d/Math.max(qword.length,tword.length)<0.4) wm+=0.5; }
  }));
  if (wm > 0) return Math.min(85, 50 + wm*15);
  const d = levenshtein(q, t), ml = Math.max(q.length, t.length);
  return ml ? Math.round((1-d/ml)*60) : 0;
}

// ─── VİDEO TABLOSU OLUŞTUR (migration) ───────────────────────────────────────
async function ensureVideoTable() {
  const db = await getDb();
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS kurban_videolar (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        organizasyon_id INTEGER NOT NULL,
        bagisci_adi TEXT NOT NULL,
        bagisci_telefon TEXT,
        baslik TEXT,
        arama_etiketleri TEXT,
        cloudinary_url TEXT NOT NULL,
        cloudinary_public_id TEXT NOT NULL,
        thumbnail_url TEXT,
        video_no INTEGER DEFAULT 1,
        sure INTEGER DEFAULT 0,
        boyut INTEGER DEFAULT 0,
        olusturma DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    db.exec(`
      CREATE TABLE IF NOT EXISTS kurban_video_loglar (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        video_id INTEGER,
        aranan_isim TEXT,
        ip_adresi TEXT,
        user_agent TEXT,
        tarih DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
  } catch (_) {}
  return db;
}

// ─── PUBLIC API ───────────────────────────────────────────────────────────────

// Aktif organizasyon — sistem_ayarlari'ndan aktif_video_org_id okur
router.get('/aktif-org', ac(async (req, res) => {
  const db = await getDb();
  // Önce video için özel ayara bak, yoksa genel aktif org'u kullan
  try {
    const ayar = db.prepare("SELECT deger FROM sistem_ayarlari WHERE anahtar='aktif_video_org_id'").get();
    const orgId = ayar?.deger;
    if (orgId) {
      const org = db.prepare('SELECT * FROM organizasyonlar WHERE id=?').get(orgId);
      if (org) return res.json({ organizasyon: org });
    }
  } catch (_) {}
  // Fallback: en son aktif org
  const org = db.prepare("SELECT * FROM organizasyonlar WHERE aktif=1 ORDER BY yil DESC, id DESC LIMIT 1").get();
  res.json({ organizasyon: org || null });
}));

// Organizasyon listesi
router.get('/organizasyonlar', ac(async (req, res) => {
  const db = await getDb();
  const orgs = db.prepare('SELECT id, ad, yil FROM organizasyonlar WHERE aktif=1 ORDER BY yil DESC').all();
  res.json(orgs);
}));

// Site ayarları (logo, başlık, isim_arama_aktif, sifre_sistemi_aktif)
router.get('/site-ayarlar', ac(async (req, res) => {
  const db = await getDb();
  try {
    const ayar = db.prepare('SELECT logo_data FROM ayarlar WHERE kullanici_id=1').get();
    const isimRow = db.prepare("SELECT deger FROM sistem_ayarlari WHERE anahtar='isim_arama_aktif'").get();
    const sifreRow = db.prepare("SELECT deger FROM sistem_ayarlari WHERE anahtar='sifre_sistemi_aktif'").get();
    res.json({
      logo: ayar?.logo_data || '',
      baslik: 'İÇDER Kurban Videoları',
      isim_arama_aktif: isimRow?.deger !== '0', // varsayılan: açık
      sifre_sistemi_aktif: sifreRow?.deger === '1',
    });
  } catch (e) {
    res.json({ logo: '', baslik: 'İÇDER Kurban Videoları', isim_arama_aktif: true, sifre_sistemi_aktif: false });
  }
}));

// Video arama
router.get('/ara', ac(async (req, res) => {
  const { q, org_id } = req.query;
  if (!q || !q.trim()) return res.json({ sonuclar: [] });

  const db = await ensureVideoTable();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || '';
  const ua = req.headers['user-agent'] || '';

  // İsim arama ayarını oku
  let isimAramaAktif = true;
  try {
    const row = db.prepare("SELECT deger FROM sistem_ayarlari WHERE anahtar='isim_arama_aktif'").get();
    if (row?.deger === '0') isimAramaAktif = false;
  } catch (_) {}

  let orgFilter = '', orgParams = [];
  if (org_id) {
    orgFilter = ' AND v.organizasyon_id=?';
    orgParams = [org_id];
  } else {
    const aktif = db.prepare("SELECT * FROM organizasyonlar WHERE aktif=1 ORDER BY yil DESC LIMIT 1").get();
    if (aktif) { orgFilter = ' AND v.organizasyon_id=?'; orgParams = [aktif.id]; }
  }

  const videolar = db.prepare(`
    SELECT v.*, o.ad as organizasyon_adi
    FROM kurban_videolar v
    JOIN organizasyonlar o ON v.organizasyon_id = o.id
    WHERE 1=1 ${orgFilter}
    ORDER BY v.olusturma DESC
  `).all(...orgParams);

  const query = q.trim();

  let sonuclar;

  if (!isimAramaAktif) {
    // Sadece telefon numarasıyla arama
    let temizQ = query.replace(/\D/g, '');
    if (temizQ.startsWith('90') && temizQ.length > 10) temizQ = temizQ.slice(2);
    if (temizQ.startsWith('0')) temizQ = temizQ.slice(1);

    if (temizQ.length < 7) {
      return res.json({ sonuclar: [] });
    }

    sonuclar = videolar.filter(v => {
      if (!v.bagisci_telefon) return false;
      let t = v.bagisci_telefon.replace(/\D/g, '');
      if (t.startsWith('90') && t.length > 10) t = t.slice(2);
      if (t.startsWith('0')) t = t.slice(1);
      return t === temizQ;
    });
  } else {
    // İsim + telefon + etiket fuzzy arama
    const skorlu = videolar.map(v => {
      const skor = Math.max(
        fuzzyScore(query, v.bagisci_adi),
        fuzzyScore(query, v.baslik),
        fuzzyScore(query, v.arama_etiketleri),
        fuzzyScore(query, v.bagisci_telefon)
      );
      return { ...v, _skor: skor };
    }).filter(v => v._skor >= 30).sort((a,b) => b._skor - a._skor);
    sonuclar = skorlu;
  }

  try {
    db.prepare('INSERT INTO kurban_video_loglar (video_id, aranan_isim, ip_adresi, user_agent) VALUES (NULL,?,?,?)')
      .run(query, ip, ua);
  } catch (_) {}

  res.json({ sonuclar: sonuclar.slice(0, 50) });
}));

// Tek video
router.get('/video/:id', ac(async (req, res) => {
  const db = await ensureVideoTable();
  const v = db.prepare(`
    SELECT v.*, o.ad as organizasyon_adi
    FROM kurban_videolar v
    JOIN organizasyonlar o ON v.organizasyon_id = o.id
    WHERE v.id=?
  `).get(req.params.id);
  if (!v) return res.status(404).json({ hata: 'Video bulunamadı' });
  res.json(v);
}));

// İzleme logu
router.post('/izleme-log', ac(async (req, res) => {
  const { video_id, aranan_isim } = req.body;
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || '';
  const ua = req.headers['user-agent'] || '';
  const db = await ensureVideoTable();
  try {
    db.prepare('INSERT INTO kurban_video_loglar (video_id, aranan_isim, ip_adresi, user_agent) VALUES (?,?,?,?)')
      .run(video_id || null, aranan_isim || null, ip, ua);
  } catch (_) {}
  res.json({ ok: true });
}));

// ─── ŞİFRE KONTROLÜ ──────────────────────────────────────────────────────────
router.post('/sifre-kontrol', ac(async (req, res) => {
  const db = await getDb();
  // Şifre sistemi aktif mi?
  let sifreAktif = false;
  try {
    const row = db.prepare("SELECT deger FROM sistem_ayarlari WHERE anahtar='sifre_sistemi_aktif'").get();
    sifreAktif = row?.deger === '1';
  } catch (_) {}
  if (!sifreAktif) return res.json({ ok: true, mesaj: 'Şifre sistemi kapalı' });

  const { telefon } = req.body;
  if (!telefon) return res.status(400).json({ hata: 'Telefon numarası gerekli' });

  // Normalize et
  let temiz = telefon.replace(/\D/g, '');
  if (temiz.startsWith('90') && temiz.length > 10) temiz = temiz.slice(2);
  if (temiz.startsWith('0')) temiz = temiz.slice(1);
  if (temiz.length < 7) return res.status(400).json({ hata: 'Geçersiz telefon numarası' });

  // kurban_videolar tablosunda bu telefona ait video var mı?
  const db2 = await ensureVideoTable();
  const videolar = db2.prepare('SELECT bagisci_telefon FROM kurban_videolar WHERE bagisci_telefon IS NOT NULL').all();
  const eslesen = videolar.find(v => {
    let t = (v.bagisci_telefon || '').replace(/\D/g, '');
    if (t.startsWith('90') && t.length > 10) t = t.slice(2);
    if (t.startsWith('0')) t = t.slice(1);
    return t === temiz;
  });

  // Yoksa hisseler tablosunda dene (bağışçı telefonu)
  if (!eslesen) {
    try {
      const hisseler = db2.prepare('SELECT DISTINCT bagisci_telefon FROM hisseler WHERE bagisci_telefon IS NOT NULL').all();
      const eslesenH = hisseler.find(h => {
        let t = (h.bagisci_telefon || '').replace(/\D/g, '');
        if (t.startsWith('90') && t.length > 10) t = t.slice(2);
        if (t.startsWith('0')) t = t.slice(1);
        return t === temiz;
      });
      if (!eslesenH) return res.status(401).json({ hata: 'Bu numaraya ait kayıt bulunamadı' });
    } catch (_) {
      return res.status(401).json({ hata: 'Bu numaraya ait kayıt bulunamadı' });
    }
  }

  req.session.videoDogrulanmisTelefon = temiz;
  res.json({ ok: true });
}));

// ─── ADMIN API ────────────────────────────────────────────────────────────────

// Bağışçı listesi — hisseler tablosundan (icderrr-clone DB'si)
router.get('/admin/bagiscilar', adminKontrol, ac(async (req, res) => {
  const { org_id, q, video_durum } = req.query;
  const db = await ensureVideoTable();

  let orgId = org_id;
  if (!orgId) {
    const aktif = db.prepare("SELECT id FROM organizasyonlar WHERE aktif=1 ORDER BY yil DESC LIMIT 1").get();
    orgId = aktif?.id;
  }
  if (!orgId) return res.json([]);

  let sql = `
    SELECT DISTINCT
      h.bagisci_adi as ad,
      h.bagisci_telefon as telefon,
      k.organizasyon_id,
      o.ad as organizasyon_adi,
      (SELECT COUNT(*) FROM kurban_videolar kv
       WHERE kv.bagisci_adi = h.bagisci_adi AND kv.organizasyon_id = k.organizasyon_id) as video_sayisi
    FROM hisseler h
    JOIN kurbanlar k ON h.kurban_id = k.id
    JOIN organizasyonlar o ON k.organizasyon_id = o.id
    WHERE h.bagisci_adi IS NOT NULL AND h.bagisci_adi != ''
      AND k.organizasyon_id = ?
  `;
  const params = [orgId];
  if (q) { sql += ' AND h.bagisci_adi LIKE ?'; params.push(`%${q}%`); }
  sql += ' ORDER BY h.bagisci_adi ASC';

  const bagiscilar = db.prepare(sql).all(...params);
  let result = bagiscilar.map(b => ({
    ...b,
    video_var: (b.video_sayisi || 0) > 0 ? 1 : 0
  }));

  if (video_durum === 'var')  result = result.filter(b => b.video_var === 1);
  if (video_durum === 'yok')  result = result.filter(b => b.video_var === 0);

  res.json(result);
}));

// Video listesi
router.get('/admin/videolar', adminKontrol, ac(async (req, res) => {
  const { org_id, q } = req.query;
  const db = await ensureVideoTable();
  let sql = `
    SELECT v.*, o.ad as organizasyon_adi
    FROM kurban_videolar v
    JOIN organizasyonlar o ON v.organizasyon_id = o.id
    WHERE 1=1
  `;
  const params = [];
  if (org_id) { sql += ' AND v.organizasyon_id=?'; params.push(org_id); }
  if (q) { sql += ' AND (v.bagisci_adi LIKE ? OR v.baslik LIKE ? OR v.arama_etiketleri LIKE ?)'; params.push(`%${q}%`,`%${q}%`,`%${q}%`); }
  sql += ' ORDER BY v.olusturma DESC';
  res.json(db.prepare(sql).all(...params));
}));

// Video ekle
router.post('/admin/videolar', adminKontrol, ac(async (req, res) => {
  const { organizasyon_id, bagisci_adi, bagisci_telefon, baslik, arama_etiketleri,
          cloudinary_url, cloudinary_public_id, thumbnail_url, sure, boyut } = req.body;
  if (!bagisci_adi || !cloudinary_url || !cloudinary_public_id)
    return res.status(400).json({ hata: 'Bağışçı adı ve video URL gerekli' });

  const db = await ensureVideoTable();

  let orgId = organizasyon_id;
  if (!orgId) {
    const aktif = db.prepare("SELECT id FROM organizasyonlar WHERE aktif=1 ORDER BY yil DESC LIMIT 1").get();
    orgId = aktif?.id;
  }

  const sayac = db.prepare('SELECT COUNT(*) as c FROM kurban_videolar WHERE bagisci_adi=? AND organizasyon_id=?').get(bagisci_adi, orgId);
  const videoNo = (sayac?.c || 0) + 1;

  const r = db.prepare(`
    INSERT INTO kurban_videolar
      (organizasyon_id, bagisci_adi, bagisci_telefon, baslik, arama_etiketleri,
       cloudinary_url, cloudinary_public_id, thumbnail_url, video_no, sure, boyut)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
  `).run(orgId, bagisci_adi, normalizeTelefon(bagisci_telefon) || bagisci_telefon || null,
         baslik || null, arama_etiketleri || null,
         cloudinary_url, cloudinary_public_id, thumbnail_url || null,
         videoNo, sure || 0, boyut || 0);

  res.json({ ok: true, id: r.lastInsertRowid, video_no: videoNo });
}));

// Video güncelle
router.put('/admin/videolar/:id', adminKontrol, ac(async (req, res) => {
  const { baslik, arama_etiketleri } = req.body;
  const db = await ensureVideoTable();
  db.prepare('UPDATE kurban_videolar SET baslik=?, arama_etiketleri=? WHERE id=?')
    .run(baslik || null, arama_etiketleri || null, req.params.id);
  res.json({ ok: true });
}));

// Video sil
router.delete('/admin/videolar/:id', adminKontrol, ac(async (req, res) => {
  const db = await ensureVideoTable();
  const v = db.prepare('SELECT * FROM kurban_videolar WHERE id=?').get(req.params.id);
  if (!v) return res.status(404).json({ hata: 'Bulunamadı' });
  db.prepare('DELETE FROM kurban_videolar WHERE id=?').run(req.params.id);
  res.json({ ok: true, cloudinary_public_id: v.cloudinary_public_id });
}));

// İzleme logları
router.get('/admin/izleme-loglari', adminKontrol, ac(async (req, res) => {
  const { limit = 300, sadece_izleme, sadece_arama } = req.query;
  const db = await ensureVideoTable();
  let sql = `
    SELECT l.*, v.baslik as video_baslik, v.bagisci_adi
    FROM kurban_video_loglar l
    LEFT JOIN kurban_videolar v ON l.video_id = v.id
    WHERE 1=1
  `;
  if (sadece_izleme) sql += ' AND l.video_id IS NOT NULL';
  if (sadece_arama)  sql += ' AND l.video_id IS NULL';
  sql += ' ORDER BY l.tarih DESC LIMIT ?';
  res.json(db.prepare(sql).all(parseInt(limit) || 300));
}));

// Dashboard
router.get('/admin/dashboard', adminKontrol, ac(async (req, res) => {
  const db = await ensureVideoTable();

  // Aktif video org
  let aktifVideoOrgId = '';
  try {
    const ayar = db.prepare("SELECT deger FROM sistem_ayarlari WHERE anahtar='aktif_video_org_id'").get();
    aktifVideoOrgId = ayar?.deger || '';
  } catch (_) {}

  res.json({
    videoSayisi:     db.prepare('SELECT COUNT(*) as c FROM kurban_videolar').get()?.c || 0,
    izlenmeSayisi:   db.prepare('SELECT COUNT(*) as c FROM kurban_video_loglar WHERE video_id IS NOT NULL').get()?.c || 0,
    aramaSayisi:     db.prepare('SELECT COUNT(*) as c FROM kurban_video_loglar WHERE video_id IS NULL').get()?.c || 0,
    sonAramalar:     db.prepare('SELECT aranan_isim, ip_adresi, tarih FROM kurban_video_loglar ORDER BY tarih DESC LIMIT 10').all(),
    aktifVideoOrgId,
  });
}));

// Varsayılan video organizasyonunu ayarla
router.post('/admin/aktif-org', adminKontrol, ac(async (req, res) => {
  const { org_id } = req.body;
  const db = await getDb();
  try {
    // sistem_ayarlari tablosuna upsert
    const mevcut = db.prepare("SELECT id FROM sistem_ayarlari WHERE anahtar='aktif_video_org_id'").get();
    if (mevcut) {
      db.prepare("UPDATE sistem_ayarlari SET deger=? WHERE anahtar='aktif_video_org_id'").run(org_id ? String(org_id) : '');
    } else {
      db.prepare("INSERT INTO sistem_ayarlari (anahtar, deger) VALUES ('aktif_video_org_id', ?)").run(org_id ? String(org_id) : '');
    }
  } catch (_) {}
  res.json({ ok: true });
}));

// ─── VİDEO AYARLARI ──────────────────────────────────────────────────────────
function upsertAyar(db, anahtar, deger) {
  const mevcut = db.prepare("SELECT id FROM sistem_ayarlari WHERE anahtar=?").get(anahtar);
  if (mevcut) {
    db.prepare("UPDATE sistem_ayarlari SET deger=? WHERE anahtar=?").run(deger, anahtar);
  } else {
    db.prepare("INSERT INTO sistem_ayarlari (anahtar, deger) VALUES (?,?)").run(anahtar, deger);
  }
}

// Ayarları oku
router.get('/admin/ayarlar', adminKontrol, ac(async (req, res) => {
  const db = await getDb();
  const anahtarlar = ['sifre_sistemi_aktif', 'isim_arama_aktif', 'aktif_video_org_id'];
  const ayarlar = {};
  anahtarlar.forEach(k => {
    try {
      const row = db.prepare("SELECT deger FROM sistem_ayarlari WHERE anahtar=?").get(k);
      ayarlar[k] = row?.deger ?? null;
    } catch (_) {}
  });
  // Varsayılanlar
  if (ayarlar.sifre_sistemi_aktif === null) ayarlar.sifre_sistemi_aktif = '0';
  if (ayarlar.isim_arama_aktif === null) ayarlar.isim_arama_aktif = '1';
  res.json(ayarlar);
}));

// Ayarları kaydet
router.post('/admin/ayarlar', adminKontrol, ac(async (req, res) => {
  const { sifre_sistemi_aktif, isim_arama_aktif } = req.body;
  const db = await getDb();
  if (sifre_sistemi_aktif !== undefined) upsertAyar(db, 'sifre_sistemi_aktif', sifre_sistemi_aktif ? '1' : '0');
  if (isim_arama_aktif !== undefined) upsertAyar(db, 'isim_arama_aktif', isim_arama_aktif ? '1' : '0');
  res.json({ ok: true });
}));

module.exports = router;
