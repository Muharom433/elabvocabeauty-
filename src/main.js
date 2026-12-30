import './style.css';
import 'cropperjs/dist/cropper.css';
import { createClient } from '@supabase/supabase-js';
import Cropper from 'cropperjs';
window.Cropper = Cropper;
/* ============================================================
   e-Labvocabeauty | Supabase Client & Data Layer
   WAJIB ISI sebelum deploy:
   - SUPABASE_URL  : Project URL dari Settings > API
                     Contoh: https://xxxxxxxx.supabase.co
                     JANGAN tambahkan /rest/v1/ di akhir!
   - SUPABASE_ANON_KEY : anon/public key dari Settings > API
                     Harus dimulai dengan 'eyJ...'
                     BUKAN sb_publishable_...
   ============================================================ */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
// Cara ambil anon key:
// 1. Buka https://supabase.com/dashboard
// 2. Pilih project Anda
// 3. Settings (gear icon) > API
// 4. Salin nilai "anon public" (dimulai dengan eyJhbGci...)

// Validasi konfigurasi
(function () {
  const badUrl = !SUPABASE_URL || SUPABASE_URL.includes('ISI_') || SUPABASE_URL.includes('/rest/v1');
  const badKey = !SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.includes('ISI_') || SUPABASE_ANON_KEY.startsWith('sb_') || !SUPABASE_ANON_KEY.startsWith('eyJ');
  if (badUrl || badKey) {
    const issues = [];
    if (badUrl) issues.push('SUPABASE_URL salah — jangan tambahkan /rest/v1/ di akhir URL');
    if (SUPABASE_ANON_KEY.startsWith('sb_')) issues.push('SUPABASE_ANON_KEY salah — Anda menggunakan Publishable Key, bukan Anon Key. Anon key dimulai dengan eyJ...');
    else if (badKey) issues.push('SUPABASE_ANON_KEY belum diisi dengan benar');
    window.__sbConfigError = issues.join('\n');
    console.error('[e-Labvocabeauty] Konfigurasi Supabase bermasalah:\n' + issues.join('\n'));
  }
})();

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================================
// SESSION (tetap di localStorage - hanya data login user)
// ============================================================
function getSession() { try { return JSON.parse(localStorage.getItem('elab_session')); } catch { return null; } }
function setSession(user) {
  // P5: Jangan simpan kolom password ke localStorage
  const { password: _pw, ...safe } = user;
  localStorage.setItem('elab_session', JSON.stringify(safe));
}
function clearSession() { localStorage.removeItem('elab_session'); }

// ============================================================
// GENERIC CRUD HELPERS
// ============================================================
async function sbGetAll(table, opts = {}) {
  let q = sb.from(table).select(opts.select || '*');
  if (opts.eq) Object.entries(opts.eq).forEach(([k, v]) => { q = q.eq(k, v); });
  if (opts.neq) Object.entries(opts.neq).forEach(([k, v]) => { q = q.neq(k, v); });
  if (opts.order) q = q.order(opts.order, { ascending: opts.asc ?? true });
  else q = q.order('created_at', { ascending: true });
  if (opts.limit) q = q.limit(opts.limit);
  if (opts.offset !== undefined && opts.limit) q = q.range(opts.offset, opts.offset + opts.limit - 1);
  const { data, error } = await q;
  if (error) { console.error(`sbGetAll(${table}):`, error.message); return []; }
  return data || [];
}

async function sbInsert(table, row) {
  const { data, error } = await sb.from(table).insert(row).select();
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('Insert gagal: tidak ada baris yang dikembalikan. Periksa RLS policy INSERT di Supabase.');
  return data[0];
}

async function sbUpdate(table, id, updates) {
  const { data, error } = await sb.from(table).update(updates).eq('id', id).select();
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('Update gagal: tidak ada baris yang diperbarui. Periksa RLS policy di Supabase.');
  return data[0];
}

async function sbDelete(table, id) {
  const { error } = await sb.from(table).delete().eq('id', id);
  if (error) throw new Error(error.message);
}

async function sbRpc(fn, params = {}) {
  const { data, error } = await sb.rpc(fn, params);
  if (error) console.error(`sbRpc(${fn}):`, error.message);
  return data;
}

// ============================================================
// USERS
// ============================================================
async function getUsers(filter = {}) {
  return sbGetAll('elab_users', { select: 'id, nama, nip, wa, role, status, foto, created_at', eq: filter, order: 'created_at' });
}
async function getUserByNipAndNama(nip, nama) {
  const { data, error } = await sb.from('elab_users')
    .select('id, nama, nip, wa, role, status, foto, created_at')
    .eq('nip', nip)
    .ilike('nama', nama)
    .single();
  if (error) return null;
  return data;
}
async function createUser(row) { return sbInsert('elab_users', row); }
async function updateUser(id, upd) { return sbUpdate('elab_users', id, upd); }

// ============================================================
// RUANGAN
// ============================================================
async function getRuangan(filter = {}, select = '*') {
  const cacheKey = `ruangan:${select}:${JSON.stringify(filter)}`;
  const cached = _cacheGet(cacheKey);
  if (cached) return cached;
  const data = await sbGetAll('elab_ruangan', { eq: filter, order: 'created_at', select });
  _cacheSet(cacheKey, data);
  return data;
}
async function createRuangan(row) { _cacheInvalidate('ruangan:'); return sbInsert('elab_ruangan', row); }
async function updateRuangan(id, upd) { _cacheInvalidate('ruangan:'); return sbUpdate('elab_ruangan', id, upd); }
async function deleteRuangan(id) { _cacheInvalidate('ruangan:'); return sbDelete('elab_ruangan', id); }

// ============================================================
// BOOKING
// ============================================================
async function getBooking(filter = {}, select = '*') {
  return sbGetAll('elab_booking', { eq: filter, order: 'created_at', select });
}
async function createBooking(row) { return sbInsert('elab_booking', row); }
async function updateBooking(id, upd) { return sbUpdate('elab_booking', id, upd); }
async function deleteBooking(id) { return sbDelete('elab_booking', id); }

// ============================================================
// BARANG
// ============================================================
async function getBarang(filter = {}, select = '*') {
  return sbGetAll('elab_barang', { eq: filter, order: 'created_at', select });
}
async function createBarang(row) { return sbInsert('elab_barang', row); }
async function updateBarang(id, upd) { return sbUpdate('elab_barang', id, upd); }
async function deleteBarang(id) { return sbDelete('elab_barang', id); }

// ============================================================
// USULAN
// ============================================================
async function getUsulan(filter = {}, select = '*') {
  return sbGetAll('elab_usulan', { eq: filter, order: 'created_at', select });
}
async function createUsulan(row) { return sbInsert('elab_usulan', row); }
async function updateUsulan(id, upd) { return sbUpdate('elab_usulan', id, upd); }
async function deleteUsulan(id) { return sbDelete('elab_usulan', id); }

// ============================================================
// SURAT BEBAS
// ============================================================
async function getSuratBebas(filter = {}, select = '*') {
  return sbGetAll('elab_surat_bebas', { eq: filter, order: 'created_at', select });
}
async function createSuratBebas(row) { return sbInsert('elab_surat_bebas', row); }
async function updateSuratBebas(id, upd) { return sbUpdate('elab_surat_bebas', id, upd); }
async function deleteSuratBebas(id) { return sbDelete('elab_surat_bebas', id); }

// ============================================================
// DOKUMEN SK
// ============================================================
async function getSK() {
  // Hanya ambil metadata — TIDAK fetch file_data (bisa base64 besar)
  return sbGetAll('elab_dokumen', { select: 'id, nama, created_at', order: 'created_at', asc: false });
}
async function getSKFileData(id) {
  const { data, error } = await sb.from('elab_dokumen').select('file_data').eq('id', id).single();
  if (error || !data) return null;
  return data.file_data;
}
async function createSK(row) { return sbInsert('elab_dokumen', row); }
async function deleteSK(id) { return sbDelete('elab_dokumen', id); }

// ============================================================
// IN-MEMORY CACHE (TTL 60 detik)
// ============================================================
const _appCache = new Map();
const CACHE_TTL_MS = 60000;
function _cacheGet(key) {
  const e = _appCache.get(key);
  if (!e) return null;
  if (Date.now() - e.ts > CACHE_TTL_MS) { _appCache.delete(key); return null; }
  return e.data;
}
function _cacheSet(key, data) { _appCache.set(key, { data, ts: Date.now() }); }
function _cacheInvalidate(prefix) {
  for (const k of _appCache.keys()) if (k.startsWith(prefix)) _appCache.delete(k);
}

// ============================================================
// UTILITY
// ============================================================
function formatDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
}
function formatRupiah(n) {
  if (!n) return '-';
  return 'Rp ' + Number(n).toLocaleString('id-ID');
}

// Auto-expire barang via Supabase RPC
async function checkExpiredBarang() {
  await sbRpc('elab_update_expired_barang');
}

// Auto-update status booking/ruangan saat halaman dimuat
async function checkBookingStatus() {
  const now = new Date();
  const [bookings, ruangan] = await Promise.all([
    getBooking({ status: 'Disetujui' }, 'id, ruangan_id, tanggal, jam_mulai, jam_selesai, sudah_bersih'),
    getRuangan({}, 'id, status')
  ]);

  const updates = [];
  for (const b of bookings) {
    const mulai = new Date(`${b.tanggal}T${b.jam_mulai}`);
    const selesai = new Date(`${b.tanggal}T${b.jam_selesai}`);
    const r = ruangan.find(x => x.id === b.ruangan_id);
    if (!r) continue;

    if (now >= mulai && now < selesai && r.status !== 'Digunakan') {
      r.status = 'Digunakan'; // update local reference
      updates.push(updateRuangan(r.id, { status: 'Digunakan' }));
    }
    if (now >= selesai && !b.sudah_bersih && r.status === 'Digunakan') {
      r.status = 'Belum Bersih';
      updates.push(updateRuangan(r.id, { status: 'Belum Bersih' }));
    }
  }

  if (updates.length > 0) {
    await Promise.all(updates);
  }
}

// Loading state helpers
function showLoading(tbodyId, cols) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  const skRow = Array(3).fill(0).map(() =>
    `<tr>${Array(cols).fill('<td><div class="skeleton-cell"></div></td>').join('')}</tr>`
  ).join('');
  tbody.innerHTML = skRow;
}

// Skeleton cards untuk card grid
function showSkeletonCards(gridId, count = 6) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  grid.innerHTML = Array(count).fill(
    `<div class="item-card skeleton-card">
       <div class="item-card-media"><div class="skeleton-img"></div></div>
       <div class="item-card-body">
         <div class="skeleton-line short"></div>
         <div class="skeleton-line"></div>
         <div class="skeleton-line medium"></div>
       </div>
     </div>`
  ).join('');
}

// Pagination
const BARANG_PAGE_SIZE = 12;
let _barangPage = 0;
/* ============================================================
   e-Labvocabeauty | Auth Module (Supabase version)
   ============================================================ */

function initAuth() {
  document.getElementById('goto-register').addEventListener('click', e => {
    e.preventDefault(); showAuthPage('page-register');
  });
  document.getElementById('goto-login').addEventListener('click', e => {
    e.preventDefault(); showAuthPage('page-login');
  });
  document.getElementById('form-login').addEventListener('submit', handleLogin);
  document.getElementById('form-register').addEventListener('submit', handleRegister);
  const gotoSurat = document.getElementById('goto-surat-bebas');
  if (gotoSurat) gotoSurat.addEventListener('click', e => { e.preventDefault(); showAuthPage('page-surat-bebas'); });

  const gotoCek = document.getElementById('goto-cek-surat');
  if (gotoCek) gotoCek.addEventListener('click', e => { e.preventDefault(); showAuthPage('page-cek-surat'); });

  const gotoAjukan = document.getElementById('goto-ajukan-surat');
  if (gotoAjukan) gotoAjukan.addEventListener('click', e => { e.preventDefault(); showAuthPage('page-surat-bebas'); });

  document.querySelectorAll('.goto-login-link').forEach(link => {
    link.addEventListener('click', e => { e.preventDefault(); showAuthPage('page-login'); });
  });

  const formSurat = document.getElementById('form-surat-bebas');
  if (formSurat) formSurat.addEventListener('submit', handleSuratBebasSubmit);

  const formCek = document.getElementById('form-cek-surat');
  if (formCek) formCek.addEventListener('submit', handleCekSuratSubmit);

  document.getElementById('btn-logout').addEventListener('click', handleLogout);

  const authWrap = document.getElementById('auth-wrapper');
  if (authWrap) {
    authWrap.addEventListener('click', function(e) {
      if (e.target === this) {
        showAuthPage('page-surat-bebas');
      }
    });
  }
}

function showAuthPage(id) {
  const appWrap = document.getElementById('app-wrapper');
  if (appWrap) appWrap.classList.add('hidden');
  
  const authWrap = document.getElementById('auth-wrapper');
  const pubWrap = document.getElementById('public-page-wrapper');
  
  if (id === 'page-surat-bebas' || id === 'page-cek-surat') {
    if (authWrap) authWrap.classList.add('hidden');
    if (pubWrap) pubWrap.classList.remove('hidden');
    
    document.querySelectorAll('.fullpage-card').forEach(c => c.classList.add('hidden'));
    const target = document.getElementById(id);
    if (target) target.classList.remove('hidden');
    
    document.querySelectorAll('.switcher-card').forEach(c => c.classList.remove('active'));
    if (id === 'page-surat-bebas') {
      const btn = document.getElementById('goto-ajukan-surat');
      if (btn) btn.classList.add('active');
    } else if (id === 'page-cek-surat') {
      const btn = document.getElementById('goto-cek-surat');
      if (btn) btn.classList.add('active');
    }
  } else {
    if (pubWrap) pubWrap.classList.remove('hidden'); // Biarkan tetap terlihat di belakang
    if (authWrap) authWrap.classList.remove('hidden'); // Tampilkan overlay
    
    document.querySelectorAll('.auth-card').forEach(c => c.classList.remove('active'));
    const target = document.getElementById(id);
    if (target) target.classList.add('active');
  }
  
  clearAlert('login-alert');
  clearAlert('register-alert');
}

