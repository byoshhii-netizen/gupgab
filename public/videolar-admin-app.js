'use strict';

// API prefix
const API = '/api/videolar';
const ADMIN_API = '/api/videolar/admin';

// ─── STATE ────────────────────────────────────────────────────────────────────
let aktifSayfa = 'dashboard';
let organizasyonlar = [];
let bagisciAramaTimeout = null;
let videoAramaTimeout = null;
let aktifOrgId = '';

// ─── INIT ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  // Oturum kontrolü: video kontrol oturumu veya admin oturumu gerekli
  // Server zaten /videolar/kontrol'e erişimi kontrol ediyor,
  // bu sayfa yüklendiyse oturum geçerlidir. Sadece API erişimini test et.
  try {
    const r = await fetch(`${ADMIN_API}/dashboard`);
    if (r.status === 401) {
      window.location.href = '/videolar/kontrol-giris';
      return;
    }
  } catch (_) {}

  await organizasyonlariYukle();
  sayfaGit('dashboard');
});

// ─── SAYFA NAVİGASYON ─────────────────────────────────────────────────────────
function sayfaGit(sayfa) {
  aktifSayfa = sayfa;
  const sayfalar = ['dashboard', 'bagiscilar', 'videolar', 'izleme', 'ayarlar'];
  sayfalar.forEach(s => {
    const el = document.getElementById('page-' + s);
    const nav = document.getElementById('nav-' + s);
    if (el) el.style.display = s === sayfa ? 'block' : 'none';
    if (nav) nav.classList.toggle('active', s === sayfa);
  });
  const basliklar = { dashboard: 'Dashboard', bagiscilar: 'Bağışçılar', videolar: 'Kurban Videoları', izleme: 'İzleme Logları', ayarlar: 'Ayarlar' };
  document.getElementById('topbarTitle').textContent = basliklar[sayfa] || sayfa;
  sidebarKapat();
  if (sayfa === 'dashboard') dashboardYukle();
  else if (sayfa === 'bagiscilar') bagiscilarYukle();
  else if (sayfa === 'videolar') videolarYukle();
  else if (sayfa === 'izleme') izlemeLoglariniYukle();
  else if (sayfa === 'ayarlar') ayarlariYukle();
}

