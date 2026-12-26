/* ==========================================================================
   Bana İngilizce Lazım LMS — Bildirim Merkezi (notify.js) — v7.4
   - "📲 Bildirimler" penceresi: e-posta adresi + e-posta bildirimi aç/kapat
   - Bu cihazda telefon / tarayıcı bildirimi (Firebase Cloud Messaging) aç/kapat
   - Telefona ekleme rehberi: iPhone (Paylaş → Ana Ekrana Ekle), Android (Uygulamayı yükle)
   - Bilgisayardan girenlere QR kod: telefonla okutup LMS'i telefonda açar
   - Panelin üstünde hatırlatma kartı (kapatılabilir)
   ========================================================================== */

const NotifyCenter = (() => {
  let settings = null;          // sunucudan: { eposta, eposta_bildirim, push_bildirim, cihazlar, push_hazir }
  let loading = null;
  let installEvt = null;        // Android Chrome "beforeinstallprompt"
  let swReg = null;
  let messaging = null;
  const TOKEN_KEY = 'bil_push_token';
  const PROMPT_KEY = 'bil_notify_prompt_hide_until';

  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id);

  // ---------- cihaz bilgisi ----------
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMobile = isIOS || isAndroid || /Mobi/i.test(ua);
  const isStandalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const cfg = () => (window.BIL_PUSH && window.BIL_PUSH.firebaseConfig && window.BIL_PUSH.vapidKey) ? window.BIL_PUSH : null;
  const deviceLabel = () => (isIOS ? 'iPhone/iPad' : isAndroid ? 'Android' : 'Bilgisayar') + (isStandalone() ? ' · uygulama' : ' · tarayıcı');
  const siteUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const devicePushOn = () => pushSupported() && Notification.permission === 'granted' && Boolean(localStorage.getItem(TOKEN_KEY));
  const signedIn = () => Boolean(App.state.currentUser) && !App.state.impersonatedStudent;

  // ---------- başlangıç ----------
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; refreshOpenModal(); });
  window.addEventListener('appinstalled', () => { installEvt = null; refreshOpenModal(); });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => { /* yok say */ });
    });
  }

  async function loadSettings(force) {
    if (!signedIn()) return null;
    if (settings && !force) return settings;
    if (loading) return loading;
    loading = App.apiCall({ action: 'getMyNotifySettings' }).then(res => {
      loading = null;
      if (res && res.ok) settings = res.data;
      return settings;
    });
    return loading;
  }

  /** app.js her yenilemeden sonra çağırır */
  async function afterRefresh() {
    if (!signedIn()) { hidePrompt(); return; }
    await loadSettings(false);
    renderPrompt();
  }
  function reset() { settings = null; hidePrompt(); closeModal(); }

  // ---------- hatırlatma kartı ----------
  function needsAttention() {
    if (!settings) return false;
    const noMail = !settings.eposta;
    const phoneTodo = isMobile ? !devicePushOn() && Boolean(cfg()) : false;
    const desktopHint = !isMobile && !(settings.cihazlar || []).some(d => /iPhone|Android/.test(d.cihaz || ''));
    return noMail || phoneTodo || (desktopHint && Boolean(cfg()));
  }
  function hidePrompt() { const el = $('notifyPrompt'); if (el) el.style.display = 'none'; }
  function renderPrompt() {
    const el = $('notifyPrompt');
    if (!el) return;
    const until = Number(localStorage.getItem(PROMPT_KEY) || 0);
    if (!signedIn() || !needsAttention() || Date.now() < until) { el.style.display = 'none'; return; }
    const admin = App.isEffectiveAdmin();
    const lines = [];
    if (!settings.eposta) lines.push(admin ? 'E-posta adresinizi ekleyin; öğrenci teslimleri ve soruları e-postanıza da gelsin.' : 'E-posta adresini ekle; yeni sınav, ödev ve belgelerden e-postayla haberdar ol.');
    if (cfg() && isMobile && !devicePushOn()) lines.push(isIOS && !isStandalone() ? 'LMS\'i ana ekranına ekle ve telefon bildirimlerini aç.' : 'Bu telefonda bildirimleri aç.');
    if (cfg() && !isMobile) lines.push(admin ? 'Telefonunuzda da bildirim almak için QR kodu okutun.' : 'Telefonunda bildirim almak için QR kodu telefonunla okut.');
    const qr = cfg() && !isMobile ? `<div class="ntf-qr-mini">${qrSvg(siteUrl(), 3)}</div>` : '';
    el.innerHTML = `
      ${qr}
      <div class="ntf-prompt-text">
        <strong>📲 ${admin ? 'Bildirimleri telefonunuza ve e-postanıza alın' : 'Bildirimleri telefonuna ve e-postana al'}</strong>
        ${lines.map(l => `<div>${esc(l)}</div>`).join('')}
      </div>
      <div class="ntf-prompt-actions">
        <button type="button" class="btn-accent btn-sm" onclick="NotifyCenter.open()">${admin ? 'Ayarla' : 'Ayarla'}</button>
        <button type="button" class="ntf-x" onclick="NotifyCenter.dismissPrompt()" aria-label="Kapat">✕</button>
      </div>`;
    el.style.display = 'flex';
  }
  function dismissPrompt() {
    localStorage.setItem(PROMPT_KEY, String(Date.now() + 14 * 86400000));   // 14 gün gösterme
    hidePrompt();
  }

  // ---------- QR ----------
  function qrSvg(text, cell) {
    try {
      const q = qrcode(0, 'M');
      q.addData(text);
      q.make();
      return q.createSvgTag({ cellSize: cell || 4, margin: 2, scalable: true });
    } catch (e) { return ''; }
  }

  // ---------- pencere ----------
  function modalEl() {
    let m = $('notifyModal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'notifyModal';
      m.className = 'ntf-modal';
      m.setAttribute('role', 'dialog');
      m.setAttribute('aria-modal', 'true');
      m.addEventListener('click', e => { if (e.target === m) closeModal(); });
      document.body.appendChild(m);
    }
    return m;
  }
  async function open() {
    if (!signedIn()) return App.showToast(App.state.impersonatedStudent ? 'Ön izlemedeyken bildirim ayarları açılmaz.' : 'Önce giriş yapın.');
    const m = modalEl();
    m.innerHTML = `<div class="ntf-card"><div class="ntf-loading"><span class="bil-spin big"></span>Ayarlar yükleniyor…</div></div>`;
    m.style.display = 'flex';
    await loadSettings(true);
    renderModal();
  }
  function closeModal() { const m = $('notifyModal'); if (m) m.style.display = 'none'; }
  function refreshOpenModal() { const m = $('notifyModal'); if (m && m.style.display === 'flex' && settings) renderModal(); }

  function phoneSectionHtml() {
    const admin = App.isEffectiveAdmin();
    if (!cfg()) {
      return `<p class="ntf-muted">${admin ? 'Telefon bildirimleri Firebase ayarı tamamlanınca açılacak (firebase-config.js).' : 'Telefon bildirimleri çok yakında burada açılacak.'}</p>`;
    }
    const on = devicePushOn();
    const toggle = pushSupported()
      ? (on
        ? `<div class="ntf-status ok">✓ Bu cihazda bildirimler açık</div>
           <button type="button" class="btn-secondary btn-sm" onclick="NotifyCenter.disablePush()">Bu cihazda kapat</button>`
        : (Notification.permission === 'denied'
          ? `<div class="ntf-status warn">Bu tarayıcıda bildirim izni engellenmiş. Tarayıcı ayarlarından bu site için bildirimlere izin verip sayfayı yenileyin.</div>`
          : `<button type="button" class="btn-accent" onclick="NotifyCenter.enablePush()">🔔 Bu cihazda bildirimleri aç</button>`))
      : '';

    if (isIOS && !isStandalone()) {
      return `
        <ol class="ntf-steps">
          <li>Safari'de alttaki <b>Paylaş</b> düğmesine dokun <span class="ntf-ico">⬆︎</span> (kare ve yukarı ok).</li>
          <li>Listeyi aşağı kaydırıp <b>Ana Ekrana Ekle</b>'yi seç, sonra <b>Ekle</b>'ye dokun.</li>
          <li>Ana ekrandaki <b>Bana İngilizce</b> ikonundan aç, giriş yap ve buradan <b>🔔 Bildirimleri aç</b>.</li>
        </ol>
        <p class="ntf-muted">iPhone'da bildirimler yalnızca ana ekrana eklenen uygulamada çalışır (iOS 16.4 ve sonrası). Chrome kullanıyorsan aynı seçenek Chrome'un Paylaş menüsünde de var.</p>`;
    }
    if (isMobile) {
      const install = !isStandalone()
        ? (installEvt
          ? `<button type="button" class="btn-secondary btn-sm" onclick="NotifyCenter.install()">⬇ Uygulamayı yükle (ana ekrana ekle)</button>`
          : `<p class="ntf-muted">Ana ekrana eklemek için tarayıcı menüsünden (⋮) <b>Ana ekrana ekle</b> ya da <b>Uygulamayı yükle</b>'yi seç.</p>`)
        : '';
      return `${toggle}${install ? `<div style="margin-top:10px;">${install}</div>` : ''}`;
    }
    // bilgisayar
    return `
      <div class="ntf-desktop">
        <div class="ntf-qr">${qrSvg(siteUrl(), 4)}</div>
        <div>
          <b>Telefonda bildirim almak için</b>
          <ol class="ntf-steps">
            <li>Telefonunun kamerasıyla bu kodu okut, LMS telefonda açılır.</li>
            <li>Giriş yap; çıkan rehberle ana ekrana ekle ve <b>🔔 Bildirimleri aç</b>.</li>
          </ol>
          ${pushSupported() ? `<div class="ntf-sub">Bu bilgisayarda da bildirim almak istersen:</div>${toggle}` : ''}
        </div>
      </div>`;
  }

  function renderModal() {
    const m = modalEl();
    const s = settings || { eposta: '', eposta_bildirim: true, cihazlar: [] };
    const admin = App.isEffectiveAdmin();
    const devices = (s.cihazlar || []);
    m.innerHTML = `
      <div class="ntf-card">
        <div class="ntf-head"><h3>📲 Bildirim Ayarları</h3><button type="button" class="ntf-x" onclick="NotifyCenter.close()" aria-label="Kapat">✕</button></div>
        <p class="ntf-muted">${admin
          ? 'Öğrenci bir sınavı ya da ödevi teslim ettiğinde, Hocaya Soru gönderdiğinde ve yeni öğrenci kaydolduğunda size haber verilir.'
          : 'Yeni sınav, ödev ve belge paylaşıldığında, sonuçların ve hocanın cevapları geldiğinde sana haber verilir.'}</p>

        <section class="ntf-sec">
          <h4>✉️ E-posta</h4>
          <label for="ntfEmail">E-posta adresi</label>
          <input type="email" id="ntfEmail" value="${esc(s.eposta)}" placeholder="ornek@gmail.com" autocomplete="email" />
          <label class="ntf-check"><input type="checkbox" id="ntfEmailOn" ${s.eposta_bildirim ? 'checked' : ''} /> E-posta bildirimleri al</label>
          <div id="ntfEmailErr" class="ntf-err" aria-live="polite"></div>
          <button type="button" class="btn-accent btn-sm" onclick="NotifyCenter.saveEmail()">Kaydet</button>
        </section>

        <section class="ntf-sec">
          <h4>📱 Telefon bildirimi</h4>
          ${phoneSectionHtml()}
          ${devices.length ? `<div class="ntf-devices">Kayıtlı cihazlar: ${devices.map(d => esc(d.cihaz || 'cihaz')).join(', ')}</div>` : ''}
        </section>

        <div class="ntf-foot">
          <button type="button" class="btn-secondary btn-sm" onclick="NotifyCenter.sendTest()">Deneme bildirimi gönder</button>
          <span id="ntfTestMsg" class="ntf-muted" aria-live="polite"></span>
        </div>
      </div>`;
  }

  async function saveEmail() {
    const email = ($('ntfEmail').value || '').trim();
    const on = $('ntfEmailOn').checked;
    const err = $('ntfEmailErr');
    err.textContent = '';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'Geçerli bir e-posta adresi yazın.'; return; }
    const res = await App.apiCall({ action: 'updateMyNotifySettings', settings: { eposta: email, eposta_bildirim: on } });
    if (!res.ok) { err.textContent = res.error || 'Kaydedilemedi.'; return; }
    settings = res.data;
    App.showToast(email ? (on ? 'E-posta bildirimleri açık.' : 'E-posta kaydedildi, bildirimler kapalı.') : 'E-posta adresi kaldırıldı.');
    renderModal();
    renderPrompt();
  }

  async function firebaseMessaging() {
    const c = cfg();
    if (!c || typeof firebase === 'undefined') throw new Error('Bildirim ayarı eksik.');
    if (!firebase.apps.length) firebase.initializeApp(c.firebaseConfig);
    if (!messaging) messaging = firebase.messaging();
    return messaging;
  }
  async function swReady() {
    if (!swReg) swReg = await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    return swReg;
  }

  async function enablePush() {
    if (!pushSupported()) return App.showToast('Bu tarayıcı bildirimleri desteklemiyor.');
    try {
      const perm = await Notification.requestPermission();   // kullanıcı dokunuşuyla çağrılmalı (iOS şartı)
      if (perm !== 'granted') { App.showToast('Bildirim izni verilmedi.'); renderModal(); return; }
      const reg = await swReady();
      const msg = await firebaseMessaging();
      const token = await msg.getToken({ vapidKey: cfg().vapidKey, serviceWorkerRegistration: reg });
      if (!token) throw new Error('Cihaz anahtarı alınamadı.');
      const res = await App.apiCall({ action: 'registerPushToken', push_token: token, cihaz: deviceLabel() });
      if (!res.ok) throw new Error(res.error || 'Cihaz kaydedilemedi.');
      localStorage.setItem(TOKEN_KEY, token);
      await loadSettings(true);
      App.showToast('Bildirimler bu cihazda açıldı.');
    } catch (e) {
      App.showToast('Bildirim açılamadı: ' + (e && e.message ? e.message : e));
    }
    renderModal();
    renderPrompt();
  }

  async function disablePush() {
    const token = localStorage.getItem(TOKEN_KEY);
    try {
      if (token) await App.apiCall({ action: 'unregisterPushToken', push_token: token });
      try { const msg = await firebaseMessaging(); await msg.deleteToken(); } catch (e) { /* yok say */ }
    } finally {
      localStorage.removeItem(TOKEN_KEY);
      await loadSettings(true);
      App.showToast('Bu cihazda bildirimler kapatıldı.');
      renderModal();
      renderPrompt();
    }
  }

  async function install() {
    if (!installEvt) return;
    installEvt.prompt();
    try { await installEvt.userChoice; } catch (e) { /* yok say */ }
    installEvt = null;
    renderModal();
  }

  async function sendTest() {
    const el = $('ntfTestMsg');
    if (el) el.textContent = 'Gönderiliyor…';
    const res = await App.apiCall({ action: 'sendTestNotification' });
    if (!res.ok) { if (el) el.textContent = res.error || 'Gönderilemedi.'; return; }
    const d = res.data || {};
    const parts = [];
    if (d.eposta) parts.push('e-posta gönderildi');
    if (d.cihaz) parts.push(`${d.cihaz} cihaza bildirim gönderildi`);
    let txt = parts.length ? parts.join(' · ') : 'Gönderilecek yer yok: e-posta ekleyin ya da bir cihazda bildirimleri açın.';
    if (d.sorun) txt += (parts.length ? ' · ' : '') + '📱 Telefon bildirimi gitmedi: ' + d.sorun;
    if (el) { el.textContent = txt; el.style.color = d.sorun ? '#b45309' : ''; }
  }

  return { afterRefresh, reset, open, close: closeModal, saveEmail, enablePush, disablePush, install, sendTest, dismissPrompt };
})();