async function handleLogin(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-login');
  const nama = document.getElementById('login-nama').value.trim();
  const nip = document.getElementById('login-nip').value.trim();
  const password = document.getElementById('login-password').value;

  if (!nama || !nip || !password) {
    showAlert('login-alert', 'Semua kolom wajib diisi.', 'error'); return;
  }

  setButtonLoading(e.target, true, 'Memeriksa...');

  try {
    // Autentikasi aman melalui RPC SECURITY DEFINER (password tidak dikirim ke browser)
    const { data: users, error } = await sb.rpc('elab_authenticate_user', {
      p_nama: nama,
      p_nip: nip,
      p_password: password,
    });

    if (error) throw error;

    const user = Array.isArray(users) ? users[0] : users;

    if (!user) {
      showAlert('login-alert', 'Nama, NIP, atau Password salah.', 'error'); return;
    }
    if (user.status === 'Menunggu Persetujuan') {
      showAlert('login-alert', 'Akun Anda masih menunggu persetujuan Super Admin.', 'error'); return;
    }
    if (user.status === 'Ditolak') {
      showAlert('login-alert', 'Akun Anda telah ditolak. Hubungi Super Admin.', 'error'); return;
    }

    const { password: _pw, ...safeUser } = user;
    setSession(safeUser);
    enterApp(safeUser);
  } catch (err) {
    showAlert('login-alert', 'Gagal terhubung ke server. Coba lagi.', 'error');
    console.error('Login error:', err);
  } finally {
    setButtonLoading(e.target, false);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-register');
  const nama = document.getElementById('reg-nama').value.trim();
  const nip = document.getElementById('reg-nip').value.trim();
  const wa = document.getElementById('reg-wa').value.trim();
  const password = document.getElementById('reg-password').value;

  if (!nama || !nip || !wa || !password) {
    showAlert('register-alert', 'Semua kolom wajib diisi.', 'error'); return;
  }
  if (password.length < 6) {
    showAlert('register-alert', 'Password minimal 6 karakter.', 'error'); return;
  }

  setButtonLoading(e.target, true, 'Mendaftarkan...');

  try {
    // Cek NIP sudah terdaftar
    const { data: existing } = await sb.from('elab_users').select('id').eq('nip', nip).single();
    if (existing) {
      showAlert('register-alert', 'NIP sudah terdaftar dalam sistem.', 'error'); return;
    }

    await createUser({
      nama, nip, wa, password,
      role: 'admin',
      status: 'Menunggu Persetujuan',
    });

    document.getElementById('form-register').reset();
    showAlert('register-alert', 'Pendaftaran berhasil. Akun Anda akan divalidasi oleh Super Admin.', 'success');
  } catch (err) {
    showAlert('register-alert', 'Gagal mendaftar. NIP mungkin sudah digunakan.', 'error');
    console.error('Register error:', err);
  } finally {
    setButtonLoading(e.target, false);
  }
}

function handleLogout() {
  clearSession();
  document.getElementById('app-wrapper').classList.add('hidden');
  showAuthPage('page-surat-bebas');
  document.getElementById('form-login').reset();
}

// ---- Alert & Toast ----
function showAlert(id, msg, type) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.className = `alert alert-${type}`;
  el.classList.remove('hidden');
}
function clearAlert(id) {
  const el = document.getElementById(id);
  if (el) { el.textContent = ''; el.classList.add('hidden'); }
}

let _toastTimer = null;
function showToast(msg, type = 'success') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast toast-${type}`;
  t.classList.remove('hidden');
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
}

// ---- Enter App ----
function enterApp(user) {
  document.getElementById('auth-wrapper').classList.add('hidden');
  document.getElementById('public-page-wrapper')?.classList.add('hidden');
  document.getElementById('app-wrapper').classList.remove('hidden');
  document.getElementById('header-user-name').textContent = user.nama;
  const roleBadge = document.getElementById('header-user-role');
  if (user.role === 'superadmin') {
    roleBadge.textContent = 'Super Admin';
    roleBadge.classList.add('superadmin');
  } else {
    roleBadge.textContent = 'Admin (Dosen)';
    roleBadge.classList.remove('superadmin');
  }

  const avatar = document.getElementById('header-user-avatar');
  if (avatar) {
    if (user.foto) {
      avatar.style.backgroundImage = `url(${user.foto})`;
      avatar.textContent = '';
      avatar.style.cursor = 'pointer';
      avatar.onclick = () => openLightbox(user.foto);
    } else {
      avatar.style.backgroundImage = 'none';
      avatar.textContent = user.nama.charAt(0).toUpperCase();
      avatar.style.cursor = 'default';
      avatar.onclick = null;
    }
  }

  buildSidebar(user);
  syncBottomNavForRole(user);   // sembunyikan item bottom nav yang tidak boleh diakses role ini
  navigateTo('page-dashboard');
}

// ---- Toggle Show/Hide Password ----
function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isHidden = input.type === 'password';
  input.type = isHidden ? 'text' : 'password';
  const eyeOpen = btn.querySelector('.eye-open');
  const eyeClosed = btn.querySelector('.eye-closed');
  if (eyeOpen) eyeOpen.style.display = isHidden ? 'none' : 'block';
  if (eyeClosed) eyeClosed.style.display = isHidden ? 'block' : 'none';
}
/* ============================================================
   e-Labvocabeauty | Navigation
   ============================================================ */

const NAV_SUPERADMIN = [
  { id: 'page-dashboard', label: 'Dashboard', icon: iconDashboard },
  { id: 'page-ruangan', label: 'Manajemen Ruangan', icon: iconRuangan },
  { id: 'page-booking', label: 'Booking Ruangan', icon: iconBooking },
  { id: 'page-barang', label: 'Manajemen Barang', icon: iconBarang },
  { id: 'page-usulan', label: 'Usulan Barang', icon: iconUsulan },
  { id: 'page-sk', label: 'SOP Laboratorium', icon: iconSK },
  { id: 'page-akun', label: 'Persetujuan Akun', icon: iconAkun },
  { id: 'page-kelola-akun', label: 'Kelola Akun', icon: iconKelolaAkun },
  { id: 'page-surat-admin', label: 'Surat Bebas Lab', icon: iconSuratBebas },
  { id: 'page-profil', label: 'Profil Saya', icon: iconProfil },
];
const NAV_ADMIN = [
  { id: 'page-dashboard', label: 'Dashboard', icon: iconDashboard },
  { id: 'page-booking', label: 'Booking Ruangan', icon: iconBooking },
  { id: 'page-barang', label: 'Lihat Barang', icon: iconBarang },
  { id: 'page-usulan', label: 'Usulan Barang', icon: iconUsulan },
  { id: 'page-sk', label: 'Download SOP', icon: iconSK },
  { id: 'page-profil', label: 'Profil Saya', icon: iconProfil },
];

function iconDashboard() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`; }
function iconRuangan() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`; }
function iconBooking() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`; }
function iconBarang() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/></svg>`; }
function iconUsulan() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`; }
function iconSK() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`; }
function iconAkun() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>`; }
function iconKelolaAkun() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/><path d="M18 14l2 2 4-4" stroke-width="2"/></svg>`; }
function iconProfil() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>`; }
function iconSuratBebas() { return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`; }

function buildSidebar(user) {
  const nav = document.getElementById('sidebar-nav');
  const items = user.role === 'superadmin' ? NAV_SUPERADMIN : NAV_ADMIN;
  nav.innerHTML = '';
  items.forEach(item => {
    const btn = document.createElement('button');
    btn.className = 'nav-item';
    btn.dataset.page = item.id;
    btn.innerHTML = `${item.icon()} <span>${item.label}</span>`;
    btn.addEventListener('click', () => navigateTo(item.id));
    nav.appendChild(btn);
  });
}

const PAGE_TITLES = {
  'page-dashboard': 'Dashboard',
  'page-ruangan': 'Manajemen Ruangan',
  'page-booking': 'Booking Ruangan',
  'page-barang': 'Manajemen Barang',
  'page-usulan': 'Usulan Barang',
  'page-sk': 'SOP Laboratorium',
  'page-akun': 'Persetujuan Akun',
  'page-kelola-akun': 'Kelola Akun',
  'page-surat-admin': 'Surat Bebas Lab',
  'page-profil': 'Profil Saya',
};

// Debounce navigasi — cegah double-tap (350ms), tanpa memblokir load halaman
// Berbeda dari hard-lock: user tetap bisa navigasi meski halaman sebelumnya masih loading
let _lastNavTime = 0;
const NAV_DEBOUNCE = 350;

async function navigateTo(pageId) {
  const now = Date.now();
  if (now - _lastNavTime < NAV_DEBOUNCE) return; // abaikan double-tap cepat
  _lastNavTime = now;

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(pageId);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === pageId);
  });
  document.getElementById('header-title').textContent = PAGE_TITLES[pageId] || 'e-Labvocabeauty';

  // Sync bottom nav langsung di sini — tidak perlu override window.navigateTo
  document.querySelectorAll('.bottom-nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === pageId);
  });

  const user = getSession();
  if (!user) return;

  try {
    switch (pageId) {
      case 'page-dashboard': await renderDashboard(user); break;
      case 'page-ruangan': await renderRuangan(user); break;
      case 'page-booking': await renderBooking(user); break;
      case 'page-barang': await renderBarang(user); break;
      case 'page-usulan': await renderUsulan(user); break;
      case 'page-sk': await renderSK(user); break;
      case 'page-akun': await renderAkun(user); break;
      case 'page-kelola-akun': await renderKelolaAkun(user); break;
      case 'page-surat-admin': await renderSuratAdmin(user); break;
      case 'page-profil': await renderProfil(user); break;
    }
  } catch (err) {
    console.error('navigateTo error:', err);
    showToast('Gagal memuat halaman. Periksa koneksi.', 'error');
  }
}

function setButtonLoading(form, isLoading, text = 'Memproses...') {
  const btn = form.querySelector('button[type="submit"]');
  if (!btn) return;
  if (isLoading) {
    btn.dataset.originalText = btn.innerHTML;
    btn.disabled = true;
    btn.style.cursor = 'wait';
    btn.innerHTML = `<svg style="width:16px;height:16px;margin-right:6px;animation:spin 1s linear infinite;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg> ${text}`;
  } else {
    btn.disabled = false;
    btn.style.cursor = '';
    if (btn.dataset.originalText) {
      btn.innerHTML = btn.dataset.originalText;
    }
  }
}

// compressImage — defined below in the pages section (with quality param)
/* ============================================================
   e-Labvocabeauty | Pages: Dashboard & Ruangan (Card Grid)
   ============================================================ */

function badgeStatus(s) { const m = { 'Tersedia': 'badge-success', 'Digunakan': 'badge-info', 'Belum Bersih': 'badge-warning' }; return `<span class="badge ${m[s] || 'badge-muted'}">${s}</span>`; }
function badgeKondisi(s) { const m = { 'Baik': 'badge-success', 'Rusak': 'badge-danger', 'Expired': 'badge-warning' }; return `<span class="badge ${m[s] || 'badge-muted'}">${s}</span>`; }
function badgeBooking(s) { const m = { 'Menunggu Persetujuan': 'badge-warning', 'Disetujui': 'badge-success', 'Ditolak': 'badge-danger', 'Selesai': 'badge-muted' }; return `<span class="badge ${m[s] || 'badge-muted'}">${s}</span>`; }
function badgeUsulan(s) { const m = { 'Menunggu': 'badge-warning', 'Disetujui': 'badge-success', 'Ditolak': 'badge-danger' }; return `<span class="badge ${m[s] || 'badge-muted'}">${s}</span>`; }
function badgeAkun(s) { const m = { 'Menunggu Persetujuan': 'badge-warning', 'Disetujui': 'badge-success', 'Ditolak': 'badge-danger' }; return `<span class="badge ${m[s] || 'badge-muted'}">${s}</span>`; }

