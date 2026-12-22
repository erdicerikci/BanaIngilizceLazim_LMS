/* ==========================================================================
   Bana İngilizce Lazım LMS — Belgeler (documents.js) — v6.6
   Yönetici: öğrenciye / gruba / herkese belge (PDF, Word, Excel, PowerPoint, metin, görsel) veya bağlantı paylaşır.
   Öğrenci: "Belgelerim" listesinden açar ya da indirir. Dosyalar Drive'da '_belge' klasöründe tutulur;
   öğrenci yalnızca kendisine yönelik belgenin dosyasını alabilir (sunucu denetler).
   ========================================================================== */

const Documents = (() => {
  let mode = 'dosya';   // 'dosya' | 'baglanti'
  let busy = false;
  let formBuilt = false;

  const $ = id => document.getElementById(id);
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const esc = s => String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const toast = m => (App.showToast ? App.showToast(m) : alert(m));
  const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.gif';

  function docs() { return (App.state.documents || []).slice().sort((a, b) => String(b.olusturma_tarihi).localeCompare(String(a.olusturma_tarihi))); }

  function extOf(name) { const m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/); return m ? m[1] : ''; }

  /** Belge için simge ve tür etiketi. */
  function kindOf(d) {
    if (d.tur === 'baglanti') {
      const u = lc(d.url);
      if (u.includes('docs.google.com/document')) return { ic: '📘', ad: 'Google Doküman' };
      if (u.includes('docs.google.com/spreadsheets')) return { ic: '📗', ad: 'Google E-Tablo' };
      if (u.includes('docs.google.com/presentation')) return { ic: '📙', ad: 'Google Sunum' };
      if (u.includes('docs.google.com/forms') || u.includes('forms.gle')) return { ic: '📋', ad: 'Google Form' };
      if (u.includes('drive.google.com')) return { ic: '📁', ad: 'Google Drive' };
      if (u.includes('youtube.com') || u.includes('youtu.be')) return { ic: '▶️', ad: 'Video' };
      return { ic: '🔗', ad: 'Bağlantı' };
    }
    const e = extOf(d.dosya_adi);
    if (e === 'pdf') return { ic: '📕', ad: 'PDF' };
    if (e === 'doc' || e === 'docx') return { ic: '📘', ad: 'Word' };
    if (e === 'xls' || e === 'xlsx' || e === 'csv') return { ic: '📗', ad: e === 'csv' ? 'CSV' : 'Excel' };
    if (e === 'ppt' || e === 'pptx') return { ic: '📙', ad: 'PowerPoint' };
    if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(e)) return { ic: '🖼', ad: 'Görsel' };
    return { ic: '📄', ad: e ? e.toUpperCase() : 'Dosya' };
  }
  const canView = d => d.tur === 'dosya' && ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif'].includes(extOf(d.dosya_adi));

  function sizeText(b) {
    const n = Number(b);
    if (!n) return '';
    return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  }
  function dateText(iso) {
    const t = Date.parse(String(iso || '').replace(' ', 'T'));
    return isNaN(t) ? String(iso || '').slice(0, 10) : new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  // ======================= YÖNETİCİ =======================
  function students() { return (App.state.users || []).filter(u => u.rol === 'ogrenci'); }
  function groups() {
    const set = new Set();
    students().forEach(u => { const g = String(u.grup_sinif || '').trim(); if (g && lc(g) !== 'bireysel') set.add(g); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }
  function targetLabel(hedef) {
    const h = lc(hedef);
    if (h === 'tumu') return '👥 Tüm öğrenciler';
    const st = students().find(u => lc(u.kullanici_adi) === h);
    if (st) return `🧑‍🎓 ${st.ad_soyad}`;
    const g = groups().find(x => lc(x) === h);
    return g ? `👪 Grup: ${g}` : `🎯 ${hedef}`;
  }
  function targetOptionsHtml(sel) {
    const gs = groups();
    const st = students().slice().sort((a, b) => String(a.ad_soyad).localeCompare(String(b.ad_soyad), 'tr'));
    return `<option value="tumu">👥 Tüm öğrenciler</option>
      ${gs.length ? `<optgroup label="Gruplar">${gs.map(g => `<option value="${esc(lc(g))}">👪 ${esc(g)}</option>`).join('')}</optgroup>` : ''}
      <optgroup label="Öğrenciler">${st.map(u => `<option value="${esc(lc(u.kullanici_adi))}">🧑‍🎓 ${esc(u.ad_soyad)}</option>`).join('')}</optgroup>`
      .replace(`value="${esc(sel)}"`, `value="${esc(sel)}" selected`);
  }

  function buildForm() {
    const root = $('docAdminRoot');
    if (!root) return;
    root.innerHTML = `
      <div class="card">
        <h3 style="margin-top:0;">📁 Belge paylaş</h3>
        <p class="doc-hint">PDF, Word, Excel, PowerPoint, metin/CSV ve görsel yükleyebilir (dosya başına en fazla 12 MB) ya da Google Doküman / E-Tablo gibi bir bağlantı ekleyebilirsiniz. Öğrenciye “Belgelerim” sayfasında görünür.</p>
        <div class="doc-grid">
          <div><label for="docTarget">Kime?</label><select id="docTarget"></select></div>
          <div><label for="docTitle">Başlık</label><input type="text" id="docTitle" maxlength="200" placeholder="ör: 1. Hafta çalışma kâğıdı" /></div>
        </div>
        <label for="docDesc">Açıklama (isteğe bağlı)</label>
        <textarea id="docDesc" rows="2" maxlength="1000" placeholder="ör: Cuma gününe kadar 1-20. sorular"></textarea>
        <div class="doc-seg" role="group" aria-label="Belge türü">
          <button type="button" id="docModeFile" onclick="Documents.setMode('dosya')">📎 Dosya yükle</button>
          <button type="button" id="docModeLink" onclick="Documents.setMode('baglanti')">🔗 Bağlantı ekle</button>
        </div>
        <div id="docFileBox">
          <input type="file" id="docFile" accept="${ACCEPT}" />
          <small class="doc-hint">Word/Excel dosyalarını öğrenci indirip kendi bilgisayarında açar.</small>
        </div>
        <div id="docLinkBox" style="display:none;">
          <input type="url" id="docUrl" placeholder="https://docs.google.com/document/d/…" />
          <div class="doc-warn">⚠ Google belgelerini öğrencinin açabilmesi için belgede <b>“Bağlantıya sahip olan herkes görüntüleyebilir”</b> seçili olmalı ya da belgeyi öğrencinin Google hesabıyla paylaşmış olmalısınız. Uygulama bu izni sizin yerinize veremez.</div>
        </div>
        <div class="row-flex" style="margin-top:12px;">
          <button type="button" class="btn-primary" id="docShareBtn" onclick="Documents.share()">📤 Paylaş</button>
          <small id="docStatus" class="doc-hint"></small>
        </div>
      </div>
      <div class="card" style="margin-top:14px;">
        <div class="row-flex" style="justify-content:space-between;">
          <h3 style="margin:0;">Paylaşılan belgeler <span id="docCount" class="badge"></span></h3>
          <select id="docFilter" onchange="Documents.renderList()" style="width:auto; min-width:200px;"></select>
        </div>
        <div id="docList" style="margin-top:10px;"></div>
      </div>`;
    formBuilt = true;
    setMode(mode);
  }

  function setMode(m) {
    mode = m === 'baglanti' ? 'baglanti' : 'dosya';
    $('docFileBox') && ($('docFileBox').style.display = mode === 'dosya' ? '' : 'none');
    $('docLinkBox') && ($('docLinkBox').style.display = mode === 'baglanti' ? '' : 'none');
    $('docModeFile')?.classList.toggle('on', mode === 'dosya');
    $('docModeLink')?.classList.toggle('on', mode === 'baglanti');
  }

  /** Hedef listelerini tazele; kullanıcının seçimi korunur. */
  function refreshTargets() {
    const t = $('docTarget');
    if (t) {
      const cur = t.value || 'tumu';
      t.innerHTML = targetOptionsHtml(cur);
      if (Array.from(t.options).some(o => o.value === cur)) t.value = cur;
    }
    const f = $('docFilter');
    if (f) {
      const cur = f.value || '';
      const used = Array.from(new Set(docs().map(d => lc(d.hedef))));
      f.innerHTML = `<option value="">Tümü (${docs().length})</option>` +
        used.map(h => `<option value="${esc(h)}">${esc(targetLabel(h))} (${docs().filter(d => lc(d.hedef) === h).length})</option>`).join('');
      if (used.includes(cur)) f.value = cur;
    }
  }

  function renderList() {
    const box = $('docList');
    if (!box) return;
    const flt = $('docFilter')?.value || '';
    const list = docs().filter(d => !flt || lc(d.hedef) === flt);
    const cnt = $('docCount');
    if (cnt) cnt.textContent = String(docs().length);
    if (!list.length) {
      box.innerHTML = '<p class="doc-empty">Henüz paylaşılmış belge yok.</p>';
      return;
    }
    box.innerHTML = list.map(d => {
      const k = kindOf(d);
      return `<div class="doc-row">
        <div class="doc-ic">${k.ic}</div>
        <div class="doc-main">
          <b>${esc(d.baslik)}</b>
          <small>${esc(k.ad)}${d.tur === 'dosya' && d.dosya_adi ? ' · ' + esc(d.dosya_adi) : ''}${sizeText(d.boyut) ? ' · ' + sizeText(d.boyut) : ''} · ${esc(dateText(d.olusturma_tarihi))}</small>
          <small>${esc(targetLabel(d.hedef))}</small>
          ${d.aciklama ? `<small class="doc-desc">${esc(d.aciklama)}</small>` : ''}
        </div>
        <div class="doc-actions">
          <button type="button" class="btn-secondary btn-sm" onclick="Documents.open('${esc(d.belge_id)}')">${d.tur === 'baglanti' ? 'Aç' : (canView(d) ? 'Göster' : 'İndir')}</button>
          <button type="button" class="btn-danger btn-sm" onclick="Documents.remove('${esc(d.belge_id)}')">Sil</button>
        </div>
      </div>`;
    }).join('');
  }

  function renderAdmin() {
    if (!$('docAdminRoot')) return;
    if (!formBuilt) buildForm();
    refreshTargets();
    renderList();
  }

  /** Form dolu veya odakta iken yeniden çizmez (yazılanlar kaybolmasın). */
  function renderIfIdle() {
    if (!$('docAdminRoot')) return;
    if (!formBuilt) { renderAdmin(); return; }
    const ae = document.activeElement;
    if (busy || (ae && $('docAdminRoot').contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) { renderList(); return; }
    refreshTargets();
    renderList();
  }

  function setStatus(msg) { const s = $('docStatus'); if (s) s.textContent = msg || ''; }

  async function share() {
    if (busy) return;
    const hedef = $('docTarget')?.value || 'tumu';
    const baslik = $('docTitle')?.value.trim() || '';
    const aciklama = $('docDesc')?.value.trim() || '';
    if (!baslik) return toast('Belge için bir başlık yazın.');
    const doc = { hedef, baslik, aciklama, tur: mode };
    busy = true;
    const btn = $('docShareBtn');
    if (btn) btn.disabled = true;
    try {
      if (mode === 'baglanti') {
        const url = $('docUrl')?.value.trim() || '';
        if (!/^https?:\/\/\S+$/i.test(url)) { toast('Geçerli bir bağlantı girin (https:// ile başlamalı).'); return; }
        doc.url = url;
      } else {
        const file = $('docFile')?.files?.[0];
        if (!file) { toast('Önce bir dosya seçin.'); return; }
        if (file.size > 12 * 1024 * 1024) { toast('Dosya 12 MB sınırını aşıyor. Büyük dosyalar için Drive bağlantısı kullanın.'); return; }
        setStatus(`Yükleniyor: ${file.name}…`);
        const up = await App.uploadBlob(file, 'belge', { belge: true, dosya_adi: file.name });
        if (!up || !up.ok) { toast((up && up.error) || 'Dosya yüklenemedi.'); setStatus(''); return; }
        Object.assign(doc, { file_id: up.file_id, dosya_adi: file.name, mime: up.mime || file.type || '', boyut: up.boyut || file.size });
      }
      setStatus('Paylaşılıyor…');
      const res = await App.apiCall({ action: 'addDocument', document: doc });
      if (!res.ok) { toast(res.error || 'Belge paylaşılamadı.'); setStatus(''); return; }
      toast('Belge paylaşıldı.');
      ['docTitle', 'docDesc', 'docUrl'].forEach(id => { const el = $(id); if (el) el.value = ''; });
      const fi = $('docFile'); if (fi) fi.value = '';
      setStatus('');
      busy = false;
      if (btn) btn.disabled = false;
      await App.refreshAll();
    } finally {
      busy = false;
      if (btn) btn.disabled = false;
    }
  }

  async function remove(id) {
    const d = (App.state.documents || []).find(x => String(x.belge_id) === String(id));
    if (!d) return;
    if (!confirm(`“${d.baslik}” silinsin mi?\n${targetLabel(d.hedef)} öğrencilerinin listesinden de kalkar${d.tur === 'dosya' ? ' ve dosya Drive\'dan silinir' : ''}.`)) return;
    const res = await App.apiCall({ action: 'deleteDocument', belge_id: id });
    if (!res.ok) return toast(res.error || 'Silinemedi.');
    toast('Belge silindi.');
    await App.refreshAll();
  }

  // ======================= ORTAK: AÇ / İNDİR =======================
  /** mode: 'view' (yeni sekmede göster) | 'download'. Bağlantılar yeni sekmede açılır. */
  async function open(id, how) {
    const d = (App.state.documents || []).find(x => String(x.belge_id) === String(id));
    if (!d) return;
    if (d.tur === 'baglanti') { window.open(d.url, '_blank', 'noopener'); return; }
    const view = (how || (canView(d) ? 'view' : 'download')) === 'view';
    // Açılır pencere engelleyicisine takılmamak için sekme tıklama anında açılır
    const win = view ? window.open('', '_blank') : null;
    toast(view ? 'Belge açılıyor…' : 'İndiriliyor…');
    const res = await App.apiCall({ action: 'getUploadedFile', file_id: d.file_id });
    if (!res.ok) { if (win) win.close(); return toast(res.error || 'Dosya alınamadı.'); }
    const bytes = atob(res.base64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    const blob = new Blob([arr], { type: res.mimeType || d.mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    if (view && win) { win.location = url; return; }
    const a = document.createElement('a');
    a.href = url;
    a.download = d.dosya_adi || res.ad || 'belge';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // ======================= ÖĞRENCİ =======================
  function visibleToStudent(d) {
    const u = App.getEffectiveUser ? App.getEffectiveUser() : null;
    if (!u) return false;
    const h = lc(d.hedef), me = lc(u.kullanici_adi), g = lc(u.grup_sinif);
    return h === 'tumu' || h === me || (g && g !== 'bireysel' && h === g);
  }

  function renderStudent() {
    const root = $('stuDocsList');
    if (!root) return;
    const list = docs().filter(visibleToStudent);
    if (!list.length) {
      root.innerHTML = '<div class="card"><p class="doc-empty">Hocanızın paylaştığı belgeler burada görünür. Şimdilik belge yok.</p></div>';
      return;
    }
    root.innerHTML = `<div class="doc-stu-grid">${list.map(d => {
      const k = kindOf(d);
      const btns = d.tur === 'baglanti'
        ? `<button type="button" class="btn-primary btn-sm" onclick="Documents.open('${esc(d.belge_id)}')">🔗 Bağlantıyı aç</button>`
        : `${canView(d) ? `<button type="button" class="btn-primary btn-sm" onclick="Documents.open('${esc(d.belge_id)}','view')">👁 Göster</button>` : ''}
           <button type="button" class="${canView(d) ? 'btn-secondary' : 'btn-primary'} btn-sm" onclick="Documents.open('${esc(d.belge_id)}','download')">⬇ İndir</button>`;
      return `<div class="doc-card">
        <div class="doc-card-ic">${k.ic}</div>
        <div class="doc-card-main">
          <b>${esc(d.baslik)}</b>
          <small>${esc(k.ad)}${sizeText(d.boyut) ? ' · ' + sizeText(d.boyut) : ''} · ${esc(dateText(d.olusturma_tarihi))}</small>
          ${d.aciklama ? `<p>${esc(d.aciklama)}</p>` : ''}
          <div class="doc-card-actions">${btns}</div>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  return { renderAdmin, renderIfIdle, renderList, renderStudent, setMode, share, remove, open, kindOf, visibleToStudent };
})();
