'use strict';

// API prefix — tüm istekler /api/videolar/ üzerinden
const API = '/api/videolar';

// ─── STATE ────────────────────────────────────────────────────────────────────
let aramaTimeout = null;
let aktifVideo = null;
let tumVideolar = [];
let aktifOrgId = '';
let isimAramaAktif = true;   // admin ayarından gelir
let sifreSistemiAktif = false;
let dogrulanmisTelefon = null; // oturum boyunca bir kez doğrulama yeterli
let bekleyenVideo = null;      // şifre onayı beklenen video

// ─── INIT ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  await ayarlariYukle();
  await aktifOrgYukle();
  urlRouteIsle();

  const input = document.getElementById('searchInput');
  input.addEventListener('input', () => {
    clearTimeout(aramaTimeout);
    const q = input.value.trim();
    if (q.length === 0) { sonuclariGizle(); urlGuncelle(''); return; }
    aramaTimeout = setTimeout(aramaYap, 400);
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { clearTimeout(aramaTimeout); aramaYap(); }
  });

  window.addEventListener('popstate', () => urlRouteIsle());

  document.getElementById('videoModal').addEventListener('click', e => {
    if (e.target === document.getElementById('videoModal')) modalKapat();
  });

  document.getElementById('sifreModal').addEventListener('click', e => {
    if (e.target === document.getElementById('sifreModal')) sifreModalKapat();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      modalKapat();
      sifreModalKapat();
    }
  });
});

// ─── URL ROUTER ──────────────────────────────────────────────────────────────
function urlRouteIsle() {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);

  if (path.startsWith('/videolar/video/')) {
    const videoId = path.split('/videolar/video/')[1];
    if (videoId) videoIdIleAc(parseInt(videoId));
    return;
  }

  if (path === '/videolar/ara' || params.has('q')) {
    const q = params.get('q') || '';
    if (q) {
      document.getElementById('searchInput').value = q;
      aramaYap(false);
    }
    return;
  }

  sonuclariGizle();
}

function urlGuncelle(q, videoId) {
  if (videoId) {
    history.pushState({ videoId }, '', `/videolar/video/${videoId}`);
    return;
  }
  if (q) {
    history.pushState({ q }, '', `/videolar/ara?q=${encodeURIComponent(q)}`);
  } else {
    history.pushState({}, '', '/videolar');
  }
}

// ─── AKTİF ORG ───────────────────────────────────────────────────────────────
async function aktifOrgYukle() {
  try {
    const r = await fetch(`${API}/aktif-org`);
    const d = await r.json();
    if (d.organizasyon) aktifOrgId = d.organizasyon.id;
  } catch (e) {}
}

// ─── AYARLAR ─────────────────────────────────────────────────────────────────
async function ayarlariYukle() {
  try {
    const r = await fetch(`${API}/site-ayarlar`);
    const d = await r.json();
    if (d.baslik) {
      document.title = d.baslik;
      document.getElementById('siteBaslik').textContent = d.baslik;
    }
    if (d.logo) {
      const img = document.getElementById('siteLogo');
      img.src = d.logo;
      img.style.display = 'block';
    }
    isimAramaAktif = d.isim_arama_aktif !== false;
    sifreSistemiAktif = d.sifre_sistemi_aktif === true;

    // Arama kutusunu güncelle
    const input = document.getElementById('searchInput');
    const hint = document.getElementById('searchHint');
    if (!isimAramaAktif) {
      input.placeholder = 'Telefon numaranızı yazın... (örn: 05XX XXX XX XX)';
      input.type = 'tel';
      if (hint) hint.innerHTML = '<i class="fas fa-info-circle"></i> Kayıtlı telefon numaranızı girin.';
    } else {
      input.placeholder = 'Adınızı yazın... (örn: İsmail Demircan)';
      input.type = 'text';
      if (hint) hint.innerHTML = '<i class="fas fa-info-circle"></i> Büyük/küçük harf fark etmez. Yanlış yazılsa bile benzer isimler gösterilir.';
    }
  } catch (e) {}
}