// ─── SIDEBAR MOBILE ───────────────────────────────────────────────────────────
function sidebarAc() {
  document.getElementById('adminSidebar').classList.add('open');
  document.getElementById('sidebarOverlay').classList.add('open');
}
function sidebarKapat() {
  document.getElementById('adminSidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('open');
}

// ─── GLOBAL ORG FİLTRE ───────────────────────────────────────────────────────
function globalOrgDegisti() {
  aktifOrgId = document.getElementById('globalOrgFilter')?.value || '';
  if (aktifSayfa === 'bagiscilar') bagiscilarYukle();
  else if (aktifSayfa === 'videolar') videolarYukle();
  else if (aktifSayfa === 'dashboard') dashboardYukle();
}

// ─── ORGANİZASYONLAR ─────────────────────────────────────────────────────────
async function organizasyonlariYukle() {
  try {
    const r = await fetch(`${API}/organizasyonlar`);
    organizasyonlar = await r.json();
    const sel = document.getElementById('globalOrgFilter');
    if (sel) {
      sel.innerHTML = '<option value="">Tüm organizasyonlar</option>';
      organizasyonlar.forEach(o => {
        const opt = document.createElement('option');
        opt.value = o.id;
        opt.textContent = `${o.ad} (${o.yil})`;
        sel.appendChild(opt);
      });
    }
  } catch (e) {}
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────────
async function dashboardYukle() {
  try {
    const r = await fetch(`${ADMIN_API}/dashboard`);
    const d = await r.json();
    const grid = document.getElementById('statsGrid');
    if (!grid) return;
    grid.innerHTML = `
      <div class="stat-card">
        <div class="stat-card-icon"><i class="fas fa-video"></i></div>
        <div class="stat-card-value">${d.videoSayisi}</div>
        <div class="stat-card-label">Video</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-icon"><i class="fas fa-eye"></i></div>
        <div class="stat-card-value">${d.izlenmeSayisi}</div>
        <div class="stat-card-label">İzlenme</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-icon"><i class="fas fa-search"></i></div>
        <div class="stat-card-value">${d.aramaSayisi}</div>
        <div class="stat-card-label">Arama</div>
      </div>
    `;

    // Varsayılan org seçici
    const orgWrap = document.getElementById('varsayilanOrgWrap');
    if (orgWrap) {
      const sel = document.getElementById('varsayilanOrgSelect');
      if (sel) {
        sel.innerHTML = '<option value="">— Seçilmemiş (en son aktif org) —</option>';
        organizasyonlar.forEach(o => {
          const opt = document.createElement('option');
          opt.value = o.id;
          opt.textContent = `${o.ad} (${o.yil})`;
          sel.appendChild(opt);
        });
        sel.value = d.aktifVideoOrgId || '';
      }
    }

    const sonAramalar = document.getElementById('sonAramalarList');
    if (sonAramalar) {
      if (!d.sonAramalar || d.sonAramalar.length === 0) {
        sonAramalar.innerHTML = '<p style="color:var(--text3); font-size:0.85rem;">Henüz arama yapılmamış</p>';
      } else {
        sonAramalar.innerHTML = d.sonAramalar.map(a => `
          <div style="display:flex; align-items:center; gap:12px; padding:8px 0; border-bottom:1px solid var(--border);">
            <i class="fas fa-search" style="color:var(--text3); width:16px;"></i>
            <span style="flex:1; font-size:0.9rem;">${escHtml(a.aranan_isim || '-')}</span>
            <span style="font-size:0.75rem; color:var(--text3);">${escHtml(a.ip_adresi || '')}</span>
            <span style="font-size:0.75rem; color:var(--text3);">${tarihFormat(a.tarih)}</span>
          </div>
        `).join('');
      }
    }
  } catch (e) {}
}

async function varsayilanOrgKaydet() {
  const orgId = document.getElementById('varsayilanOrgSelect')?.value || '';
  try {
    const r = await fetch(`${ADMIN_API}/aktif-org`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ org_id: orgId || null })
    });
    const d = await r.json();
    if (d.ok) toast('Varsayılan organizasyon kaydedildi', 'success');
    else toast(d.hata || 'Hata', 'error');
  } catch (e) { toast('Bağlantı hatası', 'error'); }
}

