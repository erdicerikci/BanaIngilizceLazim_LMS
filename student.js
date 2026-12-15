/* ==========================================================================
   Bana İngilizce Lazım LMS — Öğrenci Paneli Modülleri (student.js)
   ========================================================================== */

const StudentModule = (() => {
  let activeTestQuestions = [];
  let activeTestAssignmentId = null;
  let activeTestTimerInterval = null;
  let vocabIndex = 0;

  function renderAll() {
    renderWorkspace();
    renderTestsAndPlacement();
    renderVocabStudio();
    renderStudentAssignments();
    renderStudentNotes();
  }

  // ==================== 1. ÇALIŞMA MASAM ====================
  function renderWorkspace() {
    const user = App.getEffectiveUser();
    const pendingAssignments = App.state.assignments.filter(a => a.durum !== 'tamamlandi');
    const approvedFeedbackCount = App.state.assignments.filter(a => a.onay_durumu === 'onaylandi').length;
    const notesCount = App.state.notes.length;

    const kpiBox = document.getElementById('stuWorkspaceKpis');
    if (kpiBox) {
      kpiBox.innerHTML = `
        <div class="card">
          <div class="stat-val">${user.hedef_sinav || 'Genel'}</div>
          <div class="stat-lbl">Hedef Sınav / Alan</div>
        </div>
        <div class="card">
          <div class="stat-val">${pendingAssignments.length}</div>
          <div class="stat-lbl">Bekleyen Görevim</div>
        </div>
        <div class="card">
          <div class="stat-val">${approvedFeedbackCount}</div>
          <div class="stat-lbl">Onaylı Geri Bildirim</div>
        </div>
        <div class="card">
          <div class="stat-val">${notesCount}</div>
          <div class="stat-lbl">Paylaşılan Ders Notu</div>
        </div>
      `;
    }

    const nextBox = document.getElementById('stuNextTasks');
    if (nextBox) {
      if (!pendingAssignments.length) {
        nextBox.innerHTML = `<p style="color:var(--muted); margin:0;">Şu an bekleyen ödevin veya sınavın görünmüyor.</p>`;
      } else {
        nextBox.innerHTML = pendingAssignments.slice(0, 4).map(a => `
          <div style="padding:10px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <div>
              <strong>${escapeHtml(a.baslik)}</strong>
              <span class="badge">${escapeHtml(a.modul)}</span>
              <span class="badge">${escapeHtml(a.sinav_turu)}</span>
            </div>
            <button class="btn-primary btn-sm" onclick="App.openPanel('panel-stu-assignments')">Görevi Aç</button>
          </div>
        `).join('');
      }
    }

    const latestNoteBox = document.getElementById('stuLatestNotes');
    if (latestNoteBox) {
      if (!App.state.notes.length) {
        latestNoteBox.innerHTML = `<p style="color:var(--muted); margin:0;">Henüz seninle paylaşılmış bir ders notu yok.</p>`;
      } else {
        latestNoteBox.innerHTML = App.state.notes.slice(-3).reverse().map(n => `
          <div style="padding:10px 0; border-bottom:1px solid var(--border);">
            <strong>${escapeHtml(n.konu_basligi)}</strong>
            <span class="badge">${escapeHtml(n.ders_tarihi)}</span>
            <div style="font-size:0.86rem; color:var(--muted); margin-top:4px;">${escapeHtml(n.not_icerigi)}</div>
          </div>
        `).join('');
      }
    }
  }

  // ==================== 2. SEVİYE TESPİT & TEST ÇÖZME ====================
  function renderTestsAndPlacement() {
    const container = document.getElementById('stuTestList');
    if (!container) return;

    const testAssignments = App.state.assignments.filter(a => {
      const m = String(a.modul || '').toLowerCase();
      return m.includes('test') || m.includes('seviye') || m.includes('placement');
    });

    const sets = App.state.placementSets || [];

    let html = '';
    if (testAssignments.length) {
      html += `<h3>Sana Atanan Test / Seviye Tespit Görevleri</h3>`;
      html += testAssignments.map(a => {
        const isDone = a.durum === 'tamamlandi' || a.durum === 'teslim_edildi';
        return `
          <div class="card" style="margin-bottom:12px;">
            <div class="row-flex">
              <strong>${escapeHtml(a.baslik)}</strong>
              <span class="badge">${escapeHtml(a.sinav_turu)}</span>
              <span class="badge">Durum: ${escapeHtml(a.durum)}</span>
              ${a.puan ? `<span class="badge">Sonuç: ${escapeHtml(String(a.puan))}</span>` : ''}
            </div>
            <div style="margin-top:10px;">
              <button class="btn-accent btn-sm" onclick="StudentModule.startAssignmentTest('${escapeAttr(a.odev_id)}')">
                ${isDone ? 'Tekrar Çöz' : 'Sınava Başla'}
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    if (sets.length) {
      html += `<h3>Hazır Seviye Tespit Setleri</h3>`;
      html += sets.map(s => `
        <div class="card" style="margin-bottom:12px;">
          <div class="row-flex">
            <strong>${escapeHtml(s.set_adi)}</strong>
            <span class="badge">${escapeHtml(s.hedef_sinav)}</span>
            <span class="badge">${escapeHtml(String(s.sure_dakika || 20))} dk</span>
          </div>
          <div style="margin-top:10px;">
            <button class="btn-primary btn-sm" onclick="StudentModule.startPlacementSet('${escapeAttr(s.set_id)}')">
              Seti Başlat
            </button>
          </div>
        </div>
      `).join('');
    }

    if (!html) {
      html = `<div class="card"><p style="color:var(--muted); margin:0;">Şu an açılmış bir seviye tespit veya test seti bulunmuyor.</p></div>`;
    }

    container.innerHTML = html;
  }

  function startAssignmentTest(odevId) {
    const asn = App.state.assignments.find(a => a.odev_id === odevId);
    if (!asn) return;

    let parsed = {};
    try { parsed = JSON.parse(asn.soru_veya_icerik_json || '{}'); } catch { parsed = {}; }

    const ids = Array.isArray(parsed.question_ids) ? parsed.question_ids : [];
    let pool = App.state.questions.filter(q => ids.includes(q.soru_id));
    if (!pool.length) {
      pool = App.state.questions.filter(q => String(q.sinav_turu) === String(asn.sinav_turu));
    }
    if (!pool.length) pool = App.state.questions.slice(0, 10);

    activeTestAssignmentId = odevId;
    launchQuestionRunner(asn.baslik, pool, Number(parsed.duration_min) || 0);
  }

  function startPlacementSet(setId) {
    const pSet = (App.state.placementSets || []).find(s => s.set_id === setId);
    if (!pSet) return;

    let ids = [];
    try { ids = JSON.parse(pSet.soru_id_listesi_json || '[]'); } catch { ids = []; }

    let pool = App.state.questions.filter(q => ids.includes(q.soru_id));
    if (!pool.length) {
      pool = App.state.questions.filter(q => String(q.sinav_turu) === String(pSet.hedef_sinav));
    }
    if (!pool.length) pool = App.state.questions.slice(0, 10);

    activeTestAssignmentId = null;
    launchQuestionRunner(pSet.set_adi, pool, Number(pSet.sure_dakika) || 25);
  }

  function launchQuestionRunner(title, questions, durationMin) {
    if (!questions.length) {
      return App.showToast('Bu test için henüz soru bulunmuyor.');
    }
    activeTestQuestions = questions;
    clearInterval(activeTestTimerInterval);

    const runnerCard = document.getElementById('stuActiveRunner');
    runnerCard.style.display = 'block';
    document.getElementById('runnerTitle').textContent = title;

    let secondsLeft = durationMin > 0 ? durationMin * 60 : 0;
    const timerEl = document.getElementById('runnerTimer');

    if (secondsLeft > 0) {
      const updateTimer = () => {
        const m = Math.floor(secondsLeft / 60);
        const s = secondsLeft % 60;
        timerEl.textContent = `Kalan Süre: ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        if (secondsLeft <= 0) {
          clearInterval(activeTestTimerInterval);
          submitActiveTest();
        }
        secondsLeft--;
      };
      updateTimer();
      activeTestTimerInterval = setInterval(updateTimer, 1000);
    } else {
      timerEl.textContent = 'Serbest Süre';
    }

    const bodyEl = document.getElementById('runnerQuestionsBody');
    bodyEl.innerHTML = questions.map((q, idx) => {
      let opts = [];
      try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
      const isMulti = String(q.soru_tipi).includes('multi');
      const inputType = isMulti ? 'checkbox' : 'radio';

      const mediaHtml = renderMediaBlock(q.ust_metin_veya_ses);
      const optionsHtml = opts.length
        ? opts.map((opt, oIdx) => `
            <label class="option-item" style="cursor:pointer;">
              <input type="${inputType}" name="runner-q-${idx}" value="${escapeAttr(opt)}" data-qidx="${idx}" />
              <span>${escapeHtml(opt)}</span>
            </label>
          `).join('')
        : `<input type="text" id="runner-text-${idx}" placeholder="Yanıtınızı yazın..." />`;

      return `
        <div class="card" style="margin-bottom:14px;">
          <div class="row-flex">
            <span class="badge">Soru ${idx + 1}</span>
            <span class="badge">${escapeHtml(q.beceri || 'Genel')}</span>
          </div>
          ${mediaHtml}
          <p style="font-weight:700; margin:10px 0;">${escapeHtml(q.soru_kok || '')}</p>
          <div>${optionsHtml}</div>
        </div>
      `;
    }).join('');

    runnerCard.scrollIntoView({ behavior: 'smooth' });
  }

  async function submitActiveTest() {
    clearInterval(activeTestTimerInterval);
    let correctCount = 0;
    const answers = [];

    activeTestQuestions.forEach((q, idx) => {
      let expected = [];
      try { expected = JSON.parse(q.dogru_cevap_json || '[]'); } catch { expected = []; }

      const checked = Array.from(document.querySelectorAll(`input[name="runner-q-${idx}"]:checked`))
        .map(el => el.value);
      const textInput = document.getElementById(`runner-text-${idx}`);
      const given = checked.length ? checked : (textInput && textInput.value.trim() ? [textInput.value.trim()] : []);

      answers.push({ soru_id: q.soru_id, given });

      if (expected.length > 0 && given.length > 0) {
        const expSet = new Set(expected.map(x => String(x).trim().toLowerCase()));
        const givSet = new Set(given.map(x => String(x).trim().toLowerCase()));
        const isExactMatch = expSet.size === givSet.size && [...expSet].every(x => givSet.has(x));
        if (isExactMatch) correctCount++;
      }
    });

    const total = activeTestQuestions.length || 1;
    const scorePercent = Math.round((correctCount / total) * 100);
    const summaryText = `${correctCount}/${total} Doğru (%${scorePercent})`;

    document.getElementById('runnerResultBox').innerHTML = `
      <div style="padding:14px; border-radius:12px; background:var(--success-bg); border:1px solid var(--success-border);">
        <strong>Test Tamamlandı: ${summaryText}</strong>
      </div>
    `;

    if (activeTestAssignmentId) {
      const user = App.getEffectiveUser();
      await App.apiCall({
        action: 'submitAssignment',
        odev_id: activeTestAssignmentId,
        ogrenci_kullanici_adi: user.kullanici_adi,
        ogrenci_cevabi_json: { summary: summaryText, score_percent: scorePercent, answers }
      });
      await App.apiCall({
        action: 'reviewAssignment',
        odev_id: activeTestAssignmentId,
        ogrenci_kullanici_adi: user.kullanici_adi,
        ogretmen_geri_bildirim: `Otomatik test sonucu: ${summaryText}`,
        puan: `%${scorePercent}`,
        onay_durumu: 'onaylandi'
      });
      await App.refreshAll();
    }
  }

  // ==================== 3. KELİME ÇALIŞMASI ====================
  function collectStudentWords() {
    const words = [];
    App.state.notes.forEach(n => {
      try {
        const arr = JSON.parse(n.ek_kelimeler_json || '[]');
        if (Array.isArray(arr)) {
          arr.forEach(w => {
            if (w) words.push({ word: String(w).trim(), source: n.konu_basligi || 'Ders Notu' });
          });
        }
      } catch {
        String(n.ek_kelimeler_json || '').split(',').forEach(w => {
          if (w.trim()) words.push({ word: w.trim(), source: n.konu_basligi || 'Ders Notu' });
        });
      }
    });
    return words;
  }

  function renderVocabStudio() {
    const list = collectStudentWords();
    const cardEl = document.getElementById('stuVocabCard');
    if (!cardEl) return;

    if (!list.length) {
      cardEl.innerHTML = `<p style="color:var(--muted); margin:0;">Ders notlarında henüz kelime listesi bulunmuyor.</p>`;
      return;
    }

    if (vocabIndex >= list.length) vocabIndex = 0;
    const item = list[vocabIndex];

    cardEl.innerHTML = `
      <div class="badge">Kart ${vocabIndex + 1} / ${list.length} • Kaynak: ${escapeHtml(item.source)}</div>
      <div style="font-size:2rem; font-weight:900; color:var(--primary-dark); margin:16px 0;">${escapeHtml(item.word)}</div>
      <div class="row-flex">
        <button class="btn-accent btn-sm" onclick="StudentModule.speakWord('${escapeAttr(item.word)}')">🔊 Sesli Dinle (TTS)</button>
        <button class="btn-secondary btn-sm" onclick="StudentModule.prevWord()">← Önceki</button>
        <button class="btn-primary btn-sm" onclick="StudentModule.nextWord()">Sonraki →</button>
      </div>
    `;
  }

  function nextWord() {
    const list = collectStudentWords();
    if (!list.length) return;
    vocabIndex = (vocabIndex + 1) % list.length;
    renderVocabStudio();
  }

  function prevWord() {
    const list = collectStudentWords();
    if (!list.length) return;
    vocabIndex = (vocabIndex - 1 + list.length) % list.length;
    renderVocabStudio();
  }

  function speakWord(text) {
    if (!('speechSynthesis' in window)) {
      return App.showToast('Tarayıcı sesli okuma desteği bulunamadı.');
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    window.speechSynthesis.speak(utter);
  }

  // ==================== 4. ÖDEVLERİM & HOCAYA SORU SOR ====================
  function renderStudentAssignments() {
    const div = document.getElementById('stuAssignmentsList');
    if (!div) return;

    const nonTest = App.state.assignments.filter(a => {
      const m = String(a.modul || '').toLowerCase();
      return !m.includes('test') && !m.includes('seviye') && !m.includes('placement');
    });

    const listToShow = nonTest.length ? nonTest : App.state.assignments;
    if (!listToShow.length) {
      div.innerHTML = `<div class="card"><p style="color:var(--muted); margin:0;">Henüz atanmış ödevin yok.</p></div>`;
      return;
    }

    div.innerHTML = listToShow.slice().reverse().map(a => {
      let promptText = '';
      try { promptText = JSON.parse(a.soru_veya_icerik_json).prompt || a.soru_veya_icerik_json; }
      catch { promptText = a.soru_veya_icerik_json || ''; }

      let prevAns = '';
      try { prevAns = JSON.parse(a.ogrenci_cevabi_json).response_text || a.ogrenci_cevabi_json; }
      catch { prevAns = a.ogrenci_cevabi_json || ''; }

      const isApproved = a.onay_durumu === 'onaylandi';

      return `
        <div class="card">
          <div class="row-flex">
            <strong>${escapeHtml(a.baslik)}</strong>
            <span class="badge">${escapeHtml(a.modul)}</span>
            <span class="badge">${escapeHtml(a.sinav_turu)}</span>
            <span class="badge">Durum: ${escapeHtml(a.durum)}</span>
          </div>
          <p style="margin:10px 0;"><strong>Yönerge:</strong> ${escapeHtml(promptText)}</p>

          <label>Yanıtın (Yazılı metin veya speaking notun/transkriptin)</label>
          <textarea id="stu-ans-${escapeAttr(a.odev_id)}" placeholder="Yanıtını buraya yaz...">${escapeHtml(prevAns)}</textarea>
          <div class="row-flex" style="margin-top:10px;">
            <button class="btn-primary btn-sm" onclick="StudentModule.submitHomework('${escapeAttr(a.odev_id)}')">Ödevi Teslim Et</button>
          </div>

          ${isApproved ? `
            <div style="margin-top:14px; padding:12px; border-radius:10px; background:var(--success-bg); border:1px solid var(--success-border);">
              <strong>Öğretmen Geri Bildirimi ${a.puan ? `• Puan: ${escapeHtml(String(a.puan))}` : ''}</strong>
              <div style="margin-top:4px; white-space:pre-wrap;">${escapeHtml(a.ogretmen_geri_bildirim || '')}</div>
            </div>
          ` : `
            <div style="margin-top:10px; font-size:0.82rem; color:var(--muted);">Geri bildirim öğretmen incelemesi ve onayından sonra burada görünür.</div>
          `}

          <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border);">
            <label style="margin-top:0;">Bu Görevle İlgili Hocaya Soru Sor / Anlamadığın Yeri Yaz</label>
            <div class="row-flex">
              <input type="text" id="stu-ask-${escapeAttr(a.odev_id)}" placeholder="Hocam şu kısımda takıldım..." style="flex:1; min-width:220px;" />
              <button class="btn-secondary btn-sm" onclick="StudentModule.askAboutItem('${escapeAttr(a.odev_id)}', 'stu-ask-${escapeAttr(a.odev_id)}')">Hocaya Sor</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  async function submitHomework(odevId) {
    const el = document.getElementById(`stu-ans-${odevId}`);
    const val = el ? el.value.trim() : '';
    if (!val) return App.showToast('Lütfen önce yanıtını yaz.');

    const user = App.getEffectiveUser();
    const res = await App.apiCall({
      action: 'submitAssignment',
      odev_id: odevId,
      ogrenci_kullanici_adi: user.kullanici_adi,
      ogrenci_cevabi_json: { response_text: val }
    });

    if (!res.ok) return App.showToast(res.error || 'Teslim sırasında hata oluştu.');
    App.showToast('Ödevin teslim edildi!');
    await App.refreshAll();
  }

  async function askAboutItem(refId, inputId) {
    const inputEl = document.getElementById(inputId);
    const text = inputEl ? inputEl.value.trim() : '';
    if (!text) return App.showToast('Lütfen soruyu yaz.');

    const user = App.getEffectiveUser();
    const res = await App.apiCall({
      action: 'askTeacher',
      ogrenci_kullanici_adi: user.kullanici_adi,
      ilgili_id: refId,
      soru_metni: text
    });

    if (!res.ok) return App.showToast(res.error || 'Soru gönderilemedi.');
    inputEl.value = '';
    App.showToast('Sorun öğretmenine iletildi.');
  }

  // ==================== 5. DERS NOTLARIM ====================
  function renderStudentNotes() {
    const div = document.getElementById('stuNotesList');
    if (!div) return;

    if (!App.state.notes.length) {
      div.innerHTML = `<div class="card"><p style="color:var(--muted); margin:0;">Henüz paylaşılan ders notu yok.</p></div>`;
      return;
    }

    div.innerHTML = App.state.notes.slice().reverse().map(n => `
      <div class="card">
        <div class="row-flex">
          <strong>${escapeHtml(n.konu_basligi)}</strong>
          <span class="badge">${escapeHtml(n.ders_tarihi)}</span>
        </div>
        <p style="margin:10px 0; white-space:pre-wrap;">${escapeHtml(n.not_icerigi)}</p>
        ${n.ek_kelimeler_json ? `<div style="font-size:0.86rem; color:var(--primary); font-weight:700;">Ders Kelimeleri: ${escapeHtml(String(n.ek_kelimeler_json))}</div>` : ''}
        <div style="margin-top:12px; padding-top:10px; border-top:1px solid var(--border);">
          <div class="row-flex">
            <input type="text" id="stu-note-ask-${escapeAttr(n.not_id)}" placeholder="Bu ders notu hakkında hocaya soru sor..." style="flex:1; min-width:220px;" />
            <button class="btn-secondary btn-sm" onclick="StudentModule.askAboutItem('${escapeAttr(n.not_id)}', 'stu-note-ask-${escapeAttr(n.not_id)}')">Hocaya Sor</button>
          </div>
        </div>
      </div>
    `).join('');
  }

  // ==================== YARDIMCILAR ====================
  function renderMediaBlock(raw) {
    const val = String(raw || '').trim();
    if (!val) return '';
    if (/^https?:\/\//i.test(val)) {
      if (/\.(mp3|wav|ogg|m4a)(\?|$)/i.test(val) || val.includes('drive.google.com')) {
        return `<div class="stage-passage"><strong>Kaynak / Medya Bağlantısı:</strong> <a href="${escapeAttr(val)}" target="_blank" rel="noopener">Bağlantıyı Aç</a></div>`;
      }
    }
    return `<div class="stage-passage">${escapeHtml(val)}</div>`;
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
    renderAll,
    startAssignmentTest,
    startPlacementSet,
    submitActiveTest,
    nextWord,
    prevWord,
    speakWord,
    submitHomework,
    askAboutItem
  };
})();
