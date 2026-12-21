/* ==========================================================================
   Bana İngilizce Lazım LMS — Ders Hazırlığı (lessonprep.js) — v6.0
   Öğrenciye özel ders planı: havuz sorusu, havuz dışı soru (elle / JSON), görsel-PDF,
   not, kelime listesi, bağlantı-video. Planlar Sahne Modu'nda sırayla açılır.
   ========================================================================== */

const LessonPrep = (() => {
  let student = '';        // seçili öğrenci kullanıcı adı
  let draft = null;        // düzenlenen plan { plan_id, ogrenci_kullanici_adi, baslik, ders_tarihi, ogeler[] }
  let edit = null;         // { idx, tur } açık öğe formu (idx -1 = yeni)
  let warnings = [];       // JSON içe aktarma uyarıları
  let busy = false;

  const $ = id => document.getElementById(id);
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const esc = s => String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const parse = (raw, fb) => { if (raw && typeof raw === 'object') return raw; try { const v = JSON.parse(raw || ''); return v === null || v === undefined ? fb : v; } catch { return fb; } };
  const toast = m => App.showToast ? App.showToast(m) : alert(m);

  const TURLER = {
    soru: { ic: '❓', ad: 'Soru' },
    havuz: { ic: '🗂', ad: 'Havuz sorusu' },
    dosya: { ic: '🖼', ad: 'Görsel / PDF' },
    not: { ic: '📝', ad: 'Not' },
    kelime: { ic: '🃏', ad: 'Kelime listesi' },
    baglanti: { ic: '🔗', ad: 'Bağlantı / Video' }
  };

  // ---------- JSON normalleştirme (Claude'dan gelen ders planı JSON'u) ----------
  const pick = (o, keys) => { for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k]; return ''; };
  const asArr = v => Array.isArray(v) ? v : (v === undefined || v === null || v === '' ? [] : [v]);

  function parseWordLines(v) {
    const arr = Array.isArray(v) ? v : String(v || '').split(/\n+/);
    return arr.map(x => {
      if (x && typeof x === 'object') return { kelime: String(pick(x, ['kelime', 'word', 'terim', 'ifade'])).trim(), anlam: String(pick(x, ['anlam', 'meaning', 'tr', 'karsilik'])).trim() };
      const parts = String(x || '').split(/\s*[:=–—-]\s+|:/);
      return { kelime: String(parts[0] || '').trim(), anlam: String(parts.slice(1).join(': ') || '').trim() };
    }).filter(w => w.kelime);
  }

  function normalizeQuestion(o, warn, n) {
    const kok = String(pick(o, ['soru_kok', 'soru', 'question', 'stem'])).trim();
    const ust = String(pick(o, ['ust_metin', 'metin', 'parca', 'passage', 'ust_metin_veya_ses'])).trim();
    let secenekler = pick(o, ['secenekler', 'secenekler_json', 'options', 'siklar']);
    if (typeof secenekler === 'string') secenekler = parse(secenekler, secenekler.split(/\n+/));
    secenekler = asArr(secenekler).map(x => String(x).replace(/^\s*\(?[A-Ea-e]\s*[).:]\s+/, '').trim()).filter(Boolean);
    let dogru = pick(o, ['dogru_cevap', 'dogru_cevap_json', 'cevap', 'answer', 'correct']);
    if (typeof dogru === 'string' && dogru.trim().startsWith('[')) dogru = parse(dogru, dogru);
    dogru = asArr(dogru).map(x => String(x).trim()).filter(Boolean);
    // "B" gibi harf verildiyse şıkka çevir
    dogru = dogru.map(d => {
      if (secenekler.length && !secenekler.includes(d) && /^[A-Ea-e]$/.test(d)) {
        const i = d.toUpperCase().charCodeAt(0) - 65;
        if (secenekler[i] !== undefined) return secenekler[i];
      }
      return d;
    });
    if (!kok && !ust) { warn.push(`Öğe ${n}: soru metni yok, atlandı.`); return null; }
    if (secenekler.length >= 2 && !dogru.length) warn.push(`Öğe ${n}: doğru cevap belirtilmemiş.`);
    else if (secenekler.length >= 2 && dogru.some(d => !secenekler.includes(d))) warn.push(`Öğe ${n}: doğru cevap şıklardan biriyle aynı yazılmamış ("${dogru.join(' | ')}").`);
    const it = { tur: 'soru', soru_kok: kok, ust_metin: ust, secenekler, dogru_cevap: dogru, aciklama: String(pick(o, ['aciklama', 'explanation', 'cozum'])).trim(), konu: String(pick(o, ['konu', 'seviye_konu', 'topic'])).trim() };
    ['soru_tipi', 'sinav_turu', 'beceri', 'kazanim'].forEach(k => { const v = String(o[k] || '').trim(); if (v) it[k] = v; });
    return it;
  }

  /** raw: dizi veya { baslik, tarih, ogeler:[...] }. Dönüş: { items, baslik, tarih, warnings } */
  function normalizeItems(raw) {
    const warn = [];
    let list = raw, baslik = '', tarih = '';
    if (raw && !Array.isArray(raw) && typeof raw === 'object') {
      baslik = String(pick(raw, ['baslik', 'title']) || '').trim();
      tarih = String(pick(raw, ['tarih', 'ders_tarihi', 'date']) || '').trim();
      list = pick(raw, ['ogeler', 'sorular', 'items', 'plan']) || [];
    }
    if (!Array.isArray(list)) { warn.push('JSON içinde öğe listesi bulunamadı.'); return { items: [], baslik, tarih, warnings: warn }; }
    const items = [];
    list.forEach((o, i) => {
      const n = i + 1;
      if (!o || typeof o !== 'object') { warn.push(`Öğe ${n}: geçersiz, atlandı.`); return; }
      let tur = lc(o.tur || o.type);
      if (!tur) tur = (o.kelimeler || o.words) ? 'kelime' : (o.url ? 'baglanti' : ((o.secenekler || o.options || o.soru_kok || o.soru || o.question) ? 'soru' : 'not'));
      if (tur === 'metin') tur = 'not';
      if (tur === 'soru') { const q = normalizeQuestion(o, warn, n); if (q) items.push(q); }
      else if (tur === 'not') {
        const metin = String(pick(o, ['metin', 'icerik', 'text'])).trim();
        if (!metin && !o.baslik) { warn.push(`Öğe ${n}: not boş, atlandı.`); return; }
        items.push({ tur: 'not', baslik: String(o.baslik || '').trim(), metin });
      } else if (tur === 'kelime') {
        const w = parseWordLines(pick(o, ['kelimeler', 'words', 'liste']));
        if (!w.length) { warn.push(`Öğe ${n}: kelime listesi boş, atlandı.`); return; }
        items.push({ tur: 'kelime', baslik: String(o.baslik || '').trim(), kelimeler: w });
      } else if (tur === 'baglanti') {
        const url = String(o.url || '').trim();
        if (!/^https?:\/\//i.test(url)) { warn.push(`Öğe ${n}: bağlantı http(s) ile başlamalı, atlandı.`); return; }
        items.push({ tur: 'baglanti', baslik: String(o.baslik || '').trim(), url });
      } else warn.push(`Öğe ${n}: bilinmeyen tür "${tur}", atlandı.`);
    });
    return { items, baslik, tarih, warnings: warn };
  }

  // ---------- Sahne Modu için dönüştürme ----------
  function toStageItems(plan) {
    const items = parse(plan.ogeler_json, []);
    const out = [];
    items.forEach((it, i) => {
      const base = { _plan: plan.plan_id, _pi: i, _student: lc(plan.ogrenci_kullanici_adi) };
      const sid = `${plan.plan_id}#${i}`;
      if (it.tur === 'havuz') {
        const q = App.state.questions.find(x => x.soru_id === it.soru_id);
        if (q) out.push(Object.assign({}, q, base, { _kind: 'q' }));
      } else if (it.tur === 'soru') {
        out.push(Object.assign({
          soru_id: sid, sinav_turu: it.sinav_turu || 'Ders', beceri: it.beceri || '', soru_tipi: it.soru_tipi || '',
          seviye_konu: it.konu || '', kazanim: it.kazanim || '', soru_kok: it.soru_kok || '',
          ust_metin_veya_ses: it.ust_metin || '',
          secenekler_json: JSON.stringify(it.secenekler || []), dogru_cevap_json: JSON.stringify(it.dogru_cevap || []),
          aciklama: it.aciklama || ''
        }, base, { _kind: 'adhoc', _havuz: it.havuz_id || '' }));
      } else if (it.tur === 'dosya') {
        out.push(Object.assign({ soru_id: sid, baslik: it.ad || 'Dosya', file_id: it.file_id, mime: it.mime || '' }, base, { _kind: 'file' }));
      } else if (it.tur === 'not') {
        out.push(Object.assign({ soru_id: sid, baslik: it.baslik || 'Not', metin: it.metin || '' }, base, { _kind: 'note' }));
      } else if (it.tur === 'kelime') {
        out.push(Object.assign({ soru_id: sid, baslik: it.baslik || 'Kelime listesi', kelimeler: it.kelimeler || [] }, base, { _kind: 'words' }));
      } else if (it.tur === 'baglanti') {
        out.push(Object.assign({ soru_id: sid, baslik: it.baslik || it.url, url: it.url }, base, { _kind: 'link' }));
      }
    });
    return out;
  }

  // ---------- Panel ----------
  const students = () => (App.state.users || []).filter(u => u.rol === 'ogrenci');
  const planDate = p => String(p.ders_tarihi || p.olusturma_tarihi || '');

  function itemSummary(it) {
    if (it.tur === 'soru') return `${esc(String(it.soru_kok || it.ust_metin || '').slice(0, 90))}${it.secenekler?.length ? ` <small>· ${it.secenekler.length} şık</small>` : ' <small>· açık uçlu</small>'}${it.havuz_id ? ' <small>· 🗂 havuza kayıtlı</small>' : ''}`;
    if (it.tur === 'havuz') {
      const q = App.state.questions.find(x => x.soru_id === it.soru_id);
      return q ? `${esc(String(q.soru_kok || '(üst içerik)').slice(0, 90))} <small>· ${esc(App.questionTypeOf(q))}</small>` : `<em>Silinmiş soru (${esc(it.soru_id)})</em>`;
    }
    if (it.tur === 'dosya') return `${esc(it.ad || 'Dosya')} <small>· ${esc(it.mime || '')}</small>`;
    if (it.tur === 'not') return `${esc(it.baslik || '')} ${esc(String(it.metin || '').slice(0, 70))}`;
    if (it.tur === 'kelime') return `${esc(it.baslik || 'Kelime listesi')} <small>· ${(it.kelimeler || []).length} kelime</small>`;
    if (it.tur === 'baglanti') return `${esc(it.baslik || it.url)} <small>· ${esc(it.url)}</small>`;
    return '';
  }

  function formHtml(tur, it) {
    it = it || {};
    const v = k => esc(it[k] === undefined ? '' : it[k]);
    if (tur === 'soru') return `
      <div class="lp-form">
        <label>Soru metni (boşluk için ---- kullanabilirsiniz)</label><textarea id="lpF_kok" rows="2">${v('soru_kok')}</textarea>
        <label>Ek metin / paragraf (isteğe bağlı)</label><textarea id="lpF_ust" rows="3">${v('ust_metin')}</textarea>
        <label>Şıklar (her satıra bir şık; açık uçlu soru için boş bırakın)</label><textarea id="lpF_sec" rows="5">${esc((it.secenekler || []).join('\n'))}</textarea>
        <div class="lp-row"><div><label>Doğru cevap (şık metni ya da A-E harfi)</label><input id="lpF_dog" value="${esc((it.dogru_cevap || []).join(' | '))}" /></div>
          <div><label>Konu (isteğe bağlı)</label><input id="lpF_konu" value="${v('konu')}" /></div></div>
        <label>Açıklama</label><textarea id="lpF_acik" rows="2">${v('aciklama')}</textarea>
        <div class="lp-actions"><button type="button" class="btn-primary btn-sm" onclick="LessonPrep.commitForm()">Tamam</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.cancelForm()">Vazgeç</button></div>
      </div>`;
    if (tur === 'not') return `
      <div class="lp-form"><label>Başlık</label><input id="lpF_baslik" value="${v('baslik')}" />
        <label>Not / metin</label><textarea id="lpF_metin" rows="5">${v('metin')}</textarea>
        <div class="lp-actions"><button type="button" class="btn-primary btn-sm" onclick="LessonPrep.commitForm()">Tamam</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.cancelForm()">Vazgeç</button></div></div>`;
    if (tur === 'kelime') return `
      <div class="lp-form"><label>Başlık (isteğe bağlı)</label><input id="lpF_baslik" value="${v('baslik')}" />
        <label>Kelimeler — her satıra "kelime: anlam"</label>
        <textarea id="lpF_lines" rows="6" placeholder="assume: varsaymak&#10;clarify: açıklığa kavuşturmak">${esc((it.kelimeler || []).map(w => `${w.kelime}: ${w.anlam}`).join('\n'))}</textarea>
        <div class="lp-actions"><button type="button" class="btn-primary btn-sm" onclick="LessonPrep.commitForm()">Tamam</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.cancelForm()">Vazgeç</button></div></div>`;
    if (tur === 'baglanti') return `
      <div class="lp-form"><label>Başlık</label><input id="lpF_baslik" value="${v('baslik')}" />
        <label>Adres (YouTube, makale vb.)</label><input id="lpF_url" placeholder="https://" value="${v('url')}" />
        <div class="lp-actions"><button type="button" class="btn-primary btn-sm" onclick="LessonPrep.commitForm()">Tamam</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.cancelForm()">Vazgeç</button></div></div>`;
    if (tur === 'dosya') return `
      <div class="lp-form"><label>Görsel / PDF seçin (en fazla 12 MB; birden fazla seçebilirsiniz)</label>
        <input type="file" id="lpF_file" accept="image/png,image/jpeg,image/webp,application/pdf" multiple onchange="LessonPrep.addFiles(this)" />
        <p class="lp-muted">Dosyalar yalnızca size açık, öğrenciler göremez. Öğrenciye göndermek isterseniz ödev materyali olarak ayrıca ekleyin.</p>
        <div class="lp-actions"><button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.cancelForm()">Kapat</button></div></div>`;
    if (tur === 'rename') return `
      <div class="lp-form"><label>Dosya adı</label><input id="lpF_baslik" value="${esc(it.ad || '')}" />
        <div class="lp-actions"><button type="button" class="btn-primary btn-sm" onclick="LessonPrep.commitForm()">Tamam</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.cancelForm()">Vazgeç</button></div></div>`;
    if (tur === 'havuz') return `
      <div class="lp-form"><label>Havuzda ara (soru metni, tip, konu)</label>
        <input id="lpF_search" oninput="LessonPrep.poolSearch(this.value)" placeholder="en az 2 harf" autocomplete="off" />
        <div id="lpPoolHits" class="lp-hits"></div>
        <div class="lp-actions"><button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.cancelForm()">Kapat</button></div></div>`;
    if (tur === 'json') return `
      <div class="lp-form"><label>Yapay zekadan aldığınız ders planı JSON'unu yapıştırın</label>
        <textarea id="lpF_json" rows="9" placeholder='{"ogeler":[{"tur":"soru", ...}]}'></textarea>
        <div class="lp-actions"><button type="button" class="btn-primary btn-sm" onclick="LessonPrep.importJson()">İçe aktar</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.cancelForm()">Vazgeç</button></div>
        ${warnings.length ? `<ul class="lp-warn">${warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}</div>`;
    return '';
  }

  function render() {
    const root = $('lessonPrepRoot');
    if (!root) return;
    const sts = students();
    if (!student && sts.length === 1) student = sts[0].kullanici_adi;
    const plans = (App.state.lessonPlans || []).filter(p => lc(p.ogrenci_kullanici_adi) === lc(student))
      .sort((a, b) => planDate(b).localeCompare(planDate(a)));

    let html = `<div class="card">
      <h3 style="margin-top:0;">🎓 Ders Hazırlığı</h3>
      <p class="lp-muted">Her öğrenci için ayrı ders planı hazırlayın: soru, görsel/PDF, not, kelime listesi. Ders sırasında <b>Sahne Modu → Ders planlarım</b> ile sırayla açılır; oradan hata defterine ve flash karta materyal gönderebilirsiniz.</p>
      <div class="lp-row"><div><label for="lpStudent">Öğrenci</label>
        <select id="lpStudent" onchange="LessonPrep.setStudent(this.value)">
          <option value="">-- Öğrenci seçin --</option>
          ${sts.map(s => `<option value="${esc(s.kullanici_adi)}" ${lc(s.kullanici_adi) === lc(student) ? 'selected' : ''}>${esc(s.ad_soyad)} (@${esc(s.kullanici_adi)})</option>`).join('')}
        </select></div>
        <div style="align-self:end;"><button type="button" class="btn-primary" ${student ? '' : 'disabled'} onclick="LessonPrep.newPlan()">＋ Yeni ders planı</button></div></div>
    </div>`;

    if (student) {
      html += `<div class="card"><h3 style="margin-top:0;">Planlar (${plans.length})</h3>
        ${plans.length ? plans.map(p => {
          const n = parse(p.ogeler_json, []).length;
          return `<div class="lp-plan ${draft && draft.plan_id === p.plan_id ? 'on' : ''}">
            <div><b>${esc(p.baslik)}</b> <small>${esc(p.ders_tarihi || '')} · ${n} öğe</small></div>
            <div class="lp-actions">
              <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.openPlan('${esc(p.plan_id)}')">✎ Düzenle</button>
              <button type="button" class="btn-accent btn-sm" onclick="LessonPrep.stagePlan('${esc(p.plan_id)}')">🎥 Sahnede aç</button>
            </div></div>`;
        }).join('') : '<p class="lp-muted" style="margin:0;">Bu öğrenci için henüz plan yok.</p>'}</div>`;
    }

    if (draft) {
      const rows = draft.ogeler.map((it, i) => {
        if (edit && edit.idx === i) {
          return `<div class="lp-item editing"><div class="lp-item-head"><b>${i + 1}.</b> ${TURLER[it.tur]?.ic || ''} ${TURLER[it.tur]?.ad || it.tur}</div>${formHtml(it.tur === 'dosya' ? 'rename' : it.tur, it)}</div>`;
        }
        return `<div class="lp-item">
          <span class="lp-no">${i + 1}</span><span class="lp-ic" title="${esc(TURLER[it.tur]?.ad || '')}">${TURLER[it.tur]?.ic || ''}</span>
          <span class="lp-sum">${itemSummary(it)}</span>
          <span class="lp-btns">
            <button type="button" title="Yukarı" onclick="LessonPrep.move(${i},-1)">↑</button>
            <button type="button" title="Aşağı" onclick="LessonPrep.move(${i},1)">↓</button>
            ${it.tur === 'havuz' ? '' : `<button type="button" title="Düzenle" onclick="LessonPrep.editItem(${i})">✎</button>`}
            <button type="button" title="Sil" onclick="LessonPrep.removeItem(${i})">✕</button>
          </span></div>`;
      }).join('');
      html += `<div class="card lp-editor">
        <h3 style="margin-top:0;">${draft.plan_id ? '✎ Planı düzenle' : '＋ Yeni ders planı'} — ${esc((students().find(s => lc(s.kullanici_adi) === lc(draft.ogrenci_kullanici_adi)) || {}).ad_soyad || draft.ogrenci_kullanici_adi)}</h3>
        <div class="lp-row"><div><label>Plan başlığı</label><input id="lpTitle" value="${esc(draft.baslik)}" oninput="LessonPrep.setField('baslik', this.value)" placeholder="ör: 24 Aralık dersi – Zamanlar" /></div>
          <div><label>Ders tarihi</label><input type="date" id="lpDate" value="${esc(draft.ders_tarihi)}" oninput="LessonPrep.setField('ders_tarihi', this.value)" /></div></div>
        <div class="lp-items">${rows || '<p class="lp-muted">Henüz öğe yok. Aşağıdan ekleyin.</p>'}</div>
        <div class="lp-add">
          <span>Ekle:</span>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.addForm('soru')">❓ Soru yaz</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.addForm('havuz')">🗂 Havuzdan</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.addForm('json')">{ } JSON yapıştır</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.addForm('dosya')">🖼 Görsel / PDF</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.addForm('not')">📝 Not</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.addForm('kelime')">🃏 Kelime listesi</button>
          <button type="button" class="btn-secondary btn-sm" onclick="LessonPrep.addForm('baglanti')">🔗 Bağlantı / Video</button>
        </div>
        ${edit && edit.idx === -1 ? `<div class="lp-item editing" style="margin-top:10px;">${formHtml(edit.tur, null)}</div>` : ''}
        <div class="lp-footer">
          <button type="button" class="btn-primary" ${busy ? 'disabled' : ''} onclick="LessonPrep.save()">💾 Kaydet</button>
          <button type="button" class="btn-accent" ${busy ? 'disabled' : ''} onclick="LessonPrep.saveAndStage()">🎥 Kaydet ve sahnede aç</button>
          <button type="button" class="btn-secondary" onclick="LessonPrep.closeEditor()">Kapat</button>
          ${draft.plan_id ? '<button type="button" class="btn-danger btn-sm" style="margin-left:auto;" onclick="LessonPrep.deletePlan()">🗑 Planı sil</button>' : ''}
        </div></div>`;
    }
    root.innerHTML = html;
  }

  /** Yenileme sırasında yazmakta olduğunuz formu bozmaz. */
  function renderIfIdle() {
    const root = $('lessonPrepRoot');
    if (!root) return;
    const ae = document.activeElement;
    if (edit || busy || (ae && root.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) return;
    render();
  }

  // ---------- Eylemler ----------
  function setStudent(v) { student = v; draft = null; edit = null; warnings = []; render(); }

  function newPlan() {
    if (!student) return;
    draft = { plan_id: '', ogrenci_kullanici_adi: student, baslik: '', ders_tarihi: new Date().toISOString().slice(0, 10), ogeler: [] };
    edit = null; warnings = []; render();
  }

  function openPlan(id) {
    const p = (App.state.lessonPlans || []).find(x => x.plan_id === id);
    if (!p) return;
    student = lc(p.ogrenci_kullanici_adi);
    draft = { plan_id: p.plan_id, ogrenci_kullanici_adi: student, baslik: p.baslik || '', ders_tarihi: p.ders_tarihi || '', ogeler: parse(p.ogeler_json, []) };
    edit = null; warnings = []; render();
    $('lpTitle')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function closeEditor() { draft = null; edit = null; warnings = []; render(); }
  function setField(k, v) { if (draft) draft[k] = v; }

  function addForm(tur) { if (!draft) return; edit = { idx: -1, tur }; warnings = []; render(); $('lpF_kok')?.focus(); }
  function editItem(i) { if (!draft) return; edit = { idx: i, tur: draft.ogeler[i].tur }; render(); }
  function cancelForm() { edit = null; render(); }

  function move(i, d) {
    if (!draft) return;
    const j = i + d;
    if (j < 0 || j >= draft.ogeler.length) return;
    [draft.ogeler[i], draft.ogeler[j]] = [draft.ogeler[j], draft.ogeler[i]];
    edit = null; render();
  }
  function removeItem(i) { if (!draft) return; draft.ogeler.splice(i, 1); edit = null; render(); }

  function readForm(tur, old) {
    const val = id => ($(id)?.value || '').trim();
    if (tur === 'soru') {
      const kok = val('lpF_kok'), ust = val('lpF_ust');
      if (!kok && !ust) { toast('Soru metni boş olamaz.'); return null; }
      const sec = val('lpF_sec').split(/\n+/).map(x => x.replace(/^\s*\(?[A-Ea-e]\s*[).:]\s+/, '').trim()).filter(Boolean);
      let dog = val('lpF_dog').split('|').map(x => x.trim()).filter(Boolean).map(d => {
        if (sec.length && !sec.includes(d) && /^[A-Ea-e]$/.test(d)) { const s = sec[d.toUpperCase().charCodeAt(0) - 65]; if (s !== undefined) return s; }
        return d;
      });
      if (sec.length >= 2) {
        if (!dog.length) { toast('Doğru cevabı yazın.'); return null; }
        if (dog.some(d => !sec.includes(d))) { toast('Doğru cevap şıklardan biriyle aynı olmalı (ya da A-E harfi yazın).'); return null; }
      }
      return Object.assign({}, old || {}, { tur: 'soru', soru_kok: kok, ust_metin: ust, secenekler: sec, dogru_cevap: dog, aciklama: val('lpF_acik'), konu: val('lpF_konu') });
    }
    if (tur === 'not') {
      if (!val('lpF_baslik') && !val('lpF_metin')) { toast('Not boş olamaz.'); return null; }
      return { tur: 'not', baslik: val('lpF_baslik'), metin: val('lpF_metin') };
    }
    if (tur === 'kelime') {
      const w = parseWordLines(val('lpF_lines'));
      if (!w.length) { toast('En az bir kelime girin.'); return null; }
      return { tur: 'kelime', baslik: val('lpF_baslik'), kelimeler: w };
    }
    if (tur === 'baglanti') {
      const url = val('lpF_url');
      if (!/^https?:\/\//i.test(url)) { toast('Adres http:// veya https:// ile başlamalı.'); return null; }
      return { tur: 'baglanti', baslik: val('lpF_baslik'), url };
    }
    if (tur === 'rename') return Object.assign({}, old, { ad: val('lpF_baslik') || old.ad });
    return null;
  }

  function commitForm() {
    if (!draft || !edit) return;
    const old = edit.idx >= 0 ? draft.ogeler[edit.idx] : null;
    const item = readForm(edit.tur === 'dosya' ? 'rename' : edit.tur, old);
    if (!item) return;
    if (edit.idx >= 0) draft.ogeler[edit.idx] = item; else draft.ogeler.push(item);
    edit = null; render();
  }

  function poolSearch(raw) {
    const box = $('lpPoolHits');
    if (!box) return;
    const q = String(raw || '').trim().toLocaleLowerCase('tr');
    if (q.length < 2) { box.innerHTML = ''; return; }
    const hits = [];
    for (const x of App.state.questions) {
      if (hits.length >= 10) break;
      const hay = [x.soru_kok, x.ust_metin_veya_ses, x.seviye_konu, x.kazanim, x.soru_id, App.questionTypeOf(x)].join(' ').toLocaleLowerCase('tr');
      if (hay.includes(q)) hits.push(x);
    }
    box.innerHTML = hits.length ? hits.map(x => `<button type="button" onclick="LessonPrep.addPool('${esc(x.soru_id)}')">
      ${esc(String(x.soru_kok || '(üst içerik)').slice(0, 100))} <small>${esc(App.questionTypeOf(x))} · ${esc(x.sinav_turu || '')}</small></button>`).join('')
      : '<p class="lp-muted">Eşleşen soru yok.</p>';
  }

  function addPool(id) {
    if (!draft) return;
    if (draft.ogeler.some(o => o.tur === 'havuz' && o.soru_id === id)) { toast('Bu soru zaten planda.'); return; }
    draft.ogeler.push({ tur: 'havuz', soru_id: id });
    toast('Eklendi');
    const sv = $('lpF_search')?.value || '';
    render();
    const inp = $('lpF_search'); if (inp) { inp.value = sv; poolSearch(sv); }
  }

  function importJson() {
    if (!draft) return;
    let txt = ($('lpF_json')?.value || '').trim();
    if (!txt) { toast('JSON boş.'); return; }
    txt = txt.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    let raw;
    try { raw = JSON.parse(txt); } catch (e) { toast('JSON okunamadı: ' + e.message); return; }
    const r = normalizeItems(raw);
    if (!r.items.length) { warnings = r.warnings.length ? r.warnings : ['Eklenecek geçerli öğe bulunamadı.']; render(); toast('Eklenecek geçerli öğe bulunamadı.'); return; }
    draft.ogeler.push(...r.items);
    if (!draft.baslik && r.baslik) draft.baslik = r.baslik;
    if (r.tarih && /^\d{4}-\d{2}-\d{2}$/.test(r.tarih)) draft.ders_tarihi = r.tarih;
    warnings = r.warnings;
    edit = warnings.length ? { idx: -1, tur: 'json' } : null;
    render();
    toast(`${r.items.length} öğe eklendi${warnings.length ? ` (${warnings.length} uyarı)` : ''}. Kaydetmeyi unutmayın.`);
  }

  async function addFiles(inp) {
    if (!draft) return;
    const files = Array.from(inp.files || []);
    if (!files.length) return;
    busy = true;
    let ok = 0;
    for (const f of files) {
      toast(`Yükleniyor: ${f.name}`);
      const res = await App.uploadBlob(f, 'ders', { ders: true });
      if (res && res.ok) { draft.ogeler.push({ tur: 'dosya', ad: f.name, file_id: res.file_id, mime: res.mime || f.type }); ok++; }
      else toast(`${f.name}: ${(res && res.error) || 'yüklenemedi'}`);
    }
    busy = false;
    edit = null; render();
    if (ok) toast(`${ok} dosya eklendi. Kaydetmeyi unutmayın.`);
  }

  async function save() {
    if (!draft || busy) return false;
    if (!draft.baslik.trim()) { toast('Plan başlığı zorunlu.'); $('lpTitle')?.focus(); return false; }
    if (edit && edit.idx >= 0) { toast('Açık öğe formunu "Tamam" ile kapatın.'); return false; }
    busy = true;
    const res = await App.apiCall({ action: 'saveLessonPlan', plan: Object.assign({}, draft, { ogrenci_kullanici_adi: draft.ogrenci_kullanici_adi }) });
    busy = false;
    if (!res.ok) { toast(res.error || 'Kaydedilemedi.'); render(); return false; }
    draft.plan_id = res.data.plan_id;
    const rec = { plan_id: draft.plan_id, ogrenci_kullanici_adi: draft.ogrenci_kullanici_adi, baslik: draft.baslik, ders_tarihi: draft.ders_tarihi, ogeler_json: JSON.stringify(draft.ogeler), olusturma_tarihi: res.data.olusturma_tarihi || '' };
    const list = App.state.lessonPlans || (App.state.lessonPlans = []);
    const i = list.findIndex(x => x.plan_id === draft.plan_id);
    if (i >= 0) list[i] = Object.assign({}, list[i], rec); else list.push(rec);
    toast('Plan kaydedildi.');
    render();
    return true;
  }

  async function saveAndStage() {
    if (await save()) stagePlan(draft.plan_id);
  }

  async function deletePlan() {
    if (!draft || !draft.plan_id) return;
    if (!window.confirm('Bu ders planı silinsin mi? (Yüklenen dosyalar Drive\'da kalır.)')) return;
    const res = await App.apiCall({ action: 'deleteLessonPlan', plan_id: draft.plan_id });
    if (!res.ok) { toast(res.error || 'Silinemedi.'); return; }
    App.state.lessonPlans = (App.state.lessonPlans || []).filter(x => x.plan_id !== draft.plan_id);
    draft = null; edit = null; render(); toast('Plan silindi.');
  }

  function stagePlan(id) {
    if (typeof AdminModule !== 'undefined' && AdminModule.stageStartPlan) AdminModule.stageStartPlan(id);
  }

  /** Sahne'den: bir soru havuza kaydedilince plandaki öğeye işaret koyar. */
  async function markPooled(planId, idx, soruId) {
    const p = (App.state.lessonPlans || []).find(x => x.plan_id === planId);
    if (!p) return;
    const items = parse(p.ogeler_json, []);
    if (!items[idx]) return;
    items[idx].havuz_id = soruId;
    const res = await App.apiCall({ action: 'saveLessonPlan', plan: { plan_id: p.plan_id, ogrenci_kullanici_adi: p.ogrenci_kullanici_adi, baslik: p.baslik, ders_tarihi: p.ders_tarihi, ogeler: items } });
    if (res.ok) p.ogeler_json = JSON.stringify(items);
  }

  return {
    render, renderIfIdle, setStudent, newPlan, openPlan, closeEditor, setField, addForm, editItem, cancelForm, move, removeItem,
    commitForm, poolSearch, addPool, importJson, addFiles, save, saveAndStage, deletePlan, stagePlan,
    normalizeItems, toStageItems, markPooled
  };
})();
