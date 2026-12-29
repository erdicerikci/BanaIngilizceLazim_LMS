/* ==========================================================================
   Bana İngilizce Lazım LMS — Çekirdek Uygulama Katmanı (app.js)
   ========================================================================== */

const App = (() => {
  const SESSION_KEY = 'bil_lms_session_v5';
  const REMEMBER_KEY = 'bil_lms_remember_user';
  const IDLE_LIMIT_MS = 45 * 60 * 1000;      // 45 dk işlem yapılmazsa oturum kapanır
  const NO_TOKEN_ACTIONS = new Set(['login', 'registerWithCode', 'getPublicSettings', 'getPublicAds', 'adClick']);
  const GUEST_KEY = 'bil_guest_v1';          // v7.6: misafir modu bu cihazda hatırlanır
  let lastActivity = Date.now();
  let idleTimer = null;

  const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbyuuLaUscnHLXbR4Sja85JDpBq6dgAcOdV6CwX3ZKJaOQRKMsvFOn9fTaq04Obglh1dmg/exec';

  const state = {
    apiUrl: DEFAULT_API_URL,
    currentUser: null,
    token: '',
    tokenExp: 0,
    impersonatedStudent: null,
    authMode: 'student_login',
    users: [],
    inviteCodes: [],
    questions: [],
    lessonPlans: [],
    myCards: [],
    documents: [],
    assignments: [],
    notes: [],
    placementSets: [],
    notifications: [],
    settings: {}
  };

  const driveAudioCache = {};

  const PANEL_TITLES = {
    'panel-adm-dashboard': 'Genel Kontrol Paneli',
    'panel-adm-add-student': 'Öğrenci Ekle & Yönet',
    'panel-adm-students': 'Öğrenciler & Grafikler',
    'panel-adm-student-profile': 'Öğrenci Profili',
    'panel-adm-pool': 'Soru Havuzu',
    'panel-adm-exam': 'Sınav Oluştur',
    'panel-adm-notes': 'Canlı Ders & Notlar',
    'panel-adm-lessonprep': 'Ders Hazırlığı',
    'panel-adm-documents': 'Belgeler',
    'panel-adm-assignments': 'Ödevler & AI Onay',
    'panel-adm-settings': 'Sistem Ayarları',
    'panel-adm-ads': 'Reklamlar',
    'panel-practice': 'Günlük Pratik',
    'panel-guest-premium': 'Premium Öğrenci Girişi',
    'panel-stu-workspace': 'Çalışma Masam',
    'panel-stu-tests': 'Seviye Tespit & Practice Test',
    'panel-stu-errors': 'Hata Defterim',
    'panel-stu-vocab': 'Kelime Flash Kartları',
    'panel-stu-assignments': 'Ödevlerim',
    'panel-stu-notes': 'Ders Notlarım',
    'panel-stu-documents': 'Belgelerim'
  };

  /** Öğrenci oynatıcılarında indirme seçeneğini ve sağ tık menüsünü kapatır (admin etkilenmez). */
  function lockAudioDownload() {
    const apply = el => { if (el && el.tagName === 'AUDIO' && !el.getAttribute('controlslist')) el.setAttribute('controlslist', 'nodownload noplaybackrate'); };
    const sweep = root => { (root.querySelectorAll ? root.querySelectorAll('audio') : []).forEach(apply); apply(root); };
    const isStudent = () => state.currentUser && state.currentUser.rol !== 'admin';
    new MutationObserver(muts => {
      if (!isStudent()) return;
      muts.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) sweep(n); }));
    }).observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('contextmenu', e => {
      if (isStudent() && e.target && e.target.tagName === 'AUDIO') e.preventDefault();
    }, true);
  }

  function init() {
    lockAudioDownload();
    localStorage.removeItem('bil_lms_session_v4'); // eski, jetonsuz oturum
    const remembered = localStorage.getItem(REMEMBER_KEY);
    const userInp = document.getElementById('loginUsername');
    if (remembered && userInp) {
      userInp.value = remembered;
      const chk = document.getElementById('loginRemember');
      if (chk) chk.checked = true;
    }

    ['loginUsername', 'loginPassword'].forEach(id => {
      document.getElementById(id)?.addEventListener('keydown', e => { if (e.key === 'Enter') submitLogin(); });
    });
    document.getElementById('regPassword')?.addEventListener('keydown', e => { if (e.key === 'Enter') submitCodeRegister(); });
    document.getElementById('loginPassword')?.addEventListener('keyup', e => {
      const warn = document.getElementById('capsWarn');
      if (warn && e.getModifierState) warn.style.display = e.getModifierState('CapsLock') ? 'block' : 'none';
    });

    const rawSession = localStorage.getItem(SESSION_KEY);
    if (rawSession) {
      try {
        const parsed = JSON.parse(rawSession);
        if (parsed && parsed.user && parsed.token && parsed.exp > Date.now()) {
          state.currentUser = parsed.user;
          state.token = parsed.token;
          state.tokenExp = parsed.exp;
          enterShell();
          return;
        }
      } catch {
        // geçersiz oturum
      }
      localStorage.removeItem(SESSION_KEY);
    }

    // v7.7: QR kodundan gelen bağlantı (?misafir=1) doğrudan misafir modunu açar
    let fromQr = false;
    try {
      const qp = new URLSearchParams(location.search);
      if (qp.get('misafir') === '1') {
        fromQr = true;
        qp.delete('misafir');
        const rest = qp.toString();
        history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
      }
    } catch (e) { /* yok say */ }
    if (fromQr || localStorage.getItem(GUEST_KEY) === '1') { enterGuest(); return; }
    switchAuthMode('student_login');
  }

  /** v7.6: Misafir modu — kod ve oturum yok; yalnızca günlük pratik (veriler bu cihazda). */
  function enterGuest() {
    try { localStorage.setItem(GUEST_KEY, '1'); } catch (e) { /* özel sekme */ }
    state.guest = true;
    state.currentUser = { rol: 'misafir', kullanici_adi: 'misafir', ad_soyad: 'Misafir' };
    state.token = '';
    state.tokenExp = 0;
    state.impersonatedStudent = null;
    document.getElementById('authWrap').style.display = 'none';
    document.getElementById('appShell').classList.add('active');
    applyRoleThemeAndMenus();
    if (typeof Ads !== 'undefined') Ads.init();
  }

  /** Misafir panelinden giriş ekranına (kodla kayıt / giriş için). */
  function leaveGuest(mode) {
    logout();
    switchAuthMode(mode || 'student_login');
  }

  function saveSession(user, token, hours) {
    state.currentUser = user;
    state.token = token;
    state.tokenExp = Date.now() + (Number(hours) || 12) * 3600 * 1000 - 60 * 1000;
    state.impersonatedStudent = null;
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user, token, exp: state.tokenExp }));
  }

  function startIdleWatch() {
    lastActivity = Date.now();
    if (idleTimer) return;
    ['click', 'keydown', 'touchstart', 'mousemove', 'scroll'].forEach(ev =>
      window.addEventListener(ev, touchActivity, { passive: true }));
    idleTimer = setInterval(() => {
      if (!state.currentUser || state.guest) return;
      const testRunning = document.getElementById('stuActiveRunner')?.style.display === 'block';
      if (state.tokenExp && Date.now() > state.tokenExp) return sessionExpired('Oturum süreniz doldu, lütfen yeniden giriş yapın.');
      if (!testRunning && Date.now() - lastActivity > IDLE_LIMIT_MS) {
        sessionExpired('Uzun süre işlem yapılmadığı için güvenliğiniz adına oturum kapatıldı.');
      }
    }, 30000);
  }

  function touchActivity() { lastActivity = Date.now(); }

  function sessionExpired(msg) {
    if (!state.currentUser) return;
    logout();
    showAuthMessage(msg || 'Oturumunuz sona erdi, lütfen yeniden giriş yapın.', 'warn');
  }

  function showAuthMessage(msg, kind) {
    const box = document.getElementById('authMessage');
    if (!box) return showToast(msg);
    box.textContent = msg || '';
    box.className = 'auth-message' + (msg ? ' show ' + (kind || 'error') : '');
  }

  function togglePasswordVisibility(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    if (btn) btn.textContent = show ? '🙈' : '👁';
  }

  function passwordProblem(pw) {
    if (!pw || pw.length < 8) return 'Şifre en az 8 karakter olmalı.';
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Şifre en az bir harf ve bir rakam içermeli.';
    return '';
  }

  function switchAuthMode(mode) {
    state.authMode = mode;
    showAuthMessage('');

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
      subEl.textContent = 'Davet kodunuzu ve şifrenizi girin; kullanıcı adınız sistemde otomatik tanımlanır.';
    } else {
      titleEl.textContent = 'Öğrenci Girişi';
      subEl.textContent = 'Çalışma masanıza, ders notlarınıza ve ödevlerinize erişmek için giriş yapın.';
      loginBtn.textContent = 'Öğrenci Paneline Gir';
    }
  }

  async function submitLogin() {
    const username = document.getElementById('loginUsername').value.trim();
    const pass = document.getElementById('loginPassword').value;
    showAuthMessage('');
    if (!username || !pass) return showAuthMessage('Kullanıcı adı ve şifre gerekli.');

    const btn = document.getElementById('authLoginSubmitBtn');
    const oldLabel = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Giriş yapılıyor…'; }

    try {
      const expectedRole = state.authMode === 'admin_login' ? 'admin' : 'ogrenci';
      const hash = await sha256(pass);

      const res = await apiCall({
        action: 'login',
        kullanici_adi: username,
        sifre_hash: hash,
        beklenen_rol: expectedRole
      });

      if (!res.ok) return showAuthMessage(res.error || 'Giriş yapılamadı.');

      if (document.getElementById('loginRemember')?.checked) localStorage.setItem(REMEMBER_KEY, username);
      else localStorage.removeItem(REMEMBER_KEY);

      document.getElementById('loginPassword').value = '';
      saveSession(res.user, res.token, res.oturum_saat);
      state.mustChangePassword = Boolean(res.sifre_degistirmeli);
      enterShell();
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = oldLabel; }
    }
  }

  async function submitCodeRegister() {
    const kod = document.getElementById('regInviteCode').value.trim();
    const pass = document.getElementById('regPassword').value;
    showAuthMessage('');

    if (!kod) return showAuthMessage('Davet kodunu girin.');
    const problem = passwordProblem(pass);
    if (problem) return showAuthMessage(problem);

    const hash = await sha256(pass);
    const res = await apiCall({
      action: 'registerWithCode',
      kod,
      sifre_hash: hash
    });

    if (!res.ok) return showAuthMessage(res.error || 'Kayıt tamamlanamadı.');

    saveSession(res.user, res.token, res.oturum_saat);
    state.mustChangePassword = false;
    showToast(`Hoş geldin! Kullanıcı adın: ${res.user.kullanici_adi}`);
    enterShell();
  }

  // ---- Şifre değiştirme penceresi ----
  function openPasswordModal(forced) {
    state.pwForced = Boolean(forced);
    const modal = document.getElementById('pwModal');
    if (!modal) return;
    ['pwOld', 'pwNew', 'pwNew2'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    const msg = document.getElementById('pwModalMsg');
    if (msg) { msg.textContent = ''; msg.className = 'auth-message'; }
    const intro = document.getElementById('pwModalIntro');
    if (intro) {
      intro.textContent = forced
        ? 'Güvenliğiniz için devam etmeden önce yeni bir şifre belirlemeniz gerekiyor.'
        : 'Hesabınız için yeni bir şifre belirleyin.';
    }
    const cancel = document.getElementById('pwCancelBtn');
    if (cancel) cancel.style.display = forced ? 'none' : 'inline-flex';
    modal.style.display = 'flex';
  }

  function closePasswordModal() {
    if (state.pwForced) return;
    const modal = document.getElementById('pwModal');
    if (modal) modal.style.display = 'none';
  }

  async function submitPasswordChange() {
    const oldPw = document.getElementById('pwOld').value;
    const newPw = document.getElementById('pwNew').value;
    const newPw2 = document.getElementById('pwNew2').value;
    const msg = document.getElementById('pwModalMsg');
    const fail = text => { if (msg) { msg.textContent = text; msg.className = 'auth-message show error'; } };

    if (!oldPw) return fail('Mevcut şifrenizi girin.');
    const problem = passwordProblem(newPw);
    if (problem) return fail(problem);
    if (newPw !== newPw2) return fail('Yeni şifreler birbiriyle aynı değil.');
    if (newPw === oldPw) return fail('Yeni şifre eskisiyle aynı olamaz.');

    const res = await apiCall({
      action: 'changePassword',
      eski_sifre_hash: await sha256(oldPw),
      yeni_sifre_hash: await sha256(newPw)
    });
    if (!res.ok) return fail(res.error || 'Şifre değiştirilemedi.');

    state.pwForced = false;
    state.mustChangePassword = false;
    document.getElementById('pwModal').style.display = 'none';
    showToast('Şifreniz güncellendi.');
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    try { localStorage.removeItem(GUEST_KEY); } catch (e) { /* yok say */ }
    state.guest = false;
    document.body.classList.remove('guest-mode');
    try { if (typeof Practice !== 'undefined') Practice.onLogout(); } catch (e) { /* yok say */ }
    try { if (typeof Ads !== 'undefined') Ads.reset(); } catch (e) { /* yok say */ }
    state.currentUser = null;
    state.token = '';
    state.tokenExp = 0;
    state.impersonatedStudent = null;
    state.mustChangePassword = false;
    state.loadedOnce = false;
    try { if (typeof NotifyCenter !== 'undefined') NotifyCenter.reset(); } catch (e) { /* yok say */ }
    const lb = document.getElementById('stuLoadBanner'); if (lb) lb.style.display = 'none';
    document.body.classList.remove('theme-student');
    document.getElementById('appShell').classList.remove('active');
    document.getElementById('authWrap').style.display = 'grid';
    const pm = document.getElementById('pwModal');
    if (pm) pm.style.display = 'none';
    if (typeof StudentModule !== 'undefined' && StudentModule.onLogout) StudentModule.onLogout();
    switchAuthMode(state.authMode === 'admin_login' ? 'admin_login' : 'student_login');
  }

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
    startIdleWatch();
    if (state.mustChangePassword) openPasswordModal(true);
    await refreshAll();
    if (typeof Ads !== 'undefined') Ads.init();
  }

  function applyRoleThemeAndMenus() {
    const adminMode = isEffectiveAdmin();
    const effUser = getEffectiveUser();
    const guest = !!state.guest;

    document.body.classList.toggle('theme-student', !adminMode);
    document.body.classList.toggle('guest-mode', guest);

    document.getElementById('adminSidebarMenu').style.display = adminMode ? 'block' : 'none';
    document.getElementById('studentSidebarMenu').style.display = adminMode || guest ? 'none' : 'block';
    const guestMenu = document.getElementById('guestSidebarMenu');
    if (guestMenu) guestMenu.style.display = guest ? 'block' : 'none';
    if (guest) {
      const badge = document.getElementById('sidebarUserBadge');
      if (badge) badge.textContent = 'Misafir · ücretsiz pratik';
      openPanel('panel-practice');
      if (typeof AdminUI !== 'undefined') AdminUI.onShell();
      return;
    }

    const askTopBtn = document.getElementById('stuAskTeacherTopBtn');
    if (askTopBtn) {
      askTopBtn.style.display = adminMode ? 'none' : 'inline-flex';
    }

    const impBar = document.getElementById('impersonateBar');
    if (impBar) {
      impBar.style.display = state.currentUser?.rol === 'admin' ? 'flex' : 'none';
    }

    const roleBadge = document.getElementById('sidebarUserBadge');
    if (roleBadge && effUser) {
      roleBadge.textContent = state.impersonatedStudent
        ? `Ön İzleme: ${effUser.ad_soyad} (@${effUser.kullanici_adi})`
        : `${effUser.ad_soyad} (@${effUser.kullanici_adi})`;
    }

    if (adminMode) {
      openPanel('panel-adm-dashboard');
    } else {
      openPanel('panel-stu-workspace');
    }
    if (typeof AdminUI !== 'undefined') AdminUI.onShell();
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

    // Profil sayfasında "Öğrenciler & Grafikler" menüsü aktif görünsün
    const menuPanelId = panelId === 'panel-adm-student-profile' ? 'panel-adm-students' : panelId;
    document.querySelectorAll('.menu-sub').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.panel === menuPanelId);
    });
    window.scrollTo({ top: 0 });
    if (typeof AdminUI !== 'undefined') AdminUI.onPanel(panelId);

    const titleEl = document.getElementById('activeViewTitle');
    if (titleEl) {
      titleEl.textContent = PANEL_TITLES[panelId] || 'Bana İngilizce Lazım LMS';
    }
    // v7.6: günlük pratik, misafir premium sayfası ve reklam yönetimi açılınca çizilir
    if (panelId === 'panel-practice' && typeof Practice !== 'undefined') Practice.render();
    if (panelId === 'panel-guest-premium' && typeof Ads !== 'undefined') Ads.renderPremium();
    if (panelId === 'panel-adm-ads' && typeof Ads !== 'undefined') Ads.renderAdmin();
  }

  function toggleMenuGroup(groupId) {
    const el = document.getElementById(groupId);
    if (el) el.classList.toggle('open');
  }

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
              <button type="button" class="btn-accent btn-sm" onclick="App.replyStudentQuestionPrompt('${escapeAttr(askStudent)}', '${escapeAttr(n.ilgili_id || '')}', '${escapeAttr(n.bildirim_id)}')">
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
      else if (tip === 'hata_karti') openPanel('panel-stu-errors');
      else if (tip === 'belge') openPanel('panel-stu-documents');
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

  async function clearNotifications() {
    const eff = getEffectiveUser();
    if (!eff) return;
    if (!state.notifications.length) return showToast('Temizlenecek bildirim yok.');
    if (!confirm(`${state.notifications.length} bildirim silinsin mi? Bu işlem geri alınamaz.`)) return;
    const btn = document.getElementById('bellClearBtn');
    if (btn) btn.disabled = true;
    try {
      const res = await apiCall({
        action: 'clearNotifications',
        rol: isEffectiveAdmin() ? 'admin' : 'ogrenci',
        kullanici_adi: eff.kullanici_adi
      });
      if (!res.ok) return showToast(res.error || 'Bildirimler temizlenemedi.');
      state.notifications = [];
      renderNotifications();
      showToast('Bildirimler temizlendi.');
      await refreshAll();
    } finally {
      if (btn) btn.disabled = false;
    }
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

  function extractDriveFileId(url) {
    const clean = String(url || '').trim();
    const m = clean.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
      clean.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
      clean.match(/docs\.google\.com\/uc\?export=download&id=([a-zA-Z0-9_-]+)/) ||
      clean.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    return m ? m[1] : '';
  }

  function extractYoutubeId(url) {
    const clean = String(url || '').trim();
    const m = clean.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/) ||
      clean.match(/youtube\.com\/watch\?v=([a-zA-Z0-9_-]{6,})/) ||
      clean.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{6,})/);
    return m ? m[1] : '';
  }

  // Yabancı sınavlarda öğrenciye gösterilen medya etiketleri İngilizce
  const MEDIA_TXT = {
    tr: { ready: 'Ses hazır. Oynat tuşuna basabilirsiniz.', loading: 'Ses dosyası yükleniyor…', loadingLong: 'Ses dosyası yükleniyor… (büyük dosyalar birkaç saniye sürebilir)',
          fallback: 'Drive oynatıcısına geçiliyor…', embed: 'Google Drive oynatıcısı gösteriliyor. Ses çalmazsa dosyanın paylaşımını "Bağlantıya sahip olan herkes" yapın.',
          listening: 'Dinleme Kaydı', recording: 'Ses Kaydı', useDrive: '▶ Drive oynatıcısını kullan', openDrive: "↗ Drive'da aç", link: 'Bağlantı', img: 'Soru Görseli' },
    en: { ready: 'Audio ready. Press Play when you are ready.', loading: 'Loading audio…', loadingLong: 'Loading audio… (this may take a few seconds)',
          fallback: 'Switching to the Drive player…', embed: 'Showing the Google Drive player.',
          listening: 'Listening', recording: 'Recording', useDrive: '▶ Use Drive player', openDrive: '↗ Open in Drive', link: 'Link', img: 'Question image' }
  };
  const KIND_EN = {
    'okuma parçası': 'Reading Passage', 'yönerge': 'Directions', 'dinleme metni / ses': 'Audio Script', 'dinleme metni': 'Audio Script',
    'metin': 'Text', 'görsel': 'Image', 'ses': 'Audio', 'video': 'Video', 'bağlantı': 'Link'
  };
  const INNER_EN = { 'Duyuru': 'Notice', 'E-posta': 'Email', 'İlan': 'Advertisement' };
  const mtxt = (lang, key) => (MEDIA_TXT[lang] || MEDIA_TXT.tr)[key];

  function setAudioStatus(statusEl, text, mode) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.className = 'audio-status' + (mode ? ' ' + mode : '');
  }

  // Drive'ın kendi oynatıcısı: dosya "Bağlantıya sahip herkes" olarak paylaşılmışsa
  // Apps Script'e ihtiyaç duymadan, boyut sınırı olmadan çalışır.
  function showDriveEmbed(driveId, boxId) {
    const box = document.getElementById(boxId);
    if (!box) return;
    const audio = box.querySelector('audio');
    if (audio) {
      try { audio.pause(); } catch (e) { /* yoksay */ }
      audio.style.display = 'none';
    }
    const slot = box.querySelector('.audio-embed-slot');
    if (slot) {
      slot.innerHTML = `<iframe src="https://drive.google.com/file/d/${escapeAttr(driveId)}/preview" allow="autoplay" loading="lazy"></iframe>`;
    }
    setAudioStatus(box.querySelector('.audio-status'), mtxt(box.dataset.lang || 'tr', 'embed'), '');
    const altBtn = box.querySelector('.audio-alt-btn');
    if (altBtn) altBtn.style.display = 'none';
  }

  async function loadDriveAudioIntoPlayer(driveId, playerElId, statusElId) {
    const player = document.getElementById(playerElId);
    const statusEl = document.getElementById(statusElId);
    if (!player) return;

    const box = player.closest('.audio-card');
    const lang = player.dataset.lang || 'tr';
    const goFallback = () => { if (box) showDriveEmbed(driveId, box.id); };

    // Veri URL'si oynatılamazsa (bozuk/yanlış biçim) Drive oynatıcısına geç
    player.addEventListener('error', () => {
      if (player.dataset.fallbackDone === '1') return;
      if (player.getAttribute('src')) {
        player.dataset.fallbackDone = '1';
        goFallback();
      }
    });
    player.addEventListener('canplay', () => setAudioStatus(statusEl, mtxt(lang, 'ready'), 'ready'));

    if (driveAudioCache[driveId]) {
      player.src = driveAudioCache[driveId];
      setAudioStatus(statusEl, mtxt(lang, 'ready'), 'ready');
      return;
    }

    setAudioStatus(statusEl, mtxt(lang, 'loadingLong'), 'loading');
    const res = await apiCall({ action: 'getDriveAudioStream', file_id: driveId });

    if (res.ok && res.base64) {
      const dataUrl = `data:${res.mimeType || 'audio/mpeg'};base64,${res.base64}`;
      driveAudioCache[driveId] = dataUrl;
      player.src = dataUrl;
      setAudioStatus(statusEl, mtxt(lang, 'ready'), 'ready');
      return;
    }

    // Başarısız: kırık "uc?export=download" bağlantısı yerine Drive'ın gömülü oynatıcısı
    setAudioStatus(statusEl, (res.error && lang !== 'en' ? res.error + ' ' : '') + mtxt(lang, 'fallback'), '');
    goFallback();
  }

  /** Sınav başlamadan önce Drive seslerini belleğe alır (sınavda bekleme olmasın).
   *  onProgress(bitti, toplam, hatalı) her dosyadan sonra çağrılır. */
  async function preloadDriveAudio(ids, onProgress) {
    const list = Array.from(new Set((ids || []).filter(Boolean)));
    const failed = [];
    let done = 0;
    const report = () => { if (onProgress) onProgress(done, list.length, failed.length); };
    report();
    let cursor = 0;
    const worker = async () => {
      while (cursor < list.length) {
        const id = list[cursor++];
        if (!driveAudioCache[id]) {
          try {
            const res = await apiCall({ action: 'getDriveAudioStream', file_id: id });
            if (res.ok && res.base64) driveAudioCache[id] = `data:${res.mimeType || 'audio/mpeg'};base64,${res.base64}`;
            else failed.push(id);
          } catch (e) { failed.push(id); }
        }
        done++;
        report();
      }
    };
    await Promise.all([worker(), worker()]);
    return { total: list.length, failed };
  }

  function hydrateDriveAudioPlayers(rootEl = document) {
    rootEl.querySelectorAll('audio[data-drive-id]').forEach(audioEl => {
      if (audioEl.dataset.loaded === '1') return;
      audioEl.dataset.loaded = '1';
      const driveId = audioEl.dataset.driveId;
      const statusId = audioEl.dataset.statusId || '';
      loadDriveAudioIntoPlayer(driveId, audioEl.id, statusId);
    });
  }

  function toDirectAudioUrl(url) {
    // github.com/.../blob/... bağlantısını doğrudan dosya adresine çevir
    const m = String(url).match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
    return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}` : url;
  }

  function audioCardHtml(innerHtml, title) {
    return `
      <div class="audio-card">
        <div class="audio-card-head"><span class="audio-card-icon">🎧</span><span>${escapeHtml(title)}</span></div>
        ${innerHtml}
      </div>
    `;
  }

  // Bir sorada birden fazla medya (ör. okuma metni + ses) bu ayraçla tutulur.
  const MEDIA_SEP = '\n<<<MEDYA>>>\n';

  function splitMedia(rawValue) {
    return String(rawValue || '')
      .split(MEDIA_SEP)
      .map(x => x.trim())
      .filter(Boolean);
  }

  function joinMedia(parts) {
    return (parts || []).map(x => String(x || '').trim()).filter(Boolean).join(MEDIA_SEP);
  }

  /** Bir medya parçasının türü: audio | image | video | link | text */
  function mediaTypeOf(part) {
    const str = String(part || '').trim();
    if (!str) return 'text';
    if (str.startsWith('data:audio/')) return 'audio';
    const match = str.match(/^\[([^\]]+)\]\s*(.*)$/s);
    const kind = (match ? match[1] : '').toLowerCase();
    const content = match ? match[2].trim() : str;
    if (!/^https?:\/\//i.test(content)) return 'text';
    if (kind.includes('görsel') || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(content)) return 'image';
    if (kind.includes('ses') || kind.includes('dinleme') || /\.(mp3|wav|ogg|m4a|aac)(\?|$)/i.test(content)) return 'audio';
    if (kind.includes('video') || extractYoutubeId(content) || /\.(mp4|webm)(\?|$)/i.test(content)) return 'video';
    return 'link';
  }

  function mediaContentOf(part) {
    const m = String(part || '').trim().match(/^\[([^\]]+)\]\s*(.*)$/s);
    return m ? m[2].trim() : String(part || '').trim();
  }

  /** opts.lang: 'en' → öğrenciye görünen medya etiketleri İngilizce (yabancı sınavlar). */
  function renderMediaPlayerHtml(rawValue, compact = false, opts = {}) {
    const parts = splitMedia(rawValue);
    if (parts.length > 1) {
      return parts.map(part => renderSingleMediaHtml(part, compact, opts)).join('');
    }
    return renderSingleMediaHtml(parts[0] || '', compact, opts);
  }

  function renderSingleMediaHtml(rawValue, compact = false, opts = {}) {
    const str = String(rawValue || '').trim();
    if (!str) return '';
    const lang = opts && opts.lang === 'en' ? 'en' : 'tr';

    if (str.startsWith('data:audio/')) {
      return audioCardHtml(`<audio controls preload="metadata" src="${escapeAttr(str)}"></audio>`, mtxt(lang, 'recording'));
    }

    const match = str.match(/^\[([^\]]+)\]\s*(.*)$/s);
    const rawKind = match ? match[1] : '';
    const kind = lang === 'en' ? (KIND_EN[rawKind.trim().toLocaleLowerCase('tr-TR')] || rawKind) : rawKind;
    let content = match ? match[2].trim() : str;
    if (lang === 'en') content = content.replace(/^\[(Duyuru|E-posta|İlan)\]/, (m0, k) => `[${INNER_EN[k]}]`);

    if (/^https?:\/\//i.test(content)) {
      const lowerKind = rawKind.toLowerCase();
      const driveId = extractDriveFileId(content);
      const ytId = extractYoutubeId(content);

      if (lowerKind.includes('görsel') || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(content)) {
        const imgSrc = driveId ? `https://drive.google.com/thumbnail?id=${driveId}&sz=w1200` : content;
        return `
          <div style="margin:8px 0;">
            <img src="${escapeAttr(imgSrc)}" alt="${mtxt(lang, 'img')}" style="max-width:100%; max-height:${compact ? '180px' : '340px'}; border-radius:12px; border:1px solid var(--border); display:block;" />
          </div>
        `;
      }

      const looksAudio = lowerKind.includes('ses') || lowerKind.includes('dinleme') || /\.(mp3|wav|ogg|m4a|aac)(\?|$)/i.test(content);

      if (!looksAudio && (lowerKind.includes('video') || ytId || /\.(mp4|webm|ogg)(\?|$)/i.test(content))) {
        if (ytId) {
          return `
            <div style="margin:8px 0; border-radius:12px; overflow:hidden; border:1px solid var(--border);">
              <iframe src="https://www.youtube.com/embed/${escapeAttr(ytId)}" allowfullscreen style="width:100%; height:${compact ? '190px' : '300px'}; border:0; display:block;"></iframe>
            </div>
          `;
        }
        if (driveId) {
          return `
            <div style="margin:8px 0; border-radius:12px; overflow:hidden; border:1px solid var(--border);">
              <iframe src="https://drive.google.com/file/d/${escapeAttr(driveId)}/preview" allow="autoplay" style="width:100%; height:${compact ? '190px' : '300px'}; border:0; display:block;"></iframe>
            </div>
          `;
        }
        return `
          <div style="margin:8px 0;">
            <video controls preload="metadata" src="${escapeAttr(content)}" style="width:100%; max-height:${compact ? '190px' : '320px'}; border-radius:12px; background:#000;"></video>
          </div>
        `;
      }

      if (driveId) {
        const suffix = Math.random().toString(36).slice(2, 8);
        const boxId = `drv_box_${suffix}`;
        const audioId = `drv_audio_${suffix}`;
        const statusId = `drv_status_${suffix}`;
        const cachedSrc = driveAudioCache[driveId] || '';
        setTimeout(() => hydrateDriveAudioPlayers(document), 0);

        return `
          <div id="${boxId}" class="audio-card" data-lang="${lang}">
            <div class="audio-card-head"><span class="audio-card-icon">🎧</span><span>${mtxt(lang, 'listening')}</span></div>
            <audio id="${audioId}" controls preload="metadata" data-lang="${lang}" data-drive-id="${escapeAttr(driveId)}" data-status-id="${statusId}" ${cachedSrc ? `src="${escapeAttr(cachedSrc)}"` : ''}></audio>
            <div id="${statusId}" class="audio-status ${cachedSrc ? 'ready' : 'loading'}">${cachedSrc ? mtxt(lang, 'ready') : mtxt(lang, 'loading')}</div>
            <div class="audio-embed-slot"></div>
            <div class="audio-card-actions">
              <button type="button" class="btn-secondary btn-sm audio-alt-btn" onclick="App.showDriveEmbed('${escapeAttr(driveId)}', '${boxId}')">${mtxt(lang, 'useDrive')}</button>
              <a class="btn-secondary btn-sm" href="https://drive.google.com/file/d/${escapeAttr(driveId)}/view" target="_blank" rel="noopener">${mtxt(lang, 'openDrive')}</a>
            </div>
          </div>
        `;
      }

      if (looksAudio) {
        return audioCardHtml(`<audio controls preload="metadata" src="${escapeAttr(toDirectAudioUrl(content))}"></audio>`, mtxt(lang, 'listening'));
      }

      return `
        <div style="margin:8px 0; padding:10px; border-radius:10px; background:var(--surface-sunk); border:1px solid var(--border);">
          <strong>${escapeHtml(kind || mtxt(lang, 'link'))}:</strong> <a href="${escapeAttr(content)}" target="_blank" rel="noopener">${escapeHtml(content)}</a>
        </div>
      `;
    }

    return `
      <div style="margin:8px 0; padding:10px 12px; border-radius:10px; background:var(--surface-sunk); border:1px solid var(--border);">
        ${kind ? `<span class="badge" style="margin-bottom:6px;">${escapeHtml(kind)}</span>` : ''}
        <div style="white-space:pre-wrap; margin-top:4px;">${escapeHtml(content)}</div>
      </div>
    `;
  }


  // ==================== DRIVE'A YÜKLENEN DOSYALAR (ses kaydı, foto, PDF) ====================
  const uploadedUrlCache = {};

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
  }

  function base64ToBlob(b64, mime) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime || 'application/octet-stream' });
  }

  /** Dosyayı Drive'a yükler; Sheets'e yalnızca dönen file_id yazılmalıdır. */
  async function uploadBlob(blob, label, opts) {
    try {
      const b64 = await blobToBase64(blob);
      const req = {
        action: 'uploadFile',
        base64: b64,
        mime: blob.type || 'application/octet-stream',
        etiket: label || 'dosya',
        ogrenci_kullanici_adi: getEffectiveUser()?.kullanici_adi
      };
      if (opts && opts.materyal) req.materyal = true;   // yalnızca yönetici: ortak materyal klasörü
      if (opts && opts.ders) req.ders = true;           // yalnızca yönetici: ders hazırlığı (öğrenci okuyamaz)
      if (opts && opts.belge) { req.belge = true; req.dosya_adi = opts.dosya_adi || ''; }   // yalnızca yönetici: Belgeler
      return await apiCall(req);
    } catch (err) {
      return { ok: false, error: 'Dosya hazırlanamadı: ' + err.message };
    }
  }

  async function fetchUploadedUrl(fileId) {
    if (uploadedUrlCache[fileId]) return { ok: true, ...uploadedUrlCache[fileId] };
    const res = await apiCall({ action: 'getUploadedFile', file_id: fileId });
    if (!res.ok) return res;
    const blob = base64ToBlob(res.base64, res.mimeType);
    const entry = { url: URL.createObjectURL(blob), mimeType: res.mimeType, ad: res.ad };
    uploadedUrlCache[fileId] = entry;
    return { ok: true, ...entry };
  }

  /** Tembel yüklenen dosya kutusu: "Dinle / Göster" düğmesine basılınca Drive'dan çekilir. */
  function renderUploadedFileHtml(fileId, kind, label) {
    if (!fileId) return '';
    const id = escapeAttr(fileId);
    const lbl = escapeHtml(label || (kind === 'audio' ? 'Ses kaydı' : 'Dosya'));
    const icon = kind === 'audio' ? '▶ Kaydı dinle' : (kind === 'pdf' ? '📄 PDF aç' : '🖼 Görüntüle');
    return `<div class="up-file" data-file-id="${id}" data-kind="${escapeAttr(kind || 'audio')}">
      <button type="button" class="btn-secondary btn-sm up-file-btn" onclick="App.loadUploadedFile(this)">${icon}</button>
      <small class="up-file-label">${lbl}</small>
      <span class="print-only">[${lbl} — Drive'da kayıtlı]</span>
    </div>`;
  }

  /** Ödev materyalleri: yüklenen dosya (PDF/görsel/ses) ve bağlantılar (YouTube oynatıcı dahil). */
  // ---------- Soru tipi (YDS/YÖKDİL/TOEFL/iTEP ...) ----------
  // Sheets'e dokunmadan, sorunun seviye_konu başlığından ("B2 / Cloze Test – Zıtlık") hesaplanır.
  const QTYPES_TR = ['Paragraf (Okuma)', 'Dil Bilgisi', 'Cümle Tamamlama', 'Cloze Test', 'Kelime Bilgisi',
    'Çeviri (İng-Tr)', 'Çeviri (Tr-İng)', 'Paragraf Tamamlama', 'Anlam Bütünlüğünü Bozan Cümle',
    'Diyalog Tamamlama', 'Anlamca En Yakın Cümle', 'Duruma Uygun İfade'];
  const QTYPES_INTL = ['Academic Passage', 'Read in Daily Life', 'Complete the Words', 'Build a Sentence',
    'Listen and Choose a Response', 'Choose a Response', 'Conversation', 'Announcement', 'Academic Talk',
    'Listen and Repeat', 'Take an Interview', 'Write an Email', 'Academic Discussion',
    'Short Conversation', 'Advising Conversation', 'Academic Lecture', 'Lecture', 'Short Response', 'Opinion Essay',
    'Personal Description', 'Compare & Justify', 'Error Identification',
    'Read Aloud', 'Repeat Sentence', 'Describe Image', 'Re-tell Lecture', 'Answer Short Question',
    'Summarize Group Discussion', 'Respond to a Situation', 'Summarize Written Text', 'Write Essay',
    'Reading & Writing Fill in the Blanks', 'Reorder Paragraphs', 'Fill in the Blanks', 'Summarize Spoken Text',
    'Highlight Correct Summary', 'Select Missing Word', 'Highlight Incorrect Words', 'Write from Dictation',
    'Read and Select', 'Gapped Sentences', 'Multiple-choice Gap-fill', 'Open Gap-fill', 'Extended Reading',
    'Listen and Select', 'Extended Listening'];
  const qtypeKey = s => String(s || '').toLocaleLowerCase('tr').replace(/[→>–—]/g, '-').replace(/[\s.]+/g, '');
  const QTYPE_MAP = new Map();
  QTYPES_TR.concat(QTYPES_INTL).forEach(n => QTYPE_MAP.set(qtypeKey(n), n));

  function questionTypeOf(q) {
    if (!q) return 'Belirtilmemiş';
    const parts = String(q.seviye_konu || '').split('/');
    const rest = (parts.length > 1 ? parts.slice(1).join('/') : parts[0]).trim();
    const head = rest.split(/\s+[–—-]\s+/)[0];
    const st = String(q.soru_tipi || '').trim();
    const stTail = st.split(/\s+[–—-]\s+/).pop();
    // 1) elle yazılmış bilinen tip, 2) seviye_konu başlığı, 3) özel soru_tipi, 4) beceri
    const stParen = (st.match(/\(([^)]+)\)\s*$/) || [])[1];
    const byType = QTYPE_MAP.get(qtypeKey(st)) || QTYPE_MAP.get(qtypeKey(stTail)) || QTYPE_MAP.get(qtypeKey(stParen));
    if (byType) return byType;
    const byHead = QTYPE_MAP.get(qtypeKey(head));
    if (byHead) return byHead;
    if (st && !/^çoktan seçmeli/i.test(st)) return st;
    return q.beceri || 'Genel';
  }

  function renderMaterialsHtml(list) {
    const items = Array.isArray(list) ? list : [];
    if (!items.length) return '';
    return `<div class="mat-list">${items.map(m => {
      const name = escapeHtml(m.ad || 'Materyal');
      if (m.file_id) {
        const kind = m.mime === 'application/pdf' ? 'pdf' : (/^audio\//.test(m.mime || '') ? 'audio' : 'image');
        return `<div class="mat-item"><span class="mat-ico">${kind === 'pdf' ? '📄' : (kind === 'audio' ? '🎧' : '🖼')}</span><div>${renderUploadedFileHtml(m.file_id, kind, m.ad || 'Dosya')}</div></div>`;
      }
      const url = String(m.url || '').trim();
      if (!/^https?:\/\//i.test(url)) return '';
      if (/(youtube\.com|youtu\.be)/i.test(url)) {
        return `<div class="mat-item mat-video"><div class="mat-title">▶ ${name}</div>${renderMediaPlayerHtml('[Video] ' + url, true)}<a class="mat-link" href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">YouTube'da aç</a></div>`;
      }
      return `<div class="mat-item"><span class="mat-ico">🔗</span><a class="mat-link" href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">${name}</a></div>`;
    }).join('')}</div>`;
  }

  async function loadUploadedFile(btn) {
    const host = btn.closest('.up-file');
    if (!host) return;
    const fileId = host.dataset.fileId;
    const kind = host.dataset.kind;
    const old = btn.textContent;
    btn.disabled = true; btn.textContent = 'Yükleniyor…';
    const res = await fetchUploadedUrl(fileId);
    btn.disabled = false;
    if (!res.ok) { btn.textContent = old; return showToast(res.error || 'Dosya alınamadı.'); }

    if (kind === 'audio') {
      host.insertAdjacentHTML('afterbegin', `<audio controls autoplay src="${escapeAttr(res.url)}" style="width:100%; margin-bottom:6px;"></audio>`);
      btn.remove();
    } else if (kind === 'image') {
      host.insertAdjacentHTML('afterbegin', `<a href="${escapeAttr(res.url)}" target="_blank" rel="noopener"><img class="up-img" src="${escapeAttr(res.url)}" alt="Yüklenen görsel" /></a>`);
      btn.remove();
    } else {
      window.open(res.url, '_blank', 'noopener');
      btn.textContent = old;
    }
  }

  // ---------- v6.8: öğrenci yükleme göstergesi ----------
  let refreshing = null;
  function setStudentLoading(on) {
    const student = state.currentUser && !isEffectiveAdmin();
    const admin = Boolean(state.currentUser) && !student;   // v7.3: yönetici panelinde de Yenile + yükleme şeridi
    const banner = document.getElementById('stuLoadBanner');
    const btn = document.getElementById('stuRefreshBtn');
    const wrap = document.getElementById('stuRefreshWrap');
    if (wrap) wrap.style.display = state.currentUser ? 'inline-flex' : 'none';
    if (banner) {
      banner.style.display = (student || admin) && on ? 'flex' : 'none';
      const txt = document.getElementById('stuLoadText');
      if (txt && on) txt.textContent = admin
        ? (state.loadedOnce ? 'Panel güncelleniyor… Lütfen birkaç saniye bekleyin.' : 'Yönetici paneli yükleniyor: öğrenciler, sorular ve atamalar… Bu işlem 5–15 saniye sürebilir.')
        : (state.loadedOnce ? 'Güncelleniyor… Lütfen birkaç saniye bekleyin.' : 'Ödevleriniz ve sınavlarınız yükleniyor… Bu işlem 5–10 saniye sürebilir.');
    }
    if (btn) { btn.disabled = Boolean(on); btn.textContent = on ? '↻ Yükleniyor…' : '↻ Yenile'; }
    // İlk açılışta boş panel yerine yer tutucu
    if (student && on && !state.loadedOnce) {
      const skel = '<div class="stu-skel" style="width:70%"></div><div class="stu-skel" style="width:92%"></div><div class="stu-skel" style="width:55%"></div>';
      ['stuNextTasks', 'stuTeacherMsgs', 'stuTypeStats', 'stuWeakTopics', 'stuLatestNotes', 'stuTestList'].forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.innerHTML.trim()) el.innerHTML = skel;
      });
    }
  }
  function stampSync() {
    const el = document.getElementById('stuLastSync');
    if (el) el.textContent = 'Son güncelleme: ' + new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }
  function isRefreshing() { return Boolean(refreshing); }
  function whenIdle() { return refreshing || Promise.resolve(); }
  async function manualRefresh() {
    if (refreshing) return refreshing;
    if (typeof TestRunner !== 'undefined' && TestRunner.isActive()) return showToast('Sınav sırasında yenileme yapılamaz.');
    if (isEffectiveAdmin()) { state.questionsDirty = true; }   // yönetici: soru listesini de tazele
    await refreshAll();
    showToast('Panel güncellendi.');
  }

  async function refreshAll() {
    if (!state.apiUrl || !state.currentUser || state.guest) return;
    if (refreshing) return refreshing;
    setStudentLoading(true);
    refreshing = refreshAllInner()
      .finally(() => {
        refreshing = null;
        state.loadedOnce = true;
        setStudentLoading(false);
        stampSync();
        try { if (typeof NotifyCenter !== 'undefined') NotifyCenter.afterRefresh(); } catch (e) { /* yok say */ }
      });
    return refreshing;
  }

  async function refreshAllInner() {

    const adminMode = isEffectiveAdmin();
    const effUser = getEffectiveUser();

    // Sorular ağır: her yenilemede değil, yalnızca gerektiğinde çekilir
    const qKey = `${state.currentUser.kullanici_adi}|${adminMode ? 'a' : 's'}`;
    const needQuestions = state.questionsKey !== qKey || state.questionsDirty;

    // Yönetici: hafif liste (tam soru gerektiğinde ensureFull ile gelir). Eski Kod.gs ise tam listeye dönülür.
    const qAction = adminMode ? 'getQuestionIndex' : 'getQuestions';
    const [qRes0, aRes, nRes, pRes, notifRes, setRes, docRes, cardRes0] = await Promise.all([
      needQuestions ? apiCall({ action: qAction }) : Promise.resolve(null),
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
      apiCall({ action: 'getPublicSettings' }),
      apiCall({ action: 'getDocuments' }),   // yönetici hepsini, öğrenci kendisine yönelik olanları alır
      // v6.8: öğrenci kartları da aynı anda istenir (ayrı bir bekleme turu olmasın)
      adminMode ? Promise.resolve(null) : apiCall({ action: 'getMyCards', kullanici_adi: effUser.kullanici_adi })
    ]);

    let qRes = qRes0;
    if (adminMode && qRes0 && !qRes0.ok) qRes = await apiCall({ action: 'getQuestions' });
    else if (qRes && qRes.ok && Array.isArray(qRes.rows)) {
      // Hafif liste sütun + satır olarak gelir: nesnelere çevir
      const cols = qRes.cols || [];
      qRes = { ok: true, data: qRes.rows.map(r => { const o = { _lite: 1 }; cols.forEach((c, i) => { o[c] = r[i]; }); return o; }) };
    }
    if (qRes && qRes.ok) {
      state.questions = (qRes.data || []).map(q => (q._lite ? q : cleanQuestionOptions(q)));
      state.questionsKey = qKey;
      state.questionsDirty = false;
    }
    if (aRes.ok) state.assignments = aRes.data || [];
    // Öğrenci: yeni atanan bir sınavın soruları henüz inmediyse yeniden çek
    if (!adminMode && aRes.ok && !(qRes && qRes.ok)) {
      const have = new Set(state.questions.map(q => String(q.soru_id).trim()));
      const miss = new Set();
      state.assignments.forEach(a => {
        try { const m = JSON.parse(a.soru_veya_icerik_json || '{}'); if (Array.isArray(m.question_ids)) m.question_ids.forEach(id => { if (!have.has(String(id).trim())) miss.add(String(id).trim()); }); }
        catch { /* düz metin ödev */ }
      });
      const sig = Array.from(miss).sort().join(',');
      // Silinmiş sorular sonsuza dek yeniden denenmesin: aynı eksik listesi bir kez denenir
      if (sig && sig !== state.missingTried) {
        state.missingTried = sig;
        const again = await apiCall({ action: 'getQuestions' });
        if (again.ok) { state.questions = (again.data || []).map(cleanQuestionOptions); state.questionsDirty = false; }
      }
    }
    if (aRes.ok && adminMode) state.missingTried = '';
    if (nRes.ok) state.notes = nRes.data || [];
    if (pRes.ok) state.placementSets = pRes.data || [];
    if (notifRes.ok) state.notifications = notifRes.data || [];
    // v7.2: silinmiş bir atamaya ait görev / geri bildirim / teslim mesajları gösterilmez
    if (aRes && aRes.ok) {
      const live = new Set();
      (state.assignments || []).forEach(a => { live.add(String(a.odev_id || '').trim()); if (a.kaynak_odev_id) live.add(String(a.kaynak_odev_id).trim()); });
      state.notifications = state.notifications.filter(n => {
        const id = String(n.ilgili_id || '').trim();
        if (!/^ODV_/.test(id) || !['yeni_odev', 'geri_bildirim', 'teslim'].includes(n.tip)) return true;
        return live.has(id);
      });
    }
    if (setRes.ok) state.settings = setRes.data || {};
    if (docRes && docRes.ok) state.documents = docRes.data || [];

    // Öğrencinin hocadan gelen okunur kartları (Hata Defteri) / yöneticinin ders planları
    if (!adminMode) {
      if (cardRes0 && cardRes0.ok) state.myCards = cardRes0.data || [];
    } else if (state.currentUser.rol === 'admin') {
      const planRes = await apiCall({ action: 'getLessonPlans' });
      if (planRes.ok) state.lessonPlans = planRes.data || [];
    }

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

    hydrateDriveAudioPlayers(document);
  }

  // ---------- v6.8: tam ekran "lütfen bekleyin" penceresi ----------
  function busyUnload(e) { e.preventDefault(); e.returnValue = ''; }
  /** opts: { title, steps: [metin], warn, note } */
  function busyShow(opts) {
    const ov = document.getElementById('bilBusyOverlay');
    if (!ov) return;
    document.getElementById('bilBusyTitle').textContent = opts.title || '';
    document.getElementById('bilBusyWarn').textContent = opts.warn || '';
    document.getElementById('bilBusyNote').textContent = opts.note || '';
    document.getElementById('bilBusySteps').innerHTML = (opts.steps || []).map((s, i) =>
      `<li data-i="${i}"><span class="ic">○</span><span>${escapeHtml(s)}</span></li>`).join('');
    ov.style.display = 'flex';
    window.addEventListener('beforeunload', busyUnload);
  }
  /** Adımı işaretle: state = 'active' | 'done' */
  function busyStep(i, st) {
    const li = document.querySelector(`#bilBusySteps li[data-i="${i}"]`);
    if (!li) return;
    li.className = st || '';
    li.querySelector('.ic').textContent = st === 'done' ? '✓' : (st === 'active' ? '⏳' : '○');
  }
  function busyHide() {
    const ov = document.getElementById('bilBusyOverlay');
    if (ov) ov.style.display = 'none';
    window.removeEventListener('beforeunload', busyUnload);
  }

  // ==================== ŞIK HARFİ TEMİZLİĞİ ====================
  // Harfler veride tutulmaz, ekranda eklenir ("A) drink" → "drink").
  // Yalnızca TÜM şıklar sırayla A, B, C... ile başlıyorsa uygulanır (Kod.gs ile aynı kural).
  const OPTION_PREFIX_RE = /^\s*\(?([A-Ea-e])\s*[).:]\s*/;

  function stripOptionLetters(opts, answers) {
    if (!Array.isArray(opts) || opts.length < 2) return { changed: false, opts, answers };
    const allPrefixed = opts.every((o, i) => {
      const m = String(o).match(OPTION_PREFIX_RE);
      return m && m[1].toUpperCase() === String.fromCharCode(65 + i);
    });
    if (!allPrefixed) return { changed: false, opts, answers };
    const cleanOpts = opts.map(o => String(o).replace(OPTION_PREFIX_RE, '').trim());
    const lower = cleanOpts.map(o => o.toLowerCase());
    const cleanAns = (Array.isArray(answers) ? answers : []).map(a => {
      const s = String(a).trim();
      const idx = lower.indexOf(s.replace(OPTION_PREFIX_RE, '').trim().toLowerCase());
      return idx !== -1 ? cleanOpts[idx] : s;
    });
    return { changed: true, opts: cleanOpts, answers: cleanAns };
  }

  /** Havuzdan gelen soruyu ekranda göstermeden önce temizler (veritabanı temizlenmemiş olsa bile). */
  function cleanQuestionOptions(q) {
    let opts, ans;
    try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { return q; }
    try { ans = JSON.parse(q.dogru_cevap_json || '[]'); } catch { ans = []; }
    const r = stripOptionLetters(opts, ans);
    if (!r.changed) return q;
    return Object.assign({}, q, {
      secenekler_json: JSON.stringify(r.opts),
      dogru_cevap_json: JSON.stringify(r.answers),
      _harf_temizlendi: true
    });
  }

  /** Yönetici paneli: hafif listedeki soruların tam halini (metin, seçenekler, cevap, açıklama) çeker. Öğrenci tarafında işlem yapmaz. */
  let fullQueue = Promise.resolve(true);
  const lite = q => q && q._lite && !q._gone;

  function needsFull(ids) {
    const byId = new Map(state.questions.map(q => [String(q.soru_id).trim(), q]));
    return (ids || []).some(id => lite(byId.get(String(id).trim())));
  }

  function ensureFull(ids) {
    fullQueue = fullQueue.then(async () => {
      const byId = new Map(state.questions.map(q => [String(q.soru_id).trim(), q]));
      const need = Array.from(new Set((ids || []).map(x => String(x).trim()))).filter(id => lite(byId.get(id)));
      for (let i = 0; i < need.length; i += 120) {
        const chunk = need.slice(i, i + 120);
        const res = await apiCall({ action: 'getQuestionsByIds', ids: chunk });
        if (!res || !res.ok) return false;
        const got = new Set();
        (res.data || []).forEach(full => {
          const id = String(full.soru_id).trim();
          got.add(id);
          const cur = byId.get(id);
          if (!cur) return;
          Object.assign(cur, cleanQuestionOptions(full));
          delete cur._lite;
          delete cur._ms;
        });
        chunk.forEach(id => { if (!got.has(id)) { const cur = byId.get(id); if (cur) cur._gone = 1; } });   // arada silinmiş
      }
      return true;
    }).catch(() => false);
    return fullQueue;
  }

  const QUESTION_MUTATIONS = new Set(['addQuestion', 'bulkAddQuestions', 'updateQuestion', 'deleteQuestion', 'updateQuestionsMedia']);

  async function apiCall(payload) {
    try {
      const body = NO_TOKEN_ACTIONS.has(payload.action) ? payload : { ...payload, token: state.token };
      const res = await fetch(state.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (data && data.oturum_gecersiz && state.currentUser) {
        sessionExpired('Oturumunuz sona erdi, lütfen yeniden giriş yapın.');
      }
      // Soru havuzunu değiştiren işlemlerden sonra bir sonraki yenilemede sorular yeniden çekilir
      if (data && data.ok && QUESTION_MUTATIONS.has(payload.action)) state.questionsDirty = true;
      return data;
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
    manualRefresh, isRefreshing, whenIdle, busyShow, busyStep, busyHide,
    state,
    init,
    enterGuest,
    leaveGuest,
    escapeHtml,
    switchAuthMode,
    submitLogin,
    submitCodeRegister,
    togglePasswordVisibility,
    openPasswordModal,
    closePasswordModal,
    submitPasswordChange,
    passwordProblem,
    logout,
    getEffectiveUser,
    isEffectiveAdmin,
    impersonateStudent,
    openPanel,
    toggleMenuGroup,
    toggleBellDropdown,
    onNotificationClick,
    markAllNotificationsRead,
    clearNotifications,
    replyStudentQuestionPrompt,
    renderMediaPlayerHtml,
    splitMedia,
    joinMedia,
    mediaTypeOf,
    mediaContentOf,
    MEDIA_SEP,
    hydrateDriveAudioPlayers,
    showDriveEmbed,
    extractDriveFileId,
    stripOptionLetters,
    preloadDriveAudio,
    uploadBlob,
    fetchUploadedUrl,
    renderUploadedFileHtml,
    renderMaterialsHtml,
    questionTypeOf,
    ensureFull,
    needsFull,
    loadUploadedFile,
    refreshAll,
    apiCall,
    sha256,
    showToast
  };
})();

document.addEventListener('DOMContentLoaded', App.init);


