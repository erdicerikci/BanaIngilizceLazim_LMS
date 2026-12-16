/* ==========================================================================
   Bana İngilizce Lazım LMS — Öğrenci Paneli Modülleri (student.js)
   ========================================================================== */

const StudentModule = (() => {
  let activeTest = null;
  let timerInterval = null;
  let remainingSeconds = 0;

  const speakingAnswers = {};
  const assignmentAudioAnswers = {};

  let mediaRecorder = null;
  let recordedChunks = [];

  function renderAll() {
    renderWorkspace();
    renderTestsList();
    renderVocabFlashcards();
    renderAssignments();
    renderNotes();
  }

  function renderWorkspace() {
    const effUser = App.getEffectiveUser();
    const myAssignments = getMyAssignments();
    const myNotes = getMyNotes();

    const completedCount = myAssignments.filter(a => a.durum === 'tamamlandi').length;
    const pendingCount = myAssignments.length - completedCount;

    const kpis = document.getElementById('stuWorkspaceKpis');
    if (kpis) {
      kpis.innerHTML = `
        <div class="card">
          <div class="stat-val" style="font-size:1.35rem;">@${escapeHtml(effUser?.kullanici_adi || '')}</div>
          <div class="stat-lbl">Kullanıcı Adım</div>
        </div>
        <div class="card">
          <div class="stat-val" style="font-size:1.45rem;">${escapeHtml(effUser?.hedef_sinav || '-')}</div>
          <div class="stat-lbl">Hedef Sınavım</div>
        </div>
        <div class="card">
          <div class="stat-val">${pendingCount}</div>
          <div class="stat-lbl">Bekleyen Görev</div>
        </div>
        <div class="card">
          <div class="stat-val">${completedCount}</div>
          <div class="stat-lbl">Tamamlanan Görev</div>
        </div>
      `;
    }

    const tasksBox = document.getElementById('stuNextTasks');
    if (tasksBox) {
      tasksBox.innerHTML = myAssignments.length
        ? myAssignments.slice(-4).reverse().map(a => `
            <div style="padding:9px 0; border-bottom:1px solid var(--border);">
              <strong>${escapeHtml(a.baslik)}</strong>
              <span class="badge">${escapeHtml(a.modul)}</span>
              <span class="badge">${escapeHtml(a.durum)}</span>
            </div>
          `).join('')
        : `<p style="color:var(--muted); margin:0;">Henüz atanmış göreviniz bulunmuyor.</p>`;
    }

    const notesBox = document.getElementById('stuLatestNotes');
    if (notesBox) {
      notesBox.innerHTML = myNotes.length
        ? myNotes.slice(-3).reverse().map(n => `
            <div style="padding:9px 0; border-bottom:1px solid var(--border);">
              <strong>${escapeHtml(n.konu_basligi)}</strong>
              <small style="color:var(--muted); display:block;">${escapeHtml(n.ders_tarihi || '')}</small>
            </div>
          `).join('')
        : `<p style="color:var(--muted); margin:0;">Henüz paylaşılan ders notu yok.</p>`;
    }
  }

  function getMyAssignments() {
    const eff = App.getEffectiveUser();
    if (!eff) return [];
    const uname = String(eff.kullanici_adi || '').toLowerCase();
    const grp = String(eff.grup_sinif || '').toLowerCase();

    return App.state.assignments.filter(a => {
      const target = String(a.hedef_kullanici_veya_grup || '').toLowerCase();
      return target === 'tumu' || target === uname || (grp && target === grp);
    });
  }

  function getMyNotes() {
    const eff = App.getEffectiveUser();
    if (!eff) return [];
    const uname = String(eff.kullanici_adi || '').toLowerCase();
    const grp = String(eff.grup_sinif || '').toLowerCase();

    return App.state.notes.filter(n => {
      const targetStu = String(n.ogrenci_kullanici_adi || '').toLowerCase();
      const targetGrp = String(n.grup_sinif || '').toLowerCase();
      return targetGrp === 'tumu' || targetStu === uname || (grp && targetGrp === grp);
    });
  }

  function renderTestsList() {
    const box = document.getElementById('stuTestList');
    if (!box) return;

    const assignedTests = getMyAssignments().filter(a => {
      try {
        const parsed = JSON.parse(a.soru_veya_icerik_json || '{}');
        return Array.isArray(parsed.question_ids) && parsed.question_ids.length > 0;
      } catch {
        return false;
      }
    });

    if (!assignedTests.length) {
      box.innerHTML = `
        <div class="card">
          <h3>Seviye Tespit & Testler</h3>
          <p style="color:var(--muted); margin:0;">Size atanmış aktif bir çevrimiçi test veya seviye tespit sınavı bulunmuyor.</p>
        </div>
      `;
      return;
    }

    box.innerHTML = assignedTests.map(t => {
      let meta = {};
      try { meta = JSON.parse(t.soru_veya_icerik_json || '{}'); } catch { meta = {}; }
      const duration = Number(meta.duration_min) || 30;
      const qCount = (meta.question_ids || []).length;
      const isDone = String(t.durum || '').toLowerCase() === 'tamamlandi';

      return `
        <div class="card">
          <div class="row-flex" style="justify-content:space-between;">
            <div>
              <strong>${escapeHtml(t.baslik)}</strong>
              <span class="badge">${escapeHtml(t.sinav_turu)}</span>
              <span class="badge">${qCount} Soru</span>
              <span class="badge">${duration} Dakika</span>
              <span class="badge">${isDone ? 'Tamamlandı' : 'Bekliyor'}</span>
            </div>
            ${isDone
              ? `<button type="button" class="btn-secondary btn-sm" disabled>Tamamlandı</button>`
              : `<button type="button" class="btn-primary btn-sm" onclick="StudentModule.startAssignedTest('${escapeAttr(t.odev_id)}')">Sınava Başla</button>`
            }
          </div>
          ${meta.prompt ? `<p style="margin:8px 0 0; color:var(--muted);">${escapeHtml(meta.prompt)}</p>` : ''}
        </div>
      `;
    }).join('');
  }

  function startAssignedTest(odevId) {
    const assignment = App.state.assignments.find(a => a.odev_id === odevId);
    if (!assignment) return;
    if (String(assignment.durum || '').toLowerCase() === 'tamamlandi') {
      return App.showToast('Bu sınav zaten tamamlanmış.');
    }

    let meta = {};
    try { meta = JSON.parse(assignment.soru_veya_icerik_json || '{}'); } catch { meta = {}; }

    const qIds = meta.question_ids || [];
    const questions = qIds.map(id => App.state.questions.find(q => q.soru_id === id)).filter(Boolean);

    if (!questions.length) {
      return App.showToast('Bu teste ait soru bulunamadı.');
    }

    activeTest = { assignment, questions, submitting: false };
    remainingSeconds = (Number(meta.duration_min) || 30) * 60;

    const submitBtn = document.querySelector('#stuActiveRunner button[onclick*="submitActiveTest"]');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Testi Bitir ve Gönder';
    }

    document.getElementById('stuActiveRunner').style.display = 'block';
    document.getElementById('runnerTitle').textContent = assignment.baslik;
    document.getElementById('runnerResultBox').innerHTML = '';

    renderRunnerQuestions();
    startTimer();
  }

  function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    updateTimerLabel();
    timerInterval = setInterval(() => {
      remainingSeconds--;
      updateTimerLabel();
      if (remainingSeconds <= 0) {
        clearInterval(timerInterval);
        App.showToast('Süre doldu, sınavınız gönderiliyor.');
        submitActiveTest();
      }
    }, 1000);
  }

  function updateTimerLabel() {
    const el = document.getElementById('runnerTimer');
    if (!el) return;
    const mins = Math.floor(Math.max(0, remainingSeconds) / 60);
    const secs = Math.max(0, remainingSeconds) % 60;
    el.textContent = `Kalan Süre: ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function renderRunnerQuestions() {
    const body = document.getElementById('runnerQuestionsBody');
    if (!body || !activeTest) return;

    body.innerHTML = activeTest.questions.map((q, idx) => {
      let opts = [];
      try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }

      const isSpeaking = String(q.beceri || '').toLowerCase().includes('speaking') ||
        String(q.soru_tipi || '').toLowerCase().includes('speaking') ||
        String(q.soru_tipi || '').toLowerCase().includes('konuşma');

      const savedAudio = speakingAnswers[q.soru_id];

      return `
        <div class="quiz-question-card" style="margin-bottom:20px; padding-bottom:14px; border-bottom:1px solid var(--border);">
          <div class="row-flex" style="margin-bottom:6px;">
            <strong>Soru ${idx + 1}.</strong>
            <span class="badge">${escapeHtml(q.beceri)}</span>
          </div>

          ${App.renderMediaPlayerHtml(q.ust_metin_veya_ses, false)}
          <p class="quiz-question-stem" style="margin:8px 0 10px; font-weight:500;">${escapeHtml(q.soru_kok || '')}</p>

          ${opts.length ? `
            <div class="options-list">
              ${opts.map((o, oIdx) => `
                <label class="option-item" style="cursor:pointer;">
                  <input type="radio" name="q_${escapeAttr(q.soru_id)}" value="${escapeAttr(o)}" id="opt_${idx}_${oIdx}" />
                  <span class="option-letter">${String.fromCharCode(65 + oIdx)}</span>
                  <span class="option-text">${escapeHtml(o)}</span>
                </label>
              `).join('')}
            </div>
          ` : ''}

          ${isSpeaking ? `
            <div style="margin-top:10px; padding:12px; border-radius:10px; background:var(--surface-sunk); border:1px solid var(--border);">
              <div class="row-flex">
                <button type="button" class="btn-accent btn-sm" onclick="StudentModule.toggleRecordAudio('question', '${escapeAttr(q.soru_id)}', this)">
                  🎙️ Sesimi Kaydet
                </button>
                <label class="btn-secondary btn-sm" style="cursor:pointer; margin:0;">
                  📁 MP3 / Ses Dosyası Ekle
                  <input type="file" accept="audio/*" style="display:none;" onchange="StudentModule.handleAudioFileUpload(event, 'question', '${escapeAttr(q.soru_id)}')" />
                </label>
              </div>
              <div id="q-audio-preview-${escapeAttr(q.soru_id)}" style="margin-top:8px;">
                ${savedAudio ? `${App.renderMediaPlayerHtml(savedAudio.dataUrl, true)}<small style="color:var(--muted);">Eklenen: ${escapeHtml(savedAudio.label)}</small>` : `<small style="color:var(--muted);">Henüz ses kaydı veya MP3 eklenmedi.</small>`}
              </div>
              <textarea id="q-txt-${escapeAttr(q.soru_id)}" rows="2" placeholder="İsterseniz kısa konuşma notu / transkript ekleyebilirsiniz..." style="margin-top:8px;"></textarea>
            </div>
          ` : `
            ${!opts.length ? `<textarea id="q-txt-${escapeAttr(q.soru_id)}" rows="3" placeholder="Yanıtınızı buraya yazın..."></textarea>` : ''}
          `}
        </div>
      `;
    }).join('');
  }

  async function toggleRecordAudio(scope, targetId, btnEl) {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      if (btnEl) btnEl.textContent = '🎙️ Sesimi Kaydet';
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return App.showToast('Tarayıcı ses kaydını desteklemiyor; telefonunuzdan MP3 ekleyebilirsiniz.');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunks = [];
      mediaRecorder = new MediaRecorder(stream);

      mediaRecorder.ondataavailable = e => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result;
          const label = `Mikrofon Kaydı (${Math.round(blob.size / 1024)} KB)`;
          storeAudioSelection(scope, targetId, dataUrl, label);
          App.showToast('Ses kaydı alındı.');
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorder.start();
      if (btnEl) btnEl.textContent = '⏹ Kaydı Durdur';
      App.showToast('Ses kaydı başladı...');
    } catch {
      App.showToast('Mikrofon izni verilmedi. İsterseniz MP3 dosyası ekleyebilirsiniz.');
    }
  }

  function handleAudioFileUpload(event, scope, targetId) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 6 * 1024 * 1024) {
      return App.showToast('Ses dosyası 6 MB altında olmalıdır.');
    }

    const reader = new FileReader();
    reader.onload = () => {
      storeAudioSelection(scope, targetId, reader.result, file.name);
      App.showToast(`"${file.name}" ses dosyası eklendi.`);
    };
    reader.readAsDataURL(file);
  }

  function storeAudioSelection(scope, targetId, dataUrl, label) {
    if (scope === 'question') {
      speakingAnswers[targetId] = { dataUrl, label };
      const box = document.getElementById(`q-audio-preview-${targetId}`);
      if (box) {
        box.innerHTML = `${App.renderMediaPlayerHtml(dataUrl, true)}<small style="color:var(--muted);">Eklenen: ${escapeHtml(label)}</small>`;
      }
    } else if (scope === 'assignment') {
      assignmentAudioAnswers[targetId] = { dataUrl, label };
      const box = document.getElementById(`asn-audio-preview-${targetId}`);
      if (box) {
        box.innerHTML = `${App.renderMediaPlayerHtml(dataUrl, true)}<small style="color:var(--muted);">Eklenen: ${escapeHtml(label)}</small>`;
      }
    }
  }

  async function submitActiveTest() {
    if (!activeTest || activeTest.submitting) return;
    activeTest.submitting = true;
    if (timerInterval) clearInterval(timerInterval);

    const submitBtn = document.querySelector('#stuActiveRunner button[onclick*="submitActiveTest"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Gönderiliyor...';
    }

    let correctCount = 0;
    let gradableCount = 0;
    const answers = [];

    activeTest.questions.forEach((q, qIdx) => {
      let correctList = [];
      try { correctList = JSON.parse(q.dogru_cevap_json || '[]'); } catch { correctList = []; }

      const checkedRadio = document.querySelector(`input[name="q_${CSS.escape(q.soru_id)}"]:checked`);
      const textInput = document.getElementById(`q-txt-${q.soru_id}`);
      const audioObj = speakingAnswers[q.soru_id];

      const chosenVal = checkedRadio
        ? checkedRadio.value
        : (textInput ? textInput.value.trim() : '');

      let isCorrect = null;
      if (correctList.length > 0) {
        gradableCount++;
        isCorrect = Boolean(chosenVal && correctList.some(c => String(c).trim().toLowerCase() === chosenVal.toLowerCase()));
        if (isCorrect) correctCount++;
      }

      answers.push({
        soru_no: qIdx + 1,
        soru_id: q.soru_id,
        beceri: q.beceri,
        soru_kok: q.soru_kok || '',
        cevap: chosenVal || '(Boş bırakıldı)',
        dogru_cevap: correctList.join(' | '),
        is_correct: isCorrect,
        has_audio: Boolean(audioObj?.dataUrl),
        audio_label: audioObj?.label || ''
      });
    });

    const pct = gradableCount ? Math.round((correctCount / gradableCount) * 100) : 0;
    const internalScoreSummary = gradableCount ? `%${pct} (${correctCount}/${gradableCount})` : 'Teslim Edildi';

    const effUser = App.getEffectiveUser();
    const res = await App.apiCall({
      action: 'submitAssignment',
      odev_id: activeTest.assignment.odev_id,
      ogrenci_kullanici_adi: effUser.kullanici_adi,
      puan: internalScoreSummary,
      ogrenci_cevabi_json: {
        response_text: `${answers.length} soru yanıtlandı.`,
        answers
      }
    });

    if (!res.ok) {
      activeTest.submitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Testi Bitir ve Gönder';
      }
      return App.showToast(res.error || 'Sınav gönderilemedi.');
    }

    if (submitBtn) {
      submitBtn.textContent = 'Gönderildi';
    }
    document.getElementById('stuActiveRunner').style.display = 'none';
    activeTest = null;

    App.showToast('Seviye tespit sınavınız öğretmen incelemesine gönderildi.');
    await App.refreshAll();
    App.openPanel('panel-stu-workspace');
  }

  function renderVocabFlashcards() {
    const box = document.getElementById('stuVocabCard');
    if (!box) return;

    const words = [];
    getMyNotes().forEach(n => {
      try {
        const arr = JSON.parse(n.ek_kelimeler_json || '[]');
        arr.forEach(w => { if (w && !words.includes(String(w))) words.push(String(w)); });
      } catch {
        String(n.ek_kelimeler_json || '').split(',').map(s => s.trim()).filter(Boolean).forEach(w => {
          if (!words.includes(w)) words.push(w);
        });
      }
    });

    box.innerHTML = words.length
      ? `<div class="row-flex">${words.map(w => `<span class="badge" style="padding:8px 14px; font-size:0.9rem;">🃏 ${escapeHtml(w)}</span>`).join('')}</div>`
      : `<p style="color:var(--muted); margin:0;">Henüz ders notlarından eklenmiş kelime kartı bulunmuyor.</p>`;
  }

  function renderAssignments() {
    const box = document.getElementById('stuAssignmentsList');
    if (!box) return;

    const list = getMyAssignments();
    if (!list.length) {
      box.innerHTML = `<div class="card"><p style="color:var(--muted); margin:0;">Henüz ödeviniz bulunmuyor.</p></div>`;
      return;
    }

    box.innerHTML = list.slice().reverse().map(a => {
      let promptText = '';
      try { promptText = JSON.parse(a.soru_veya_icerik_json).prompt || a.soru_veya_icerik_json; }
      catch { promptText = a.soru_veya_icerik_json || ''; }

      let prevText = '';
      let prevAudio = '';
      try {
        const parsed = JSON.parse(a.ogrenci_cevabi_json || '{}');
        prevText = parsed.response_text || '';
        prevAudio = parsed.audio_data_url || '';
      } catch {
        prevText = a.ogrenci_cevabi_json || '';
      }

      const isSpeakingTask = String(a.modul || '').toLowerCase().includes('speaking');

      return `
        <div class="card">
          <div class="row-flex">
            <strong>${escapeHtml(a.baslik)}</strong>
            <span class="badge">${escapeHtml(a.modul)}</span>
            <span class="badge">${escapeHtml(a.durum)}</span>
          </div>
          <p style="margin:8px 0;">${escapeHtml(promptText)}</p>

          ${isSpeakingTask ? `
            <div class="row-flex" style="margin:10px 0;">
              <button type="button" class="btn-accent btn-sm" onclick="StudentModule.toggleRecordAudio('assignment', '${escapeAttr(a.odev_id)}', this)">
                🎙️ Sesimi Kaydet
              </button>
              <label class="btn-secondary btn-sm" style="cursor:pointer; margin:0;">
                📁 MP3 / Ses Dosyası Ekle
                <input type="file" accept="audio/*" style="display:none;" onchange="StudentModule.handleAudioFileUpload(event, 'assignment', '${escapeAttr(a.odev_id)}')" />
              </label>
            </div>
            <div id="asn-audio-preview-${escapeAttr(a.odev_id)}">
              ${prevAudio ? App.renderMediaPlayerHtml(prevAudio, true) : ''}
            </div>
          ` : ''}

          <label>Yanıtınız</label>
          <textarea id="stu-ans-${escapeAttr(a.odev_id)}" rows="3" placeholder="Yanıtınızı buraya yazın...">${escapeHtml(prevText)}</textarea>
          <div style="margin-top:10px;">
            <button type="button" class="btn-primary btn-sm" onclick="StudentModule.submitAssignment('${escapeAttr(a.odev_id)}')">
              Teslim Et
            </button>
          </div>

          ${a.onay_durumu === 'onaylandi' && (a.ogretmen_geri_bildirim || a.puan) ? `
            <div style="margin-top:12px; padding:10px 12px; border-radius:10px; background:var(--success-bg); border:1px solid var(--success-border);">
              <div><strong>Öğretmen Geri Bildirimi:</strong> ${escapeHtml(a.ogretmen_geri_bildirim || '')}</div>
              ${a.puan ? `<div style="margin-top:4px;"><strong>Puan:</strong> ${escapeHtml(String(a.puan))}</div>` : ''}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  async function submitAssignment(odevId) {
    const effUser = App.getEffectiveUser();
    const text = document.getElementById(`stu-ans-${odevId}`)?.value.trim() || '';
    const audioObj = assignmentAudioAnswers[odevId];

    let audioDataUrl = audioObj?.dataUrl || '';
    const audioLabel = audioObj?.label || '';

    if (!text && !audioDataUrl) {
      return App.showToast('Lütfen bir yanıt yazın veya ses kaydı/MP3 ekleyin.');
    }

    if (audioDataUrl.length > 45000) {
      audioDataUrl = '';
      App.showToast('Ses dosyası boyutu hücre sınırını aştığı için ses kaydı doğrudan kaydedilemedi.');
    }

    const res = await App.apiCall({
      action: 'submitAssignment',
      odev_id: odevId,
      ogrenci_kullanici_adi: effUser.kullanici_adi,
      ogrenci_cevabi_json: {
        response_text: text,
        audio_data_url: audioDataUrl,
        audio_label: audioLabel
      }
    });

    if (!res.ok) return App.showToast(res.error || 'Teslim gönderilemedi.');
    App.showToast('Ödeviniz öğretmen incelemesine gönderildi.');
    await App.refreshAll();
  }

  function renderNotes() {
    const box = document.getElementById('stuNotesList');
    if (!box) return;

    const notes = getMyNotes();
    if (!notes.length) {
      box.innerHTML = `<div class="card"><p style="color:var(--muted); margin:0;">Henüz ders notu bulunmuyor.</p></div>`;
      return;
    }

    box.innerHTML = notes.slice().reverse().map(n => `
      <div class="card">
        <div class="row-flex">
          <strong>${escapeHtml(n.konu_basligi)}</strong>
          <span class="badge">${escapeHtml(n.ders_tarihi || '')}</span>
        </div>
        <p style="margin:8px 0 0; white-space:pre-wrap;">${escapeHtml(n.not_icerigi)}</p>
      </div>
    `).join('');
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
    startAssignedTest,
    submitActiveTest,
    toggleRecordAudio,
    handleAudioFileUpload,
    submitAssignment
  };
})();