// ============================================================
// DASHBOARD
// ============================================================
async function renderDashboard(user) {
  await checkExpiredBarang();
  await checkBookingStatus();
  const [ruangan, barang, booking, usulan, users] = await Promise.all([
    sbGetAll('elab_ruangan', { select: 'id, nama, status' }),
    sbGetAll('elab_barang', { select: 'id, nama, kondisi, lokasi' }),
    sbGetAll('elab_booking', { select: 'id, status, user_id, ruangan_id, tanggal, pemohon, keperluan' }),
    sbGetAll('elab_usulan', { select: 'id, status, user_id, nama_barang, pemohon' }),
    sbGetAll('elab_users', { select: 'id, status, role' }),
  ]);
  const isSA = user.role === 'superadmin';
  const tersedia = ruangan.filter(r => r.status === 'Tersedia').length;
  const digunakan = ruangan.filter(r => r.status === 'Digunakan').length;
  const belumBersih = ruangan.filter(r => r.status === 'Belum Bersih').length;
  const barangExp = barang.filter(b => b.kondisi === 'Expired').length;
  const barangRusak = barang.filter(b => b.kondisi === 'Rusak').length;
  const bookingPending = isSA
    ? booking.filter(b => b.status === 'Menunggu Persetujuan').length
    : booking.filter(b => b.user_id === user.id && b.status === 'Menunggu Persetujuan').length;
  const usulanPending = isSA
    ? usulan.filter(u => u.status === 'Menunggu').length
    : usulan.filter(u => u.user_id === user.id && u.status === 'Menunggu').length;
  const akunPending = users.filter(u => u.status === 'Menunggu Persetujuan').length;

  let cards = `
    <div class="stat-card accent-1"><div class="stat-value">${tersedia}</div><div class="stat-label">Ruangan Tersedia</div></div>
    <div class="stat-card accent-2"><div class="stat-value">${digunakan}</div><div class="stat-label">Ruangan Digunakan</div></div>
    <div class="stat-card accent-4"><div class="stat-value">${belumBersih}</div><div class="stat-label">Belum Bersih</div></div>
    <div class="stat-card accent-3"><div class="stat-value">${barang.length}</div><div class="stat-label">Total Barang</div></div>
    <div class="stat-card accent-5"><div class="stat-value">${barangExp + barangRusak}</div><div class="stat-label">Barang Rusak/Expired</div></div>
    <div class="stat-card accent-1"><div class="stat-value">${bookingPending}</div><div class="stat-label">Booking Menunggu</div></div>
    <div class="stat-card accent-2"><div class="stat-value">${usulanPending}</div><div class="stat-label">Usulan Pending</div></div>`;

  if (isSA && akunPending > 0) {
    cards += `<div class="stat-card accent-4"><div class="stat-value">${akunPending}</div><div class="stat-label">Akun Menunggu Validasi</div></div>`;
  }
  document.getElementById('dashboard-cards').innerHTML = cards;

  const th = s => `<th style="padding:10px 16px;font-size:0.8rem;color:var(--text-muted);white-space:nowrap;text-align:left;">${s}</th>`;
  const mkTable = (heads, rows) => `<div style="overflow-x: auto; width: 100%;"><table class="dash-mini-table"><thead><tr>${heads.map(th).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;

  let rb = isSA ? booking.slice(-5).reverse() : booking.filter(b => b.user_id === user.id).slice(-5).reverse();
  const bRows = rb.length
    ? rb.map(b => { const r = ruangan.find(x => x.id === b.ruangan_id); return `<tr><td>${b.pemohon}</td><td>${r ? r.nama : '-'}</td><td>${formatDate(b.tanggal)}</td><td>${badgeBooking(b.status)}</td></tr>`; }).join('')
    : `<tr><td colspan="4" class="dash-empty">Belum ada data booking</td></tr>`;

  let ru = isSA ? usulan.slice(-5).reverse() : usulan.filter(u => u.user_id === user.id).slice(-5).reverse();
  const uRows = ru.length
    ? ru.map(u => `<tr><td>${u.nama_barang}</td><td>${u.pemohon}</td><td>${badgeUsulan(u.status)}</td></tr>`).join('')
    : `<tr><td colspan="3" class="dash-empty">Belum ada usulan</td></tr>`;

  const bm = barang.filter(b => b.kondisi !== 'Baik').slice(0, 5);
  const bmRows = bm.length
    ? bm.map(b => { const r = ruangan.find(x => x.id === b.lokasi); return `<tr><td>${b.nama}</td><td>${r ? r.nama : '-'}</td><td>${badgeKondisi(b.kondisi)}</td></tr>`; }).join('')
    : `<tr><td colspan="3" class="dash-empty">Semua barang dalam kondisi baik</td></tr>`;

  document.getElementById('dashboard-tables').innerHTML = `
    <div class="dash-table-card"><div class="dash-table-header"><h3>Booking Terbaru</h3></div>${mkTable(['Pemohon', 'Ruangan', 'Tanggal', 'Status'], bRows)}</div>
    <div class="dash-table-card"><div class="dash-table-header"><h3>Usulan Barang Terbaru</h3></div>${mkTable(['Nama Barang', 'Pemohon', 'Status'], uRows)}</div>
    <div class="dash-table-card"><div class="dash-table-header"><h3>Barang Perlu Perhatian</h3></div>${mkTable(['Nama Barang', 'Lokasi', 'Kondisi'], bmRows)}</div>`;
}

// ============================================================
// RUANGAN — CARD GRID
// ============================================================
async function renderRuangan(user) {
  const isSA = user.role === 'superadmin';
  const btn = document.getElementById('btn-tambah-ruangan');
  btn.style.display = isSA ? '' : 'none';
  if (isSA) btn.onclick = () => openModalRuangan();

  await checkBookingStatus();
  await populateRuanganSelects();
  await renderRuanganGrid(user);
  // filter listener dipasang sekali via initFilters()
}

async function renderRuanganGrid(user) {
  const isSA = user.role === 'superadmin';
  const search = document.getElementById('filter-ruangan').value.toLowerCase();
  const status = document.getElementById('filter-status-ruangan').value;
  const grid = document.getElementById('grid-ruangan');
  grid.innerHTML = `<div class="item-card-loading">Memuat data...</div>`;

  let ruangan = await getRuangan({}, 'id, nama, status, kapasitas, foto, deskripsi, kode');
  if (search) ruangan = ruangan.filter(r => r.nama.toLowerCase().includes(search));
  if (status) ruangan = ruangan.filter(r => r.status === status);

  if (!ruangan.length) {
    grid.innerHTML = `<div class="item-grid-empty">Tidak ada data ruangan</div>`;
    return;
  }


  grid.innerHTML = ruangan.map(r => {
    const img = r.foto
      ? `<img src="${r.foto}" alt="${r.nama}" class="item-card-img item-card-img-clickable" onclick="openLightbox('${r.foto}')" title="Klik untuk lihat foto" />`
      : `<div class="item-card-img-placeholder"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg><span>Ruangan</span></div>`;
    const actions = isSA
      ? `<button class="btn btn-sm btn-secondary" onclick="openModalRuangan('${r.id}')">Edit</button>
         ${r.status === 'Belum Bersih' ? `<button class="btn btn-sm btn-success" onclick="withBtnLoading(this, () => overrideKebersihan('${r.id}'))">Override Bersih</button>` : ''}
         <button class="btn btn-sm btn-danger" onclick="hapusRuangan('${r.id}')">Hapus</button>`
      : '';
    return `
      <div class="item-card">
        <div class="item-card-media">${img}</div>
        <div class="item-card-body">
          <div class="item-card-status">${badgeStatus(r.status)}</div>
          ${r.kode ? `<div class="item-card-kode">🏷 ${r.kode}</div>` : ''}
          <h3 class="item-card-title">${r.nama}</h3>
          <div class="item-card-meta">
            <span><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;vertical-align:text-bottom;"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> Kap. ${r.kapasitas} orang</span>
          </div>
          ${r.deskripsi ? `<p class="item-card-desc">${r.deskripsi}</p>` : ''}
          ${actions ? `<div class="item-card-actions">${actions}</div>` : ''}
        </div>
      </div>`;
  }).join('');
}

function openModalRuangan(id = null) {
  document.getElementById('form-ruangan').reset();
  document.getElementById('ruangan-id').value = '';
  document.getElementById('modal-ruangan-title').textContent = id ? 'Edit Ruangan' : 'Tambah Ruangan';
  document.getElementById('ruangan-foto-preview').innerHTML = '';
  document.getElementById('ruangan-foto-preview').classList.add('hidden');

  if (id) {
    getRuangan({}, 'id, nama, kapasitas, deskripsi, foto, kode').then(ruangan => {
      const r = ruangan.find(x => x.id === id);
      if (!r) return;
      document.getElementById('ruangan-id').value = r.id;
      document.getElementById('ruangan-nama').value = r.nama;
      const kodeEl = document.getElementById('ruangan-kode');
      if (kodeEl) kodeEl.value = r.kode || '';
      document.getElementById('ruangan-kapasitas').value = r.kapasitas;
      document.getElementById('ruangan-deskripsi').value = r.deskripsi || '';
      document.getElementById('ruangan-foto').value = r.foto || '';
      if (r.foto) {
        const prev = document.getElementById('ruangan-foto-preview');
        prev.innerHTML = `<img src="${r.foto}" alt="preview" />`;
        prev.classList.remove('hidden');
      }
    });
  }
  openModal('modal-ruangan');
}

document.getElementById('ruangan-foto-file').addEventListener('change', async function () {
  const file = this.files[0];
  if (!file) return;
  const compressed = await compressImage(file);
  const prev = document.getElementById('ruangan-foto-preview');
  prev.innerHTML = `<img src="${compressed}" alt="preview" />`;
  prev.classList.remove('hidden');
  document.getElementById('ruangan-foto').value = '';
});

document.getElementById('form-ruangan').addEventListener('submit', async function (e) {
  e.preventDefault();
  const id = document.getElementById('ruangan-id').value;
  const nama = document.getElementById('ruangan-nama').value.trim();
  const kapasitas = parseInt(document.getElementById('ruangan-kapasitas').value);
  const deskripsi = document.getElementById('ruangan-deskripsi').value.trim();
  const fotoUrl = document.getElementById('ruangan-foto').value.trim();
  const fotoFile = document.getElementById('ruangan-foto-file').files[0];

  if (!nama || !kapasitas) { showToast('Nama dan kapasitas wajib diisi.', 'error'); return; }

  const kodeEl = document.getElementById('ruangan-kode');
  const kode = kodeEl ? kodeEl.value.trim().toUpperCase() : '';

  setButtonLoading(e.target, true, 'Menyimpan...');

  const saveRuangan = async (foto) => {
    try {
      if (id) {
        await updateRuangan(id, { nama, kapasitas, deskripsi, kode, foto });
      } else {
        await createRuangan({ nama, kapasitas, deskripsi, kode, foto, status: 'Tersedia' });
      }
      closeModal('modal-ruangan');
      await populateRuanganSelects();
      await renderRuanganGrid(getSession());
      showToast(id ? 'Ruangan berhasil diperbarui.' : 'Ruangan berhasil ditambahkan.');
    } catch { showToast('Gagal menyimpan ruangan.', 'error'); }
    finally { setButtonLoading(e.target, false); }
  };

  if (fotoFile) {
    try {
      const path = `ruangan_${Date.now()}`;
      const uploadedUrl = await uploadToStorage('foto-items', path, fotoFile);
      if (id && fotoUrl && fotoUrl.includes('/storage/v1/')) {
        const oldPath = extractStoragePath(fotoUrl, 'foto-items');
        if (oldPath) await deleteFromStorage('foto-items', oldPath);
      }
      await saveRuangan(uploadedUrl);
    } catch (err) { showToast('Upload foto gagal: ' + err.message, 'error'); setButtonLoading(e.target, false); }
  } else {
    await saveRuangan(fotoUrl || null);
  }
});

async function hapusRuangan(id) {
  openKonfirmasi('Hapus Ruangan', 'Apakah Anda yakin ingin menghapus ruangan ini?', async () => {
    try {
      const rList = await getRuangan({}, 'id, foto');
      const rItem = rList.find(x => x.id === id);
      if (rItem?.foto && rItem.foto.includes('/storage/v1/')) {
        const p = extractStoragePath(rItem.foto, 'foto-items');
        if (p) await deleteFromStorage('foto-items', p);
      }
      await deleteRuangan(id);
      await populateRuanganSelects();
      await renderRuanganGrid(getSession());
      showToast('Ruangan berhasil dihapus.');
    } catch { showToast('Gagal menghapus ruangan.', 'error'); }
  });
}

async function overrideKebersihan(id) {
  try {
    await updateRuangan(id, { status: 'Tersedia' });
    await renderRuanganGrid(getSession());
    showToast('Status ruangan diubah menjadi Tersedia.');
  } catch { showToast('Gagal mengubah status.', 'error'); }
}

async function populateRuanganSelects() {
  const ruangan = await getRuangan({}, 'id, nama, kapasitas, kode');
  const fill = (selId, all, filter) => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = all;
    (filter ? ruangan.filter(filter) : ruangan).forEach(r => {
      sel.innerHTML += `<option value="${r.id}">${r.nama}${filter ? ` (Kap. ${r.kapasitas})` : ''}</option>`;
    });
    if (prev) sel.value = prev;
  };
  fill('barang-lokasi', '<option value="">-- Pilih Ruangan --</option>', null);
  fill('filter-ruangan-barang', '<option value="">Semua Ruangan</option>', null);
  fill('setujui-barang-lokasi', '<option value="">-- Pilih Ruangan --</option>', null);
}
/* ============================================================
   e-Labvocabeauty | Pages: Booking & Barang (Card Grid)
   ============================================================ */

// ============================================================
// BOOKING RUANGAN — Room Selection Cards
// ============================================================
async function renderBooking(user) {
  const isSA = user.role === 'superadmin';
  // Tampilkan area pilih ruangan hanya untuk non-SA
  const selArea = document.getElementById('booking-room-selection');
  if (selArea) selArea.style.display = isSA ? 'none' : 'block';

  // SA: tampilkan card container, sembunyikan tabel
  const saCards = document.getElementById('booking-sa-cards');
  const tableWrap = document.getElementById('booking-table-wrapper');
  if (saCards) saCards.style.display = isSA ? 'block' : 'none';
  if (tableWrap) tableWrap.style.display = isSA ? 'none' : '';

  // filter listener dipasang sekali via initFilters()
  if (!isSA) await renderRoomSelectionCards(user);
  await renderBookingTable(user);
}

async function renderRoomSelectionCards(user) {
  const grid = document.getElementById('grid-booking-rooms');
  if (!grid) return;
  grid.innerHTML = `<div class="item-card-loading">Memuat ruangan...</div>`;
  const ruangan = await getRuangan({}, 'id, nama, kapasitas, status, foto, deskripsi');
  const available = ruangan.filter(r => r.status === 'Tersedia');

  if (!ruangan.length) {
    grid.innerHTML = `<div class="item-grid-empty">Tidak ada data ruangan</div>`;
    return;
  }

  grid.innerHTML = ruangan.map(r => {
    const isTersedia = r.status === 'Tersedia';
    const img = r.foto
      ? `<img src="${r.foto}" alt="${r.nama}" class="item-card-img" ${!isTersedia ? 'style="filter: grayscale(80%); opacity: 0.7;"' : ''} />`
      : `<div class="item-card-img-placeholder" ${!isTersedia ? 'style="background: var(--bg-secondary); color: var(--text-muted);"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg><span>Ruangan</span></div>`;

    const cardClass = isTersedia ? "item-card room-select-card" : "item-card room-select-card disabled";
    const onClickAttr = isTersedia ? `onclick="openBookingFromCard('${r.id}')"` : "";
    const cardStyle = !isTersedia ? 'opacity:0.85; cursor:not-allowed;' : '';

    const btnHtml = isTersedia
      ? `<button class="btn btn-primary btn-sm" onclick="event.stopPropagation();openBookingFromCard('${r.id}')">Ajukan Booking</button>`
      : `<button class="btn btn-secondary btn-sm" disabled style="cursor:not-allowed;">Tidak Dapat Dibooking</button>`;

    return `
      <div class="${cardClass}" ${onClickAttr} style="${cardStyle}">
        <div class="item-card-media">${img}</div>
        <div class="item-card-body">
          <div style="margin-bottom:8px;">${badgeStatus(r.status)}</div>
          <h3 class="item-card-title">${r.nama}</h3>
          <div class="item-card-meta"><span>👥 Kap. ${r.kapasitas} orang</span></div>
          ${r.deskripsi ? `<p class="item-card-desc">${r.deskripsi}</p>` : ''}
          <div class="item-card-actions">
            ${btnHtml}
          </div>
        </div>
      </div>`;
  }).join('');
}

async function openBookingFromCard(ruanganId) {
  // Pre-fill the booking modal with the selected room
  const ruangan = await getRuangan({}, 'id, nama, kapasitas, status, foto, deskripsi');
  const r = ruangan.find(x => x.id === ruanganId);

  // Populate the select in modal
  const sel = document.getElementById('booking-ruangan');
  if (sel) {
    sel.innerHTML = '';
    ruangan.forEach(x => {
      const isTersedia = x.status === 'Tersedia';
      const labelStatus = isTersedia ? '' : ` - ${x.status === 'Digunakan' ? 'Sedang Dipinjam' : x.status}`;
      sel.innerHTML += `<option value="${x.id}" ${!isTersedia ? 'disabled' : ''}>${x.nama} (Kap. ${x.kapasitas})${labelStatus}</option>`;
    });
    sel.value = ruanganId;
  }

  // Show room info preview in modal
  const info = document.getElementById('booking-room-info');
  if (info && r) {
    const img = r.foto ? `<img src="${r.foto}" alt="${r.nama}" style="width:100%;max-height:160px;object-fit:cover;border-radius:8px;margin-bottom:10px;" />` : '';
    info.innerHTML = `${img}<p style="font-weight:600;color:var(--text-primary);margin-bottom:4px;">${r.nama}</p>
      <p style="font-size:0.88rem;color:var(--text-secondary);">Kapasitas: ${r.kapasitas} orang${r.deskripsi ? ' · ' + r.deskripsi : ''}</p>`;
    info.style.display = 'block';
  }
  document.getElementById('form-booking').reset();
  if (sel) sel.value = ruanganId;
  openModal('modal-booking');
}

let _bookingOffset = 0; let _barangOffset = 0; let _usulanOffset = 0;