// ─── ARAMA ───────────────────────────────────────────────────────────────────
async function aramaYap(guncelleUrl = true) {
  const q = document.getElementById('searchInput').value.trim();
  if (!q) { sonuclariGizle(); urlGuncelle(''); return; }

  if (guncelleUrl) urlGuncelle(q);
  yuklemeyiGoster();

  try {
    const params = new URLSearchParams({ q });
    if (aktifOrgId) params.set('org_id', aktifOrgId);
    const r = await fetch(`${API}/ara?` + params.toString());
    const d = await r.json();
    tumVideolar = d.sonuclar || [];
    sonuclariGoster(tumVideolar, q);
  } catch (e) {
    yuklemeyiGizle();
    toast('Arama sırasında hata oluştu', 'error');
  }
}

function sonuclariGizle() {
  document.getElementById('resultsSection').style.display = 'none';
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('loadingState').style.display = 'none';
}

function yuklemeyiGoster() {
  document.getElementById('loadingState').style.display = 'block';
  document.getElementById('resultsSection').style.display = 'none';
  document.getElementById('emptyState').style.display = 'none';
}

function yuklemeyiGizle() {
  document.getElementById('loadingState').style.display = 'none';
}

function sonuclariGoster(sonuclar, q) {
  yuklemeyiGizle();

  if (sonuclar.length === 0) {
    const emptyTitle = document.getElementById('emptyTitle');
    const emptyDesc = document.getElementById('emptyDesc');
    if (isimAramaAktif) {
      emptyTitle.textContent = `"${q}" için sonuç bulunamadı`;
      emptyDesc.textContent = 'Farklı bir yazım deneyin';
    } else {
      emptyTitle.textContent = 'Bu numaraya ait video bulunamadı';
      emptyDesc.textContent = 'Lütfen kayıtlı telefon numaranızı girin';
    }
    document.getElementById('emptyState').style.display = 'block';
    document.getElementById('resultsSection').style.display = 'none';
    return;
  }

  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('resultsSection').style.display = 'block';
  document.getElementById('resultsCount').innerHTML =
    `<span>${sonuclar.length}</span> video bulundu`;

  const grid = document.getElementById('videoGrid');
  grid.innerHTML = '';

  sonuclar.forEach(v => {
    const card = document.createElement('div');
    card.className = 'video-card';
    card.onclick = () => videoAc(v, q);

    const thumbHtml = v.thumbnail_url
      ? `<img src="${escHtml(v.thumbnail_url)}" alt="Thumbnail" loading="lazy"
           onerror="this.parentElement.innerHTML='<div class=video-thumb-placeholder><i class=fas\\ fa-video></i></div>'">`
      : `<div class="video-thumb-placeholder"><i class="fas fa-video"></i></div>`;

    card.innerHTML = `
      <div class="video-thumb">
        ${thumbHtml}
        <div class="play-overlay">
          <div class="play-btn-big"><i class="fas fa-play"></i></div>
        </div>
      </div>
      <div class="video-info">
        <div class="video-owner">${escHtml(v.bagisci_adi)}</div>
        <div class="video-meta">
          <span>${escHtml(v.organizasyon_adi || '')}</span>
          <span class="video-no-badge">${v.video_no}. Video</span>
          ${v.baslik ? `<span>${escHtml(v.baslik)}</span>` : ''}
        </div>
      </div>
    `;
    grid.appendChild(card);
  });
}

// ─── VİDEO AÇ (ID ile) ───────────────────────────────────────────────────────
async function videoIdIleAc(id) {
  let v = tumVideolar.find(x => x.id === id);

  if (!v) {
    try {
      yuklemeyiGoster();
      const r = await fetch(`${API}/video/${id}`);
      if (r.ok) {
        v = await r.json();
        yuklemeyiGizle();
      } else {
        yuklemeyiGizle();
        toast('Video bulunamadı', 'error');
        return;
      }
    } catch (e) {
      yuklemeyiGizle();
      toast('Video yüklenemedi', 'error');
      return;
    }
  }

  videoAc(v, v.bagisci_adi, false);
}