// ─── BAĞIŞÇILAR ───────────────────────────────────────────────────────────────
async function bagiscilarYukle() {
  const orgId = aktifOrgId;
  const videoDurum = document.getElementById('bagisciVideoDurum')?.value || '';
  const q = document.getElementById('bagisciArama')?.value?.trim() || '';
  const tbody = document.getElementById('bagisciTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:20px;"><div class="spinner" style="margin:auto;"></div></td></tr>';
  try {
    const params = new URLSearchParams();
    if (orgId) params.set('org_id', orgId);
    if (videoDurum) params.set('video_durum', videoDurum);
    if (q) params.set('q', q);
    const r = await fetch(`${ADMIN_API}/bagiscilar?` + params.toString());
    const bagiscilar = await r.json();
    tbody.innerHTML = '';
    if (bagiscilar.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text3); padding:24px;">Bağışçı bulunamadı</td></tr>';
      return;
    }
    bagiscilar.forEach(b => {
      const tr = document.createElement('tr');
      tr.className = b.video_var ? 'bagisci-row-green' : 'bagisci-row-red';
      tr.innerHTML = `
        <td>
          ${b.video_var
            ? '<span class="dot-green"></span><span class="badge badge-green" style="font-size:0.7rem;">Video Var</span>'
            : '<span class="dot-red"></span><span class="badge badge-red" style="font-size:0.7rem;">Video Yok</span>'
          }
        </td>
        <td style="font-weight:600; color:var(--text)">${escHtml(b.ad)}</td>
        <td style="font-family:monospace; font-size:0.85rem;">${escHtml(b.telefon || '-')}</td>
        <td style="font-size:0.85rem; color:var(--text3)">${escHtml(b.organizasyon_adi || '')}</td>
        <td>
          ${b.video_sayisi > 0
            ? `<span class="video-count-badge">${b.video_sayisi}</span>`
            : '<span style="color:var(--text3)">0</span>'
          }
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--red); padding:24px;">Yükleme hatası</td></tr>';
  }
}

function bagisciAramaDebounce() {
  clearTimeout(bagisciAramaTimeout);
  bagisciAramaTimeout = setTimeout(bagiscilarYukle, 400);
}

function bagisciVideoEkle(bagisciAd, bagisciTel, orgId) {
  sayfaGit('videolar');
  setTimeout(() => videoEkleModal(bagisciAd, bagisciTel, orgId), 100);
}

// ─── VİDEOLAR ─────────────────────────────────────────────────────────────────
async function videolarYukle() {
  const orgId = aktifOrgId;
  const q = document.getElementById('videoArama')?.value?.trim() || '';
  const tbody = document.getElementById('videoTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:20px;"><div class="spinner" style="margin:auto;"></div></td></tr>';
  try {
    const params = new URLSearchParams();
    if (orgId) params.set('org_id', orgId);
    if (q) params.set('q', q);
    const r = await fetch(`${ADMIN_API}/videolar?` + params.toString());
    const videolar = await r.json();
    tbody.innerHTML = '';
    if (videolar.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--text3); padding:24px;">Video bulunamadı</td></tr>';
      return;
    }
    videolar.forEach(v => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          ${v.thumbnail_url
            ? `<img src="${escHtml(v.thumbnail_url)}" style="width:80px; height:50px; object-fit:cover; border-radius:6px; border:1px solid var(--border);" onerror="this.style.display='none'">`
            : `<div style="width:80px; height:50px; background:var(--bg4); border-radius:6px; display:flex; align-items:center; justify-content:center; color:var(--text3);"><i class="fas fa-video"></i></div>`
          }
        </td>
        <td style="font-weight:600; color:var(--text)">${escHtml(v.bagisci_adi)}</td>
        <td style="font-size:0.8rem; color:var(--text3)">${escHtml(v.organizasyon_adi || '')}</td>
        <td>
          <div style="font-size:0.85rem;">${escHtml(v.baslik || '-')}</div>
          ${v.arama_etiketleri ? `<div style="font-size:0.75rem; color:var(--text3); margin-top:2px;">${escHtml(v.arama_etiketleri)}</div>` : ''}
        </td>
        <td><span class="video-no-badge">${v.video_no}. Video</span></td>
        <td style="font-size:0.8rem; color:var(--text3)">${tarihFormat(v.olusturma)}</td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-ghost btn-sm btn-icon" onclick="videoDuzenle(${v.id})" title="Düzenle"><i class="fas fa-edit"></i></button>
            <button class="btn btn-ghost btn-sm btn-icon" onclick="videoLinkKopyala(${v.id})" title="Linki Kopyala"><i class="fas fa-link"></i></button>
            <a href="${escHtml(v.cloudinary_url)}" target="_blank" class="btn btn-ghost btn-sm btn-icon" title="İzle"><i class="fas fa-play"></i></a>
            <button class="btn btn-danger btn-sm btn-icon" onclick="videoSil(${v.id}, '${escHtml(v.cloudinary_public_id)}')" title="Sil"><i class="fas fa-trash"></i></button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--red); padding:24px;">Yükleme hatası</td></tr>';
  }
}

function videoAramaDebounce() {
  clearTimeout(videoAramaTimeout);
  videoAramaTimeout = setTimeout(videolarYukle, 400);
}

// ─── VİDEO EKLE MODAL ────────────────────────────────────────────────────────
let yuklenenVideoData = null;

function videoEkleModal(bagisciAdOnceden, bagisciTelOnceden, orgIdOnceden) {
  const orgOptions = organizasyonlar.map(o =>
    `<option value="${o.id}" ${String(o.id) === String(orgIdOnceden || aktifOrgId) ? 'selected' : ''}>${escHtml(o.ad)} (${o.yil})</option>`
  ).join('');
  modalGoster(`
    <div class="modal-header">
      <div class="modal-title">Video Ekle</div>
      <button class="modal-close" onclick="modalKapat()"><i class="fas fa-times"></i></button>
    </div>
    <div class="modal-body" style="padding:20px;">
      <div class="form-group">
        <label class="form-label">Organizasyon *</label>
        <select class="form-select" id="videoOrgInput" onchange="videoBagisciListeYukle()">${orgOptions}</select>
      </div>
      <div class="form-group">
        <label class="form-label">Bağışçı *</label>
        <select class="form-select" id="videoBagisciInput">
          <option value="">Yükleniyor...</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Video Başlığı <small style="color:var(--text3)">(opsiyonel)</small></label>
        <input type="text" class="form-input" id="videoBaslikInput" placeholder="örn: Büyükbaş Kurban Kesimi">
      </div>
      <div class="form-group">
        <label class="form-label">Arama Etiketleri <small style="color:var(--text3)">(virgülle ayırın)</small></label>
        <input type="text" class="form-input" id="videoEtiketInput" placeholder="örn: ahmet, yılmaz, büyükbaş">
      </div>
      <div class="form-group">
        <label class="form-label">Video Dosyası *</label>
        <div class="upload-area" id="uploadArea" onclick="document.getElementById('videoFileInput').click()" ondragover="dragOver(event)" ondrop="dropVideo(event)">
          <i class="fas fa-cloud-upload-alt"></i>
          <p>Tıklayın veya sürükleyip bırakın</p>
          <small>MP4, MOV, WebM — Maks 500MB</small>
        </div>
        <input type="file" id="videoFileInput" accept="video/*" style="display:none" onchange="videoSecildi(this)">
        <div class="upload-progress" id="uploadProgress">
          <div class="upload-progress-bar" id="uploadProgressBar"></div>
        </div>
        <div id="uploadStatus" style="font-size:0.85rem; color:var(--text3); margin-top:8px;"></div>
      </div>
      <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:16px;">
        <button class="btn btn-ghost" onclick="modalKapat()">İptal</button>
        <button class="btn btn-primary" id="videoKaydetBtn" onclick="videoKaydet()" disabled>
          <i class="fas fa-save"></i> Kaydet
        </button>
      </div>
    </div>
  `);
  videoBagisciListeYukle().then(() => {
    if (bagisciAdOnceden) {
      const sel = document.getElementById('videoBagisciInput');
      if (sel) {
        for (const opt of sel.options) {
          if (opt.textContent.startsWith(bagisciAdOnceden)) { sel.value = opt.value; break; }
        }
      }
    }
  });
}

async function videoBagisciListeYukle() {
  const orgId = document.getElementById('videoOrgInput')?.value;
  const sel = document.getElementById('videoBagisciInput');
  if (!sel) return;
  sel.innerHTML = '<option value="">Yükleniyor...</option>';
  try {
    const r = await fetch(`${ADMIN_API}/bagiscilar?org_id=${orgId || ''}`);
    const liste = await r.json();
    sel.innerHTML = '<option value="">Bağışçı seçin</option>';
    liste.forEach(b => {
      const opt = document.createElement('option');
      opt.value = b.ad; // ad kullanıyoruz (id yok)
      opt.dataset.tel = b.telefon || '';
      opt.dataset.orgId = b.organizasyon_id;
      opt.textContent = b.ad + (b.telefon ? ` (${b.telefon})` : '');
      sel.appendChild(opt);
    });
  } catch (e) {
    sel.innerHTML = '<option value="">Yükleme hatası</option>';
  }
}

function dragOver(e) { e.preventDefault(); document.getElementById('uploadArea').classList.add('drag-over'); }
function dropVideo(e) {
  e.preventDefault();
  document.getElementById('uploadArea').classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) videoSecildiDosya(file);
}

function videoSecildi(input) { if (input.files[0]) videoSecildiDosya(input.files[0]); }

function videoSecildiDosya(file) {
  const status = document.getElementById('uploadStatus');
  const area = document.getElementById('uploadArea');
  if (!file.type.startsWith('video/')) { toast('Sadece video dosyası yükleyebilirsiniz', 'error'); return; }
  if (file.size > 500 * 1024 * 1024) { toast('Dosya 500MB\'dan büyük olamaz', 'error'); return; }
  area.innerHTML = `<i class="fas fa-file-video" style="color:var(--accent)"></i><p style="color:var(--accent)">${escHtml(file.name)}</p><small>${(file.size/1024/1024).toFixed(1)} MB</small>`;
  status.textContent = 'Yüklemeye hazır. "Kaydet" butonuna basın.';
  yuklenenVideoData = file;
  document.getElementById('videoKaydetBtn').disabled = false;
}

async function videoKaydet() {
  const sel = document.getElementById('videoBagisciInput');
  const bagisciAd = sel?.value;
  const bagisciTel = sel?.options[sel.selectedIndex]?.dataset?.tel || '';
  const orgId = document.getElementById('videoOrgInput')?.value || sel?.options[sel.selectedIndex]?.dataset?.orgId || aktifOrgId;
  const baslik = document.getElementById('videoBaslikInput')?.value?.trim();
  const etiketler = document.getElementById('videoEtiketInput')?.value?.trim();
  if (!bagisciAd) { toast('Bağışçı seçin', 'error'); return; }
  if (!yuklenenVideoData) { toast('Video dosyası seçin', 'error'); return; }

  const btn = document.getElementById('videoKaydetBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Yükleniyor...';

  const progress = document.getElementById('uploadProgress');
  const progressBar = document.getElementById('uploadProgressBar');
  const status = document.getElementById('uploadStatus');
  progress.style.display = 'block';

  try {
    const formData = new FormData();
    formData.append('video', yuklenenVideoData);

    const xhr = new XMLHttpRequest();
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        const pct = Math.round(e.loaded / e.total * 100);
        progressBar.style.width = pct + '%';
        status.textContent = `Yükleniyor... %${pct}`;
      }
    };

    const uploadResult = await new Promise((resolve, reject) => {
      xhr.onload = () => {
        try { resolve(JSON.parse(xhr.responseText)); } catch (e) { reject(new Error('Yanıt parse hatası')); }
      };
      xhr.onerror = () => reject(new Error('Ağ hatası'));
      xhr.open('POST', '/api/medya/upload');
      xhr.send(formData);
    });

    if (uploadResult.hata) throw new Error(uploadResult.hata);

    status.textContent = 'Video yüklendi, kaydediliyor...';
    progressBar.style.width = '100%';

    const r = await fetch(`${ADMIN_API}/videolar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizasyon_id: orgId,
        bagisci_adi: bagisciAd,
        bagisci_telefon: bagisciTel || null,
        baslik: baslik || null,
        arama_etiketleri: etiketler || null,
        cloudinary_url: uploadResult.url,
        cloudinary_public_id: uploadResult.public_id,
        thumbnail_url: uploadResult.thumbnail_url || null,
        sure: uploadResult.duration || 0,
        boyut: uploadResult.bytes || 0,
      })
    });
    const d = await r.json();
    if (d.ok) {
      toast('Video başarıyla eklendi!', 'success');
      yuklenenVideoData = null;
      modalKapat();
      videolarYukle();
      bagiscilarYukle();
    } else {
      throw new Error(d.hata || 'Kayıt hatası');
    }
  } catch (e) {
    toast('Hata: ' + e.message, 'error');
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-save"></i> Kaydet';
    progress.style.display = 'none';
  }
}