async function renderBookingTable(user) {
  const isSA = user.role === 'superadmin';
  const filter = document.getElementById('filter-status-booking').value;

  const qFilter = {};
  if (!isSA) qFilter.user_id = user.id;
  if (filter) qFilter.status = filter;

  const [ruangan, bookings] = await Promise.all([
    getRuangan({}, 'id, nama'),
    getBooking(qFilter)
  ]);
  
  let data = bookings.slice().reverse();

  // Super Admin: tampilkan sebagai card-rows (bukan tabel biasa)
  if (isSA) {
    const container = document.getElementById('booking-sa-cards');
    if (!container) return;
    if (!data.length) {
      container.innerHTML = `<div class="item-grid-empty">Tidak ada data booking</div>`;
      return;
    }
    container.innerHTML = data.map((b, i) => {
      const r = ruangan.find(x => x.id === b.ruangan_id);
      const isValidasiBersih = b.status === 'Menunggu Validasi Bersih';
      const isMenunggu = b.status === 'Menunggu Persetujuan';

      // Foto kebersihan thumbnail
      const fotoThumb = (isValidasiBersih || b.foto_bersih)
        ? `<div class="booking-card-foto" onclick="openLightbox('${b.foto_bersih}')" title="Klik untuk lihat foto full">
             <img src="${b.foto_bersih}" alt="Foto Ruangan" />
             <div class="foto-overlay"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg></div>
           </div>`
        : `<div class="booking-card-foto booking-card-foto--empty">
             <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.4"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
           </div>`;

      // Tombol aksi
      let aksiHtml = '';
      if (isMenunggu) {
        aksiHtml = `
          <button class="btn btn-sm btn-success" onclick="withBtnLoading(this, () => setujuiBooking('${b.id}'))">Setujui</button>
          <button class="btn btn-sm btn-danger" onclick="withBtnLoading(this, () => bukaTolak('${b.id}','booking'))">Tolak</button>`;
      } else if (isValidasiBersih) {
        aksiHtml = `
          <button class="btn btn-sm btn-success" onclick="withBtnLoading(this, () => validasiBersih('${b.id}', true))">Validasi Bersih</button>
          <button class="btn btn-sm btn-warning" onclick="withBtnLoading(this, () => validasiBersih('${b.id}', false))">Tolak</button>`;
      }
      aksiHtml += `<button class="btn btn-sm btn-danger" onclick="withBtnLoading(this, () => hapusRiwayatBooking('${b.id}'))">Hapus</button>`;

      return `
        <div class="booking-row-card">
          ${fotoThumb}
          <div class="booking-row-body">
            <div class="booking-row-top">
              <div class="booking-row-info">
                <span class="booking-row-pemohon">${b.pemohon}</span>
                <span class="booking-row-ruangan">${r ? r.nama : '-'}</span>
              </div>
            </div>
            <div class="booking-row-meta">
              <span>📅 ${formatDate(b.tanggal)}</span>
              <span>🕐 ${b.jam_mulai} – ${b.jam_selesai}</span>
              <span>📝 ${b.keperluan}</span>
            </div>
            ${b.alasan_tolak ? `<div class="booking-row-tolak">❌ ${b.alasan_tolak}</div>` : ''}
          </div>
          <div class="booking-row-actions">
            <div class="booking-row-badge" style="margin-right:8px;">${badgeBooking(b.status)}</div>
            ${aksiHtml}
          </div>
        </div>`;
    }).join('');
    return;
  }

  // Admin biasa: tabel normal
  showLoading('tbody-booking', 8);
  const tbody = document.getElementById('tbody-booking');
  if (!data.length) { tbody.innerHTML = `<tr class="empty-row"><td colspan="8">Tidak ada data booking</td></tr>`; return; }

  tbody.innerHTML = data.map((b, i) => {
    const r = ruangan.find(x => x.id === b.ruangan_id);
    const isOwner = b.user_id === user.id;
    const bisaSelesai = isOwner && b.status === 'Disetujui' && !b.sudah_bersih;

    let aksi = '';
    if (!isSA && bisaSelesai) {
      aksi = `<button class="btn btn-sm btn-primary" onclick="withBtnLoading(this, () => bukaModalSelesai('${b.id}'))">Laporkan Selesai</button>`;
    } else if (!isSA && b.status === 'Menunggu Persetujuan') {
      aksi = `<button class="btn btn-sm btn-danger" onclick="withBtnLoading(this, () => batalBooking('${b.id}'))">Batalkan</button>`;
    }
    aksi += `${aksi ? ' ' : ''}<button class="btn btn-sm btn-danger" onclick="withBtnLoading(this, () => hapusRiwayatBooking('${b.id}'))">Hapus</button>`;

    return `<tr>
      <td>${i + 1}</td>
      <td>${b.pemohon}</td>
      <td>${r ? r.nama : '-'}</td>
      <td>${formatDate(b.tanggal)}</td>
      <td style="white-space:nowrap;">${b.jam_mulai} - ${b.jam_selesai}</td>
      <td style="max-width:180px;font-size:0.88rem;color:var(--text-secondary);">${b.keperluan}</td>
      <td>${badgeBooking(b.status)}${b.alasan_tolak ? `<div style="font-size:0.78rem;color:var(--danger);margin-top:4px;">${b.alasan_tolak}</div>` : ''}</td>
      <td><div class="table-actions">${aksi}</div></td>
    </tr>`;
  }).join('');
}

document.getElementById('form-booking').addEventListener('submit', async function (e) {
  e.preventDefault();
  const user = getSession();
  const ruanganId = document.getElementById('booking-ruangan').value;
  const tanggal = document.getElementById('booking-tanggal').value;
  const jamMulai = document.getElementById('booking-jam-mulai').value;
  const jamSelesai = document.getElementById('booking-jam-selesai').value;
  const keperluan = document.getElementById('booking-keperluan').value.trim();

  if (!ruanganId || !tanggal || !jamMulai || !jamSelesai || !keperluan) {
    showToast('Semua kolom wajib diisi.', 'error'); return;
  }
  if (jamMulai >= jamSelesai) {
    showToast('Jam selesai harus lebih besar dari jam mulai.', 'error'); return;
  }

  setButtonLoading(e.target, true, 'Mengajukan...');

  try {
    const konflik = await sbRpc('elab_cek_konflik_booking', {
      p_ruangan_id: ruanganId, p_tanggal: tanggal,
      p_jam_mulai: jamMulai, p_jam_selesai: jamSelesai,
    });
    if (konflik) { showToast('Ruangan sudah dibooking pada waktu tersebut.', 'error'); return; }

    await createBooking({
      user_id: user.id, pemohon: user.nama,
      ruangan_id: ruanganId, tanggal,
      jam_mulai: jamMulai, jam_selesai: jamSelesai, keperluan,
      status: 'Menunggu Persetujuan', sudah_bersih: false,
    });
    closeModal('modal-booking');
    document.getElementById('form-booking').reset();
    await renderBookingTable(user);
    showToast('Booking berhasil diajukan. Menunggu persetujuan.');
  } catch { showToast('Gagal mengajukan booking.', 'error'); }
  finally { setButtonLoading(e.target, false); }
});

async function setujuiBooking(id) {
  try {
    await updateBooking(id, { status: 'Disetujui' });
    const user = getSession();
    await renderBookingTable(user);
    await renderDashboard(user);
    showToast('Booking berhasil disetujui.');
  } catch { showToast('Gagal menyetujui booking.', 'error'); }
}

async function batalBooking(id) {
  openKonfirmasi('Batalkan Booking', 'Apakah Anda yakin ingin membatalkan booking ini?', async () => {
    try {
      await deleteBooking(id);
      await renderBookingTable(getSession());
      showToast('Booking dibatalkan.');
    } catch { showToast('Gagal membatalkan booking.', 'error'); }
  });
}

function bukaModalSelesai(bookingId) {
  document.getElementById('selesai-booking-id').value = bookingId;
  document.getElementById('selesai-foto').value = '';
  const prev = document.getElementById('selesai-foto-preview');
  prev.innerHTML = ''; prev.classList.add('hidden');
  openModal('modal-selesai');
}

document.getElementById('selesai-foto').addEventListener('change', function () {
  const file = this.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const prev = document.getElementById('selesai-foto-preview');
    prev.innerHTML = `<img src="${ev.target.result}" alt="Preview" />`;
    prev.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
});

document.getElementById('btn-konfirm-bersih').addEventListener('click', async function () {
  const bookingId = document.getElementById('selesai-booking-id').value;
  const fotoFile = document.getElementById('selesai-foto').files[0];
  if (!fotoFile) { showToast('Harap unggah foto kondisi ruangan.', 'error'); return; }

  const btn = this;
  btn.disabled = true;
  btn.textContent = 'Mengirim...';

  try {
    const path = `bersih_${Date.now()}.jpg`;
    const fotoUrl = await uploadToStorage('foto-items', path, fotoFile);
    await updateBooking(bookingId, { foto_bersih: fotoUrl, status: 'Menunggu Validasi Bersih' });
    closeModal('modal-selesai');
    await renderBookingTable(getSession());
    showToast('Laporan dikirim. Menunggu validasi Super Admin.');
  } catch (err) {
    console.error('Error kirim laporan:', err);
    showToast('Gagal mengirim laporan: ' + (err.message || 'Cek console.'), 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Kirim Laporan';
  }
});

// Helper: kompres gambar ke Base64 dengan ukuran dan kualitas tertentu
function compressImage(file, maxWidth = 800, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = ev => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(maxWidth / img.width, 1);
        canvas.width = img.width * ratio;
        canvas.height = img.height * ratio;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function validasiBersih(id, isDisetujui) {
  try {
    const booking = await getBooking({ id }, 'id, ruangan_id, sudah_bersih');
    const b = booking[0];
    if (!b) return;

    if (isDisetujui) {
      await updateBooking(id, { sudah_bersih: true, status: 'Selesai' });
      await updateRuangan(b.ruangan_id, { status: 'Tersedia' });
      showToast('Laporan kebersihan divalidasi. Ruangan kembali tersedia.');
    } else {
      await updateBooking(id, { status: 'Disetujui', foto_bersih: null });
      showToast('Laporan kebersihan ditolak. User harus melapor ulang.');
    }
    await renderBookingTable(getSession());
    await renderDashboard(getSession());
  } catch { showToast('Gagal memvalidasi kebersihan.', 'error'); }
}

function lihatFotoBersih(base64) {
  if (!base64) return;
  openLightbox(base64);
}

// ============================================================
// LIGHTBOX — tampilkan gambar fullscreen
// ============================================================
function openLightbox(src) {
  if (!src) return;
  const overlay = document.getElementById('modal-lightbox');
  const img = document.getElementById('lightbox-img');
  if (!overlay || !img) return;
  img.src = src;
  overlay.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  const overlay = document.getElementById('modal-lightbox');
  if (overlay) overlay.classList.add('hidden');
  document.body.style.overflow = '';
}

// Tutup lightbox dengan tombol Escape
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeLightbox();
});

function hapusRiwayatBooking(id) {
  openKonfirmasi('Hapus Riwayat', 'Yakin ingin menghapus riwayat booking ini dari database secara permanen?', async () => {
    try {
      await deleteBooking(id);
      await renderBookingTable(getSession());
      showToast('Riwayat booking dihapus.');
    } catch { showToast('Gagal menghapus riwayat.', 'error'); }
  });
}

// ============================================================
// MANAJEMEN BARANG — CARD GRID
// ============================================================
// State pilihan ruangan di halaman barang
let _selectedBarangRuanganId = null;

async function renderBarang(user) {
  const isSA = user.role === 'superadmin';
  const btn = document.getElementById('btn-tambah-barang');
  btn.style.display = isSA ? '' : 'none';
  if (isSA) btn.onclick = () => openModalBarang();

  await populateRuanganSelects();
  await buildBarangRoomPicker();

  // Tampilkan prompt, sembunyikan grid & filter sampai ruangan dipilih
  if (_selectedBarangRuanganId === null) {
    document.getElementById('barang-room-prompt')?.classList.remove('hidden');
    document.getElementById('grid-barang')?.classList.add('hidden');
    document.getElementById('barang-filter-bar')?.classList.add('hidden');
  } else {
    document.getElementById('barang-room-prompt')?.classList.add('hidden');
    document.getElementById('grid-barang')?.classList.remove('hidden');
    document.getElementById('barang-filter-bar')?.classList.remove('hidden');
    await renderBarangGrid(user);
  }
}

async function buildBarangRoomPicker() {
  const chipsContainer = document.getElementById('barang-room-chips');
  if (!chipsContainer) return;

  const ruangan = await getRuangan({}, 'id, nama, kode');

  // Opsi "Tampilkan Semua"
  const allChip = `<button class="room-chip room-chip-all ${ _selectedBarangRuanganId === '' ? 'active' : ''}" onclick="selectBarangRoom('')">Tampilkan Semua</button>`;

  const roomChips = ruangan.map(r => {
    const isActive = _selectedBarangRuanganId === r.id ? 'active' : '';
    const kodeBadge = r.kode ? `<span class="room-chip-kode">${r.kode}</span>` : '';
    return `<button class="room-chip ${isActive}" onclick="selectBarangRoom('${r.id}')">${kodeBadge}${r.nama}</button>`;
  }).join('');

  chipsContainer.innerHTML = allChip + roomChips;
}

function selectBarangRoom(ruanganId) {
  // ruanganId bisa string kosong '' (tampilkan semua) atau UUID
  _selectedBarangRuanganId = ruanganId;

  // Sync filter dropdown ke pilihan chip
  const selFilter = document.getElementById('filter-ruangan-barang');
  if (selFilter) selFilter.value = ruanganId;

  // Tampilkan grid & filter, sembunyikan prompt
  document.getElementById('barang-room-prompt')?.classList.add('hidden');
  document.getElementById('grid-barang')?.classList.remove('hidden');
  document.getElementById('barang-filter-bar')?.classList.remove('hidden');

  // Update active chip
  document.querySelectorAll('.room-chip').forEach(c => c.classList.remove('active'));
  const allChips = document.querySelectorAll('.room-chip');
  allChips.forEach(c => {
    const onclick = c.getAttribute('onclick') || '';
    if (onclick.includes(`selectBarangRoom('${ruanganId}')`)) c.classList.add('active');
  });

  const user = getSession();
  if (user) renderBarangGrid(user);
}