// ─── VİDEO MODAL ─────────────────────────────────────────────────────────────
function videoAc(v, arananIsim, guncelleUrl = true) {
  // Şifre sistemi aktifse ve henüz doğrulanmamışsa önce telefon sor
  if (sifreSistemiAktif && !dogrulanmisTelefon) {
    bekleyenVideo = { v, arananIsim, guncelleUrl };
    sifreModalAc();
    return;
  }
  _videoAcGercek(v, arananIsim, guncelleUrl);
}

function _videoAcGercek(v, arananIsim, guncelleUrl) {
  aktifVideo = v;

  if (guncelleUrl) urlGuncelle(null, v.id);

  document.getElementById('modalTitle').textContent =
    v.baslik || (v.bagisci_adi + ' - Kurban Videosu');
  document.getElementById('modalOwner').textContent = v.bagisci_adi;
  document.getElementById('modalOrg').textContent = v.organizasyon_adi || '';
  document.getElementById('modalVideoNo').textContent = v.video_no + '. Video';

  const video = document.getElementById('modalVideo');
  video.src = v.cloudinary_url;
  video.load();

  document.getElementById('videoModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  fetch(`${API}/izleme-log`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      video_id: v.id,
      aranan_isim: arananIsim || document.getElementById('searchInput').value.trim()
    })
  }).catch(() => {});
}

function modalKapat() {
  const video = document.getElementById('modalVideo');
  video.pause();
  video.src = '';
  document.getElementById('videoModal').classList.add('hidden');
  document.body.style.overflow = '';

  const q = document.getElementById('searchInput').value.trim();
  if (q) {
    history.replaceState({ q }, '', `/videolar/ara?q=${encodeURIComponent(q)}`);
  } else {
    history.replaceState({}, '', '/videolar');
  }

  aktifVideo = null;
}

// ─── ŞİFRE MODALI ────────────────────────────────────────────────────────────
function sifreModalAc() {
  const modal = document.getElementById('sifreModal');
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  document.getElementById('sifreTelefonInput').value = '';
  document.getElementById('sifreHata').textContent = '';
  setTimeout(() => document.getElementById('sifreTelefonInput').focus(), 100);
}

function sifreModalKapat() {
  const modal = document.getElementById('sifreModal');
  if (!modal) return;
  modal.classList.add('hidden');
  document.body.style.overflow = '';
  bekleyenVideo = null;
}

async function sifreDogrula() {
  const input = document.getElementById('sifreTelefonInput');
  const telefon = input.value.trim();
  if (!telefon) {
    document.getElementById('sifreHata').textContent = 'Lütfen telefon numaranızı girin.';
    return;
  }

  const btn = document.getElementById('sifreDogrulaBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Kontrol ediliyor...';
  document.getElementById('sifreHata').textContent = '';

  try {
    const r = await fetch(`${API}/sifre-kontrol`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telefon })
    });
    const d = await r.json();

    if (r.ok && d.ok) {
      dogrulanmisTelefon = telefon;
      document.getElementById('sifreModal').classList.add('hidden');
      document.body.style.overflow = '';

      if (bekleyenVideo) {
        const { v, arananIsim, guncelleUrl } = bekleyenVideo;
        bekleyenVideo = null;
        _videoAcGercek(v, arananIsim, guncelleUrl);
      }
    } else {
      document.getElementById('sifreHata').textContent =
        d.hata || 'Bu numaraya ait kayıt bulunamadı.';
    }
  } catch (e) {
    document.getElementById('sifreHata').textContent = 'Bağlantı hatası, tekrar deneyin.';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-check"></i> Doğrula';
  }
}

// ─── YARDIMCI ─────────────────────────────────────────────────────────────────
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function toast(msg, tip = 'info', sure = 3500) {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${tip}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), sure);
}
