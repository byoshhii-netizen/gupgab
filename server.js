const express = require('express');
const session = require('express-session');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 4600;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// index.html hariç statik dosyalar (CSS, JS, resimler vs.)
app.use(express.static(path.join(__dirname, 'public'), {
  index: false // index.html'i otomatik servis etme, middleware'den geçsin
}));

app.use(session({
  secret: process.env.SESSION_SECRET || 'defterdar-cms-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 } // 24 saat
}));

app.use('/api/auth', require('./src/auth'));
app.use('/api/admin', require('./src/admin-routes'));

// Sistem modu blokajı devre dışı — Defterdar Yönetim her zaman açık

app.use('/api', require('./src/routes'));
app.use('/api/medya', require('./src/cloudinary'));
app.use('/api/destek', require('./src/destek-routes'));
app.use('/api/fatura', require('./src/fatura-routes'));
app.use('/api', require('./src/sms-routes'));

app.get('/giris', (req, res) => res.sendFile(path.join(__dirname, 'public', 'giris.html')));
app.get('/kayit', (req, res) => res.sendFile(path.join(__dirname, 'public', 'giris.html')));
// /icder-giris → /giris yönlendirmesi (geriye dönük uyumluluk)
app.get('/icder-giris', (req, res) => res.redirect('/giris'));
app.get('/admin-giris', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin-giris.html')));
app.get('/dypadmin', (req, res) => {
  if (!req.session.adminGiris) return res.redirect('/admin-giris?returnUrl=/dypadmin');
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// /admin → admin paneli
app.get('/admin', (req, res) => {
  if (!req.session.adminGiris) return res.redirect('/admin-giris?returnUrl=/admin');
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// ─── KULLANICI GİRİŞ KONTROLÜ ────────────────────────────────────────────────
function kullaniciGirisKontrol(req, res, next) {
  // Statik dosyalar, API ve giriş sayfası için kontrol yapma
  if (req.path.startsWith('/api') || 
      req.path.startsWith('/fa') || 
      req.path === '/icder-giris' || 
      req.path === '/icder-giris.html' ||
      req.path === '/giris' ||
      req.path === '/kayit' ||
      req.path === '/admin' ||
      req.path === '/dypadmin' ||
      req.path === '/admin-giris' ||
      req.path === '/admin-giris.html' ||
      req.path === '/panelkurban' ||
      req.path.startsWith('/videolar') ||
      req.path.includes('.css') ||
      req.path.includes('.js') ||
      req.path.includes('.png') ||
      req.path.includes('.jpg') ||
      req.path.includes('.ico') ||
      req.path.includes('.woff') ||
      req.path.includes('.woff2')) {
    return next();
  }

  // Kullanıcı oturumu kontrolü
  if (req.session.userId) {
    return next();
  }
  
  return res.redirect('/giris');
}

// Eski icderGirisKontrol alias (geriye dönük uyumluluk)
const icderGirisKontrol = kullaniciGirisKontrol;

app.use(icderGirisKontrol);

app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ ok: false });
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

module.exports = app;

// ─── OTOMATİK YEDEK SİSTEMİ ─────────────────────────────────────────────────
let _otoYedekTimer = null;

async function otoYedekCalistir() {
  try {
    const dbMod = process.env.DATABASE_URL
      ? require('./src/database-pg')
      : (process.env.RAILWAY_ENVIRONMENT || process.env.PORT ? require('./src/database-web') : require('./src/database'));
    const { getDb } = dbMod;
    const db = await getDb();

    // Ayarları oku
    const aktifRow = db.prepare("SELECT deger FROM sistem_ayarlari WHERE anahtar='oto_yedek_aktif'").get();
    if (aktifRow?.deger === '0') return; // Kapalıysa çalışma

    // Yedek verisini oluştur — tüm kullanıcıların verileri
    const kullanicilar = db.prepare('SELECT * FROM kullanicilar').all();
    const yedekData = {
      tarih: new Date().toISOString(),
      versiyon: '2.0',
      uygulama: 'defterdar-yonetim',
      kullanicilar: []
    };

    for (const kul of kullanicilar) {
      const orglar = db.prepare('SELECT * FROM organizasyonlar WHERE kullanici_id=?').all(kul.id);
      const kulObj = {
        id: kul.id,
        kullanici_adi: kul.kullanici_adi,
        email: kul.email,
        organizasyonlar: []
      };
      for (const org of orglar) {
        const kurbanlar = db.prepare('SELECT * FROM kurbanlar WHERE organizasyon_id=?').all(org.id);
        const orgObj = { ...org, kurbanlar: [] };
        for (const k of kurbanlar) {
          const hisseler = db.prepare('SELECT * FROM hisseler WHERE kurban_id=?').all(k.id);
          orgObj.kurbanlar.push({ ...k, hisseler });
        }
        kulObj.organizasyonlar.push(orgObj);
      }
      yedekData.kullanicilar.push(kulObj);
    }

    // Ayarları da ekle
    try {
      const ayarlar = db.prepare('SELECT * FROM ayarlar').all();
      yedekData.ayarlar = ayarlar.map(a => ({ kullanici_id: a.kullanici_id, logo_data: a.logo_data, bayrak_data: a.bayrak_data }));
    } catch(e) {}

    const json = JSON.stringify(yedekData);
    const tarihStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const dosyaAdi = `oto-yedek-${tarihStr}.json`;

    // Kaydet
    const fs = require('fs');
    const pathMod = require('path');
    let dir;
    try {
      const { app: electronApp } = require('electron');
      dir = pathMod.join(electronApp.getPath('userData'), 'otomatik-yedek');
    } catch (e) {
      dir = path.join(__dirname, 'otomatik-yedek');
    }
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(pathMod.join(dir, dosyaAdi), json, 'utf8');

    // Eski yedekleri temizle (son 50 tane tut)
    const dosyalar = fs.readdirSync(dir)
      .filter(f => f.startsWith('oto-yedek-') && f.endsWith('.json'))
      .sort();
    if (dosyalar.length > 50) {
      dosyalar.slice(0, dosyalar.length - 50).forEach(f => {
        try { fs.unlinkSync(pathMod.join(dir, f)); } catch(e) {}
      });
    }

    // Log tablosuna kaydet
    try {
      db.prepare("CREATE TABLE IF NOT EXISTS oto_yedek_loglar (id INTEGER PRIMARY KEY AUTOINCREMENT, dosya_adi TEXT NOT NULL, boyut INTEGER DEFAULT 0, tarih DATETIME DEFAULT CURRENT_TIMESTAMP, durum TEXT DEFAULT 'basarili')").run ? 
        db.prepare("CREATE TABLE IF NOT EXISTS oto_yedek_loglar (id INTEGER PRIMARY KEY AUTOINCREMENT, dosya_adi TEXT NOT NULL, boyut INTEGER DEFAULT 0, tarih DATETIME DEFAULT CURRENT_TIMESTAMP, durum TEXT DEFAULT 'basarili')").run() :
        db.exec("CREATE TABLE IF NOT EXISTS oto_yedek_loglar (id INTEGER PRIMARY KEY AUTOINCREMENT, dosya_adi TEXT NOT NULL, boyut INTEGER DEFAULT 0, tarih DATETIME DEFAULT CURRENT_TIMESTAMP, durum TEXT DEFAULT 'basarili')");
    } catch(e) {}
    try {
      db.prepare("INSERT INTO oto_yedek_loglar (dosya_adi, boyut, durum) VALUES (?,?,?)").run(dosyaAdi, json.length, 'basarili');
      // Son 200 logu tut
      db.prepare("DELETE FROM oto_yedek_loglar WHERE id NOT IN (SELECT id FROM oto_yedek_loglar ORDER BY id DESC LIMIT 200)").run();
    } catch(e) {}

    console.log(`[OTO-YEDEK] ${dosyaAdi} kaydedildi (${Math.round(json.length/1024)} KB)`);
  } catch (e) {
    console.error('[OTO-YEDEK] Hata:', e.message);
  }
}

async function otoYedekBaslat() {
  if (_otoYedekTimer) { clearInterval(_otoYedekTimer); _otoYedekTimer = null; }
  try {
    const dbMod = process.env.DATABASE_URL
      ? require('./src/database-pg')
      : (process.env.RAILWAY_ENVIRONMENT || process.env.PORT ? require('./src/database-web') : require('./src/database'));
    const { getDb } = dbMod;
    const db = await getDb();
    const dakikaRow = db.prepare("SELECT deger FROM sistem_ayarlari WHERE anahtar='oto_yedek_dakika'").get();
    const dakika = Math.max(1, parseInt(dakikaRow?.deger || '10'));
    const ms = dakika * 60 * 1000;
    _otoYedekTimer = setInterval(otoYedekCalistir, ms);
    console.log(`[OTO-YEDEK] Her ${dakika} dakikada bir çalışacak`);
  } catch(e) {
    // DB henüz hazır değilse 30 sn sonra tekrar dene
    setTimeout(otoYedekBaslat, 30000);
  }
}

// Dışarıdan timer'ı yeniden başlatmak için export
module.exports.otoYedekBaslat = otoYedekBaslat;
module.exports.otoYedekCalistir = otoYedekCalistir;

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Defterdar Yönetim Programı: http://localhost:${PORT}`);
    // Sunucu başlayınca otomatik yedek başlat
    setTimeout(otoYedekBaslat, 5000);
  });
}