async function exportBarangExcel() {
  const btn = document.getElementById('btn-export-barang');
  if (!btn) return;
  const originalText = btn.textContent;
  btn.textContent = 'Mengekspor...';
  btn.disabled = true;

  try {
    const search = document.getElementById('filter-barang').value.toLowerCase();
    const kondisi = document.getElementById('filter-kondisi-barang').value;
    const lokasi = _selectedBarangRuanganId;

    const qFilter = {};
    if (kondisi) qFilter.kondisi = kondisi;
    if (lokasi) qFilter.lokasi = lokasi;

    const [ruangan, allBarang] = await Promise.all([
      getRuangan({}, 'id, nama'),
      getBarang(qFilter)
    ]);

    let data = allBarang;
    if (search) data = data.filter(b => b.nama.toLowerCase().includes(search) || b.kategori?.toLowerCase().includes(search));

    if (!data.length) {
      showToast('Tidak ada data untuk diekspor.', 'error');
      return;
    }

    let tableHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="UTF-8"></head>
      <body>
        <table border="1">
          <thead>
            <tr>
              <th style="background-color: #f2f2f2;">No</th>
              <th style="background-color: #f2f2f2;">Nama Barang</th>
              <th style="background-color: #f2f2f2;">Kategori</th>
              <th style="background-color: #f2f2f2;">Jumlah</th>
              <th style="background-color: #f2f2f2;">Kondisi</th>
              <th style="background-color: #f2f2f2;">Lokasi/Ruangan</th>
              <th style="background-color: #f2f2f2;">Kadaluarsa</th>
            </tr>
          </thead>
          <tbody>
    `;

    data.forEach((b, i) => {
      const r = ruangan.find(x => x.id === b.lokasi);
      const rName = r ? r.nama : '-';
      const exp = b.kadaluarsa ? formatDate(b.kadaluarsa) : '-';
      tableHtml += `
        <tr>
          <td>${i + 1}</td>
          <td>${b.nama || '-'}</td>
          <td>${b.kategori || '-'}</td>
          <td>${b.jumlah || 0}</td>
          <td>${b.kondisi || '-'}</td>
          <td>${rName}</td>
          <td>${exp}</td>
        </tr>
      `;
    });

    tableHtml += `
          </tbody>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([tableHtml], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Data_Barang_Lab.xls';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    showToast('Gagal mengekspor data.', 'error');
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

async function renderBarangGrid(user) {
  const isSA = user.role === 'superadmin';
  const search = document.getElementById('filter-barang').value.toLowerCase();
  const kondisi = document.getElementById('filter-kondisi-barang').value;
  const lokasi = _selectedBarangRuanganId;
  // Tampilkan skeleton sementara fetch berjalan
  showSkeletonCards('grid-barang', 6);

  const qFilter = {};
  if (kondisi) qFilter.kondisi = kondisi;
  if (lokasi) qFilter.lokasi = lokasi;

  const [ruangan, barang] = await Promise.all([
    getRuangan({}, 'id, nama'), 
    getBarang(qFilter)
  ]);
  
  let data = barang;
  if (search) data = data.filter(b => b.nama.toLowerCase().includes(search) || b.kategori?.toLowerCase().includes(search));

  const grid = document.getElementById('grid-barang');
  if (!data.length) {
    grid.innerHTML = `<div class="item-grid-empty">Tidak ada data barang</div>`;
    document.getElementById('barang-pagination')?.remove();
    return;
  }

  // Pagination
  const totalPages = Math.ceil(data.length / BARANG_PAGE_SIZE);
  _barangPage = Math.min(_barangPage, totalPages - 1);
  const paged = data.slice(_barangPage * BARANG_PAGE_SIZE, (_barangPage + 1) * BARANG_PAGE_SIZE);
  grid.innerHTML = paged.map(b => {
    const r = ruangan.find(x => x.id === b.lokasi);
    const img = b.foto
      ? `<img src="${b.foto}" alt="${b.nama}" class="item-card-img item-card-img-clickable" loading="lazy" onclick="openLightbox('${b.foto}')" title="Klik untuk lihat foto" />`
      : `<div class="item-card-img-placeholder"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/></svg><span>Barang</span></div>`;
    const actions = isSA
      ? `<button class="btn btn-sm btn-secondary" onclick="openModalBarang('${b.id}')">Edit</button>
         <button class="btn btn-sm btn-danger" onclick="hapusBarang('${b.id}')">Hapus</button>`
      : '';
    return `
      <div class="item-card">
        <div class="item-card-media">${img}</div>
        <div class="item-card-body">
          <div class="item-card-status">${badgeKondisi(b.kondisi)}</div>
          <h3 class="item-card-title">${b.nama}</h3>
          <div class="item-card-meta">
            <span><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;vertical-align:text-bottom;"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg> ${b.jumlah} unit</span>
            ${b.kategori ? `<span><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;vertical-align:text-bottom;"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg> ${b.kategori}</span>` : ''}
          </div>
          ${r ? `<p class="item-card-location"><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;vertical-align:text-bottom;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg> ${r.nama}</p>` : ''}
          ${b.kadaluarsa ? `<p class="item-card-exp ${b.kondisi === 'Expired' ? 'text-danger' : ''}"><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;vertical-align:text-bottom;"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg> Exp: ${formatDate(b.kadaluarsa)}</p>` : ''}
          ${actions ? `<div class="item-card-actions">${actions}</div>` : ''}
        </div>
      </div>`;
  }).join('');

  // Render pagination controls
  let paginationEl = document.getElementById('barang-pagination');
  if (totalPages <= 1) { paginationEl?.remove(); return; }
  if (!paginationEl) {
    paginationEl = document.createElement('div');
    paginationEl.id = 'barang-pagination';
    paginationEl.className = 'pagination-bar';
    grid.parentNode.insertBefore(paginationEl, grid.nextSibling);
  }
  paginationEl.innerHTML = `
    <button class="btn btn-sm btn-secondary" ${_barangPage === 0 ? 'disabled' : ''} onclick="_barangPage--;renderBarangGrid(getSession(),_barangPage)">← Sebelumnya</button>
    <span style="font-size:0.9rem;color:var(--text-muted);">Halaman ${_barangPage + 1} / ${totalPages} &nbsp;(${data.length} barang)</span>
    <button class="btn btn-sm btn-secondary" ${_barangPage >= totalPages - 1 ? 'disabled' : ''} onclick="_barangPage++;renderBarangGrid(getSession(),_barangPage)">Selanjutnya →</button>
  `;
}

function openModalBarang(id = null) {
  document.getElementById('form-barang').reset();
  document.getElementById('barang-id').value = '';
  document.getElementById('modal-barang-title').textContent = id ? 'Edit Barang' : 'Tambah Barang';
  const prev = document.getElementById('barang-foto-preview');
  if (prev) { prev.innerHTML = ''; prev.classList.add('hidden'); }

  if (id) {
    getBarang({ id }, 'id, nama, kategori, jumlah, kondisi, kadaluarsa, lokasi, foto').then(barang => {
      const b = barang.find(x => x.id === id);
      if (!b) return;
      document.getElementById('barang-id').value = b.id;
      document.getElementById('barang-nama').value = b.nama;
      document.getElementById('barang-kategori').value = b.kategori || '';
      document.getElementById('barang-jumlah').value = b.jumlah;
      document.getElementById('barang-kondisi').value = b.kondisi;
      document.getElementById('barang-kadaluarsa').value = b.kadaluarsa || '';
      document.getElementById('barang-lokasi').value = b.lokasi || '';
      if (b.foto && prev) {
        prev.innerHTML = `<img src="${b.foto}" alt="preview" />`;
        prev.classList.remove('hidden');
      }
    });
  }
  openModal('modal-barang');
}

const barangFotoInput = document.getElementById('barang-foto-file');
if (barangFotoInput) {
  barangFotoInput.addEventListener('change', async function () {
    const file = this.files[0];
    if (!file) return;
    const compressed = await compressImage(file);
    const prev = document.getElementById('barang-foto-preview');
    if (prev) {
      prev.innerHTML = `<img src="${compressed}" alt="preview" />`;
      prev.classList.remove('hidden');
    }
    const urlInput = document.getElementById('barang-foto-url');
    if (urlInput) urlInput.value = '';
  });
}

document.getElementById('form-barang').addEventListener('submit', async function (e) {
  e.preventDefault();
  const id = document.getElementById('barang-id').value;
  const nama = document.getElementById('barang-nama').value.trim();
  const kategori = document.getElementById('barang-kategori').value.trim();
  const jumlah = parseInt(document.getElementById('barang-jumlah').value);
  const kondisi = document.getElementById('barang-kondisi').value;
  const kadaluarsa = document.getElementById('barang-kadaluarsa').value || null;
  const lokasi = document.getElementById('barang-lokasi').value || null;
  const fotoFile = document.getElementById('barang-foto-file')?.files[0];
  const fotoUrl = document.getElementById('barang-foto-url')?.value.trim() || null;

  if (!nama || !jumlah) { showToast('Nama dan jumlah wajib diisi.', 'error'); return; }

  setButtonLoading(e.target, true, 'Menyimpan...');

  const saveBarang = async (foto) => {
    try {
      if (id) {
        await updateBarang(id, { nama, kategori, jumlah, kondisi, kadaluarsa, lokasi, foto });
      } else {
        await createBarang({ nama, kategori, jumlah, kondisi, kadaluarsa, lokasi, foto });
      }
      closeModal('modal-barang');
      await renderBarangGrid(getSession());
      showToast(id ? 'Barang berhasil diperbarui.' : 'Barang berhasil ditambahkan.');
    } catch { showToast('Gagal menyimpan barang.', 'error'); }
    finally { setButtonLoading(e.target, false); }
  };

  if (fotoFile) {
    try {
      const path = `barang_${Date.now()}`;
      const uploadedUrl = await uploadToStorage('foto-items', path, fotoFile);
      if (id && fotoUrl && fotoUrl.includes('/storage/v1/')) {
        const oldPath = extractStoragePath(fotoUrl, 'foto-items');
        if (oldPath) await deleteFromStorage('foto-items', oldPath);
      }
      await saveBarang(uploadedUrl);
    } catch (err) { showToast('Upload foto gagal: ' + err.message, 'error'); setButtonLoading(e.target, false); }
  } else {
    await saveBarang(fotoUrl);
  }
});

async function hapusBarang(id) {
  openKonfirmasi('Hapus Barang', 'Apakah Anda yakin ingin menghapus barang ini?', async () => {
    try {
      const bList = await getBarang({ id }, 'id, foto');
      const bItem = bList.find(x => x.id === id);
      if (bItem?.foto && bItem.foto.includes('/storage/v1/')) {
        const p = extractStoragePath(bItem.foto, 'foto-items');
        if (p) await deleteFromStorage('foto-items', p);
      }
      await deleteBarang(id);
      await renderBarangGrid(getSession());
      showToast('Barang berhasil dihapus.');
    } catch { showToast('Gagal menghapus barang.', 'error'); }
  });
}
/* ============================================================
   e-Labvocabeauty | Pages: Usulan, Akun, Kelola Akun, Profil
   ============================================================ */

// ============================================================
// USULAN BARANG — SA & Admin bisa tambah + foto
// ============================================================
async function renderUsulan(user) {
  const btn = document.getElementById('btn-tambah-usulan');
  btn.style.display = '';
  btn.onclick = () => { document.getElementById('form-usulan').reset(); clearUsulanFoto(); openModal('modal-usulan'); };
  await renderUsulanTable(user);
}

function clearUsulanFoto() {
  const prev = document.getElementById('usulan-foto-preview');
  if (prev) { prev.innerHTML = ''; prev.classList.add('hidden'); }
}

async function renderUsulanTable(user) {
  const isSA = user.role === 'superadmin';
  showLoading('tbody-usulan', 8);

  const qFilter = isSA ? {} : { user_id: user.id };
  let data = await getUsulan(qFilter);
  data = data.slice().reverse();
  window._cachedUsulan = data;

  const tbody = document.getElementById('tbody-usulan');
  if (!data.length) { tbody.innerHTML = `<tr class="empty-row"><td colspan="8">Tidak ada data usulan</td></tr>`; return; }

  tbody.innerHTML = data.map((u, i) => {
    const fotoHtml = u.foto_usulan
      ? `<img src="${u.foto_usulan}" alt="foto" class="foto-thumb-clickable" onclick="openLightbox('${u.foto_usulan}')" title="Klik untuk lihat foto" />`
      : '<span style="color:var(--text-muted);font-size:0.8rem;">—</span>';
    let aksi = '';
    if (isSA) {
      if (u.status === 'Menunggu') {
        aksi = `<button class="btn btn-sm btn-success" onclick="withBtnLoading(this, () => setujuiUsulan('${u.id}'))">Setujui</button>
                <button class="btn btn-sm btn-warning" onclick="withBtnLoading(this, () => bukaTolak('${u.id}','usulan'))">Tolak</button>`;
      }
      aksi += `${aksi ? ' ' : ''}<button class="btn btn-sm btn-danger" onclick="withBtnLoading(this, () => hapusUsulan('${u.id}'))">Hapus</button>`;
    } else {
      if (u.status === 'Menunggu') {
        aksi = `<button class="btn btn-sm btn-danger" onclick="withBtnLoading(this, () => hapusUsulan('${u.id}'))">Batalkan</button>`;
      } else {
        aksi = `<button class="btn btn-sm btn-danger" onclick="withBtnLoading(this, () => hapusUsulan('${u.id}'))">Hapus</button>`;
      }
    }
    return `<tr>
      <td data-label="NO">${i + 1}</td>
      <td data-label="FOTO">${fotoHtml}</td>
      <td data-label="PEMOHON">${u.pemohon}</td>
      <td data-label="NAMA BARANG"><strong>${u.nama_barang}</strong></td>
      <td data-label="JUMLAH">${u.jumlah}</td>
      <td data-label="ALASAN" style="max-width:160px;font-size:0.88rem;color:var(--text-secondary);">${u.alasan}</td>
      <td data-label="EST. HARGA">${formatRupiah(u.harga)}</td>
      <td data-label="STATUS">${badgeUsulan(u.status)}${u.alasan_tolak ? `<div style="font-size:0.78rem;color:var(--danger);margin-top:4px;">${u.alasan_tolak}</div>` : ''}</td>
      <td data-label="AKSI"><div class="table-actions">${aksi}</div></td>
    </tr>`;
  }).join('');
}

const usulanFotoInput = document.getElementById('usulan-foto-file');
if (usulanFotoInput) {
  usulanFotoInput.addEventListener('change', async function () {
    const file = this.files[0]; if (!file) return;
    const compressed = await compressImage(file);
    const prev = document.getElementById('usulan-foto-preview');
    if (prev) { prev.innerHTML = `<img src="${compressed}" alt="preview" />`; prev.classList.remove('hidden'); }
  });
}

document.getElementById('form-usulan').addEventListener('submit', async function (e) {
  e.preventDefault();
  const user = getSession();
  const namaBarang = document.getElementById('usulan-nama').value.trim();
  const jumlah = parseInt(document.getElementById('usulan-jumlah').value);
  const alasan = document.getElementById('usulan-alasan').value.trim();
  const harga = parseInt(document.getElementById('usulan-harga').value);
  const fotoFile = document.getElementById('usulan-foto-file')?.files[0];

  if (!namaBarang || !jumlah || !alasan || !harga) {
    showToast('Semua kolom wajib diisi.', 'error'); return;
  }

  setButtonLoading(e.target, true, 'Mengajukan...');

  const submitUsulan = async (foto_usulan) => {
    try {
      await createUsulan({ user_id: user.id, pemohon: user.nama, nama_barang: namaBarang, jumlah, alasan, harga, foto_usulan: foto_usulan || null, status: 'Menunggu' });
      closeModal('modal-usulan');
      document.getElementById('form-usulan').reset();
      clearUsulanFoto();
      await renderUsulanTable(user);
      showToast('Usulan barang berhasil diajukan.');
    } catch { showToast('Gagal mengajukan usulan.', 'error'); }
    finally { setButtonLoading(e.target, false); }
  };
  if (fotoFile) {
    const compressed = await compressImage(fotoFile);
    await submitUsulan(compressed);
  } else {
    await submitUsulan(null);
  }
});

// ---- Lazy-loading helper untuk tombol inline (cegah double klik) ----
// Penggunaan: onclick="withBtnLoading(this, () => fungsiAsync())"
async function withBtnLoading(btn, asyncFn) {
  if (btn.disabled) return;
  const orig = btn.innerHTML;
  btn.disabled = true;
  btn.style.opacity = '0.7';
  btn.style.cursor = 'wait';
  btn.innerHTML = `<svg style="width:14px;height:14px;animation:spin 1s linear infinite;vertical-align:middle;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;
  try {
    await asyncFn();
  } finally {
    btn.disabled = false;
    btn.style.opacity = '';
    btn.style.cursor = '';
    btn.innerHTML = orig;
  }
}

async function setujuiUsulan(id) {
  const usulan = window._cachedUsulan || [];
  const u = usulan.find(x => x.id === id);
  if (!u) return;

  // Isi form
  document.getElementById('setujui-usulan-id').value = u.id;
  document.getElementById('setujui-barang-nama').value = u.nama_barang || '';
  document.getElementById('setujui-barang-kategori').value = 'Pengadaan Baru';
  document.getElementById('setujui-barang-jumlah').value = u.jumlah || '';
  document.getElementById('setujui-barang-kondisi').value = 'Baik';
  document.getElementById('setujui-barang-kadaluarsa').value = '';



  // Preview foto dari usulan
  const prev = document.getElementById('setujui-barang-foto-preview');
  const fileInput = document.getElementById('setujui-barang-foto-file');
  if (fileInput) fileInput.value = '';
  if (u.foto_usulan) {
    prev.innerHTML = `<img src="${u.foto_usulan}" alt="foto usulan" />`;
    prev.classList.remove('hidden');
  } else {
    prev.innerHTML = '';
    prev.classList.add('hidden');
  }

  openModal('modal-setujui-usulan');
}

// Listener foto pada modal setujui usulan
const setujuiFotoInput = document.getElementById('setujui-barang-foto-file');
if (setujuiFotoInput) {
  setujuiFotoInput.addEventListener('change', async function () {
    const file = this.files[0]; if (!file) return;
    const compressed = await compressImage(file);
    const prev = document.getElementById('setujui-barang-foto-preview');
    if (prev) { prev.innerHTML = `<img src="${compressed}" alt="preview" />`; prev.classList.remove('hidden'); }
  });
}

// Submit form setujui usulan → simpan barang + update status usulan
document.getElementById('form-setujui-usulan')?.addEventListener('submit', async function (e) {
  e.preventDefault();
  const usulanId = document.getElementById('setujui-usulan-id').value;
  const nama = document.getElementById('setujui-barang-nama').value.trim();
  const kategori = document.getElementById('setujui-barang-kategori').value.trim();
  const jumlah = parseInt(document.getElementById('setujui-barang-jumlah').value);
  const kondisi = document.getElementById('setujui-barang-kondisi').value;
  const kadaluarsa = document.getElementById('setujui-barang-kadaluarsa').value || null;
  const lokasi = document.getElementById('setujui-barang-lokasi').value || null;
  const fotoFile = document.getElementById('setujui-barang-foto-file')?.files[0];

  // Ambil foto dari preview jika tidak ada file baru
  const prevImg = document.getElementById('setujui-barang-foto-preview')?.querySelector('img');
  const fotoLama = prevImg ? prevImg.src : null;

  if (!nama || !jumlah) { showToast('Nama dan jumlah wajib diisi.', 'error'); return; }

  setButtonLoading(e.target, true, 'Menyimpan...');

  const doSave = async (foto) => {
    try {
      await updateUsulan(usulanId, { status: 'Disetujui' });
      await createBarang({ nama, kategori, jumlah, kondisi, kadaluarsa, lokasi, foto: foto || null });
      closeModal('modal-setujui-usulan');
      const user = getSession();
      await renderUsulanTable(user);
      await renderDashboard(user);
      showToast('Usulan disetujui. Barang ditambahkan ke inventaris.');
    } catch { showToast('Gagal menyetujui usulan.', 'error'); }
    finally { setButtonLoading(e.target, false); }
  };

  if (fotoFile) {
    const compressed = await compressImage(fotoFile);
    await doSave(compressed);
  } else {
    // pakai foto lama dari usulan (sudah di-preview)
    const isExternalUrl = fotoLama && !fotoLama.startsWith('data:') && fotoLama.startsWith('http');
    await doSave(isExternalUrl ? fotoLama : (fotoLama || null));
  }
});

// ============================================================
// PERSETUJUAN AKUN
// ============================================================
async function renderAkun(user) {
  await renderAkunTable();
}

async function renderAkunTable() {
  showLoading('tbody-akun', 7);
  const users = (await getUsers()).filter(u => u.role !== 'superadmin').slice().reverse();
  const tbody = document.getElementById('tbody-akun');
  if (!users.length) { tbody.innerHTML = `<tr class="empty-row"><td colspan="7">Tidak ada akun yang terdaftar</td></tr>`; return; }

  tbody.innerHTML = users.map((u, i) => {
    let aksi = u.status === 'Menunggu Persetujuan'
      ? `<button class="btn btn-sm btn-success" onclick="withBtnLoading(this, () => setujuiAkun('${u.id}'))">Setujui</button>
         <button class="btn btn-sm btn-danger"  onclick="withBtnLoading(this, () => tolakAkun('${u.id}'))">Tolak</button>`
      : `<span style="color:var(--text-muted);font-size:0.85rem;display:none;">${u.status}</span>`;

    const initial = u.nama ? u.nama.charAt(0).toUpperCase() : '?';

    return `<tr>
      <td data-label="NO">${i + 1}</td>
      <td data-label="NAMA">
        <div class="akun-nama-wrapper">
          <div class="akun-avatar-mini">${initial}</div>
          <strong>${u.nama}</strong>
        </div>
      </td>
      <td data-label="NIP">${u.nip}</td>
      <td data-label="NO WHATSAPP">${u.wa}</td>
      <td data-label="TANGGAL DAFTAR">${formatDate(u.created_at)}</td>
      <td data-label="STATUS">${badgeAkun(u.status)}</td>
      <td data-label="AKSI" class="${u.status !== 'Menunggu Persetujuan' ? 'hide-on-mobile' : ''}"><div class="table-actions">${aksi}</div></td>
    </tr>`;
  }).join('');
}

async function setujuiAkun(id) {
  try {
    await updateUser(id, { status: 'Disetujui' });
    await renderAkunTable();
    await renderDashboard(getSession());
    showToast('Akun berhasil disetujui.');
  } catch { showToast('Gagal menyetujui akun.', 'error'); }
}

async function hapusUsulan(id) {
  openKonfirmasi('Hapus Usulan', 'Apakah Anda yakin ingin menghapus riwayat usulan ini? Jika status masih Menunggu, ini akan membatalkannya.', async () => {
    try {
      await deleteUsulan(id);
      await renderUsulanTable(getSession());
      showToast('Usulan berhasil dihapus/dibatalkan.');
    } catch { showToast('Gagal menghapus usulan.', 'error'); }
  });
}

async function tolakAkun(id) {
  openKonfirmasi('Tolak Akun', 'Apakah Anda yakin ingin menolak akun ini?', async () => {
    try {
      await updateUser(id, { status: 'Ditolak' });
      await renderAkunTable();
      showToast('Akun ditolak.');
    } catch { showToast('Gagal menolak akun.', 'error'); }
  });
}

// ============================================================
// KELOLA AKUN (SuperAdmin) — edit semua akun terdaftar
// ============================================================
async function renderKelolaAkun(user) {
  await renderKelolaAkunGrid();
}

async function renderKelolaAkunGrid() {
  const grid = document.getElementById('grid-kelola-akun');
  if (!grid) return;
  grid.innerHTML = `<div class="item-card-loading">Memuat akun...</div>`;
  const users = (await getUsers()).slice().reverse();

  if (!users.length) { grid.innerHTML = `<div class="item-grid-empty">Belum ada akun terdaftar</div>`; return; }

  grid.innerHTML = users.map(u => {
    const isMe = u.id === getSession()?.id;
    const roleLabel = u.role === 'superadmin' ? 'Super Admin' : 'Admin (Dosen)';
    const avatarHtml = u.foto
      ? `<div class="akun-card-avatar" style="background-image:url(${u.foto});background-size:cover;background-position:center;color:transparent;cursor:pointer;" onclick="openLightbox('${u.foto}')"></div>`
      : `<div class="akun-card-avatar">${u.nama.charAt(0).toUpperCase()}</div>`;
    return `
      <div class="akun-card">
        ${avatarHtml}
        <div class="akun-card-info">
          <h3 class="akun-card-name">${u.nama} ${isMe ? '<span class="badge badge-info" style="font-size:0.7rem;">Anda</span>' : ''}</h3>
          <p class="akun-card-nip">NIP: ${u.nip}</p>
          <p class="akun-card-meta">WA: ${u.wa || '-'}</p>
          <div style="margin-top:6px;">${badgeAkun(u.status)} <span class="badge badge-muted" style="margin-left:4px;">${roleLabel}</span></div>
        </div>
        <div class="akun-card-actions">
          <button class="btn btn-sm btn-secondary" onclick="withBtnLoading(this, () => bukaEditAkun('${u.id}'))">Edit Akun</button>
          ${!isMe && u.role !== 'superadmin' ? `<button class="btn btn-sm btn-danger" onclick="withBtnLoading(this, () => hapusAkun('${u.id}'))">Hapus</button>` : ''}
        </div>
      </div>`;
  }).join('');
}

async function bukaEditAkun(id) {
  const { data: u, error } = await sb.from('elab_users').select('*').eq('id', id).single();
  // const u = users.find(x => x.id === id);
  if (!u || error) return;
  document.getElementById('edit-akun-id').value = u.id;
  document.getElementById('edit-akun-nama').value = u.nama;
  document.getElementById('edit-akun-nip').value = u.nip;
  document.getElementById('edit-akun-wa').value = u.wa || '';
  document.getElementById('edit-akun-password').value = u.password || '';
  document.getElementById('edit-akun-status').value = u.status;
  document.getElementById('edit-akun-role').value = u.role;
  openModal('modal-edit-akun');
}

document.getElementById('form-edit-akun')?.addEventListener('submit', async function (e) {
  e.preventDefault();
  const id = document.getElementById('edit-akun-id').value;
  const nama = document.getElementById('edit-akun-nama').value.trim();
  const nip = document.getElementById('edit-akun-nip').value.trim();
  const wa = document.getElementById('edit-akun-wa').value.trim();
  const password = document.getElementById('edit-akun-password').value;
  const status = document.getElementById('edit-akun-status').value;
  const role = document.getElementById('edit-akun-role').value;

  if (!nama || !nip) { showToast('Nama dan NIP wajib diisi.', 'error'); return; }
  const upd = { nama, nip, wa, status, role };
  if (password) upd.password = password;

  setButtonLoading(e.target, true, 'Menyimpan...');

  try {
    await updateUser(id, upd);
    // Update session jika edit akun sendiri
    const session = getSession();
    if (session && session.id === id) {
      const updated = { ...session, ...upd };
      setSession(updated);
      document.getElementById('header-user-name').textContent = updated.nama;
    }
    closeModal('modal-edit-akun');
    await renderKelolaAkunGrid();
    showToast('Akun berhasil diperbarui.');
  } catch { showToast('Gagal memperbarui akun.', 'error'); }
  finally { setButtonLoading(e.target, false); }
});

async function hapusAkun(id) {
  openKonfirmasi('Hapus Akun', 'Apakah Anda yakin ingin menghapus akun ini? Tindakan ini tidak dapat dibatalkan.', async () => {
    try {
      const uList = await getUsers();
      const uItem = uList.find(x => x.id === id);
      if (uItem?.foto && uItem.foto.includes('/storage/v1/')) {
        const p = extractStoragePath(uItem.foto, 'foto-profil');
        if (p) await deleteFromStorage('foto-profil', p);
      }
      await sbDelete('users', id);
      await renderKelolaAkunGrid();
      showToast('Akun berhasil dihapus.');
    } catch { showToast('Gagal menghapus akun.', 'error'); }
  });
}

// ============================================================
// PROFIL SAYA — edit akun sendiri
// ============================================================
let profilCropper = null;

async function renderProfil(user) {
  const { data: u, error } = await sb.from('elab_users').select('*').eq('id', user.id).single();
  if (!u || error) return;

  const el = document.getElementById('profil-info');
  if (!el) return;
  const avatarHtml = u.foto
    ? `<div class="profil-avatar" style="background-image:url(${u.foto});background-size:cover;background-position:center;color:transparent;cursor:pointer;" onclick="openLightbox('${u.foto}')"></div>`
    : `<div class="profil-avatar">${u.nama.charAt(0).toUpperCase()}</div>`;

  el.innerHTML = `
    ${avatarHtml}
    <div class="profil-detail">
      <h2 class="profil-name">${u.nama}</h2>
      <p class="profil-role">${u.role === 'superadmin' ? 'Super Admin' : 'Admin (Dosen)'}</p>
      <p class="profil-meta">NIP: ${u.nip}</p>
      <p class="profil-meta">WA: ${u.wa || '-'}</p>
      <p class="profil-meta">Status: ${u.status}</p>
    </div>`;

  document.getElementById('btn-edit-profil-open').onclick = () => {
    document.getElementById('profil-edit-nama').value = u.nama;
    document.getElementById('profil-edit-nip').value = u.nip;
    document.getElementById('profil-edit-wa').value = u.wa || '';
    document.getElementById('profil-edit-password').value = u.password || '';
    const prev = document.getElementById('profil-edit-foto-preview');
    const input = document.getElementById('profil-edit-foto-file');
    if (input) input.value = '';
    if (profilCropper) {
      profilCropper.destroy();
      profilCropper = null;
    }
    if (prev) {
      if (u.foto) {
        prev.innerHTML = `<img id="profil-cropper-img" src="${u.foto}" alt="preview" style="max-width:100%; display:block;" />`;
        prev.classList.remove('hidden');

        // Initialize cropper on the existing photo so it can be edited
        const img = document.getElementById('profil-cropper-img');
        profilCropper = new Cropper(img, {
          aspectRatio: 1,
          viewMode: 1,
          autoCropArea: 1,
          dragMode: 'none', // gausah dibikin sampe fotonya bisa di geser geser
          zoomable: false,
          background: false
        });
      } else {
        prev.innerHTML = '';
        prev.classList.add('hidden');
      }
    }
    openModal('modal-profil');
  };
}

const profilFotoInput = document.getElementById('profil-edit-foto-file');
if (profilFotoInput) {
  profilFotoInput.addEventListener('change', function () {
    const file = this.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = ev => {
      const prev = document.getElementById('profil-edit-foto-preview');
      if (prev) {
        prev.innerHTML = `<img id="profil-cropper-img" src="${ev.target.result}" style="max-width:100%; display:block;" />`;
        prev.classList.remove('hidden');

        if (profilCropper) profilCropper.destroy();

        const img = document.getElementById('profil-cropper-img');
        profilCropper = new Cropper(img, {
          aspectRatio: 1, // 1:1 square for profile
          viewMode: 1,
          autoCropArea: 1,
          dragMode: 'none', // lock image movement
          zoomable: false, // lock image zooming
          background: false
        });
      }
    };
    reader.readAsDataURL(file);
  });
}

document.getElementById('form-profil')?.addEventListener('submit', async function (e) {
  e.preventDefault();
  const user = getSession();
  const nama = document.getElementById('profil-edit-nama').value.trim();
  const nip = document.getElementById('profil-edit-nip').value.trim();
  const wa = document.getElementById('profil-edit-wa').value.trim();
  const password = document.getElementById('profil-edit-password').value;

  if (!nama || !nip) { showToast('Nama dan NIP wajib diisi.', 'error'); return; }
  const upd = { nama, nip, wa };
  if (password) {
    if (password.length < 6) { showToast('Password minimal 6 karakter.', 'error'); return; }
    upd.password = password;
  }

  setButtonLoading(e.target, true, 'Menyimpan...');

  const submitProfil = async (foto) => {
    if (foto) upd.foto = foto;
    try {
      await updateUser(user.id, upd);
      const updated = { ...user, ...upd };
      setSession(updated);

      // Update header UI
      document.getElementById('header-user-name').textContent = updated.nama;
      const avatar = document.getElementById('header-user-avatar');
      if (avatar) {
        if (updated.foto) {
          avatar.style.backgroundImage = `url(${updated.foto})`;
          avatar.textContent = '';
          avatar.style.cursor = 'pointer';
          avatar.onclick = () => openLightbox(updated.foto);
        } else {
          avatar.style.backgroundImage = 'none';
          avatar.textContent = updated.nama.charAt(0).toUpperCase();
          avatar.style.cursor = 'default';
          avatar.onclick = null;
        }
      }

      closeModal('modal-profil');
      await renderProfil(updated);
      showToast('Profil berhasil diperbarui.');
    } catch { showToast('Gagal memperbarui profil.', 'error'); }
    finally { setButtonLoading(e.target, false); }
  };

  if (profilCropper) {
    const canvas = profilCropper.getCroppedCanvas({ width: 400, height: 400 });
    if (canvas) {
      canvas.toBlob(async (blob) => {
        try {
          const path = `profil_${Date.now()}.webp`;
          const oldFoto = getSession()?.foto;
          if (oldFoto && oldFoto.includes('/storage/v1/')) {
            const op = extractStoragePath(oldFoto, 'foto-profil');
            if (op) await deleteFromStorage('foto-profil', op);
          }
          const fotoUrl = await uploadToStorage('foto-profil', path, blob);
          await submitProfil(fotoUrl);
        } catch (err) { showToast('Upload foto gagal: ' + err.message, 'error'); setButtonLoading(e.target, false); }
      }, 'image/webp', 0.8);
    } else {
      await submitProfil(null);
    }
  } else {
    await submitProfil(null);
  }
});

// ============================================================
// MODAL TOLAK (shared)
// ============================================================
function bukaTolak(id, type) {
  document.getElementById('tolak-id').value = id;
  document.getElementById('tolak-type').value = type;
  document.getElementById('tolak-alasan').value = '';
  openModal('modal-tolak');
}

document.getElementById('btn-tolak-ok').addEventListener('click', async function () {
  const id = document.getElementById('tolak-id').value;
  const type = document.getElementById('tolak-type').value;
  const alasan = document.getElementById('tolak-alasan').value.trim();
  const user = getSession();
  try {
    if (type === 'booking') {
      await updateBooking(id, { status: 'Ditolak', alasan_tolak: alasan });
      closeModal('modal-tolak');
      await renderBookingTable(user);
    } else if (type === 'usulan') {
      await updateUsulan(id, { status: 'Ditolak', alasan_tolak: alasan });
      closeModal('modal-tolak');
      await renderUsulanTable(user);
    }
    await renderDashboard(user);
    showToast('Pengajuan berhasil ditolak.');
  } catch { showToast('Gagal memproses penolakan.', 'error'); }
});

// ============================================================
// MODAL HELPERS
// ============================================================
function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

let _konfirmasiCallback = null;
function openKonfirmasi(title, pesan, callback) {
  document.getElementById('konfirmasi-title').textContent = title;
  document.getElementById('konfirmasi-pesan').textContent = pesan;
  _konfirmasiCallback = callback;
  openModal('modal-konfirmasi');
}

document.getElementById('btn-konfirmasi-ok').addEventListener('click', async function () {
  if (_konfirmasiCallback) {
    await withBtnLoading(this, async () => {
      await _konfirmasiCallback();
    });
    _konfirmasiCallback = null;
  }
  closeModal('modal-konfirmasi');
});

document.querySelectorAll('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});

document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', function (e) {
    if (e.target === this) closeModal(this.id);
  });
});
/* ============================================================
   e-Labvocabeauty | Main Entry Point (Supabase version)
   ============================================================ */

document.addEventListener('DOMContentLoaded', async function () {
  // 1. Init auth event listeners
  initAuth();
  initResponsive();
  initFilters();   // pasang semua filter listener sekali saja

  // 1.5 Init Theme Toggle
  initThemeToggle();

  // 2. Cek session yang tersimpan
  const session = getSession();
  if (session) {
    try {
      // Validasi ulang user masih ada & disetujui di Supabase
      const { data: current, error } = await sb
        .from('users')
        .select('*')
        .eq('id', session.id)
        .single();

      if (!error && current && current.status === 'Disetujui') {
        const { password: _pw2, ...safeCurrent } = current;
        setSession(safeCurrent);
        enterApp(safeCurrent);
      } else {
        clearSession();
      }
    } catch {
      clearSession();
    }
  }
});

function initThemeToggle() {
  const btnToggle = document.getElementById('btn-theme-toggle');
  const iconDark = document.getElementById('theme-icon-dark');
  const iconLight = document.getElementById('theme-icon-light');

  // Cek preferensi sebelumnya
  const currentTheme = localStorage.getItem('elab_theme');
  // Tema default terang jika belum diset
  if (currentTheme === 'light' || !currentTheme) {
    document.documentElement.setAttribute('data-theme', 'light');
    iconDark.style.display = 'none';
    iconLight.style.display = 'block';
  }

  if (btnToggle) {
    btnToggle.addEventListener('click', () => {
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';

      if (isLight) {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('elab_theme', 'dark');
        iconDark.style.display = 'block';
        iconLight.style.display = 'none';
      } else {
        document.documentElement.setAttribute('data-theme', 'light');
        localStorage.setItem('elab_theme', 'light');
        iconDark.style.display = 'none';
        iconLight.style.display = 'block';
      }
    });
  }
}

// ============================================================
// SK LABORATORIUM
// ============================================================
async function renderSK(user) {
  const isSA = user.role === 'superadmin';
  const btn = document.getElementById('btn-upload-sk');
  if (btn) {
    btn.style.display = isSA ? 'block' : 'none';
    if (isSA) btn.onclick = () => openModal('modal-sk');
  }

  const container = document.getElementById('sk-container');
  container.innerHTML = '<div style="padding:40px; color:var(--text-muted);">Memuat dokumen SOP...</div>';

  try {
    const docs = await getSK();
    if (!docs || docs.length === 0) {
      container.innerHTML = '<div style="padding:40px; color:var(--text-muted);">Belum ada SOP yang diunggah.</div>';
      return;
    }

    let html = '';
    docs.forEach(doc => {
      html += `
        <div style="display:flex; align-items:center; justify-content:space-between; width:100%; padding:16px; border:1px solid var(--border); border-radius:var(--radius); margin-bottom:12px; background:var(--bg-primary);">
          <div style="display:flex; align-items:center; gap:16px; text-align:left;">
            <div style="width:48px; height:48px; border-radius:8px; background:var(--accent-bg); color:var(--accent-1); display:flex; align-items:center; justify-content:center;">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
            </div>
            <div>
              <h3 style="font-size:1.05rem; font-weight:700; color:var(--text-primary); margin-bottom:4px;">${doc.nama}</h3>
              <div style="font-size:0.85rem; color:var(--text-muted);">Diunggah: ${formatDate(doc.created_at)}</div>
            </div>
          </div>
          <div style="display:flex; gap:8px;">
            <button class="btn btn-primary btn-sm" onclick="withBtnLoading(this, () => downloadSKById('${doc.id}', '${doc.nama}'))">Download PDF</button>
            ${isSA ? `<button class="btn btn-danger btn-sm" onclick="hapusSK('${doc.id}')">Hapus</button>` : ''}
          </div>
        </div>
      `;
    });
    container.innerHTML = html;
  } catch (err) {
    container.innerHTML = '<div style="padding:40px; color:var(--danger);">Gagal memuat dokumen SOP. Pastikan tabel dokumen telah dibuat di Supabase.</div>';
  }
}

const formSK = document.getElementById('form-sk');
if (formSK) {
  formSK.addEventListener('submit', async function (e) {
    e.preventDefault();
    const nama = document.getElementById('sk-nama').value.trim();
    const fileInput = document.getElementById('sk-file');
    const file = fileInput.files[0];

    if (!nama || !file) { showToast('Nama dan file wajib diisi.', 'error'); return; }
    if (file.type !== 'application/pdf') { showToast('File harus berupa PDF.', 'error'); return; }

    // Batasi ~2MB agar base64 tidak terlalu berat di payload Supabase
    if (file.size > 2200000) { showToast('Ukuran file maksimal 2MB.', 'error'); return; }

    setButtonLoading(e.target, true, 'Mengupload...');

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64Data = event.target.result;
      try {
        await createSK({ nama, file_data: base64Data });
        closeModal('modal-sk');
        formSK.reset();
        showToast('SOP berhasil diunggah.');
        await renderSK(getSession());
      } catch (err) {
        console.error(err);
        showToast('Gagal mengupload SOP. Pastikan tabel "dokumen" sudah ada.', 'error');
      } finally {
        setButtonLoading(e.target, false);
      }
    };
    reader.onerror = () => {
      showToast('Gagal membaca file.', 'error');
      setButtonLoading(e.target, false);
    };
    reader.readAsDataURL(file);
  });
}

async function hapusSK(id) {
  openKonfirmasi('Hapus SOP', 'Yakin ingin menghapus dokumen SOP ini?', async () => {
    try {
      // Lazy-fetch file_data hanya saat hapus (untuk cek storage URL)
      const fileData = await getSKFileData(id);
      if (fileData && fileData.includes('/storage/v1/')) {
        const p = extractStoragePath(fileData, 'dokumen-sk');
        if (p) await deleteFromStorage('dokumen-sk', p);
      }
      await deleteSK(id);
      showToast('SOP berhasil dihapus.');
      await renderSK(getSession());
    } catch { showToast('Gagal menghapus SOP.', 'error'); }
  });
}

// Lazy-download: ambil file_data hanya saat tombol Download diklik
async function downloadSKById(id, nama) {
  try {
    const fileData = await getSKFileData(id);
    if (!fileData) { showToast('File tidak ditemukan.', 'error'); return; }
    const a = document.createElement('a');
    a.href = fileData;
    a.download = `${nama}.pdf`;
    a.click();
  } catch { showToast('Gagal mengunduh file.', 'error'); }
}

/* ============================================================
   RESPONSIVE — Hamburger, Sidebar Drawer, Bottom Nav
   ============================================================ */

function openSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebar-overlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('open');
  document.body.style.overflow = '';
}

