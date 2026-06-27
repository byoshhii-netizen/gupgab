/* ═══════════════════════════════════════════════════════════════
   DEFTERDAR — SÜPER ADMIN PANEL  v3.5
   ═══════════════════════════════════════════════════════════════ */

// ── API ────────────────────────────────────────────────────────
async function api(method, url, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch('/api/admin' + url, opts);
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) {
    window.location.href = '/admin-giris';
    throw new Error('Yetkisiz');
  }
  if (!r.ok) throw new Error(d.hata || 'Sunucu hatası');
  return d;
}

// ── HTML ESCAPE ────────────────────────────────────────────────
function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── TOAST ──────────────────────────────────────────────────────
function toast(msg, type = 'success') {
  const wrap = document.getElementById('toast-wrap');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = `adm-toast ${type}`;
  const icons = { success: 'circle-check', error: 'circle-xmark', info: 'circle-info' };
  el.innerHTML = `<i class="fa-solid fa-${icons[type]||'circle-check'}"></i> ${msg}`;
  wrap.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

// ── MODAL ──────────────────────────────────────────────────────
function openModal(title, html, large = false) {
  const box = document.getElementById('modal-box');
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  box.className = large ? 'adm-modal lg' : 'adm-modal';
  document.getElementById('modal-overlay').classList.remove('hidden');
}
function closeModal() { document.getElementById('modal-overlay').classList.add('hidden'); }
function closeModalOutside(e) { if (e.target.id === 'modal-overlay') closeModal(); }

// ── SIDEBAR TOGGLE ─────────────────────────────────────────────
function toggleSidebar() {
  const sb = document.getElementById('adm-sidebar');
  sb.classList.toggle('collapsed');
}
function closeSidebar() {
  document.getElementById('adm-sidebar').classList.add('collapsed');
}

// ── CLOCK ──────────────────────────────────────────────────────
function startClock() {
  const el = document.getElementById('adm-clock');
  if (!el) return;
  const tick = () => {
    const now = new Date();
    el.textContent = now.toLocaleString('tr-TR', { weekday:'short', year:'numeric', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit' });
  };
  tick();
  setInterval(tick, 1000);
}

// ── NAV ────────────────────────────────────────────────────────
function showPage(page) {
  document.querySelectorAll('.adm-nav-item[data-page]').forEach(el =>
    el.classList.toggle('active', el.dataset.page === page));
  const m = document.getElementById('adm-main');
  m.innerHTML = `<div class="adm-empty"><i class="fa-solid fa-spinner fa-spin"></i><p>Yükleniyor...</p></div>`;

  const pages = {
    'dashboard':         renderDashboard,
    'sistem-durumu':     renderSistemDurumu,
    'kullanicilar':      renderKullanicilar,
    'kullanici-verileri':renderKullaniciVerileri,
    'aktivasyon-kodlar': renderAktivasyonKodlar,
    'organizasyonlar':   renderOrganizasyonlar,
    'kurbanlar':         renderKurbanlar,
    'bagiscilar':        renderBagiscilar,
    'destek-talepleri':  renderDestekTalepleri,
    'feature-flags':     renderFeatureFlags,
    'kategoriler':       renderKategoriler,
    'kasa-kalemleri':    renderKasaKalemleri,
    'sifreler':          renderSifreler,
    'logo-ayar':         renderLogoAyar,
    'sistem-modu':       renderSistemModu,
    'audit-log':         renderAuditLog,
    'yedek':             renderYedekYonetimi,
    'yazdirma-ayarlari': renderYazdirmaAyarlari,
  };

  if (pages[page]) pages[page]();
  else m.innerHTML = `<div class="adm-empty"><i class="fa-solid fa-hammer"></i><p>Geliştiriliyor...</p></div>`;
}

// ── ÇIKIŞ ─────────────────────────────────────────────────────
async function adminCikis() {
  try { await fetch('/api/auth/admin-cikis', { method: 'POST' }); } catch(e) {}
  window.location.href = '/admin-giris';
}

// ── DESTEK BADGE ──────────────────────────────────────────────
async function updateDestekBadge() {
  try {
    const list = await api('GET', '/destek-talepleri');
    const bekleyen = list.filter(t => t.durum === 'bekliyor').length;
    const b = document.getElementById('destek-badge');
    const ab = document.getElementById('adm-alert-badge');
    if (b) { b.textContent = bekleyen; b.style.display = bekleyen > 0 ? 'inline-flex' : 'none'; }
    if (ab) {
      document.getElementById('adm-alert-count').textContent = bekleyen;
      ab.style.display = bekleyen > 0 ? 'flex' : 'none';
    }
  } catch(e) {}
}

// ═══════════════════════════════════════════════════════════════
// DASHBOARD
// ═══════════════════════════════════════════════════════════════
async function renderDashboard() {
  const m = document.getElementById('adm-main');
  try {
    const stats = await api('GET', '/istatistikler');
    const tarih = new Date().toLocaleDateString('tr-TR', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title">
          <div class="adm-page-icon"><i class="fa-solid fa-gauge-high"></i></div>
          Dashboard
          <span style="font-size:13px;color:var(--adm-text3);font-weight:400">${tarih}</span>
        </div>
        <button class="adm-btn adm-btn-secondary" onclick="renderDashboard()">
          <i class="fa-solid fa-rotate"></i> Yenile
        </button>
      </div>

      <div class="adm-stats-grid">
        ${statCard(stats.kullanici_sayisi||0, 'Kullanıcı', 'fa-users', '#3b82f6')}
        ${statCard(stats.organizasyon_sayisi||0, 'Organizasyon', 'fa-layer-group', '#10b981')}
        ${statCard(stats.kurban_sayisi||0, 'Kurban', 'fa-cow', '#f59e0b')}
        ${statCard(stats.bagisci_sayisi||0, 'Bağışçı', 'fa-heart', '#8b5cf6')}
        ${statCard(stats.bekleyen_destek||0, 'Destek Talebi', 'fa-headset', '#ef4444')}
        ${statCard(stats.pro_kullanici||0, 'Pro Kullanıcı', 'fa-crown', '#f59e0b')}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px">
        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-users"></i> Son Kayıt Olan Kullanıcılar</div>
          <div class="adm-card-body" style="padding:0">
            ${(stats.son_kullanicilar || []).length === 0
              ? '<div class="adm-empty" style="padding:30px"><i class="fa-solid fa-inbox"></i><p>Kayıt yok</p></div>'
              : (stats.son_kullanicilar||[]).map(u => `
                <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid var(--adm-border)">
                  <div style="display:flex;align-items:center;gap:10px">
                    <div class="adm-avatar" style="background:linear-gradient(135deg,#1e3a5f,#2563eb)">${(u.kullanici_adi||'?')[0].toUpperCase()}</div>
                    <div>
                      <div style="font-weight:700;font-size:13px">${esc(u.kullanici_adi)}</div>
                      <div style="font-size:11px;color:var(--adm-text3)">${esc(u.email)}</div>
                    </div>
                  </div>
                  <div style="font-size:11px;color:var(--adm-text3)">${new Date(u.olusturma).toLocaleDateString('tr-TR')}</div>
                </div>`).join('')}
          </div>
        </div>

        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-headset" style="color:var(--adm-red)"></i> Bekleyen Destek Talepleri</div>
          <div class="adm-card-body" style="padding:0">
            ${(stats.son_talepler || []).length === 0
              ? '<div class="adm-empty" style="padding:30px"><i class="fa-solid fa-check" style="color:var(--adm-green)"></i><p>Bekleyen talep yok ✓</p></div>'
              : (stats.son_talepler||[]).map(t => `
                <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid var(--adm-border)">
                  <div style="flex:1;min-width:0">
                    <div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.baslik)}</div>
                    <div style="font-size:11px;color:var(--adm-text3)">${esc(t.kullanici_adi||'-')}</div>
                  </div>
                  <span class="adm-badge adm-badge-yellow">Bekliyor</span>
                </div>`).join('')}
          </div>
        </div>
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><i class="fa-solid fa-triangle-exclamation"></i><p>${esc(e.message)}</p></div>`;
  }
}

function statCard(val, label, icon, color) {
  return `
    <div class="adm-stat" style="border-top:2px solid ${color}">
      <div class="adm-stat-val" style="color:${color}">${val}</div>
      <div class="adm-stat-lbl"><i class="fa-solid ${icon}" style="color:${color}"></i>${label}</div>
      <i class="fa-solid ${icon} adm-stat-bg-icon"></i>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════
// SİSTEM DURUMU
// ═══════════════════════════════════════════════════════════════
async function renderSistemDurumu() {
  const m = document.getElementById('adm-main');
  try {
    const [mod, yedekAyar] = await Promise.all([
      api('GET', '/sistem-modu').catch(() => ({ mod: 'acik', not: '' })),
      api('GET', '/otomatik-yedek-ayar').catch(() => ({ aktif: true, dakika: 10 }))
    ]);
    const uptime = Math.floor(process?.uptime?.() || 0);
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title">
          <div class="adm-page-icon"><i class="fa-solid fa-server"></i></div>
          Sistem Durumu
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-circle-check" style="color:var(--adm-green)"></i> Bileşen Durumları</div>
          <div class="adm-card-body">
            ${sysRow('Web Sunucu', true, 'Express.js')}
            ${sysRow('Veritabanı', true, 'SQLite / Postgres')}
            ${sysRow('Oturum Sistemi', true, 'express-session')}
            ${sysRow('Dosya Yüklemeleri', true, 'Multer')}
            ${sysRow('Otomatik Yedek', yedekAyar.aktif, yedekAyar.aktif ? `Her ${yedekAyar.dakika} dakika` : 'Pasif')}
          </div>
        </div>

        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-sliders"></i> Hızlı Sistem Ayarları</div>
          <div class="adm-card-body">
            <div class="adm-form-group">
              <label>Sistem Modu</label>
              <select id="sys-mod" style="background:var(--adm-bg3);border:1px solid var(--adm-border2);border-radius:9px;padding:10px 13px;color:var(--adm-text);font-size:13px;width:100%">
                <option value="acik"   ${mod.mod==='acik'   ?'selected':''}>🟢 Açık — Normal çalışma</option>
                <option value="bakim"  ${mod.mod==='bakim'  ?'selected':''}>🟡 Bakım Modu</option>
                <option value="kapali" ${mod.mod==='kapali' ?'selected':''}>🔴 Kapalı — Erişim Yok</option>
              </select>
            </div>
            <div class="adm-form-group">
              <label>Sistem Notu (Bakım mesajı)</label>
              <input id="sys-not" value="${esc(mod.not||'')}" placeholder="Bakım süresi, açıklama..."/>
            </div>
            <button class="adm-btn adm-btn-primary" onclick="sistemModKaydet()">
              <i class="fa-solid fa-floppy-disk"></i> Kaydet
            </button>
          </div>
        </div>

        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-clock"></i> Otomatik Yedek Ayarı</div>
          <div class="adm-card-body">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
              <span style="font-size:14px;font-weight:600">Otomatik Yedek Aktif</span>
              <label class="adm-toggle">
                <input type="checkbox" id="oto-yedek-aktif" ${yedekAyar.aktif?'checked':''}/>
                <span class="adm-toggle-slider"></span>
              </label>
            </div>
            <div class="adm-form-group">
              <label>Yedek Aralığı (Dakika)</label>
              <input type="number" id="oto-yedek-dk" value="${yedekAyar.dakika}" min="1" max="1440"/>
            </div>
            <button class="adm-btn adm-btn-success" onclick="otoYedekAyarKaydet()">
              <i class="fa-solid fa-floppy-disk"></i> Kaydet
            </button>
          </div>
        </div>
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

function sysRow(label, ok, sub) {
  return `
    <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--adm-border)">
      <div>
        <div style="font-weight:600;font-size:13px">${label}</div>
        <div style="font-size:11px;color:var(--adm-text3)">${sub}</div>
      </div>
      <span class="adm-badge ${ok?'adm-badge-green':'adm-badge-red'}">${ok?'Çevrimiçi':'Pasif'}</span>
    </div>`;
}

async function sistemModKaydet() {
  try {
    await api('POST', '/sistem-modu', { mod: document.getElementById('sys-mod').value, not: document.getElementById('sys-not').value });
    toast('Sistem modu güncellendi');
  } catch(e) { toast(e.message, 'error'); }
}

async function otoYedekAyarKaydet() {
  try {
    await api('POST', '/otomatik-yedek-ayar', { aktif: document.getElementById('oto-yedek-aktif').checked, dakika: parseInt(document.getElementById('oto-yedek-dk').value) });
    toast('Yedek ayarı güncellendi');
  } catch(e) { toast(e.message, 'error'); }
}

// ═══════════════════════════════════════════════════════════════
// KULLANICILAR
// ═══════════════════════════════════════════════════════════════
const PLAN_RENK  = { demo:'#64748b', pro:'#3b82f6', plus:'#f59e0b' };
const PLAN_LABEL = { demo:'Demo', pro:'Pro', plus:'Plus+' };

async function renderKullanicilar() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/kullanicilar-detay');
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title">
          <div class="adm-page-icon"><i class="fa-solid fa-users"></i></div>
          Kullanıcılar
          <span style="font-size:13px;color:var(--adm-text3);font-weight:400">${list.length} kayıt</span>
        </div>
        <div style="display:flex;gap:10px">
          <div class="adm-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input id="kul-ara" placeholder="Ara..." oninput="kulAra(this.value)"/>
          </div>
          <button class="adm-btn adm-btn-primary" onclick="modalYeniKullanici()">
            <i class="fa-solid fa-plus"></i> Yeni Kullanıcı
          </button>
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-table-wrap">
          <table class="adm-table" id="kul-table">
            <thead><tr>
              <th>#</th><th>Kullanıcı</th><th>Plan</th><th>Kuruluş Tipi</th>
              <th>Dernek</th><th>Kayıt IP</th><th>Son Giriş</th><th>Kayıt Tarihi</th><th>İşlem</th>
            </tr></thead>
            <tbody id="kul-tbody">
              ${list.map((u,i) => kulRow(u,i)).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
    window._kulList = list;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

function kulRow(u, i) {
  let moduller = {};
  try { moduller = JSON.parse(u.aktif_moduller||'{}'); } catch(e) {}
  const dernekAktif = moduller.dernek === true;
  const plan = u.plan || 'demo';
  const renk = PLAN_RENK[plan] || '#64748b';
  return `<tr data-kul="${esc(u.kullanici_adi).toLowerCase()}">
    <td style="color:var(--adm-text3)">${i+1}</td>
    <td>
      <div style="display:flex;align-items:center;gap:10px">
        <div class="adm-avatar" style="background:${renk}22;color:${renk};border:1px solid ${renk}44">${(u.kullanici_adi||'?')[0].toUpperCase()}</div>
        <div>
          <div style="font-weight:700;font-size:13px">${esc(u.kullanici_adi)}</div>
          <div style="font-size:11px;color:var(--adm-text3)">${esc(u.email)}</div>
        </div>
      </div>
    </td>
    <td>
      <div style="display:flex;align-items:center;gap:6px">
        <span class="adm-badge" style="background:${renk}18;color:${renk};border:1px solid ${renk}40">${PLAN_LABEL[plan]||plan}</span>
        <select onchange="planDegistir(${u.id},this.value)" style="background:none;border:none;color:var(--adm-text3);font-size:11px;cursor:pointer;font-family:inherit;padding:0">
          <option value="">↕</option>
          <option value="demo">Demo</option>
          <option value="pro">Pro</option>
          <option value="plus">Plus+</option>
        </select>
      </div>
    </td>
    <td style="font-size:11px;color:var(--adm-text3)">${(u.kurulus_tipi||'—').split(',').join(', ')}</td>
    <td>
      <div onclick="dernekToggle(${u.id},${!dernekAktif},this)" style="width:38px;height:20px;border-radius:10px;background:${dernekAktif?'#10b981':'var(--adm-bg4)'};position:relative;cursor:pointer;transition:background .2s">
        <div style="position:absolute;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .2s;left:${dernekAktif?'19px':'2px'};box-shadow:0 1px 3px rgba(0,0,0,.3)"></div>
      </div>
    </td>
    <td style="font-size:11px;color:var(--adm-text3);font-family:monospace">${u.kayit_ip||'—'}</td>
    <td style="font-size:11px;color:var(--adm-text3)">${u.son_giris?new Date(u.son_giris).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—'}</td>
    <td style="font-size:11px;color:var(--adm-text3)">${new Date(u.olusturma).toLocaleDateString('tr-TR')}</td>
    <td>
      <div style="display:flex;gap:4px">
        <button class="adm-btn adm-btn-secondary adm-btn-sm" onclick="modalKullaniciBilgi(${u.id})" title="Detay"><i class="fa-solid fa-eye"></i></button>
        <button class="adm-btn adm-btn-warning adm-btn-sm" onclick="modalSifreSifirla(${u.id},'${esc(u.kullanici_adi)}')" title="Şifre sıfırla"><i class="fa-solid fa-key"></i></button>
        <button class="adm-btn adm-btn-danger adm-btn-sm" onclick="kulSil(${u.id},'${esc(u.kullanici_adi)}')" title="Sil"><i class="fa-solid fa-trash"></i></button>
      </div>
    </td>
  </tr>`;
}

function kulAra(q) {
  q = q.toLowerCase();
  document.querySelectorAll('#kul-tbody tr').forEach(tr => {
    tr.style.display = tr.dataset.kul?.includes(q) ? '' : 'none';
  });
}

async function planDegistir(id, plan) {
  if (!plan) return;
  try {
    await api('POST', `/kullanici/${id}/plan`, { plan });
    toast(`Plan → ${plan}`);
    renderKullanicilar();
  } catch(e) { toast(e.message,'error'); }
}

async function dernekToggle(id, yeniDeger, el) {
  try {
    await api('POST', `/kullanici/${id}/dernek-toggle`, { dernek_aktif: yeniDeger });
    toast('Dernek özelliği ' + (yeniDeger?'açıldı':'kapatıldı'));
    renderKullanicilar();
  } catch(e) { toast(e.message,'error'); }
}

function modalYeniKullanici() {
  openModal('Yeni Kullanıcı Ekle', `
    <div class="adm-form-grid">
      <div class="adm-form-group"><label>Kullanıcı Adı *</label><input id="nk-ad" placeholder="kullanici_adi"/></div>
      <div class="adm-form-group"><label>E-posta *</label><input id="nk-email" type="email" placeholder="mail@ornek.com"/></div>
      <div class="adm-form-group"><label>Şifre *</label><input id="nk-sifre" type="password" placeholder="Min. 6 karakter"/></div>
      <div class="adm-form-group"><label>Plan</label>
        <select id="nk-plan">
          <option value="demo">Demo</option>
          <option value="pro">Pro</option>
          <option value="plus">Plus+</option>
        </select>
      </div>
    </div>
    <div class="adm-form-actions">
      <button class="adm-btn adm-btn-secondary" onclick="closeModal()">İptal</button>
      <button class="adm-btn adm-btn-primary" onclick="yeniKullanici()"><i class="fa-solid fa-floppy-disk"></i> Kaydet</button>
    </div>`);
}

async function yeniKullanici() {
  const kullanici_adi = document.getElementById('nk-ad')?.value?.trim();
  const email = document.getElementById('nk-email')?.value?.trim();
  const sifre = document.getElementById('nk-sifre')?.value;
  const plan = document.getElementById('nk-plan')?.value;
  if (!kullanici_adi||!email||!sifre) return toast('Tüm alanlar zorunlu','error');
  try {
    await api('POST', '/kullanici-ekle', { kullanici_adi, email, sifre, plan });
    closeModal(); toast('Kullanıcı eklendi');
    renderKullanicilar();
  } catch(e) { toast(e.message,'error'); }
}

async function kulSil(id, ad) {
  if (!confirm(`"${ad}" kullanıcısı ve tüm verileri silinecek. Emin misiniz?`)) return;
  try {
    await api('DELETE', `/kullanici/${id}`);
    toast('Kullanıcı silindi');
    renderKullanicilar();
  } catch(e) { toast(e.message,'error'); }
}

async function modalKullaniciBilgi(id) {
  try {
    const d = await api('GET', `/kullanici/${id}/detay`);
    openModal(`${esc(d.kullanici_adi)} — Detay`, `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:18px">
        ${miniStat(d.org_sayisi||0,'Organizasyon','#3b82f6')}
        ${miniStat(d.kurban_sayisi||0,'Kurban','#f59e0b')}
        ${miniStat(d.bagisci_sayisi||0,'Bağışçı','#8b5cf6')}
        ${miniStat(d.destek_sayisi||0,'Destek Talebi','#10b981')}
      </div>
      <div style="background:var(--adm-bg3);border-radius:10px;padding:14px;font-size:13px;line-height:2">
        <div><b>E-posta:</b> ${esc(d.email)}</div>
        <div><b>Plan:</b> <span class="adm-badge adm-badge-blue">${esc(d.plan||'demo')}</span></div>
        <div><b>Kuruluş:</b> ${esc(d.kurulus_tipi||'—')}</div>
        <div><b>Kayıt:</b> ${new Date(d.olusturma).toLocaleString('tr-TR')}</div>
        <div><b>Son Giriş:</b> ${d.son_giris?new Date(d.son_giris).toLocaleString('tr-TR'):'—'}</div>
        <div><b>Kayıt IP:</b> <code>${esc(d.kayit_ip||'—')}</code></div>
      </div>
      <div class="adm-form-actions">
        <button class="adm-btn adm-btn-secondary" onclick="closeModal()">Kapat</button>
        <button class="adm-btn adm-btn-primary" onclick="modalSifreSifirla(${id},'${esc(d.kullanici_adi)}')"><i class="fa-solid fa-key"></i> Şifre Sıfırla</button>
      </div>`);
  } catch(e) { toast(e.message,'error'); }
}

function modalSifreSifirla(id, ad) {
  openModal(`Şifre Sıfırla — ${esc(ad)}`, `
    <div class="adm-form-group"><label>Yeni Şifre *</label><input id="ss-sifre" type="password" placeholder="Min. 6 karakter"/></div>
    <div class="adm-form-actions">
      <button class="adm-btn adm-btn-secondary" onclick="closeModal()">İptal</button>
      <button class="adm-btn adm-btn-warning" onclick="sifreSifirlaKaydet(${id})"><i class="fa-solid fa-key"></i> Sıfırla</button>
    </div>`);
}

async function sifreSifirlaKaydet(id) {
  const yeni_sifre = document.getElementById('ss-sifre')?.value;
  if (!yeni_sifre || yeni_sifre.length < 6) return toast('En az 6 karakter girin','error');
  try {
    await api('POST', `/kullanici/${id}/sifre-sifirla`, { yeni_sifre });
    closeModal(); toast('Şifre sıfırlandı');
  } catch(e) { toast(e.message,'error'); }
}

function miniStat(val, label, color) {
  return `<div style="background:var(--adm-bg4);border-radius:9px;padding:12px;text-align:center">
    <div style="font-size:22px;font-weight:800;color:${color}">${val}</div>
    <div style="font-size:11px;color:var(--adm-text3)">${label}</div>
  </div>`;
}

// ═══════════════════════════════════════════════════════════════
// KULLANICI VERİLERİ
// ═══════════════════════════════════════════════════════════════
async function renderKullaniciVerileri() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/kullanicilar');
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-database"></i></div>Kullanıcı Verileri</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:16px">
        ${list.map(u => `
          <div class="adm-card">
            <div class="adm-card-body">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
                <div style="display:flex;align-items:center;gap:12px">
                  <div class="adm-avatar" style="background:linear-gradient(135deg,#1e3a5f,#2563eb)">${(u.kullanici_adi||'?')[0].toUpperCase()}</div>
                  <div>
                    <div style="font-weight:700">${esc(u.kullanici_adi)}</div>
                    <div style="font-size:12px;color:var(--adm-text3)">${esc(u.email)}</div>
                  </div>
                </div>
                <div style="display:flex;gap:8px">
                  <button class="adm-btn adm-btn-secondary adm-btn-sm" onclick="adminExcelIndir(${u.id},'${esc(u.kullanici_adi)}')"><i class="fa-solid fa-file-excel"></i> Excel</button>
                  <button class="adm-btn adm-btn-primary adm-btn-sm" onclick="adminYedekAl(${u.id},'${esc(u.kullanici_adi)}')"><i class="fa-solid fa-download"></i> JSON Yedek</button>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
                ${miniStat(u.org_sayisi||0,'Organizasyon','#3b82f6')}
                ${miniStat(u.kurban_sayisi||0,'Kurban','#f59e0b')}
                ${miniStat(u.bagisci_sayisi||0,'Bağışçı','#8b5cf6')}
              </div>
            </div>
          </div>`).join('')}
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

function adminExcelIndir(userId, ad) {
  toast('Excel hazırlanıyor...');
  const a = document.createElement('a');
  a.href = `/api/admin/kullanici/${userId}/excel`;
  a.download = `${ad}-veriler.xlsx`;
  document.body.appendChild(a); a.click();
  setTimeout(() => a.remove(), 1000);
}

function adminYedekAl(userId, ad) {
  toast('Yedek hazırlanıyor...');
  const a = document.createElement('a');
  a.href = `/api/admin/kullanici/${userId}/yedek`;
  a.download = `${ad}-yedek.json`;
  document.body.appendChild(a); a.click();
  setTimeout(() => a.remove(), 1000);
}

// ═══════════════════════════════════════════════════════════════
// ORGANİZASYONLAR
// ═══════════════════════════════════════════════════════════════
async function renderOrganizasyonlar() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/tum-organizasyonlar');
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title">
          <div class="adm-page-icon"><i class="fa-solid fa-layer-group"></i></div>
          Organizasyonlar
          <span style="font-size:13px;color:var(--adm-text3);font-weight:400">${list.length} kayıt</span>
        </div>
      </div>
      <div class="adm-card">
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>#</th><th>Organizasyon</th><th>Kullanıcı</th><th>Yıl</th><th>Kurban</th><th>Bağışçı</th><th>Tarih</th></tr></thead>
            <tbody>
              ${list.map((o,i) => `
                <tr>
                  <td style="color:var(--adm-text3)">${i+1}</td>
                  <td><strong>${esc(o.ad)}</strong></td>
                  <td><span class="adm-badge adm-badge-blue">${esc(o.kullanici_adi||'-')}</span></td>
                  <td>${o.yil}</td>
                  <td>${o.kurban_sayisi||0}</td>
                  <td>${o.bagisci_sayisi||0}</td>
                  <td style="font-size:11px;color:var(--adm-text3)">${new Date(o.olusturma).toLocaleDateString('tr-TR')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

// ═══════════════════════════════════════════════════════════════
// KURBANLAR
// ═══════════════════════════════════════════════════════════════
async function renderKurbanlar() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/tum-kurbanlar');
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title">
          <div class="adm-page-icon"><i class="fa-solid fa-cow"></i></div>
          Kurbanlar
          <span style="font-size:13px;color:var(--adm-text3);font-weight:400">${list.length} kayıt</span>
        </div>
      </div>
      <div class="adm-card">
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>#</th><th>Kurban No</th><th>Tür</th><th>Org</th><th>Kullanıcı</th><th>Durum</th><th>Hisse</th></tr></thead>
            <tbody>
              ${list.map((k,i) => `
                <tr>
                  <td style="color:var(--adm-text3)">${i+1}</td>
                  <td><strong>${esc(k.kurban_no)}</strong></td>
                  <td>${k.tur==='buyukbas'?'<span class="adm-badge adm-badge-blue">Büyükbaş</span>':'<span class="adm-badge adm-badge-gray">Küçükbaş</span>'}</td>
                  <td style="font-size:12px">${esc(k.org_ad||'-')}</td>
                  <td><span class="adm-badge adm-badge-purple">${esc(k.kullanici_adi||'-')}</span></td>
                  <td>${k.kesildi?'<span class="adm-badge adm-badge-red">Kesildi</span>':k.dolu_hisse>=k.toplam_hisse?'<span class="adm-badge adm-badge-yellow">Doldu</span>':'<span class="adm-badge adm-badge-green">Boş</span>'}</td>
                  <td>${k.dolu_hisse||0}/${k.toplam_hisse}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

// ═══════════════════════════════════════════════════════════════
// BAĞIŞÇILAR
// ═══════════════════════════════════════════════════════════════
async function renderBagiscilar() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/tum-bagiscilar');
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title">
          <div class="adm-page-icon"><i class="fa-solid fa-heart"></i></div>
          Bağışçılar
          <span style="font-size:13px;color:var(--adm-text3);font-weight:400">${list.length} kayıt</span>
        </div>
      </div>
      <div class="adm-card">
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>#</th><th>Bağışçı</th><th>Telefon</th><th>Kurban No</th><th>Org</th><th>Kullanıcı</th><th>Ödeme</th></tr></thead>
            <tbody>
              ${list.slice(0,300).map((h,i) => `
                <tr>
                  <td style="color:var(--adm-text3)">${i+1}</td>
                  <td><strong>${esc(h.bagisci_adi)}</strong></td>
                  <td style="font-size:11px;color:var(--adm-text3)">${h.bagisci_telefon||'-'}</td>
                  <td><code>${esc(h.kurban_no)}</code></td>
                  <td style="font-size:12px">${esc(h.org_ad||'-')}</td>
                  <td><span class="adm-badge adm-badge-blue">${esc(h.kullanici_adi||'-')}</span></td>
                  <td><span class="adm-badge ${h.odeme_durumu==='odendi'?'adm-badge-green':h.odeme_durumu==='iptal'?'adm-badge-red':'adm-badge-gray'}">${h.odeme_durumu==='odendi'?'Ödendi':h.odeme_durumu==='iptal'?'İptal':'Bekliyor'}</span></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        ${list.length>300?`<div style="text-align:center;padding:12px;color:var(--adm-text3);font-size:12px">${list.length} kayıttan ilk 300 gösteriliyor</div>`:''}
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

// ═══════════════════════════════════════════════════════════════
// DESTEK TALEPLERİ
// ═══════════════════════════════════════════════════════════════
async function renderDestekTalepleri() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/destek-talepleri');
    const bekleyen = list.filter(t => t.durum === 'bekliyor');
    const cevaplanmis = list.filter(t => t.durum !== 'bekliyor');
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title">
          <div class="adm-page-icon"><i class="fa-solid fa-headset"></i></div>
          Destek Talepleri
          ${bekleyen.length>0 ? `<span class="adm-badge adm-badge-red">${bekleyen.length} bekliyor</span>` : ''}
        </div>
      </div>
      ${list.length===0 ? `
        <div class="adm-card"><div class="adm-empty"><i class="fa-solid fa-check-circle" style="color:var(--adm-green)"></i><p>Bekleyen talep yok ✓</p></div></div>
      ` : `
        <div class="adm-card">
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>#</th><th>Başlık</th><th>Kullanıcı</th><th>Durum</th><th>Tarih</th><th>İşlem</th></tr></thead>
              <tbody>
                ${list.map((t,i) => `
                  <tr>
                    <td>${i+1}</td>
                    <td>
                      <div style="font-weight:600;font-size:13px">${esc(t.baslik)}</div>
                      <div style="font-size:11px;color:var(--adm-text3);margin-top:2px">${esc((t.icerik||'').slice(0,70))}...</div>
                    </td>
                    <td><span class="adm-badge adm-badge-blue">${esc(t.kullanici_adi||'-')}</span></td>
                    <td><span class="adm-badge ${t.durum==='bekliyor'?'adm-badge-yellow':t.durum==='cevaplandi'?'adm-badge-green':'adm-badge-gray'}">${t.durum}</span></td>
                    <td style="font-size:11px;color:var(--adm-text3)">${new Date(t.olusturma).toLocaleDateString('tr-TR')}</td>
                    <td>
                      <button class="adm-btn adm-btn-primary adm-btn-sm" onclick="modalCevap(${t.id},'${esc(t.baslik).replace(/'/g,"\\'")}')">
                        <i class="fa-solid fa-reply"></i> Cevapla
                      </button>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`}`;
    updateDestekBadge();
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

function modalCevap(id, baslik) {
  openModal(`Cevapla — ${baslik}`, `
    <div class="adm-form-group">
      <label>Admin Cevabı</label>
      <textarea id="cevap-metin" rows="5" placeholder="Cevabınızı yazın..."></textarea>
    </div>
    <div class="adm-form-actions">
      <button class="adm-btn adm-btn-secondary" onclick="closeModal()">İptal</button>
      <button class="adm-btn adm-btn-primary" onclick="cevapGonder(${id})"><i class="fa-solid fa-paper-plane"></i> Gönder</button>
    </div>`);
}

async function cevapGonder(id) {
  const cevap = document.getElementById('cevap-metin')?.value?.trim();
  if (!cevap) return toast('Cevap boş olamaz','error');
  try {
    await api('POST', `/destek/${id}/cevap`, { cevap });
    closeModal(); toast('Cevap gönderildi');
    renderDestekTalepleri();
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// FEATURE FLAGS / MODÜL YÖNETİMİ
// ═══════════════════════════════════════════════════════════════
const TUM_MODULLER = [
  { id:'cari',     ad:'Cari Hesaplar',      ikon:'fa-address-card',      aciklama:'Müşteri/Bağışçı/Üye' },
  { id:'stok',     ad:'Stok Yönetimi',      ikon:'fa-boxes-stacked',     aciklama:'Ürün, depo, barkod' },
  { id:'satis',    ad:'Satış & Sipariş',     ikon:'fa-cart-shopping',     aciklama:'Teklif→Sipariş→İrsaliye' },
  { id:'fatura',   ad:'Fatura & E-Dönüşüm', ikon:'fa-file-invoice',      aciklama:'E-Fatura / E-Arşiv' },
  { id:'kurban',   ad:'Kurban Yönetimi',     ikon:'fa-cow',               aciklama:'Org, hisse, bağışçı' },
  { id:'bagis',    ad:'Bağış & Gönüllü',     ikon:'fa-heart',             aciklama:'Bağış türleri, kumbara' },
  { id:'yardim',   ad:'Yardım Dağıtımı',     ikon:'fa-hands-helping',     aciklama:'Başvuru, yetim, ihtiyaç' },
  { id:'personel', ad:'İK & Personel',       ikon:'fa-id-card',           aciklama:'Maaş, devamsızlık, avans' },
  { id:'kasa',     ad:'Kasa & Muhasebe',     ikon:'fa-cash-register',     aciklama:'Nakit akış, gelir/gider' },
  { id:'sms',      ad:'SMS & İletişim',       ikon:'fa-comment-sms',       aciklama:'Toplu SMS, şablonlar' },
  { id:'medya',    ad:'Medya Deposu',         ikon:'fa-photo-film',        aciklama:'Dosya ve görsel yönetimi' },
  { id:'rbac',     ad:'Rol & Yetki',          ikon:'fa-shield-halved',     aciklama:'Kullanıcı rolleri/izinler' },
  { id:'audit',    ad:'Denetim İzi',          ikon:'fa-clock-rotate-left', aciklama:'Değiştirilemez işlem logları' },
];

const SEKTORLER = [
  { id:'dernek', ad:'Dernek / Vakıf',     moduller:['kurban','bagis','yardim','personel','kasa','sms','medya'] },
  { id:'ticari', ad:'Ticari / E-Ticaret', moduller:['cari','stok','satis','fatura','personel','kasa','sms','medya'] },
  { id:'temel',  ad:'Temel Muhasebe',     moduller:['personel','kasa'] },
];

async function renderFeatureFlags() {
  const m = document.getElementById('adm-main');
  try {
    const users = await api('GET', '/kullanicilar');
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-toggle-on"></i></div>Modül Yönetimi</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:18px">
        ${users.map(u => `
          <div class="adm-card">
            <div class="adm-card-body">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
                <div style="display:flex;align-items:center;gap:12px">
                  <div class="adm-avatar" style="background:linear-gradient(135deg,#1e3a5f,#2563eb)">${(u.kullanici_adi||'?')[0].toUpperCase()}</div>
                  <div>
                    <div style="font-weight:700">${esc(u.kullanici_adi)}</div>
                    <div style="font-size:11px;color:var(--adm-text3)">${esc(u.email)}</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                  <label style="font-size:12px;color:var(--adm-text3)">Sektör:</label>
                  <select id="sbl-${u.id}" onchange="sablonUygula(${u.id})" style="background:var(--adm-bg3);border:1px solid var(--adm-border2);border-radius:8px;padding:7px 10px;color:var(--adm-text);font-size:12px">
                    ${SEKTORLER.map(s=>`<option value="${s.id}">${s.ad}</option>`).join('')}
                  </select>
                  <button class="adm-btn adm-btn-secondary adm-btn-sm" onclick="toggleFlags(${u.id})">
                    <i class="fa-solid fa-sliders"></i> Düzenle
                  </button>
                  <button class="adm-btn adm-btn-success adm-btn-sm" onclick="flaglariKaydet(${u.id})">
                    <i class="fa-solid fa-floppy-disk"></i> Kaydet
                  </button>
                </div>
              </div>
              <div id="flags-${u.id}" style="display:none;margin-top:14px">
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px">
                  ${TUM_MODULLER.map(mod => `
                    <label style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--adm-bg4);border-radius:8px;border:1px solid var(--adm-border);cursor:pointer;transition:border-color var(--adm-anim)" onmouseover="this.style.borderColor='var(--adm-accent)'" onmouseout="this.style.borderColor='var(--adm-border)'">
                      <input type="checkbox" id="flg-${u.id}-${mod.id}" style="accent-color:var(--adm-accent);width:15px;height:15px"/>
                      <div>
                        <div style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600">
                          <i class="fa-solid ${mod.ikon}" style="color:var(--adm-accent);font-size:11px;width:13px"></i>${mod.ad}
                        </div>
                        <div style="font-size:10px;color:var(--adm-text3)">${mod.aciklama}</div>
                      </div>
                    </label>`).join('')}
                </div>
              </div>
            </div>
          </div>`).join('')}
      </div>`;
    for (const u of users) await loadFlagsData(u.id);
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

async function loadFlagsData(userId) {
  try {
    const d = await api('GET', `/kullanici/${userId}/mod`);
    const s = document.getElementById(`sbl-${userId}`);
    if (s) s.value = d.sektor_sablonu || d.sistem_modu || 'dernek';
    TUM_MODULLER.forEach(mod => {
      const cb = document.getElementById(`flg-${userId}-${mod.id}`);
      if (cb) cb.checked = !!d.moduller[mod.id];
    });
  } catch(e) {}
}

function toggleFlags(userId) {
  const d = document.getElementById(`flags-${userId}`);
  if (d) d.style.display = d.style.display === 'none' ? 'block' : 'none';
}

async function sablonUygula(userId) {
  const sablon = document.getElementById(`sbl-${userId}`)?.value;
  const s = SEKTORLER.find(x => x.id === sablon);
  if (!s) return;
  TUM_MODULLER.forEach(mod => {
    const cb = document.getElementById(`flg-${userId}-${mod.id}`);
    if (cb) cb.checked = s.moduller.includes(mod.id);
  });
  try {
    await api('POST', `/kullanici/${userId}/mod`, { mod: sablon, sablon });
    toast(`${s.ad} şablonu uygulandı`);
  } catch(e) { toast(e.message,'error'); }
}

async function flaglariKaydet(userId) {
  const moduller = {};
  TUM_MODULLER.forEach(mod => {
    const cb = document.getElementById(`flg-${userId}-${mod.id}`);
    if (cb) moduller[mod.id] = cb.checked;
  });
  const sablon = document.getElementById(`sbl-${userId}`)?.value || 'dernek';
  try {
    await api('POST', `/kullanici/${userId}/features`, { moduller });
    await api('POST', `/kullanici/${userId}/mod`, { mod: sablon, sablon });
    toast('Modüller kaydedildi');
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// KATEGORİLER
// ═══════════════════════════════════════════════════════════════
async function renderKategoriler() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/kategoriler').catch(() => []);
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-tags"></i></div>Kategori Yönetimi</div>
        <button class="adm-btn adm-btn-primary" onclick="modalYeniKategori()"><i class="fa-solid fa-plus"></i> Kategori Ekle</button>
      </div>
      <div class="adm-card">
        ${list.length===0 ? '<div class="adm-empty"><i class="fa-solid fa-tags"></i><p>Henüz kategori yok</p></div>' : `
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Kategori Adı</th><th>Tür</th><th>Durum</th><th>İşlem</th></tr></thead>
            <tbody>
              ${list.map(k => `
                <tr>
                  <td><strong>${esc(k.kategori_adi)}</strong></td>
                  <td><span class="adm-badge adm-badge-blue">${k.kategori_tipi}</span></td>
                  <td><span class="adm-badge ${k.aktif?'adm-badge-green':'adm-badge-gray'}">${k.aktif?'Aktif':'Pasif'}</span></td>
                  <td><button class="adm-btn adm-btn-danger adm-btn-sm" onclick="kategoriSil(${k.id})"><i class="fa-solid fa-trash"></i></button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`}
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

function modalYeniKategori() {
  openModal('Yeni Kategori', `
    <div class="adm-form-group"><label>Kategori Adı *</label><input id="kat-ad" placeholder="VIP Bağışçı"/></div>
    <div class="adm-form-group"><label>Tür</label>
      <select id="kat-tip"><option value="bagisci">Bağışçı</option><option value="kurban">Kurban</option></select>
    </div>
    <div class="adm-form-actions">
      <button class="adm-btn adm-btn-secondary" onclick="closeModal()">İptal</button>
      <button class="adm-btn adm-btn-primary" onclick="kategoriKaydet()"><i class="fa-solid fa-floppy-disk"></i> Kaydet</button>
    </div>`);
}

async function kategoriKaydet() {
  const ad = document.getElementById('kat-ad')?.value?.trim();
  const tip = document.getElementById('kat-tip')?.value;
  if (!ad) return toast('Kategori adı zorunlu','error');
  try {
    await api('POST', '/kategori', { kategori_adi: ad, kategori_tipi: tip });
    closeModal(); toast('Kategori eklendi');
    renderKategoriler();
  } catch(e) { toast(e.message,'error'); }
}

async function kategoriSil(id) {
  if (!confirm('Bu kategoriyi silmek istediğinizden emin misiniz?')) return;
  try {
    await api('DELETE', `/kategori/${id}`);
    toast('Silindi'); renderKategoriler();
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// KASA KALEMLERİ
// ═══════════════════════════════════════════════════════════════
async function renderKasaKalemleri() {
  const m = document.getElementById('adm-main');
  try {
    const [gelir, gider] = await Promise.all([
      api('GET', '/kasa-gelir-kalemleri').catch(() => []),
      api('GET', '/kasa-gider-kalemleri').catch(() => [])
    ]);
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-cash-register"></i></div>Kasa Kalemleri</div>
        <button class="adm-btn adm-btn-success" onclick="modalYeniGelirKalemi()"><i class="fa-solid fa-plus"></i> Gelir Kalemi Ekle</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
        <div class="adm-card">
          <div class="adm-card-title" style="color:var(--adm-green)"><i class="fa-solid fa-arrow-trend-up"></i> Gelir Kalemleri</div>
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>Ad</th><th>Kategori</th><th>Varsayılan</th><th></th></tr></thead>
              <tbody>
                ${gelir.map(k => `
                  <tr>
                    <td><strong>${esc(k.ad)}</strong></td>
                    <td style="font-size:11px;color:var(--adm-text3)">${esc(k.kategori||'—')}</td>
                    <td style="font-size:12px">${k.varsayilan_tutar?k.varsayilan_tutar+' ₺':'—'}</td>
                    <td><button class="adm-btn adm-btn-danger adm-btn-sm" onclick="gelirKalemiSil(${k.id})"><i class="fa-solid fa-trash"></i></button></td>
                  </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--adm-text3);padding:20px">Kayıt yok</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
        <div class="adm-card">
          <div class="adm-card-title" style="color:var(--adm-red)"><i class="fa-solid fa-arrow-trend-down"></i> Gider Kalemleri</div>
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>Ad</th><th>Kategori</th><th>Varsayılan</th></tr></thead>
              <tbody>
                ${gider.map(k => `
                  <tr>
                    <td><strong>${esc(k.ad)}</strong></td>
                    <td style="font-size:11px;color:var(--adm-text3)">${esc(k.kategori||'—')}</td>
                    <td style="font-size:12px">${k.varsayilan_tutar?k.varsayilan_tutar+' ₺':'—'}</td>
                  </tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:var(--adm-text3);padding:20px">Kayıt yok</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

function modalYeniGelirKalemi() {
  openModal('Yeni Gelir Kalemi', `
    <div class="adm-form-group"><label>Ad *</label><input id="gk-ad" placeholder="Örn: Bağış Geliri"/></div>
    <div class="adm-form-grid">
      <div class="adm-form-group"><label>Kategori</label><input id="gk-kat" placeholder="Örn: Genel"/></div>
      <div class="adm-form-group"><label>Varsayılan Tutar (₺)</label><input id="gk-tutar" type="number" placeholder="0"/></div>
    </div>
    <div class="adm-form-actions">
      <button class="adm-btn adm-btn-secondary" onclick="closeModal()">İptal</button>
      <button class="adm-btn adm-btn-success" onclick="gelirKalemiKaydet()"><i class="fa-solid fa-floppy-disk"></i> Kaydet</button>
    </div>`);
}

async function gelirKalemiKaydet() {
  const ad = document.getElementById('gk-ad')?.value?.trim();
  if (!ad) return toast('Ad zorunlu','error');
  try {
    await api('POST', '/kasa-gelir-kalemleri', { ad, kategori: document.getElementById('gk-kat')?.value, varsayilan_tutar: parseFloat(document.getElementById('gk-tutar')?.value)||0 });
    closeModal(); toast('Kalem eklendi'); renderKasaKalemleri();
  } catch(e) { toast(e.message,'error'); }
}

async function gelirKalemiSil(id) {
  if (!confirm('Silmek istediğinizden emin misiniz?')) return;
  try {
    await api('DELETE', `/kasa-gelir-kalemleri/${id}`);
    toast('Silindi'); renderKasaKalemleri();
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// ŞİFRE YÖNETİMİ
// ═══════════════════════════════════════════════════════════════
async function renderSifreler() {
  const m = document.getElementById('adm-main');
  try {
    const personelAyar = await api('GET', '/personel-sifre-ayar').catch(() => ({ sifre: '', aktif: true }));
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-lock"></i></div>Şifre Yönetimi</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-user-shield"></i> Admin Şifresi</div>
          <div class="adm-card-body">
            <div class="adm-form-group"><label>Yeni Admin Şifresi *</label><input id="as-yeni" type="password" placeholder="Yeni şifre"/></div>
            <div class="adm-form-group"><label>Tekrar *</label><input id="as-yeni2" type="password" placeholder="Yeni şifre tekrar"/></div>
            <button class="adm-btn adm-btn-warning" onclick="adminSifreDegistir()"><i class="fa-solid fa-key"></i> Değiştir</button>
          </div>
        </div>
        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-id-card"></i> Personel Şifresi</div>
          <div class="adm-card-body">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
              <span style="font-weight:600">Personel Şifresi Aktif</span>
              <label class="adm-toggle">
                <input type="checkbox" id="personel-sifre-aktif" ${personelAyar.aktif?'checked':''} onchange="personelSifreAktifDegistir(this.checked)"/>
                <span class="adm-toggle-slider"></span>
              </label>
            </div>
            <div class="adm-form-group"><label>Yeni Personel Şifresi</label><input id="ps-yeni" type="password" placeholder="Yeni şifre"/></div>
            <button class="adm-btn adm-btn-warning" onclick="personelSifreDegistir()"><i class="fa-solid fa-key"></i> Değiştir</button>
          </div>
        </div>
        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-building-columns"></i> İçDer Şifresi</div>
          <div class="adm-card-body">
            <div class="adm-form-group"><label>Yeni İçDer Şifresi</label><input id="is-yeni" type="password" placeholder="Yeni şifre"/></div>
            <button class="adm-btn adm-btn-warning" onclick="icderSifreDegistir()"><i class="fa-solid fa-key"></i> Değiştir</button>
          </div>
        </div>
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

async function adminSifreDegistir() {
  const yeni = document.getElementById('as-yeni')?.value;
  const yeni2 = document.getElementById('as-yeni2')?.value;
  if (!yeni || yeni.length < 6) return toast('Min. 6 karakter','error');
  if (yeni !== yeni2) return toast('Şifreler eşleşmiyor','error');
  try {
    await api('POST', '/sifre-degistir', { tur: 'admin', yeni_sifre: yeni });
    toast('Admin şifresi değiştirildi');
    document.getElementById('as-yeni').value = '';
    document.getElementById('as-yeni2').value = '';
  } catch(e) { toast(e.message,'error'); }
}

async function personelSifreDegistir() {
  const yeni = document.getElementById('ps-yeni')?.value;
  if (!yeni || yeni.length < 4) return toast('Min. 4 karakter','error');
  try {
    await api('POST', '/sifre-degistir', { tur: 'personel', yeni_sifre: yeni });
    toast('Personel şifresi değiştirildi');
    document.getElementById('ps-yeni').value = '';
  } catch(e) { toast(e.message,'error'); }
}

async function personelSifreAktifDegistir(aktif) {
  try {
    await api('POST', '/personel-sifre-aktif', { aktif });
    toast('Personel şifresi ' + (aktif ? 'aktif' : 'devre dışı'));
  } catch(e) { toast(e.message,'error'); }
}

async function icderSifreDegistir() {
  const yeni = document.getElementById('is-yeni')?.value;
  if (!yeni) return toast('Şifre boş olamaz','error');
  try {
    await api('POST', '/sifre-degistir', { tur: 'icder', yeni_sifre: yeni });
    toast('İçDer şifresi değiştirildi');
    document.getElementById('is-yeni').value = '';
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// LOGO AYAR
// ═══════════════════════════════════════════════════════════════
async function renderLogoAyar() {
  const m = document.getElementById('adm-main');
  try {
    const info = await api('GET', '/ui-logo-bilgi').catch(() => ({ var: false, boyut_kb: 0 }));
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-image"></i></div>Logo & Görsel</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-image"></i> Mevcut Logo</div>
          <div class="adm-card-body" style="text-align:center">
            <div style="background:var(--adm-bg4);border-radius:12px;padding:30px;margin-bottom:16px;min-height:120px;display:flex;align-items:center;justify-content:center">
              <img src="/icder.png?v=${info.v||0}" style="max-height:100px;max-width:200px;object-fit:contain" onerror="this.style.display='none'"/>
            </div>
            <div style="font-size:12px;color:var(--adm-text3)">
              ${info.var ? `Boyut: ${info.boyut_kb} KB` : 'Henüz özel logo yok'}
            </div>
            ${info.var ? `<button class="adm-btn adm-btn-danger adm-btn-sm" style="margin-top:10px" onclick="logoSil()"><i class="fa-solid fa-trash"></i> Sil</button>` : ''}
          </div>
        </div>
        <div class="adm-card">
          <div class="adm-card-title"><i class="fa-solid fa-upload"></i> Yeni Logo Yükle</div>
          <div class="adm-card-body">
            <p style="font-size:13px;color:var(--adm-text2);margin-bottom:16px;line-height:1.6">
              PNG, JPG, WEBP veya GIF formatında logo yükleyin. Maksimum 5MB.
            </p>
            <div class="adm-form-group">
              <label>Logo Dosyası</label>
              <input type="file" id="logo-input" accept="image/*" onchange="logoYukle(this)" style="background:var(--adm-bg4);border:1px solid var(--adm-border2);border-radius:9px;padding:8px;color:var(--adm-text);width:100%"/>
            </div>
            <div id="logo-onizleme" style="display:none;text-align:center;margin-top:12px">
              <img id="logo-preview" style="max-height:80px;max-width:160px;object-fit:contain;border-radius:8px;border:1px solid var(--adm-border)"/>
            </div>
          </div>
        </div>
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

async function logoYukle(input) {
  const file = input.files[0];
  if (!file) return;
  // Önizleme
  const reader = new FileReader();
  reader.onload = e => {
    const prev = document.getElementById('logo-preview');
    const wrap = document.getElementById('logo-onizleme');
    if (prev && wrap) { prev.src = e.target.result; wrap.style.display = 'block'; }
  };
  reader.readAsDataURL(file);

  const formData = new FormData();
  formData.append('logo', file);
  try {
    const r = await fetch('/api/admin/ui-logo', { method: 'POST', body: formData });
    if (!r.ok) { const d = await r.json(); throw new Error(d.hata); }
    toast('Logo güncellendi');
    setTimeout(() => renderLogoAyar(), 800);
  } catch(e) { toast(e.message,'error'); }
}

async function logoSil() {
  if (!confirm('Logo silinecek, emin misiniz?')) return;
  try {
    await api('DELETE', '/ui-logo');
    toast('Logo silindi'); renderLogoAyar();
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// SİSTEM MODU SAYFASI
// ═══════════════════════════════════════════════════════════════
async function renderSistemModu() {
  const m = document.getElementById('adm-main');
  try {
    const mod = await api('GET', '/sistem-modu').catch(() => ({ mod: 'acik', not: '' }));
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-power-off"></i></div>Sistem Modu</div>
      </div>
      <div class="adm-card" style="max-width:520px">
        <div class="adm-card-body">
          <div style="display:flex;gap:12px;margin-bottom:20px">
            ${['acik','bakim','kapali'].map(m2 => `
              <button onclick="sistemModSec('${m2}')" id="smod-${m2}"
                class="adm-btn ${mod.mod===m2?'adm-btn-primary':'adm-btn-secondary'}"
                style="flex:1;justify-content:center">
                ${m2==='acik'?'🟢 Açık':m2==='bakim'?'🟡 Bakım':'🔴 Kapalı'}
              </button>`).join('')}
          </div>
          <input type="hidden" id="secili-mod" value="${mod.mod}"/>
          <div class="adm-form-group">
            <label>Kullanıcılara gösterilecek not</label>
            <textarea id="mod-not" rows="3" placeholder="Bakım süresi, açıklama...">${esc(mod.not||'')}</textarea>
          </div>
          <button class="adm-btn adm-btn-primary" onclick="sistemModKaydet2()"><i class="fa-solid fa-floppy-disk"></i> Kaydet</button>
        </div>
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

function sistemModSec(mod) {
  document.getElementById('secili-mod').value = mod;
  ['acik','bakim','kapali'].forEach(m => {
    const btn = document.getElementById(`smod-${m}`);
    if (btn) {
      btn.className = `adm-btn ${m===mod?'adm-btn-primary':'adm-btn-secondary'}`;
      btn.style.flex = '1';
      btn.style.justifyContent = 'center';
    }
  });
}

async function sistemModKaydet2() {
  const mod = document.getElementById('secili-mod').value;
  const not = document.getElementById('mod-not').value;
  try {
    await api('POST', '/sistem-modu', { mod, not });
    toast('Sistem modu güncellendi');
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// AKTİVASYON KODLARI
// ═══════════════════════════════════════════════════════════════
async function renderAktivasyonKodlar() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/aktivasyon-kodlar');
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-key"></i></div>Aktivasyon Kodları</div>
        <button class="adm-btn adm-btn-primary" onclick="modalAktivasyonKod()"><i class="fa-solid fa-plus"></i> Kod Oluştur</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin-bottom:20px">
        ${planKarti('Demo','#64748b',['5 personel','2 yedek','10 bağışçı, 1 org, 5 kurban','Raporlama yok'])}
        ${planKarti('Pro','#3b82f6',['Sınırsız personel','7/24 destek','5 org, 400 kurban','Sınırsız yedek'])}
        ${planKarti('Plus+','#f59e0b',['HER ŞEY SINIRSIZ','Sınırsız org/kurban','Öncelikli destek','Özel entegrasyonlar'])}
      </div>

      <div class="adm-card">
        ${list.length===0 ? '<div class="adm-empty"><i class="fa-solid fa-key"></i><p>Henüz kod yok</p></div>' : `
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Kod</th><th>Plan</th><th>Durum</th><th>Kullanan</th><th>Oluşturma</th><th>Kullanım</th><th></th></tr></thead>
            <tbody>
              ${list.map(k => {
                const renk = PLAN_RENK[k.plan] || '#64748b';
                return `<tr>
                  <td style="font-family:monospace;font-weight:700;font-size:13px;letter-spacing:.5px">${esc(k.kod)}</td>
                  <td><span class="adm-badge" style="background:${renk}18;color:${renk};border:1px solid ${renk}40">${k.plan==='pro'?'Pro':'Plus+'}</span></td>
                  <td><span class="adm-badge ${k.kullanildi?'adm-badge-red':'adm-badge-green'}">${k.kullanildi?'Kullanıldı':'Müsait'}</span></td>
                  <td style="font-size:12px;color:var(--adm-text3)">${esc(k.kullanici_adi||'—')}</td>
                  <td style="font-size:11px;color:var(--adm-text3)">${new Date(k.olusturma).toLocaleDateString('tr-TR')}</td>
                  <td style="font-size:11px;color:var(--adm-text3)">${k.kullanim_tarihi?new Date(k.kullanim_tarihi).toLocaleDateString('tr-TR'):'—'}</td>
                  <td>${!k.kullanildi?`<button class="adm-btn adm-btn-danger adm-btn-sm" onclick="aktivasyonKodSil(${k.id})"><i class="fa-solid fa-trash"></i></button>`:''}
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`}
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

function planKarti(plan, renk, ozellikler) {
  return `
    <div style="background:var(--adm-card);border:1px solid ${renk}25;border-radius:12px;padding:16px;border-top:3px solid ${renk}">
      <div style="font-weight:800;font-size:15px;color:${renk};margin-bottom:10px">${plan}</div>
      ${ozellikler.map(o => `<div style="font-size:12px;color:var(--adm-text2);padding:3px 0"><span style="color:${renk};margin-right:6px">•</span>${o}</div>`).join('')}
    </div>`;
}

function modalAktivasyonKod() {
  openModal('Aktivasyon Kodu Oluştur', `
    <div class="adm-form-grid">
      <div class="adm-form-group">
        <label>Plan</label>
        <select id="ak-plan"><option value="pro">Pro</option><option value="plus">Plus+</option></select>
      </div>
      <div class="adm-form-group">
        <label>Adet (max 20)</label>
        <input type="number" id="ak-adet" min="1" max="20" value="1"/>
      </div>
    </div>
    <div id="ak-sonuc" style="display:none;background:var(--adm-bg4);border-radius:10px;padding:14px;margin-bottom:14px"></div>
    <div class="adm-form-actions">
      <button class="adm-btn adm-btn-secondary" onclick="closeModal()">Kapat</button>
      <button class="adm-btn adm-btn-primary" onclick="aktivasyonKodOlustur()"><i class="fa-solid fa-key"></i> Oluştur</button>
    </div>`);
}

async function aktivasyonKodOlustur() {
  const plan = document.getElementById('ak-plan')?.value;
  const adet = parseInt(document.getElementById('ak-adet')?.value) || 1;
  try {
    const d = await api('POST', '/aktivasyon-kod-olustur', { plan, adet });
    const sonuc = document.getElementById('ak-sonuc');
    if (sonuc) {
      sonuc.style.display = 'block';
      sonuc.innerHTML = '<div style="font-size:11px;color:var(--adm-text3);margin-bottom:8px;font-weight:700">OLUŞTURULAN KODLAR:</div>' +
        d.kodlar.map(k => `<div style="font-family:monospace;font-weight:700;font-size:14px;color:var(--adm-accent);padding:4px 0;border-bottom:1px solid var(--adm-border)">${k}</div>`).join('');
    }
    toast(`${d.kodlar.length} kod oluşturuldu`);
    renderAktivasyonKodlar();
  } catch(e) { toast(e.message,'error'); }
}

async function aktivasyonKodSil(id) {
  if (!confirm('Bu kodu silmek istediğinize emin misiniz?')) return;
  try {
    await api('DELETE', `/aktivasyon-kod/${id}`);
    toast('Kod silindi'); renderAktivasyonKodlar();
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// DENETİM İZİ
// ═══════════════════════════════════════════════════════════════
async function renderAuditLog() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/audit-log');
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-clock-rotate-left"></i></div>Denetim İzi</div>
        <span style="font-size:12px;color:var(--adm-text3)">Son 500 işlem — silinemez</span>
      </div>
      <div class="adm-card">
        ${list.length===0 ? '<div class="adm-empty"><i class="fa-solid fa-inbox"></i><p>Henüz log yok</p></div>' : `
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>#</th><th>Kullanıcı</th><th>İşlem</th><th>Tablo</th><th>IP</th><th>Tarih</th></tr></thead>
            <tbody>
              ${list.map((l,i) => `
                <tr>
                  <td style="color:var(--adm-text3)">${i+1}</td>
                  <td><span class="adm-badge adm-badge-blue">${esc(l.kullanici_adi||'-')}</span></td>
                  <td><span class="adm-badge ${l.islem==='DELETE'?'adm-badge-red':l.islem==='UPDATE'?'adm-badge-yellow':'adm-badge-green'}">${l.islem}</span></td>
                  <td style="font-family:monospace;font-size:12px">${esc(l.tablo||'-')}</td>
                  <td style="font-size:11px;color:var(--adm-text3)">${esc(l.ip||'-')}</td>
                  <td style="font-size:11px;color:var(--adm-text3);white-space:nowrap">${new Date(l.tarih).toLocaleString('tr-TR')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`}
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

// ═══════════════════════════════════════════════════════════════
// YEDEK YÖNETİMİ
// ═══════════════════════════════════════════════════════════════
async function renderYedekYonetimi() {
  const m = document.getElementById('adm-main');
  try {
    const loglar = await api('GET', '/oto-yedek-loglar').catch(() => []);
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-shield-halved"></i></div>Yedek Yönetimi</div>
        <div style="display:flex;gap:10px">
          <button class="adm-btn adm-btn-success" onclick="simdiYedekAl()"><i class="fa-solid fa-bolt"></i> Şimdi Yedek Al</button>
          <button class="adm-btn adm-btn-secondary" onclick="yedekYukleModal()"><i class="fa-solid fa-upload"></i> Yedek Yükle</button>
        </div>
      </div>
      <div class="adm-card">
        <div class="adm-card-title"><i class="fa-solid fa-clock-rotate-left"></i> Otomatik Yedek Geçmişi</div>
        ${loglar.length===0 ? '<div class="adm-empty"><i class="fa-solid fa-inbox"></i><p>Yedek kaydı yok</p></div>' : `
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>#</th><th>Tarih</th><th>Dosya</th><th>Boyut</th><th>Durum</th><th>İndir</th></tr></thead>
            <tbody>
              ${loglar.map((l,i) => `
                <tr>
                  <td>${loglar.length-i}</td>
                  <td style="font-size:12px">${new Date(l.tarih).toLocaleString('tr-TR')}</td>
                  <td style="font-size:11px;color:var(--adm-text3);font-family:monospace">${esc(l.dosya_adi)}</td>
                  <td>${l.boyut?Math.round(l.boyut/1024)+' KB':'-'}</td>
                  <td><span class="adm-badge ${l.durum==='basarili'?'adm-badge-green':'adm-badge-red'}">${l.durum}</span></td>
                  <td><button class="adm-btn adm-btn-secondary adm-btn-sm" onclick="yedekIndir('${esc(l.dosya_adi)}')"><i class="fa-solid fa-download"></i></button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`}
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

async function simdiYedekAl() {
  try {
    toast('Yedek alınıyor...','info');
    await api('POST', '/oto-yedek-simdi', {});
    toast('Yedek alındı');
    renderYedekYonetimi();
  } catch(e) { toast(e.message,'error'); }
}

function yedekIndir(dosya) {
  const a = document.createElement('a');
  a.href = `/api/admin/oto-yedek-indir/${encodeURIComponent(dosya)}`;
  a.download = dosya;
  document.body.appendChild(a); a.click();
  setTimeout(() => a.remove(), 1000);
}

function yedekYukleModal() {
  openModal('Yedek Geri Yükle', `
    <p style="font-size:13px;color:var(--adm-text2);margin-bottom:16px">
      JSON yedek dosyası seçin. Mevcut verilerle birleştirilir, üzerine yazılmaz.
    </p>
    <div class="adm-form-group">
      <label>Yedek Dosyası (.json)</label>
      <input type="file" id="yedek-dosya" accept=".json" style="background:var(--adm-bg4);border:1px solid var(--adm-border2);border-radius:9px;padding:8px;color:var(--adm-text);width:100%"/>
    </div>
    <div class="adm-form-actions">
      <button class="adm-btn adm-btn-secondary" onclick="closeModal()">İptal</button>
      <button class="adm-btn adm-btn-warning" onclick="yedekYukle()"><i class="fa-solid fa-upload"></i> Yükle</button>
    </div>`);
}

async function yedekYukle() {
  const input = document.getElementById('yedek-dosya');
  if (!input?.files[0]) return toast('Dosya seçin','error');
  const formData = new FormData();
  formData.append('yedek', input.files[0]);
  try {
    toast('Yükleniyor...','info');
    const r = await fetch('/api/admin/yedek-yukle-dosya', { method: 'POST', body: formData });
    const d = await r.json();
    if (!r.ok) throw new Error(d.hata);
    closeModal();
    toast(`Yüklendi: ${d.yuklenenOrg} org, ${d.yuklenenKurban} kurban, ${d.yuklenenHisse} hisse`);
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// YAZDIRMA AYARLARI
// ═══════════════════════════════════════════════════════════════
async function renderYazdirmaAyarlari() {
  const m = document.getElementById('adm-main');
  try {
    const list = await api('GET', '/yazdirma-ayarlari').catch(() => []);
    m.innerHTML = `
      <div class="adm-page-header">
        <div class="adm-page-title"><div class="adm-page-icon"><i class="fa-solid fa-print"></i></div>Yazdırma Ayarları</div>
      </div>
      <div class="adm-card">
        ${list.length===0 ? '<div class="adm-empty"><i class="fa-solid fa-print"></i><p>Kayıt yok</p></div>' : `
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Kullanıcı ID</th><th>Logo</th><th>Bayrak</th><th>Kurulum</th><th>İşlem</th></tr></thead>
            <tbody>
              ${list.map(a => `
                <tr>
                  <td>#${a.kullanici_id}</td>
                  <td><span class="adm-badge ${a.logo_data?'adm-badge-green':'adm-badge-gray'}">${a.logo_data?'Var':'Yok'}</span></td>
                  <td><span class="adm-badge ${a.bayrak_data?'adm-badge-green':'adm-badge-gray'}">${a.bayrak_data?'Var':'Yok'}</span></td>
                  <td><span class="adm-badge ${a.kurulum_tamamlandi?'adm-badge-green':'adm-badge-yellow'}">${a.kurulum_tamamlandi?'Tamamlandı':'Bekliyor'}</span></td>
                  <td>
                    <button class="adm-btn adm-btn-danger adm-btn-sm" onclick="yazdirmaAyarSil(${a.kullanici_id})">
                      <i class="fa-solid fa-trash"></i> Sıfırla
                    </button>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`}
      </div>`;
  } catch(e) {
    m.innerHTML = `<div class="adm-empty"><p>${esc(e.message)}</p></div>`;
  }
}

async function yazdirmaAyarSil(kullanici_id) {
  if (!confirm(`Kullanıcı #${kullanici_id} yazdırma ayarları silinecek. Emin misiniz?`)) return;
  try {
    await api('POST', '/yazdirma-ayar-sil', { kullanici_id });
    toast('Ayarlar sıfırlandı'); renderYazdirmaAyarlari();
  } catch(e) { toast(e.message,'error'); }
}

// ═══════════════════════════════════════════════════════════════
// BAŞLAT
// ═══════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  startClock();
  showPage('dashboard');
  updateDestekBadge();
  // Her 60 saniyede badge güncelle
  setInterval(updateDestekBadge, 60000);
});