function videoDuzenle(id) {
  fetch(`${ADMIN_API}/videolar`).then(r => r.json()).then(liste => {
    const v = liste.find(x => x.id === id);
    if (!v) return;
    modalGoster(`
      <div class="modal-header">
        <div class="modal-title">Video Düzenle</div>
        <button class="modal-close" onclick="modalKapat()"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body" style="padding:20px;">
        <div class="form-group">
          <label class="form-label">Başlık</label>
          <input type="text" class="form-input" id="videoBaslikInput" value="${escHtml(v.baslik || '')}">
        </div>
        <div class="form-group">
          <label class="form-label">Arama Etiketleri</label>
          <input type="text" class="form-input" id="videoEtiketInput" value="${escHtml(v.arama_etiketleri || '')}">
        </div>
        <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:16px;">
          <button class="btn btn-ghost" onclick="modalKapat()">İptal</button>
          <button class="btn btn-primary" onclick="videoGuncelle(${id})"><i class="fas fa-save"></i> Güncelle</button>
        </div>
      </div>
    `);
  });
}

async function videoGuncelle(id) {
  const baslik = document.getElementById('videoBaslikInput')?.value?.trim();
  const etiketler = document.getElementById('videoEtiketInput')?.value?.trim();
  try {
    const r = await fetch(`${ADMIN_API}/videolar/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baslik, arama_etiketleri: etiketler })
    });
    const d = await r.json();
    if (d.ok) { toast('Güncellendi', 'success'); modalKapat(); videolarYukle(); }
    else toast(d.hata || 'Hata', 'error');
  } catch (e) { toast('Bağlantı hatası', 'error'); }
}

async function videoSil(id, publicId) {
  if (!confirm('Bu videoyu silmek istediğinizden emin misiniz? Cloudinary\'den de silinecek.')) return;
  try {
    const r = await fetch(`${ADMIN_API}/videolar/${id}`, { method: 'DELETE' });
    const d = await r.json();
    if (!d.ok) { toast(d.hata || 'Silme hatası', 'error'); return; }
    if (publicId) {
      await fetch('/api/medya/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ public_id: publicId, resource_type: 'video' })
      });
    }
    toast('Video silindi', 'success');
    videolarYukle();
    bagiscilarYukle();
  } catch (e) { toast('Bağlantı hatası', 'error'); }
}

function videoLinkKopyala(videoId) {
  const link = `${window.location.origin}/videolar/video/${videoId}`;
  navigator.clipboard.writeText(link).then(() => {
    toast('Link kopyalandı: ' + link, 'success', 4000);
  }).catch(() => {
    const inp = document.createElement('input');
    inp.value = link;
    document.body.appendChild(inp);
    inp.select();
    document.execCommand('copy');
    document.body.removeChild(inp);
    toast('Link kopyalandı', 'success');
  });
}

// ─── İZLEME LOGLARI ──────────────────────────────────────────────────────────
async function izlemeLoglariniYukle() {
  const tbody = document.getElementById('izlemeTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:20px;"><div class="spinner" style="margin:auto;"></div></td></tr>';
  const tur = document.getElementById('izlemeTurFilter')?.value || '';
  try {
    const params = new URLSearchParams({ limit: 300 });
    if (tur === 'izleme') params.set('sadece_izleme', '1');
    if (tur === 'arama')  params.set('sadece_arama', '1');
    const r = await fetch(`${ADMIN_API}/izleme-loglari?` + params.toString());
    const loglar = await r.json();
    tbody.innerHTML = '';
    if (loglar.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text3); padding:24px;">Henüz log yok</td></tr>';
      return;
    }
    loglar.forEach(l => {
      const isIzleme = !!l.video_id;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="font-size:0.8rem; color:var(--text3); white-space:nowrap;">${tarihFormat(l.tarih)}</td>
        <td style="font-weight:500;">${escHtml(l.aranan_isim || '-')}</td>
        <td style="font-size:0.85rem;">
          ${l.bagisci_adi ? `<strong>${escHtml(l.bagisci_adi)}</strong>` : ''}
          ${l.video_baslik ? `<span style="color:var(--text3)"> — ${escHtml(l.video_baslik)}</span>` : ''}
          ${!l.bagisci_adi && !l.video_baslik ? '<span style="color:var(--text3)">-</span>' : ''}
        </td>
        <td style="font-family:monospace; font-size:0.8rem; color:var(--text3);">${escHtml(l.ip_adresi || '-')}</td>
        <td><span class="badge ${isIzleme ? 'badge-green' : 'badge-yellow'}">${isIzleme ? 'İzleme' : 'Arama'}</span></td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--red); padding:24px;">Yükleme hatası</td></tr>';
  }
}

// ─── AYARLAR ─────────────────────────────────────────────────────────────────
async function ayarlariYukle() {
  try {
    const r = await fetch(`${ADMIN_API}/ayarlar`);
    const d = await r.json();
    const sifreToggle = document.getElementById('sifreSistemiToggle');
    const isimToggle = document.getElementById('isimAramaToggle');
    if (sifreToggle) sifreToggle.checked = d.sifre_sistemi_aktif === '1';
    if (isimToggle) isimToggle.checked = d.isim_arama_aktif !== '0'; // varsayılan açık

    // Varsayılan org seçici (ayarlar sayfasındaki)
    const sel = document.getElementById('varsayilanOrgSelectAyarlar');
    if (sel) {
      sel.innerHTML = '<option value="">— Seçilmemiş (en son aktif org) —</option>';
      organizasyonlar.forEach(o => {
        const opt = document.createElement('option');
        opt.value = o.id;
        opt.textContent = `${o.ad} (${o.yil})`;
        sel.appendChild(opt);
      });
      sel.value = d.aktif_video_org_id || '';
    }
  } catch (e) {}
}

let ayarKaydetTimeout = null;
async function ayarKaydet() {
  const sifreToggle = document.getElementById('sifreSistemiToggle');
  const isimToggle = document.getElementById('isimAramaToggle');
  const durum = document.getElementById('ayarKaydetDurum');
  if (durum) durum.textContent = 'Kaydediliyor...';
  clearTimeout(ayarKaydetTimeout);
  ayarKaydetTimeout = setTimeout(async () => {
    try {
      const r = await fetch(`${ADMIN_API}/ayarlar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sifre_sistemi_aktif: sifreToggle?.checked,
          isim_arama_aktif: isimToggle?.checked,
        })
      });
      const d = await r.json();
      if (d.ok) {
        if (durum) { durum.textContent = '✓ Kaydedildi'; setTimeout(() => { if (durum) durum.textContent = ''; }, 2000); }
      } else {
        if (durum) durum.textContent = 'Hata: ' + (d.hata || 'Bilinmeyen');
      }
    } catch (e) {
      if (durum) durum.textContent = 'Bağlantı hatası';
    }
  }, 300);
}