function initResponsive() {
  // Hamburger button
  const hamburger = document.getElementById('btn-hamburger');
  if (hamburger) hamburger.addEventListener('click', openSidebar);

  // Overlay click tutup sidebar
  const overlay = document.getElementById('sidebar-overlay');
  if (overlay) overlay.addEventListener('click', closeSidebar);

  // Sidebar nav items: tutup sidebar setelah navigasi (mobile/tablet)
  document.getElementById('sidebar-nav').addEventListener('click', function (e) {
    if (window.innerWidth < 1024) closeSidebar();
  });

  // Logout icon (tablet)
  const logoutIcon = document.getElementById('btn-logout-icon');
  if (logoutIcon) logoutIcon.addEventListener('click', handleLogout);

  // Bottom nav — active state & role guard; navigateTo sudah sync active-nya sendiri
  document.querySelectorAll('.bottom-nav-item').forEach(btn => {
    btn.addEventListener('click', function () {
      const page = this.dataset.page;
      if (page === '__more__') { openSidebar(); return; }
      // Guard: hanya navigasi ke halaman yang boleh diakses role user ini
      const user = getSession();
      if (!user) return;
      const allowed = (user.role === 'superadmin' ? NAV_SUPERADMIN : NAV_ADMIN).map(n => n.id);
      if (!allowed.includes(page)) return;
      navigateTo(page); // active state dihandle di dalam navigateTo
    });
  });
  // DIHAPUS: override window.navigateTo yang menyebabkan recursive loop

  // Tutup sidebar kalau resize ke desktop
  window.addEventListener('resize', function () {
    if (window.innerWidth >= 1024) closeSidebar();
  });
}

