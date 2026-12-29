/* ==========================================================================
   Bana İngilizce Lazım LMS — v7.6 Reklam ve Duyuru Alanları (ads.js)
   Kayan yazı · Panel kartı · Açılır pencere (günde en fazla bir kez)
   Sınav, ses kontrolü ve sonuç raporu açıkken hiçbir reklam görünmez.
   Liste sunucudan 20 dakikada bir alınır (sunucu da 5 dakika önbellekte tutar).
   ========================================================================== */
const Ads = (() => {
  const CACHE_KEY = 'bil_ads_cache_v1';
  const CACHE_MS = 20 * 60 * 1000;
  const FMT_LABEL = { kart: 'Panel kartı', kayan: 'Kayan yazı', popup: 'Açılır pencere' };
  const TARGET_LABEL = { herkes: 'Herkese', misafir: 'Yalnızca misafirlere', ogrenci: 'Yalnızca kayıtlı öğrencilere', site: 'Sitede (Duyurular sayfası)' };
  let payload = null;
  let watchTimer = null;
  let rotTimer = null;
  let rotIdx = 0;
  let popupTimer = null;
  let adminAds = [];
  let editingId = '';

  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const today = () => (typeof Practice !== 'undefined' ? Practice.todayKey() : new Date().toISOString().slice(0, 10));
  const safeLink = u => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');

  /** Kime gösterilecek: misafir | ogrenci | null (yönetici kendi görünümünde reklam görmez). */
  function audience() {
    const st = App.state;
    if (st.guest) return 'misafir';
    const u = st.currentUser;
    if (!u) return null;
    if (u.rol === 'admin' && !st.impersonatedStudent) return null;
    return 'ogrenci';
  }
  function adsFor(fmt) {
    const aud = audience();
    if (!aud || !payload || !Array.isArray(payload.ads)) return [];
    return payload.ads.filter(a => a.bicim === fmt && (a.hedef === 'herkes' || a.hedef === aud));
  }
  function examActive() {
    const r = document.getElementById('stuActiveRunner');
    return (r && r.style.display === 'block') || document.body.classList.contains('report-open');
  }

  async function fetchAds(force) {
    if (!force) {
      try {
        const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
        if (c && c.at && Date.now() - c.at < CACHE_MS && c.data) { payload = c.data; return payload; }
      } catch (e) { /* bozuk önbellek */ }
    }
    const res = await App.apiCall({ action: 'getPublicAds' });
    if (res && res.ok) {
      payload = { ads: res.ads || [], iletisim: res.iletisim || '' };
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: payload })); } catch (e) { /* yok say */ }
    } else if (!payload) {
      payload = { ads: [], iletisim: '' };   // eski Kod.gs: sessizce reklamsız devam
    }
    return payload;
  }

  async function init() {
    await fetchAds(false);
    renderTicker();
    fillSlots();
    schedulePopup();
    if (!watchTimer) watchTimer = setInterval(applyExamVisibility, 1500);
    applyExamVisibility();
  }

  function reset() {
    const t = document.getElementById('adTicker'); if (t) { t.style.display = 'none'; t.innerHTML = ''; }
    closePopup();
    clearTimeout(popupTimer);
    clearInterval(rotTimer); rotTimer = null;
    document.querySelectorAll('.ad-slot').forEach(s => { s.innerHTML = ''; });
  }

  function applyExamVisibility() {
    const hide = examActive();
    document.body.classList.toggle('ads-hidden', hide);
    if (hide) closePopup();
  }

  function linkAttrs(a) {
    const href = safeLink(a.baglanti);
    return href ? `href="${esc(href)}" target="_blank" rel="noopener" onclick="Ads.click('${esc(a.reklam_id)}')"` : '';
  }

  /* ---------- 1) kayan yazı ---------- */
  function renderTicker() {
    const box = document.getElementById('adTicker');
    if (!box) return;
    const list = adsFor('kayan');
    if (!list.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
    const item = a => {
      const txt = `<b>${esc(a.baslik)}</b>${a.metin ? ' · ' + esc(a.metin) : ''}${a.baglanti ? ` <span class="ad-tk-cta">${esc(a.dugme_metni || 'Bilgi al')} →</span>` : ''}`;
      return safeLink(a.baglanti) ? `<a class="ad-tk-item" ${linkAttrs(a)}>${txt}</a>` : `<span class="ad-tk-item">${txt}</span>`;
    };
    const once = list.map(item).join('<span class="ad-tk-sep" aria-hidden="true">✦</span>');
    // Kesintisiz kayma için içerik iki kez yazılır; ikinci kopya ekran okuyuculardan gizlenir
    box.innerHTML = `<span class="ad-tk-label">DUYURU</span><div class="ad-tk-viewport"><div class="ad-tk-track ${reduceMotion() ? 'still' : ''}" style="animation-duration:${Math.max(18, list.length * 14)}s">
      <span class="ad-tk-set">${once}</span><span class="ad-tk-set" aria-hidden="true">${once}</span></div></div>`;
    box.style.display = 'flex';
  }

  /* ---------- 2) panel kartı ---------- */
  function cardHtml(a, n, i) {
    const href = safeLink(a.baglanti);
    return `<div class="ad-card" role="complementary" aria-label="Duyuru">
      <div class="ad-card-label">BANA İNGİLİZCE LAZIM'DAN</div>
      <div class="ad-card-title">${esc(a.baslik)}</div>
      ${a.metin ? `<div class="ad-card-text">${esc(a.metin)}</div>` : ''}
      <div class="ad-card-foot">
        ${href ? `<a class="ad-card-btn" ${linkAttrs(a)}>${esc(a.dugme_metni || 'Bilgi al')}</a>` : '<span></span>'}
        ${n > 1 ? `<div class="ad-dots">${Array.from({ length: n }, (_, k) => `<button type="button" class="${k === i ? 'on' : ''}" aria-label="${k + 1}. duyuru" onclick="Ads.showCard(${k})"></button>`).join('')}</div>` : ''}
      </div>
    </div>`;
  }
  function fillSlots() {
    const list = adsFor('kart');
    const slots = document.querySelectorAll('.ad-slot');
    if (!list.length) { slots.forEach(s => { s.innerHTML = ''; }); return; }
    rotIdx = rotIdx % list.length;
    slots.forEach(s => { s.innerHTML = cardHtml(list[rotIdx], list.length, rotIdx); });
    clearInterval(rotTimer); rotTimer = null;
    if (list.length > 1 && !reduceMotion()) {
      rotTimer = setInterval(() => { rotIdx = (rotIdx + 1) % list.length; const l = adsFor('kart'); if (!l.length) return; document.querySelectorAll('.ad-slot').forEach(s => { s.innerHTML = cardHtml(l[rotIdx % l.length], l.length, rotIdx % l.length); }); }, 8000);
    }
  }
  function showCard(k) {
    const list = adsFor('kart');
    if (!list.length) return;
    rotIdx = k % list.length;
    clearInterval(rotTimer); rotTimer = null;   // kullanıcı seçtiyse otomatik geçiş durur
    document.querySelectorAll('.ad-slot').forEach(s => { s.innerHTML = cardHtml(list[rotIdx], list.length, rotIdx); });
  }

  /* ---------- 3) açılır pencere ---------- */
  function seenKey(id) { return 'bil_ad_seen_' + id; }
  function schedulePopup() {
    clearTimeout(popupTimer);
    const ad = adsFor('popup').find(a => { try { return localStorage.getItem(seenKey(a.reklam_id)) !== today(); } catch (e) { return true; } });
    if (!ad) return;
    popupTimer = setTimeout(() => { if (!examActive() && audience()) openPopup(ad); }, 1800);
  }
  function openPopup(a) {
    closePopup();
    try { localStorage.setItem(seenKey(a.reklam_id), today()); } catch (e) { /* yok say */ }   // günde bir kez
    const wrap = document.createElement('div');
    wrap.id = 'adPopup';
    wrap.className = 'ad-popup';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'adPopupTitle');
    const href = safeLink(a.baglanti);
    wrap.innerHTML = `<div class="ad-popup-card">
      <button type="button" class="ad-popup-x" aria-label="Kapat" onclick="Ads.closePopup()">✕</button>
      <div class="ad-card-label">BANA İNGİLİZCE LAZIM'DAN</div>
      <h3 id="adPopupTitle">${esc(a.baslik)}</h3>
      ${a.metin ? `<p>${esc(a.metin)}</p>` : ''}
      <div class="ad-popup-actions">
        ${href ? `<a class="btn-primary ad-popup-cta" ${linkAttrs(a)}>${esc(a.dugme_metni || 'Bilgi al')}</a>` : ''}
        <button type="button" class="btn-secondary btn-sm" onclick="Ads.closePopup()">Bugün gösterme</button>
      </div>
    </div>`;
    wrap.addEventListener('click', e => { if (e.target === wrap) closePopup(); });
    document.body.appendChild(wrap);
    wrap.querySelector('.ad-popup-x')?.focus();
  }
  function closePopup() { document.getElementById('adPopup')?.remove(); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('adPopup')) closePopup(); });

  /** Tıklanma sayacı: aynı cihazdan aynı reklam için günde bir kez gönderilir. */
  function click(id) {
    const k = 'bil_ad_click_' + id;
    try { if (localStorage.getItem(k) === today()) return; localStorage.setItem(k, today()); } catch (e) { /* yok say */ }
    App.apiCall({ action: 'adClick', reklam_id: id }).catch(() => {});
  }

  /* ---------- misafir: premium sayfası ---------- */
  async function renderPremium() {
    const box = document.getElementById('guestContactBox');
    if (!box) return;
    if (!payload) await fetchAds(false);
    const link = safeLink(payload && payload.iletisim);
    box.innerHTML = link
      ? `<a class="btn-primary" href="${esc(link)}" target="_blank" rel="noopener">💬 Hocadan kod iste</a>`
      : `<p class="ws-muted">Kod almak için hocanızla iletişime geçin.</p>`;
  }

  /* ---------- yönetici: reklam yönetimi ---------- */
  async function renderAdmin() {
    const box = document.getElementById('admAdsBody');
    if (!box) return;
    box.innerHTML = `<div class="card">Reklamlar yükleniyor…</div>`;
    const res = await App.apiCall({ action: 'getAds' });
    if (!res.ok) {
      box.innerHTML = `<div class="card">${/Bilinmeyen işlem/.test(res.error || '') ? 'Reklamlar için Kod.gs v7.6 gerekli. Kod.gs\'i güncelleyip yeni dağıtım yapın.' : esc(res.error || 'Reklamlar alınamadı.')}</div>`;
      return;
    }
    adminAds = res.data || [];
    drawAdmin();
  }

  function formVals() {
    const a = adminAds.find(x => x.reklam_id === editingId) || {};
    return {
      baslik: a.baslik || '', metin: a.metin || '', bicim: a.bicim || 'kart', hedef: a.hedef || 'herkes',
      baglanti: a.baglanti || '', dugme_metni: a.dugme_metni || '', baslangic: String(a.baslangic || '').slice(0, 10),
      bitis: String(a.bitis || '').slice(0, 10), aktif: a.aktif || 'evet'
    };
  }

  function statusOf(a) {
    const t = today();
    const b = String(a.baslangic || '').slice(0, 10), e = String(a.bitis || '').slice(0, 10);
    if (String(a.aktif).toLowerCase() !== 'evet') return ['Kapalı', 'off'];
    if (b && t < b) return ['Başlamadı', 'wait'];
    if (e && t > e) return ['Süresi doldu', 'off'];
    return ['Yayında', 'on'];
  }

  function drawAdmin() {
    const box = document.getElementById('admAdsBody');
    if (!box) return;
    const f = formVals();
    const contact = (App.state.settings && App.state.settings.iletisim_baglanti) || '';
    const opt = (map, cur) => Object.keys(map).map(k => `<option value="${k}" ${k === cur ? 'selected' : ''}>${map[k]}</option>`).join('');
    box.innerHTML = `
      <div class="grid-2 ad-adm-grid">
        <div class="card">
          <h3 style="margin-top:0;">${editingId ? '✏️ Reklamı düzenle' : '➕ Yeni reklam / duyuru'}</h3>
          <label for="adBaslik">Başlık</label>
          <input type="text" id="adBaslik" maxlength="120" value="${esc(f.baslik)}" placeholder="ör: Ocak IELTS yoğun grubu" />
          <label for="adMetin">Kısa metin <small class="ws-muted">(isteğe bağlı)</small></label>
          <textarea id="adMetin" maxlength="400" rows="2" placeholder="ör: 12 Ocak'ta başlıyor, kontenjan 8 kişi">${esc(f.metin)}</textarea>
          <div class="grid-2" style="gap:10px;">
            <div><label for="adBicim">Biçim</label><select id="adBicim">${opt(FMT_LABEL, f.bicim)}</select></div>
            <div><label for="adHedef">Kime</label><select id="adHedef">${opt(TARGET_LABEL, f.hedef)}</select></div>
            <div><label for="adBas">Başlangıç</label><input type="date" id="adBas" value="${esc(f.baslangic)}" /></div>
            <div><label for="adBit">Bitiş</label><input type="date" id="adBit" value="${esc(f.bitis)}" /></div>
          </div>
          <p class="ws-muted" style="font-size:0.8rem; margin:6px 0 0;">"Sitede" seçilen kayıtlar LMS'te görünmez; banaingilizcelazim.com.tr → Öğrenci Köşesi → Duyurular sayfasında çıkar (biçim önemsizdir).</p>
          <label for="adLink">Düğme bağlantısı <small class="ws-muted">(WhatsApp: https://wa.me/905xxxxxxxxx)</small></label>
          <input type="url" id="adLink" value="${esc(f.baglanti)}" placeholder="https://wa.me/90..." />
          <label for="adBtn">Düğme yazısı</label>
          <input type="text" id="adBtn" maxlength="40" value="${esc(f.dugme_metni)}" placeholder="Bilgi al" />
          <label class="check-line"><input type="checkbox" id="adAktif" ${f.aktif === 'evet' ? 'checked' : ''} /> Yayında</label>
          <div class="row-flex" style="margin-top:12px; gap:8px;">
            <button type="button" class="btn-primary" onclick="Ads.saveAdmin()">${editingId ? 'Değişiklikleri kaydet' : 'Reklamı kaydet'}</button>
            ${editingId ? `<button type="button" class="btn-secondary" onclick="Ads.editAdmin('')">Vazgeç</button>` : ''}
          </div>
          <p class="ws-muted" style="margin-top:10px;">Açılır pencere aynı kişiye günde en fazla bir kez çıkar. Hiçbir reklam sınav, ses kontrolü ve sonuç ekranında görünmez. Değişikliklerin öğrencilere ulaşması 20 dakikayı bulabilir.</p>
        </div>
        <div class="card">
          <h3 style="margin-top:0;">📣 Reklamlarım</h3>
          ${adminAds.length ? `<div class="ad-adm-list">${adminAds.slice().reverse().map(a => {
            const [lbl, cls] = statusOf(a);
            return `<div class="ad-adm-row">
              <div class="ad-adm-main"><strong>${esc(a.baslik)}</strong>
                <small>${esc(FMT_LABEL[a.bicim] || a.bicim)} · ${esc(TARGET_LABEL[a.hedef] || a.hedef)}${a.bitis ? ' · ' + esc(String(a.bitis).slice(0, 10)) + ' bitiş' : ''} · ${Number(a.tiklanma) || 0} tıklanma</small></div>
              <span class="ad-status ${cls}">${lbl}</span>
              <button type="button" class="btn-secondary btn-sm" onclick="Ads.editAdmin('${esc(a.reklam_id)}')">Düzenle</button>
              <button type="button" class="btn-secondary btn-sm" onclick="Ads.deleteAdmin('${esc(a.reklam_id)}')" aria-label="Sil">🗑</button>
            </div>`;
          }).join('')}</div>` : '<p class="ws-muted">Henüz reklam yok. Soldan ilk duyurunu ekle.</p>'}
          <hr style="margin:18px 0; border:0; border-top:1px solid var(--border);" />
          <h3>💬 "Hocadan kod iste" bağlantısı</h3>
          <p class="ws-muted" style="margin-top:0;">Misafirler premium sayfasında bu düğmeyi görür. WhatsApp için: https://wa.me/905xxxxxxxxx</p>
          <div class="row-flex" style="gap:8px;">
            <input type="url" id="adContact" value="${esc(contact)}" placeholder="https://wa.me/90..." style="flex:1; min-width:200px;" />
            <button type="button" class="btn-primary btn-sm" onclick="Ads.saveContact()">Kaydet</button>
          </div>
        </div>
      </div>`;
  }

  function editAdmin(id) {
    editingId = id || '';
    drawAdmin();
    document.getElementById('adBaslik')?.focus();
  }

  async function saveAdmin() {
    const v = id => (document.getElementById(id)?.value || '').trim();
    const reklam = {
      reklam_id: editingId, baslik: v('adBaslik'), metin: v('adMetin'), bicim: v('adBicim'), hedef: v('adHedef'),
      baglanti: v('adLink'), dugme_metni: v('adBtn'), baslangic: v('adBas'), bitis: v('adBit'),
      aktif: document.getElementById('adAktif')?.checked ? 'evet' : 'hayir'
    };
    if (!reklam.baslik) return App.showToast('Başlık boş olamaz.');
    const res = await App.apiCall({ action: 'saveAd', reklam });
    if (!res.ok) return App.showToast(res.error || 'Reklam kaydedilemedi.');
    try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* yok say */ }
    App.showToast('Reklam kaydedildi.');
    editingId = '';
    renderAdmin();
  }

  async function deleteAdmin(id) {
    const a = adminAds.find(x => x.reklam_id === id);
    if (!confirm(`"${a ? a.baslik : 'Bu reklam'}" silinsin mi? Bu işlem geri alınamaz.`)) return;
    const res = await App.apiCall({ action: 'deleteAd', reklam_id: id });
    if (!res.ok) return App.showToast(res.error || 'Silinemedi.');
    try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* yok say */ }
    if (editingId === id) editingId = '';
    App.showToast('Reklam silindi.');
    renderAdmin();
  }

  async function saveContact() {
    const val = (document.getElementById('adContact')?.value || '').trim();
    if (val && !/^https?:\/\//i.test(val)) return App.showToast('Bağlantı https:// ile başlamalı.');
    const res = await App.apiCall({ action: 'updateSettings', settings: { iletisim_baglanti: val } });
    if (!res.ok) return App.showToast(res.error || 'Kaydedilemedi.');
    App.state.settings = Object.assign({}, App.state.settings, { iletisim_baglanti: val });
    try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* yok say */ }
    App.showToast('İletişim bağlantısı kaydedildi.');
  }

  return {
    init, reset, fillSlots, showCard, closePopup, click, renderPremium,
    renderAdmin, editAdmin, saveAdmin, deleteAdmin, saveContact
  };
})();
