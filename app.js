/* ==========================================================================
   Bana İngilizce Lazım LMS — Çekirdek Uygulama Katmanı (app.js)
   ========================================================================== */

const App = (() => {
  const SESSION_KEY = 'bil_lms_session_v2';
  const API_URL_KEY = 'bil_lms_api_url_v2';

  // GitHub repo ayarından önce yerel veya varsayılan Apps Script Web App URL'i
  const DEFAULT_API_URL = '';

  const state = {
    apiUrl: localStorage.getItem(API_URL_KEY) || DEFAULT_API_URL,
    currentUser: null,
    impersonatedStudent: null,
    authMode: 'student_login', // 'student_login' | 'admin_login' | 'code_register'
    users: [],
    inviteCodes: [],
    questions: [],
    assignments: [],
    notes: [],
    placementSets: [],
    notifications: [],
    settings: {}
  };

  const PANEL_TITLES = {
    'panel-adm-dashboard': 'Genel Kontrol Paneli',
    'panel-adm-add-student': 'Öğrenci Ekle & 6–7 Haneli Kod Üret',
    'panel-adm-students': 'Öğrenci Yönetimi & Gelişim Grafikleri',
    'panel-adm-pool': 'Soru Havuzu & Sınav / PDF Oluşturucu',
    'panel-adm-notes': 'Canlı Ders & Not Defteri',
    'panel-adm-assignments': 'Ödev, AI Taslak & Öğretmen Onayı',
    'panel-adm-settings': 'Sistem Ayarları',
    'panel-stu-workspace': 'Çalışma Masam',
    'panel-stu-tests': 'Seviye Tespit & Test Çözme',
    'panel-stu-vocab': 'Kelime Çalışması',
    'panel-stu-assignments': 'Ödevlerim',
    'panel-stu-notes': 'Ders Notlarım'
  };

  function init() {
    const savedApiInput = document.getElementById('authApiUrl');
    if (savedApiInput && state.apiUrl) {
      savedApiInput.value = state.apiUrl;
    }

    const rawSession = localStorage.getItem(SESSION_KEY);
    if (rawSession) {
      try {
        const parsed = JSON.parse(rawSession);
        if (parsed && parsed.kullanici_adi) {
          state.currentUser = parsed;
          enterShell();
          return;
        }
      } catch {
        localStorage.removeItem(SESSION_KEY);
      }
    }

    switchAuthMode('student_login');
  }

  // ==================== GİRİŞ & KAYIT EKRANI ====================
  function switchAuthMode(mode) {
    state.authMode = mode;

    ['tabStudentLogin', 'tabAdminLogin', 'tabCodeRegister'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.className = 'btn-secondary btn-sm';
    });

    const activeBtnMap = {
      student_login: 'tabStudentLogin',
      admin_login: 'tabAdminLogin',
      code_register: 'tabCodeRegister'
    };
    const activeBtn = document.getElementById(activeBtnMap[mode]);
    if (activeBtn) activeBtn.className = 'btn-primary btn-sm';

    document.getElementById('formLoginBox').style.display = mode === 'code_register' ? 'none' : 'block';
    document.getElementById('formRegisterBox').style.display = mode === 'code_register' ? 'block' : 'none';

    const titleEl = document.getElementById('authHeading');
    const subEl = document.getElementById('authSubtext');
    const loginBtn = document.getElementById('authLoginSubmitBtn');

    if (mode === 'admin_login') {
      titleEl.textContent = 'Yönetici Girişi';
      subEl.textContent = 'Eğitmen kontrol paneline erişmek için yönetici hesabınızla giriş yapın.';
      loginBtn.textContent = 'Yönetici Paneline Gir';
    } else if (mode === 'code_register') {
      titleEl.textContent = '6–7 Haneli Kod ile Öğrenci Kaydı';
      subEl.textContent = 'Öğretmeninizin verdiği 6–7 haneli kodu girin, kullanıcı adınızı ve şifrenizi oluşturun.';
    } else {
      titleEl.textContent = 'Öğrenci Girişi';
      subEl.textContent = 'Çalışma masanıza, ders notlarınıza ve ödevlerinize erişmek için giriş yapın.';
      loginBtn.textContent = 'Öğrenci Paneline Gir';
    }
  }

  function resolveApiUrl() {
    const inputVal = document.getElementById('authApiUrl')?.value.trim();
    if (inputVal) {
      state.apiUrl = inputVal;
      localStorage.setItem(API_URL_KEY, inputVal);
    }
    return state.apiUrl;
  }

  async function submitLogin() {
    const url = resolveApiUrl();
    if (!url) return showToast('Lütfen Apps Script Web App URL bilgisini girin.');

    const username = document.getElementById('loginUsername').value.trim();
    const pass = document.getElementById('loginPassword').value;
    if (!username || !pass) return showToast('Kullanıcı adı ve şifre gerekli.');

    const expectedRole = state.authMode === 'admin_login' ? 'admin' : 'ogrenci';
    const hash = await sha256(pass);

    const res = await apiCall({
      action: 'login',
      kullanici_adi: username,
      sifre_hash: hash,
      beklenen_rol: expectedRole
    });

    if (!res.ok) return showToast(res.error || 'Giriş yapılamadı.');

    state.currentUser = res.user;
    state.impersonatedStudent = null;
    localStorage.setItem(SESSION_KEY, JSON.stringify(res.user));
    enterShell();
  }

  async function submitCodeRegister() {
    const url = resolveApiUrl();
    if (!url) return showToast('Lütfen Apps Script Web App URL bilgisini girin.');

    const kod = document.getElementById('regInviteCode').value.trim();
    const kullanici_adi = document.getElementById('regCustomUsername').value.trim();
    const pass = document.getElementById('regPassword').value;

    if (!kod || !pass || pass.length < 6) {
      return showToast('6–7 haneli kod ve en az 6 karakterli şifre gerekli.');
    }

    const hash = await sha256(pass);
    const res = await apiCall({
      action: 'registerWithCode',
      kod,
      kullanici_adi,
      sifre_hash: hash
    });

    if (!res.ok) return showToast(res.error || 'Kayıt tamamlanamadı.');

    state.currentUser = res.user;
    state.impersonatedStudent = null;
    localStorage.setItem(SESSION_KEY, JSON.stringify(res.user));
    showToast(res.message || 'Kaydınız tamamlandı.');
    enterShell();
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    state.currentUser = null;
    state.impersonatedStudent = null;
    document.body.classList.remove('theme-student');
    document.getElementById('appShell').classList.remove('active');
    document.getElementById('authWrap').style.display = 'grid';
  }

  // ==================== KABUK, ROL & ÖĞRENCİ ÖN İZLEME ====================
  function getEffectiveUser() {
    return state.impersonatedStudent || state.currentUser;
  }

  function isEffectiveAdmin() {
    return state.currentUser && state.currentUser.rol === 'admin' && !state.impersonatedStudent;
  }

  async function enterShell() {
    document.getElementById('authWrap').style.display = 'none';
    document.getElementById('appShell').classList.add('active');

    applyRoleThemeAndMenus();
    await refreshAll();
  }

  function applyRoleThemeAndMenus() {
    const adminMode = isEffectiveAdmin();
    const effUser = getEffectiveUser();

    document.body.classList.toggle('theme-student', !adminMode);

    document.getElementById('adminSidebarMenu').style.display = adminMode ? 'block' : 'none';
    document.getElementById('studentSidebarMenu').style.display = adminMode ? 'none' : 'block';

    // Üst bardaki öğrenci önizleme çubuğu sadece gerçek admin hesabında görünür
    const impBar = document.getElementById('impersonateBar');
    if (impBar) {
      impBar.style.display = state.currentUser?.rol === 'admin' ? 'flex' : 'none';
    }

    const roleBadge = document.getElementById('sidebarUserBadge');
    if (roleBadge && effUser) {
      roleBadge.textContent = state.impersonatedStudent
        ? `Ön İzleme: ${effUser.ad_soyad} (${effUser.hedef_sinav})`
        : `${effUser.ad_soyad} • ${adminMode ? 'Yönetici' : (effUser.hedef_sinav || 'Öğrenci')}`;
    }

    if (adminMode) {
      openPanel('panel-adm-dashboard');
    } else {
      openPanel('panel-stu-workspace');
    }
  }

  async function impersonateStudent(username) {
    if (!state.currentUser || state.currentUser.rol !== 'admin') return;

    const sel = document.getElementById('impersonateSelect');
    if (!username) {
      state.impersonatedStudent = null;
      if (sel) sel.value = '';
      applyRoleThemeAndMenus();
      await refreshAll();
      return showToast('Yönetici görünümüne dönüldü.');
    }

    const target = state.users.find(u => u.kullanici_adi === username);
    if (!target) return;

    state.impersonatedStudent = target;
    if (sel) sel.value = username;
    applyRoleThemeAndMenus();
    await refreshAll();
    showToast(`${target.ad_soyad} gözüyle ön izleme açıldı.`);
  }

  function openPanel(panelId) {
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    const target = document.getElementById(panelId);
    if (target) target.classList.add('active');

    document.querySelectorAll('.menu-sub').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.panel === panelId);
    });

    const titleEl = document.getElementById('activeViewTitle');
    if (titleEl) {
      titleEl.textContent = PANEL_TITLES[panelId] || 'Bana İngilizce Lazım LMS';
    }
  }

  function toggleMenuGroup(groupId) {
    const el = document.getElementById(groupId);
    if (el) el.classList.toggle('open');
  }

  // ==================== BİLDİRİM ÇANI ====================
  function toggleBellDropdown() {
    const dd = document.getElementById('bellDropdown');
    if (dd) dd.classList.toggle('open');
  }

  function renderNotifications() {
    const unread = state.notifications.filter(n => String(n.okundu_mu).toLowerCase() !== 'evet');
    const dot = document.getElementById('bellDot');
    if (dot) {
      dot.textContent = unread.length;
      dot.classList.toggle('visible', unread.length > 0);
    }

    const listBox = document.getElementById('bellListContainer');
    if (!listBox) return;

    if (!state.notifications.length) {
      listBox.innerHTML = `<p style="color:var(--muted); font-size:0.85rem; margin:8px 0;">Henüz bildiriminiz yok.</p>`;
      return;
    }

    const isAdmin = isEffectiveAdmin();
    listBox.innerHTML = state.notifications.slice().reverse().map(n => {
      const isUnread = String(n.okundu_mu).toLowerCase() !== 'evet';
      const isStudentQuestion = isAdmin && n.tip === 'hocaya_soru';

      // "Hocaya Soru (ogrenci_adi)" başlığından kullanıcı adını çek
      const studentMatch = String(n.baslik || '').match(/\(([^)]+)\)/);
      const askStudent = studentMatch ? studentMatch[1] : '';

      return `
        <div class="notif-item ${isUnread ? 'unread' : ''}" onclick="App.onNotificationClick('${escapeAttr(n.bildirim_id)}', '${escapeAttr(n.tip)}')">
          <div style="display:flex; justify-content:space-between; gap:8px;">
            <strong style="font-size:0.85rem;">${escapeHtml(n.baslik)}</strong>
            <small style="color:var(--muted); font-size:0.74rem;">${escapeHtml(n.tarih || '')}</small>
          </div>
          <div style="font-size:0.82rem; color:var(--text); margin-top:4px;">${escapeHtml(n.mesaj || '')}</div>
          ${isStudentQuestion && askStudent ? `
            <div style="margin-top:8px;" onclick="event.stopPropagation()">
              <button class="btn-accent btn-sm" onclick="App.replyStudentQuestionPrompt('${escapeAttr(askStudent)}', '${escapeAttr(n.ilgili_id || '')}', '${escapeAttr(n.bildirim_id)}')">
                Öğrenciye Yanıt Yaz
              </button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  async function onNotificationClick(bildirimId, tip) {
    await apiCall({ action: 'markNotificationRead', bildirim_id: bildirimId });
    document.getElementById('bellDropdown')?.classList.remove('open');

    if (isEffectiveAdmin()) {
      if (tip === 'teslim') openPanel('panel-adm-assignments');
      else if (tip === 'yeni_kayit') openPanel('panel-adm-students');
    } else {
      if (tip === 'yeni_odev' || tip === 'geri_bildirim') openPanel('panel-stu-assignments');
      else if (tip === 'ders_notu') openPanel('panel-stu-notes');
    }

    await refreshAll();
  }

  async function markAllNotificationsRead() {
    const eff = getEffectiveUser();
    if (!eff) return;

    await apiCall({
      action: 'markAllNotificationsRead',
      rol: isEffectiveAdmin() ? 'admin' : 'ogrenci',
      kullanici_adi: eff.kullanici_adi
    });
    await refreshAll();
  }

  async function replyStudentQuestionPrompt(studentUsername, refId, bildirimId) {
    const reply = prompt(`${studentUsername} adlı öğrenciye yanıtınız:`);
    if (!reply || !reply.trim()) return;

    const res = await apiCall({
      action: 'replyToStudentQuestion',
      ogrenci_kullanici_adi: studentUsername,
      ilgili_id: refId,
      yanit_metni: reply.trim()
    });

    if (!res.ok) return showToast(res.error || 'Yanıt gönderilemedi.');
    await apiCall({ action: 'markNotificationRead', bildirim_id: bildirimId });
    showToast('Yanıtınız öğrencinin bildirim çanına iletildi.');
    await refreshAll();
  }

  // ==================== VERİ SENKRONİZASYONU ====================
  async function refreshAll() {
    if (!state.apiUrl || !state.currentUser) return;

    const adminMode = isEffectiveAdmin();
    const effUser = getEffectiveUser();

    const [qRes, aRes, nRes, pRes, notifRes, setRes] = await Promise.all([
      apiCall({ action: 'getQuestions' }),
      apiCall(adminMode
        ? { action: 'getAssignments' }
        : { action: 'getAssignments', kullanici_adi: effUser.kullanici_adi, grup_sinif: effUser.grup_sinif }),
      apiCall(adminMode
        ? { action: 'getNotes' }
        : { action: 'getNotes', kullanici_adi: effUser.kullanici_adi, grup_sinif: effUser.grup_sinif }),
      apiCall({ action: 'getPlacementSets' }),
      apiCall({
        action: 'getNotifications',
        rol: adminMode ? 'admin' : 'ogrenci',
        kullanici_adi: effUser.kullanici_adi
      }),
      apiCall({ action: 'getPublicSettings' })
    ]);

    if (qRes.ok) state.questions = qRes.data || [];
    if (aRes.ok) state.assignments = aRes.data || [];
    if (nRes.ok) state.notes = nRes.data || [];
    if (pRes.ok) state.placementSets = pRes.data || [];
    if (notifRes.ok) state.notifications = notifRes.data || [];
    if (setRes.ok) state.settings = setRes.data || {};

    if (state.currentUser.rol === 'admin') {
      const [uRes, cRes] = await Promise.all([
        apiCall({ action: 'getUsers' }),
        apiCall({ action: 'getInviteCodes' })
      ]);
      if (uRes.ok) state.users = uRes.data || [];
      if (cRes.ok) state.inviteCodes = cRes.data || [];
    }

    renderNotifications();

    if (adminMode && typeof AdminModule !== 'undefined') {
      AdminModule.renderAll();
    } else if (!adminMode && typeof StudentModule !== 'undefined') {
      StudentModule.renderAll();
    }
  }

  // ==================== API & GENEL YARDIMCILAR ====================
  async function apiCall(payload) {
    try {
      const res = await fetch(state.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      return await res.json();
    } catch (err) {
      return { ok: false, error: 'Bağlantı hatası: ' + err.message };
    }
  }

  async function sha256(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 3600);
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/`/g, '&#96;');
  }

  return {
    state,
    init,
    switchAuthMode,
    submitLogin,
    submitCodeRegister,
    logout,
    getEffectiveUser,
    isEffectiveAdmin,
    impersonateStudent,
    openPanel,
    toggleMenuGroup,
    toggleBellDropdown,
    onNotificationClick,
    markAllNotificationsRead,
    replyStudentQuestionPrompt,
    refreshAll,
    apiCall,
    sha256,
    showToast
  };
})();

document.addEventListener('DOMContentLoaded', App.init);