/* ============================================================
   FILTER INIT — dipasang sekali saat DOMContentLoaded
   Callback mengambil user via getSession() agar tidak stale closure
   ============================================================ */
function initFilters() {
  function byId(id) { return document.getElementById(id); }

  // Ruangan
  const fR = byId('filter-ruangan');
  const fRS = byId('filter-status-ruangan');
  if (fR) fR.addEventListener('input', () => { const u = getSession(); if (u) renderRuanganGrid(u); });
  if (fRS) fRS.addEventListener('change', () => { const u = getSession(); if (u) renderRuanganGrid(u); });

  // Booking
  const fSB = byId('filter-status-booking');
  if (fSB) fSB.addEventListener('change', () => { const u = getSession(); if (u) renderBookingTable(u); });

  // Barang
  const fB = byId('filter-barang');
  const fKB = byId('filter-kondisi-barang');
  const fRB = byId('filter-ruangan-barang');
  if (fB) fB.addEventListener('input', () => { _barangPage = 0; const u = getSession(); if (u) renderBarangGrid(u); });
  if (fKB) fKB.addEventListener('change', () => { _barangPage = 0; const u = getSession(); if (u) renderBarangGrid(u); });
  if (fRB) fRB.addEventListener('change', () => {
    // Sinkronisasi dropdown ke state chip
    _selectedBarangRuanganId = fRB.value;
    document.querySelectorAll('.room-chip').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.room-chip').forEach(c => {
      const onclick = c.getAttribute('onclick') || '';
      if (onclick.includes(`selectBarangRoom('${fRB.value}')`)) c.classList.add('active');
    });
    const u = getSession();
    if (u) {
      document.getElementById('barang-room-prompt')?.classList.add('hidden');
      document.getElementById('grid-barang')?.classList.remove('hidden');
      document.getElementById('barang-filter-bar')?.classList.remove('hidden');
      renderBarangGrid(u);
    }
  });
}

/* ============================================================
   SYNC BOTTOM NAV — sembunyikan item yang tidak boleh diakses role
   ============================================================ */