async function varsayilanOrgKaydetAyarlar() {
  const orgId = document.getElementById('varsayilanOrgSelectAyarlar')?.value || '';
  try {
    const r = await fetch(`${ADMIN_API}/aktif-org`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ org_id: orgId || null })
    });
    const d = await r.json();
    if (d.ok) toast('Varsayılan organizasyon kaydedildi', 'success');
    else toast(d.hata || 'Hata', 'error');
  } catch (e) { toast('Bağlantı hatası', 'error'); }
}

// ─── ÇIKIŞ ───────────────────────────────────────────────────────────────────
async function kontrolCikis() {
  try {
    await fetch('/api/videolar-kontrol/cikis', { method: 'POST' });
  } catch (_) {}
  window.location.href = '/videolar/kontrol-giris';
}

// ─── MODAL ────────────────────────────────────────────────────────────────────
function modalGoster(icerik) {
  const container = document.getElementById('modalContainer');
  container.innerHTML = `
    <div class="modal-overlay" id="aktifModal" onclick="modalDisiTikla(event)">
      <div class="modal-box">${icerik}</div>
    </div>
  `;
}

function modalDisiTikla(e) {
  if (e.target.id === 'aktifModal') modalKapat();
}

function modalKapat() {
  const container = document.getElementById('modalContainer');
  container.innerHTML = '';
  yuklenenVideoData = null;
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') modalKapat();
});

// ─── YARDIMCI ─────────────────────────────────────────────────────────────────
function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function tarihFormat(tarih) {
  if (!tarih) return '-';
  try {
    const d = new Date(tarih);
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' ' + d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return tarih; }
}

function toast(msg, tip = 'info', sure = 3500) {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${tip}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), sure);
}