function syncBottomNavForRole(user) {
  const allowed = (user.role === 'superadmin' ? NAV_SUPERADMIN : NAV_ADMIN).map(n => n.id);
  document.querySelectorAll('.bottom-nav-item').forEach(btn => {
    const page = btn.dataset.page;
    if (!page || page === '__more__') return; // 'Lainnya' selalu tampil
    btn.style.display = allowed.includes(page) ? '' : 'none';
  });
}

// ============================================================
// SURAT BEBAS LAB (NON LOGIN & SUPERADMIN)
// ============================================================
async function handleSuratBebasSubmit(e) {
  e.preventDefault();
  const nama = document.getElementById('surat-nama').value.trim();
  const nim = document.getElementById('surat-nim').value.trim();
  const prodi = document.getElementById('surat-prodi').value.trim();
  const wa = document.getElementById('surat-wa').value.trim();
  const keperluan = document.getElementById('surat-keperluan').value.trim();

  if (!nama || !nim || !prodi || !wa || !keperluan) {
    showAlert('surat-alert', 'Semua kolom wajib diisi.', 'error');
    return;
  }

  setButtonLoading(e.target, true, 'Mengirim...');
  try {
    const { data: existing } = await sb.from('elab_surat_bebas')
      .select('id')
      .eq('nim', nim)
      .eq('status', 'Menunggu Persetujuan')
      .limit(1)
      .maybeSingle();

    if (existing) {
      showAlert('surat-alert', 'Anda sudah memiliki pengajuan yang sedang diproses.', 'error');
      setButtonLoading(e.target, false);
      return;
    }
  } catch (e) {
    // If check fails, allow submission to proceed
  }

  try {
    await createSuratBebas({
      nama_mahasiswa: nama,
      nim,
      prodi,
      wa,
      keperluan,
      status: 'Menunggu Persetujuan'
    });

    document.getElementById('form-surat-bebas').reset();
    showAlert('surat-alert', 'Surat berhasil diajukan! Silakan cek status berkala menggunakan NIM.', 'success');
  } catch (err) {
    console.error(err);
    showAlert('surat-alert', 'Gagal mengajukan surat. Coba lagi nanti.', 'error');
  } finally {
    setButtonLoading(e.target, false);
  }
}

async function handleCekSuratSubmit(e) {
  e.preventDefault();
  const nim = document.getElementById('cek-nim').value.trim();
  if (!nim) return;

  setButtonLoading(e.target, true, 'Mengecek...');
  try {
    const { data, error } = await sb.from('elab_surat_bebas')
      .select('*')
      .eq('nim', nim)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const hasilDiv = document.getElementById('hasil-cek-surat');
    hasilDiv.classList.remove('hidden');

    if (error || !data) {
      hasilDiv.innerHTML = `<p style="color:var(--danger);">Belum ada pengajuan untuk NIM ${escHtml(nim)}.</p>`;
    } else {
      let statusHtml = '';
      if (data.status === 'Disetujui') {
        statusHtml = `<div style="color:var(--success); font-weight:bold; margin-bottom:10px;">Status: ${escHtml(data.status)}</div>
                      <button type="button" onclick="downloadSuratPDF('')" class="btn btn-success btn-full">Download Surat PDF</button>`;
      } else if (data.status === 'Ditolak') {
        statusHtml = `<div style="color:var(--danger); font-weight:bold;">Status: ${escHtml(data.status)}</div>`;
      } else {
        statusHtml = `<div style="color:var(--warning); font-weight:bold;">Status: ${escHtml(data.status)}</div>`;
      }

      hasilDiv.innerHTML = `
        <div style="font-size:0.9rem; margin-bottom:8px;">
          <strong>Nama:</strong> ${escHtml(data.nama_mahasiswa)}<br/>
          <strong>Keperluan:</strong> ${escHtml(data.keperluan)}<br/>
          <strong>Tanggal:</strong> ${formatDate(data.created_at)}
        </div>
        ${statusHtml}
      `;
      window._cachedSurat = window._cachedSurat || {};
      window._cachedSurat[data.id] = data;
    }
  } catch (err) {
    console.error(err);
    showAlert('cek-surat-alert', 'Gagal mengecek status. Coba lagi.', 'error');
  } finally {
    setButtonLoading(e.target, false);
  }
}

async function renderSuratAdmin(user) {
  if (user.role !== 'superadmin') return;
  const tbody = document.getElementById('tbody-surat-admin');
  showLoading('tbody-surat-admin', 9);

  const filter = document.getElementById('filter-status-surat')?.value;
  const qFilter = filter ? { status: filter } : {};
  let data = await getSuratBebas(qFilter);
  data = data.slice().reverse();

  if (!data.length) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="9">Belum ada pengajuan surat bebas</td></tr>`;
    return;
  }

  window._cachedSurat = window._cachedSurat || {};

  tbody.innerHTML = data.map((d, i) => {
    window._cachedSurat[d.id] = d; // Cache for PDF download
    
    let aksi = '';
    if (d.status === 'Menunggu Persetujuan') {
      aksi = `
        <button class="btn btn-sm btn-success" onclick="bukaSetujuiSurat('${d.id}')">Setujui</button>
        <button class="btn btn-sm btn-danger" onclick="withBtnLoading(this, () => tolakSurat('${d.id}'))">Tolak</button>
      `;
    }
    
    // Tombol Download selalu muncul
    aksi += ` <button class="btn btn-sm btn-primary" onclick="downloadSuratPDF('${d.id}')">Download</button>`;
    aksi += ` <button class="btn btn-sm btn-secondary" onclick="hapusSurat('${d.id}')">Hapus</button>`;

    return `<tr>
      <td>${i + 1}</td>
      <td><strong>${d.nama_mahasiswa}</strong></td>
      <td>${d.nim}</td>
      <td>${d.prodi}</td>
      <td>${d.wa}</td>
      <td style="max-width:150px;">${d.keperluan}</td>
      <td>${formatDate(d.created_at)}</td>
      <td>${badgeAkun(d.status)}</td>
      <td><div class="table-actions">${aksi}</div></td>
    </tr>`;
  }).join('');
}

function bukaSetujuiSurat(id) {
  document.getElementById('setujui-surat-id').value = id;
  document.getElementById('setujui-surat-nomor').value = `....../UN34.19/RT.02/BPA/${new Date().getFullYear()}`;
  openModal('modal-setujui-surat');
}

document.getElementById('btn-setujui-surat-ok')?.addEventListener('click', async function () {
  const id = document.getElementById('setujui-surat-id').value;
  const nomor = document.getElementById('setujui-surat-nomor').value.trim();
  
  if (!nomor) {
    showToast('Nomor surat wajib diisi.', 'error');
    return;
  }
  
  await withBtnLoading(this, async () => {
    try {
      await updateSuratBebas(id, { status: 'Disetujui', nomor_surat: nomor });
      closeModal('modal-setujui-surat');
      showToast('Surat bebas disetujui! Membuka PDF...');
      // Fetch fresh data for PDF
      const { data, error } = await sb.from('elab_surat_bebas').select('*').eq('id', id).maybeSingle();
      if (data) {
        window._cachedSurat = window._cachedSurat || {};
        window._cachedSurat[id] = data;
        downloadSuratPDF(id);
      }
      await renderSuratAdmin(getSession());
    } catch (err) { 
      console.error(err); 
      showToast('Gagal menyetujui surat: ' + err.message, 'error'); 
    }
  });
});

async function tolakSurat(id) {
  openKonfirmasi('Tolak Surat', 'Yakin menolak permohonan ini?', async () => {
    try {
      await updateSuratBebas(id, { status: 'Ditolak' });
      await renderSuratAdmin(getSession());
      showToast('Surat ditolak.');
    } catch (err) { console.error(err); showToast('Gagal menolak surat: ' + err.message, 'error'); }
  });
}

async function hapusSurat(id) {
  openKonfirmasi('Hapus Surat', 'Yakin menghapus permohonan ini permanen?', async () => {
    try {
      await deleteSuratBebas(id);
      await renderSuratAdmin(getSession());
      showToast('Surat dihapus.');
    } catch (err) { console.error(err); showToast('Gagal menghapus surat: ' + err.message, 'error'); }
  });
}

function downloadSuratPDF(id) {
  const data = window._cachedSurat && window._cachedSurat[id];
  if (!data) { showToast('Data surat tidak ditemukan.', 'error'); return; }

  const tahun = new Date().getFullYear();
  const dots60  = '..............................................................';
  const dots80  = '................................................................................';
  const baseUrl = window.location.href.substring(0, window.location.href.lastIndexOf('/'));

  function suratBlock(label) {
    return `
    <div class="surat-block">

      <!-- KOP -->
      <table class="kop-table">
        <tr>
          <td class="kop-logo-cell">
            <img src="${baseUrl}/LOGO%20LEMBAR%20BEBAS%20LAB.png" alt="Logo" class="kop-logo-img" />
          </td>
          <td class="kop-text-cell">
            <p class="k-reg k-up">KEMENTERIAN PENDIDIKAN, KEBUDAYAAN,</p>
            <p class="k-reg k-up">RISET, DAN TEKNOLOGI</p>
            <p class="k-reg k-up">UNIVERSITAS NEGERI YOGYAKARTA</p>
            <p class="k-bold k-up">FAKULTAS VOKASI</p>
            <p class="k-sm">Kampus I Jl. Mandung, Wates, Kulon Progo, Telp.(0274)774625 Fax.(0274)773906</p>
            <p class="k-sm">Kampus II Kepuh, Pacarejo, Semanu, Gunungkidul</p>
            <p class="k-sm">website: <u>http://fv.uny.ac.id</u>&nbsp;&nbsp;email: <u>fv@uny.ac.id</u></p>
          </td>
          <td class="kop-badge-cell">
            <div class="kop-badge">${label}</div>
          </td>
        </tr>
      </table>
      <div class="kop-line-thick"></div>
      <div class="kop-line-thin"></div>

      <!-- JUDUL -->
      <p class="surat-title">SURAT KETERANGAN BEBAS PEMINJAMAN ALAT LABORATORIUM</p>
      <p class="surat-nomor">Nomor: ${data.nomor_surat || `....../UN34.19/RT.02/BPA/${tahun}`}</p>

      <!-- BODY -->
      <p class="body-text" style="margin-bottom:6px;">Yang bertanda tangan di bawah ini menerangkan bahwa:</p>
      <table class="data-table">
        <tr>
          <td class="dt-label">Nama Mahasiswa</td>
          <td class="dt-sep">:</td>
          <td class="dt-val">${escHtml(data.nama_mahasiswa)}</td>
        </tr>
        <tr>
          <td class="dt-label">NIM</td>
          <td class="dt-sep">:</td>
          <td class="dt-val">${data.nim}</td>
        </tr>
        <tr>
          <td class="dt-label">Program Studi</td>
          <td class="dt-sep">:</td>
          <td class="dt-val">${data.prodi}</td>
        </tr>
        <tr>
          <td colspan="3" class="dt-para">
            Sudah tidak mempunyai pinjaman alat/bahan praktikum/penelitian pada Laboratorium Program
            Studi ${data.prodi}.
          </td>
        </tr>
      </table>

      <p class="body-text" style="margin-top:10px;">
        Demikian surat keterangan ini dibuat, untuk dapat dipergunakan sebagaimana mestinya.
      </p>

      <!-- TTD -->
      <div class="ttd-wrap">
        <p>Kulonprogo, ${dots60}</p>
        <p>Teknisi/Laboran Lab. Prodi ${dots60},</p>
        <div class="ttd-space"></div>
        <p>${dots80}</p>
        <p>NIP/NIK &nbsp;${dots80}</p>
      </div>

    </div>`;
  }

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8"/>
  <title>Surat Bebas Lab - ${escHtml(data.nama_mahasiswa)}</title>
  <style>
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Times New Roman', Times, serif; font-size: 11.5pt; color: #000; background: #fff; }

    /* BLOK */
    .surat-block { padding: 16mm 22mm 12mm 22mm; }

    /* KOP TABLE */
    .kop-table  { width: 100%; border-collapse: collapse; margin-bottom: 3px; }
    .kop-logo-cell  { width: 105px; vertical-align: middle; padding-right: 8px; }
    .kop-logo-img   { width: 100px; height: 100px; object-fit: contain; }
    .kop-text-cell  { text-align: center; vertical-align: middle; }
    .kop-text-cell p { line-height: 1.4; }
    .k-reg  { font-weight: normal; }
    .k-bold { font-weight: bold; }
    .k-up   { text-transform: uppercase; }
    .k-sm   { font-size: 9pt; }
    .kop-badge-cell { vertical-align: top; text-align: right; width: 90px; padding-left: 6px; }
    .kop-badge {
      border: 1.5px solid #000;
      padding: 4px 8px;
      font-weight: bold;
      font-size: 9.5pt;
      display: inline-block;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .kop-line-thick { border-top: 3px solid #000; margin-bottom: 1px; }
    .kop-line-thin  { border-top: 1px solid #000; margin-bottom: 14px; }

    /* JUDUL */
    .surat-title  { text-align: center; font-weight: bold; font-size: 12pt; text-transform: uppercase; margin: 10px 0 4px; letter-spacing: 0.3px; }
    .surat-nomor  { text-align: center; font-size: 11pt; margin-bottom: 18px; }

    /* BODY */
    .body-text { text-align: justify; line-height: 1.7; }
    .data-table { border-collapse: collapse; width: 100%; margin-top: 2px; }
    .dt-label { width: 135px; vertical-align: top; padding: 1px 0; }
    .dt-sep   { width: 16px;  vertical-align: top; padding: 1px 4px; }
    .dt-val   { vertical-align: top; padding: 1px 0; word-break: break-all; }
    .dt-para  { padding-top: 4px; line-height: 1.7; text-align: justify; }

    /* TTD */
    .ttd-wrap { margin-top: 18px; padding-left: 42%; line-height: 1.9; }
    .ttd-space { height: 60px; }

    /* POTONG */
    .page-break {
      page-break-before: always;
    }
  </style>
</head>
<body onload="setTimeout(()=>window.print(),600)">
  ${suratBlock('MAHASISWA')}
  <div class="page-break"></div>
  ${suratBlock('ARSIP')}
</body>
</html>`;

  const win = window.open('', '_blank');
  if (!win) { showToast('Popup diblokir browser. Izinkan popup untuk mengunduh surat.', 'error'); return; }
  win.document.write(html);
  win.document.close();
}


function escHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

Object.assign(window, {
  batalBooking,
  bukaEditAkun,
  bukaModalSelesai,
  bukaSetujuiSurat,
  bukaTolak,
  closeLightbox,
  downloadSKById,
  downloadSuratPDF,
  exportBarangExcel,
  hapusAkun,
  hapusBarang,
  hapusRiwayatBooking,
  hapusRuangan,
  hapusSK,
  hapusSurat,
  hapusUsulan,
  openBookingFromCard,
  openLightbox,
  openModalBarang,
  openModalRuangan,
  overrideKebersihan,
  selectBarangRoom,
  setujuiAkun,
  setujuiBooking,
  setujuiUsulan,
  togglePassword,
  tolakAkun,
  tolakSurat,
  validasiBersih,
  withBtnLoading,
});