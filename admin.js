/* ==========================================================================
   Bana İngilizce Lazım LMS — Yönetici Paneli Modülleri (admin.js)
   ========================================================================== */

const AdminModule = (() => {
  let stageQuestions = [];
  let stageIndex = 0;
  let stageAnswerVisible = false;
  let stageMode = 'start';          // 'start' (açılış ekranı) | 'board' (soru)
  let stageSource = { kind: '', label: '' };
  let stageFilter = { exam: '', skill: '', type: '', level: '', shuffle: false, student: '' };
  let editingQuestionId = '';

  function renderAll() {
    populateStudentDropdowns();
    renderDashboard();
    renderInviteCodesTable();
    renderStudentsAndAnalytics();
    renderQuestionsPool();
    renderExamBuilder();
    renderAdminNotes();
    renderNoteFlashcardPreview();
    renderAdminAssignments();
    renderAsnMaterials();
    populateSettingsForm();
    if (typeof LessonPrep !== 'undefined') LessonPrep.renderIfIdle();
    if (typeof Documents !== 'undefined') Documents.renderIfIdle();
    if (profileState.username && document.getElementById('panel-adm-student-profile')?.classList.contains('active')) {
      renderStudentProfile();
    }
    if (typeof AdminUI !== 'undefined') AdminUI.afterRender();
  }

  function populateStudentDropdowns() {
    const students = App.state.users.filter(u => u.rol === 'ogrenci');

    const impSel = document.getElementById('impersonateSelect');
    if (impSel) {
      const currentVal = App.state.impersonatedStudent?.kullanici_adi || '';
      impSel.innerHTML = `<option value="">-- Kendi Yönetici Görünümüm --</option>` +
        students.map(s => `<option value="${escapeAttr(s.kullanici_adi)}" ${s.kullanici_adi === currentVal ? 'selected' : ''}>${escapeHtml(s.ad_soyad)} (@${escapeHtml(s.kullanici_adi)})</option>`).join('');
    }

    const noteStuSel = document.getElementById('admNoteStudent');
    if (noteStuSel) {
      const prev = noteStuSel.value;
      noteStuSel.innerHTML = `<option value="">-- Öğrenci Seçin --</option>` +
        students.map(s => `<option value="${escapeAttr(s.kullanici_adi)}">${escapeHtml(s.ad_soyad)} (@${escapeHtml(s.kullanici_adi)})</option>`).join('');
      if (prev) noteStuSel.value = prev;
    }

    const stageStuSel = document.getElementById('stageNoteStudent');
    if (stageStuSel) {
      const prev = stageStuSel.value;
      stageStuSel.innerHTML = `<option value="">-- Tüm Öğrenciler / Genel --</option>` +
        students.map(s => `<option value="${escapeAttr(s.kullanici_adi)}">${escapeHtml(s.ad_soyad)} (@${escapeHtml(s.kullanici_adi)})</option>`).join('');
      if (prev) stageStuSel.value = prev;
    }

    const groups = [...new Set(students.map(s => s.grup_sinif).filter(Boolean))];
    const targetOptionsHtml = `<option value="tumu">Tümü</option>` +
      groups.map(g => `<option value="${escapeAttr(g)}">Grup/Sınıf: ${escapeHtml(g)}</option>`).join('') +
      students.map(s => `<option value="${escapeAttr(s.kullanici_adi)}">Öğrenci: ${escapeHtml(s.ad_soyad)} (@${escapeHtml(s.kullanici_adi)})</option>`).join('');

    const asnTargetSel = document.getElementById('asnTarget');
    if (asnTargetSel) {
      const prev = asnTargetSel.value;
      asnTargetSel.innerHTML = targetOptionsHtml;
      if (prev) asnTargetSel.value = prev;
    }

    const examTargetSel = document.getElementById('onlineExamTarget');
    if (examTargetSel) {
      const prev = examTargetSel.value;
      examTargetSel.innerHTML = targetOptionsHtml;
      if (prev) examTargetSel.value = prev;
    }

    const autoTargetSel = document.getElementById('ebAutoTarget');
    if (autoTargetSel) {
      const prev = autoTargetSel.value || examTargetSel?.value;
      autoTargetSel.innerHTML = targetOptionsHtml;
      if (prev) autoTargetSel.value = prev;
    }

    const grpFilter = document.getElementById('analyticsGroupFilter');
    if (grpFilter) {
      const prev = grpFilter.value;
      grpFilter.innerHTML = `<option value="ALL">Tüm Gruplar / Öğrenciler</option>` +
        groups.map(g => `<option value="${escapeAttr(g)}">${escapeHtml(g)}</option>`).join('');
      if (prev) grpFilter.value = prev;
    }

    const detailSel = document.getElementById('detailStudentSelect');
    if (detailSel) {
      const prev = detailSel.value;
      detailSel.innerHTML = `<option value="">-- Öğrenci Seçin --</option>` +
        students.map(s => `<option value="${escapeAttr(s.kullanici_adi)}">${escapeHtml(s.ad_soyad)} (@${escapeHtml(s.kullanici_adi)})</option>`).join('');
      if (prev) detailSel.value = prev;
      renderStudentDetailBreakdown();
    }
  }

  function renderDashboard() {
    if (typeof AdminUI !== 'undefined') return; // Genel Kontrol artık adminui.js içinde çizilir
    const students = App.state.users.filter(u => u.rol === 'ogrenci');
    const pendingCodes = App.state.inviteCodes.filter(c => c.durum === 'bekliyor').length;
    const pendingReviews = App.state.assignments.filter(a => a.durum === 'tamamlandi' && a.onay_durumu !== 'onaylandi').length;

    const kpiBox = document.getElementById('admDashboardKpis');
    if (kpiBox) {
      kpiBox.innerHTML = `
        <div class="card kpi-colorful">
          <div class="stat-val">${students.length}</div>
          <div class="stat-lbl">Aktif Öğrenci</div>
        </div>
        <div class="card kpi-colorful">
          <div class="stat-val">${pendingCodes}</div>
          <div class="stat-lbl">Bekleyen Davet Kodu</div>
        </div>
        <div class="card kpi-colorful">
          <div class="stat-val">${App.state.questions.length}</div>
          <div class="stat-lbl">Soru Havuzu</div>
        </div>
        <div class="card kpi-colorful">
          <div class="stat-val">${pendingReviews}</div>
          <div class="stat-lbl">İnceleme Bekleyen Teslim</div>
        </div>
      `;
    }

    const actBox = document.getElementById('admRecentActivity');
    if (actBox) {
      const recent = App.state.assignments.slice(-5).reverse();
      actBox.innerHTML = recent.length
        ? recent.map(a => `
            <div style="padding:10px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:12px;">
              <div>
                <strong>${escapeHtml(a.baslik)}</strong>
                <span class="badge">${escapeHtml(a.modul)}</span>
                <span class="badge">Hedef: ${escapeHtml(a.hedef_kullanici_veya_grup)}</span>
              </div>
              <span class="badge">${escapeHtml(a.onay_durumu || a.durum)}</span>
            </div>
          `).join('')
        : `<p style="color:var(--muted); margin:0;">Henüz görev veya teslim hareketi yok.</p>`;
    }
  }

  function previewGeneratedUsername() {
    const fullName = document.getElementById('addStuFullName')?.value || '';
    const base = transliterateAscii(fullName) || 'ad_soyad';
    const previewEl = document.getElementById('addStuUsernamePreview');
    if (previewEl) previewEl.textContent = base;
  }

  async function generateStudentCode() {
    const fullName = document.getElementById('addStuFullName')?.value.trim() || '';
    const exam = document.getElementById('addStuExam')?.value || 'Genel İngilizce (A1-C1)';
    const group = document.getElementById('addStuGroup')?.value || 'Bireysel';

    if (!fullName) return App.showToast('Lütfen öğrencinin adını ve soyadını girin.');

    const res = await App.apiCall({
      action: 'generateInviteCode',
      ad_soyad: fullName,
      hedef_sinav: exam,
      grup_sinif: group
    });

    if (!res.ok) return App.showToast(res.error || 'Kod üretilemedi.');

    const box = document.getElementById('generatedCodeResult');
    if (box) {
      box.style.display = 'block';
      box.innerHTML = `
        <div><strong>Öğrenci:</strong> ${escapeHtml(res.data.ad_soyad)} (${escapeHtml(res.data.hedef_sinav)} · ${escapeHtml(res.data.grup_sinif)})</div>
        <div style="margin-top:4px;"><strong>Üretilen Kullanıcı Adı:</strong> <code>${escapeHtml(res.data.uretilen_kullanici_adi)}</code></div>
        <div style="margin-top:4px;"><strong>Giriş Kodu:</strong> <code style="font-size:1.1rem;">${escapeHtml(res.data.kod)}</code></div>
      `;
    }

    document.getElementById('addStuFullName').value = '';
    previewGeneratedUsername();
    App.showToast('Davet kodu ve kullanıcı adı oluşturuldu.');
    await App.refreshAll();
  }

  function renderInviteCodesTable() {
    const tbody = document.getElementById('inviteCodesTableBody');
    if (!tbody) return;

    if (!App.state.inviteCodes.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="color:var(--muted);">Henüz davet kodu üretilmemiş.</td></tr>`;
      return;
    }

    tbody.innerHTML = App.state.inviteCodes.slice().reverse().map(c => `
      <tr>
        <td><code>${escapeHtml(c.kod)}</code></td>
        <td>${escapeHtml(c.ad_soyad)}</td>
        <td><code>${escapeHtml(c.uretilen_kullanici_adi || '-')}</code></td>
        <td>${escapeHtml(c.hedef_sinav)}</td>
        <td><span class="badge">${escapeHtml(c.durum)}</span></td>
        <td>
          <button type="button" class="btn-danger btn-sm" onclick="AdminModule.deleteInviteCode('${escapeAttr(c.kod_id)}', '${escapeAttr(c.kod)}')">
            Kodu Sil
          </button>
        </td>
      </tr>
    `).join('');
  }

  async function deleteInviteCode(kodId, kod) {
    if (!confirm(`"${kod}" davet kodunu silmek istediğinize emin misiniz?`)) return;
    const res = await App.apiCall({ action: 'deleteInviteCode', kod_id: kodId });
    if (!res.ok) return App.showToast(res.error || 'Kod silinemedi.');
    App.showToast('Davet kodu silindi.');
    await App.refreshAll();
  }

  async function deleteStudentAccount(userId, fullName, username) {
    if (!confirm(`DİKKAT: ${fullName} (@${username}) adlı öğrenciyi sistemden kalıcı olarak silmek istediğinize emin misiniz?`)) return;
    const res = await App.apiCall({ action: 'deleteUser', id: userId });
    if (!res.ok) return App.showToast(res.error || 'Öğrenci silinemedi.');
    App.showToast(`${fullName} sistemden silindi.`);
    await App.refreshAll();
  }

  function renderStudentsAndAnalytics() {
    const students = App.state.users.filter(u => u.rol === 'ogrenci');
    const tbody = document.getElementById('studentsManageBody');
    const quickDelBody = document.getElementById('quickStudentsDeleteBody');

    const examOptions = [
      'Genel İngilizce (A1-C1)', 'YDS', 'YÖKDİL Fen', 'YÖKDİL Sağlık', 'YÖKDİL Sosyal', 'YDT',
      'IELTS', 'TOEFL', 'PTE', 'iTEP', 'iTEP Business', 'Linguaskill'
    ];

    if (quickDelBody) {
      quickDelBody.innerHTML = students.length ? students.map(s => `
        <tr>
          <td><button type="button" class="pf-link" onclick="AdminModule.openStudentProfile('${escapeAttr(s.kullanici_adi)}')">${escapeHtml(s.ad_soyad)}</button></td>
          <td><code>${escapeHtml(s.kullanici_adi)}</code></td>
          <td>${escapeHtml(s.hedef_sinav)}</td>
          <td><span class="badge">${escapeHtml(s.grup_sinif || 'Bireysel')}</span></td>
          <td>
            <button type="button" class="btn-danger btn-sm" onclick="AdminModule.deleteStudentAccount('${escapeAttr(s.id)}', '${escapeAttr(s.ad_soyad)}', '${escapeAttr(s.kullanici_adi)}')">
              Öğrenciyi Sil
            </button>
          </td>
        </tr>
      `).join('') : `<tr><td colspan="5" style="color:var(--muted);">Kayıtlı öğrenci bulunmuyor.</td></tr>`;
    }

    if (tbody) {
      tbody.innerHTML = students.length ? students.map(s => `
        <tr>
          <td><strong>${escapeHtml(s.ad_soyad)}</strong> <span class="badge">${escapeHtml(s.grup_sinif || 'Bireysel')}</span></td>
          <td><code>${escapeHtml(s.kullanici_adi)}</code></td>
          <td>
            <select id="stu-exam-${escapeAttr(s.id)}" style="width:auto; min-width:165px; padding:6px 8px;">
              ${(s.hedef_sinav && !examOptions.includes(s.hedef_sinav) ? [s.hedef_sinav, ...examOptions] : examOptions).map(ex => `<option value="${escapeAttr(ex)}" ${s.hedef_sinav === ex ? 'selected' : ''}>${escapeHtml(ex)}</option>`).join('')}
            </select>
          </td>
          <td><span class="badge">${escapeHtml(s.durum || 'aktif')}</span></td>
          <td>
            <div class="row-flex">
              <button type="button" class="btn-accent btn-sm" onclick="AdminModule.openStudentProfile('${escapeAttr(s.kullanici_adi)}')">
                📊 Profil
              </button>
              <button type="button" class="btn-primary btn-sm" onclick="AdminModule.updateStudentExam('${escapeAttr(s.id)}', '${escapeAttr(s.ad_soyad)}')">
                Sınavı Kaydet
              </button>
              <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.resetStudentPassword('${escapeAttr(s.id)}', '${escapeAttr(s.kullanici_adi)}')">
                Şifre Sıfırla
              </button>
              <button type="button" class="btn-accent btn-sm" onclick="App.impersonateStudent('${escapeAttr(s.kullanici_adi)}')">
                Öğrenci Gözüyle Gör
              </button>
              <button type="button" class="btn-danger btn-sm" onclick="AdminModule.deleteStudentAccount('${escapeAttr(s.id)}', '${escapeAttr(s.ad_soyad)}', '${escapeAttr(s.kullanici_adi)}')">
                Öğrenciyi Sil
              </button>
            </div>
          </td>
        </tr>
      `).join('') : `<tr><td colspan="5" style="color:var(--muted);">Kayıtlı öğrenci bulunmuyor.</td></tr>`;
    }

    const grpVal = document.getElementById('analyticsGroupFilter')?.value || 'ALL';
    const filteredStudents = grpVal === 'ALL'
      ? students
      : students.filter(s => s.grup_sinif === grpVal);

    const chartBox = document.getElementById('studentComparisonChart');
    if (chartBox) {
      chartBox.innerHTML = filteredStudents.length ? filteredStudents.map(s => {
        const stuAssignments = App.state.assignments.filter(a => {
          const t = String(a.hedef_kullanici_veya_grup || '').toLowerCase();
          return t === 'tumu' || t === String(s.kullanici_adi).toLowerCase() || (s.grup_sinif && t === String(s.grup_sinif).toLowerCase());
        });
        const done = stuAssignments.filter(a => a.durum === 'tamamlandi').length;
        const pct = stuAssignments.length ? Math.round((done / stuAssignments.length) * 100) : 0;

        return `
          <div style="margin-bottom:12px;">
            <div style="display:flex; justify-content:space-between; font-size:0.88rem; margin-bottom:4px;">
              <span><button type="button" class="pf-link" onclick="AdminModule.openStudentProfile('${escapeAttr(s.kullanici_adi)}')"><strong>${escapeHtml(s.ad_soyad)}</strong></button> (@${escapeHtml(s.kullanici_adi)}) · <em>${escapeHtml(s.hedef_sinav)}</em></span>
              <span>${done}/${stuAssignments.length} (%${pct})</span>
            </div>
            <div style="height:10px; background:var(--surface-sunk); border-radius:999px; overflow:hidden; border:1px solid var(--border);">
              <div style="width:${pct}%; height:100%; background:var(--primary);"></div>
            </div>
          </div>
        `;
      }).join('') : `<p style="color:var(--muted); margin:0;">Filtreye uygun öğrenci bulunamadı.</p>`;
    }
  }

  async function updateStudentExam(userId, fullName) {
    const sel = document.getElementById(`stu-exam-${userId}`);
    const newExam = sel?.value;
    if (!newExam) return;

    const confirmed = confirm(
      `DİKKAT: ${fullName} adlı öğrencinin hedef sınavını "${newExam}" olarak değiştirmek istediğinize emin misiniz?`
    );
    if (!confirmed) return;

    const res = await App.apiCall({
      action: 'updateUser',
      id: userId,
      updates: { hedef_sinav: newExam }
    });

    if (!res.ok) return App.showToast(res.error || 'Hedef sınav güncellenemedi.');
    App.showToast(`${fullName} için hedef sınav "${newExam}" olarak güncellendi.`);
    await App.refreshAll();
  }

  async function resetStudentPassword(userId, username) {
    const newPass = prompt(`${username} için GEÇİCİ şifre girin (en az 6 karakter). Öğrenci ilk girişte kendi şifresini belirleyecek:`);
    if (!newPass) return;
    if (newPass.length < 6) return App.showToast('Şifre en az 6 karakter olmalıdır.');

    const hash = await App.sha256(newPass);
    const res = await App.apiCall({
      action: 'resetStudentPassword',
      id: userId,
      yeni_sifre_hash: hash
    });

    if (!res.ok) return App.showToast(res.error || 'Şifre sıfırlanamadı.');
    App.showToast(`${username} için geçici şifre tanımlandı; ilk girişte değiştirmesi istenecek.`);
  }

  function estimateCefrFromPct(pct) {
    if (pct >= 88) return 'C1 (İleri Düzey)';
    if (pct >= 72) return 'B2 (Üst Orta)';
    if (pct >= 52) return 'B1 (Orta Düzey)';
    if (pct >= 30) return 'A2 (Temel Üstü)';
    return 'A1 (Başlangıç)';
  }

  function buildPlacementReportHtml(assignment, parsedAns) {
    const answers = Array.isArray(parsedAns?.answers) ? parsedAns.answers : [];
    const isPlacement = String(assignment?.modul || '').toLowerCase().includes('seviye tespit') ||
      String(assignment?.modul || '').toLowerCase().includes('placement');

    if (!answers.length) return '';

    const gradable = answers.filter(x => x.is_correct === true || x.is_correct === false);
    const correct = answers.filter(x => x.is_correct === true).length;
    const pct = gradable.length ? Math.round((correct / gradable.length) * 100) : 0;
    const estLevel = estimateCefrFromPct(pct);

    const skillMap = {};
    answers.forEach(item => {
      const sk = item.beceri || 'Genel';
      if (!skillMap[sk]) skillMap[sk] = { total: 0, ok: 0, graded: 0 };
      skillMap[sk].total++;
      if (item.is_correct === true || item.is_correct === false) {
        skillMap[sk].graded++;
        if (item.is_correct === true) skillMap[sk].ok++;
      }
    });

    const skillBadges = Object.keys(skillMap).map(sk => {
      const s = skillMap[sk];
      const label = s.graded ? `${sk}: ${s.ok}/${s.graded}` : `${sk}: ${s.total} soru`;
      return `<span class="badge">${escapeHtml(label)}</span>`;
    }).join('');

    return `
      <div style="margin-top:12px; padding:14px; border-radius:12px; background:var(--surface-sunk); border:1px solid var(--border);">
        <div class="row-flex" style="justify-content:space-between; margin-bottom:8px;">
          <strong>${isPlacement ? '📊 Seviye Tespit Raporu' : '📋 Practice Test Raporu'}</strong>
          <div>
            ${gradable.length ? `<span class="badge">Doğruluk: %${pct} (${correct}/${gradable.length})</span>` : ''}
            ${isPlacement && gradable.length ? `<span class="badge">Tahmini Seviye: ${escapeHtml(estLevel)}</span>` : ''}
          </div>
        </div>
        <div class="row-flex" style="margin-bottom:10px;">${skillBadges}</div>
        <div style="max-height:340px; overflow-y:auto; background:var(--surface); padding:8px 12px; border-radius:8px; border:1px solid var(--border);">
          ${answers.map((item, idx) => {
            const qNum = item.soru_no || (idx + 1);
            const statusBadge = item.is_correct === true
              ? '<span class="badge">✅ Doğru</span>'
              : (item.is_correct === false ? '<span class="badge">❌ Yanlış</span>' : '<span class="badge">📝 İnceleme</span>');
            return `
              <div style="padding:8px 0; border-bottom:1px solid var(--border); font-size:0.86rem;">
                <div class="row-flex" style="justify-content:space-between;">
                  <div><strong>Soru ${qNum}</strong> <span class="badge">${escapeHtml(item.beceri || '')}</span></div>
                  ${statusBadge}
                </div>
                ${item.soru_kok ? `<div style="margin-top:4px; color:var(--muted);">${escapeHtml(item.soru_kok)}</div>` : ''}
                <div style="margin-top:4px;"><strong>Öğrenci Seçimi:</strong> ${escapeHtml(item.cevap || '-')}</div>
                ${item.dogru_cevap ? `<div style="font-size:0.8rem; color:var(--muted);">Doğru Yanıt: ${escapeHtml(item.dogru_cevap)}</div>` : ''}
                ${item.audio_data_url ? App.renderMediaPlayerHtml(item.audio_data_url, true) : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderStudentDetailBreakdown() {
    // Eski satır içi detay yerine artık ayrı "Öğrenci Profili" sayfası kullanılıyor.
    const box = document.getElementById('studentDetailBreakdown');
    if (box) box.innerHTML = '';
  }

  function selectMediaKind(kind) {
    const hidden = document.getElementById('qMediaKind');
    if (hidden) hidden.value = kind;

    document.querySelectorAll('.media-tab-btn').forEach(btn => {
      btn.className = btn.dataset.kind === kind ? 'btn-primary btn-sm media-tab-btn' : 'btn-secondary btn-sm media-tab-btn';
    });

    const lbl = document.getElementById('qPassageLabel');
    const ta = document.getElementById('qPassage');
    if (!ta) return;

    if (kind.includes('Ses')) {
      if (lbl) lbl.textContent = 'Ses / MP3 Bağlantısı (Google Drive veya Doğrudan MP3 URL)';
      ta.placeholder = 'Google Drive paylaşım bağlantısı veya MP3 URL yapıştırın...';
    } else if (kind.includes('Görsel')) {
      if (lbl) lbl.textContent = 'Görsel Bağlantısı (Google Drive Görsel Linki veya Resim URL)';
      ta.placeholder = 'Görsel URL yapıştırın (https://...)';
    } else if (kind.includes('Video')) {
      if (lbl) lbl.textContent = 'Video Bağlantısı (YouTube, Google Drive Video veya MP4 URL)';
      ta.placeholder = 'Video URL yapıştırın (YouTube veya Drive video linki)';
    } else {
      if (lbl) lbl.textContent = 'Metin / Okuma Parçası';
      ta.placeholder = 'Okuma parçasını veya yönerge metnini buraya yazın...';
    }

    previewQuestionMedia();
  }

  function previewQuestionMedia() {
    const box = document.getElementById('qMediaLivePreview');
    const kind = document.getElementById('qMediaKind')?.value || 'Okuma Parçası';
    const raw = document.getElementById('qPassage')?.value.trim() || '';
    if (!box) return;

    if (!raw) {
      box.innerHTML = '';
      return;
    }
    const formatted = raw.startsWith('[') ? raw : `[${kind}] ${raw}`;
    box.innerHTML = App.renderMediaPlayerHtml(formatted, true);
  }

  function addOptionRow(value = '') {
    const container = document.getElementById('optionsContainer');
    if (!container) return;

    const idx = container.children.length;
    const letter = String.fromCharCode(65 + idx);
    const row = document.createElement('div');
    row.className = 'row-flex';
    row.style.marginTop = '6px';
    row.innerHTML = `
      <span class="badge">${letter})</span>
      <input type="text" class="q-option-input" value="${escapeAttr(value)}" placeholder="${letter} şıkkı..." style="flex:1;" />
      <button type="button" class="btn-secondary btn-sm" onclick="AdminUI.wzOptRemove(this)">✕</button>
    `;
    container.appendChild(row);
  }

  function resetQuestionForm() {
    ['qTopic', 'qOutcome', 'qPassage', 'qStem', 'qTextAnswer', 'qExplanation', 'qSourceNote'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const prev = document.getElementById('qMediaLivePreview');
    if (prev) prev.innerHTML = '';

    const optBox = document.getElementById('optionsContainer');
    if (optBox) {
      optBox.innerHTML = '';
      addOptionRow('');
      addOptionRow('');
      addOptionRow('');
      addOptionRow('');
    }
  }

  function collectQuestionFromForm() {
    const exam = document.getElementById('qExam')?.value || 'Genel İngilizce (A1-C1)';
    const skill = document.getElementById('qSkill')?.value || 'Grammar & Vocabulary';
    const qType = document.getElementById('qType')?.value || 'Çoktan Seçmeli (Tek Cevap)';
    const cefr = document.getElementById('qCefr')?.value || 'B1';
    const topic = document.getElementById('qTopic')?.value.trim() || '';
    const outcome = document.getElementById('qOutcome')?.value.trim() || '';
    const mediaKind = document.getElementById('qMediaKind')?.value || 'Okuma Parçası';
    const rawMedia = document.getElementById('qPassage')?.value.trim() || '';
    const stem = document.getElementById('qStem')?.value.trim() || '';
    const textAns = document.getElementById('qTextAnswer')?.value.trim() || '';
    const explanation = document.getElementById('qExplanation')?.value.trim() || '';
    const kaynak = document.getElementById('qSource')?.value || '';
    const kaynakNotu = document.getElementById('qSourceNote')?.value.trim() || '';

    const options = Array.from(document.querySelectorAll('.q-option-input'))
      .map(inp => inp.value.trim())
      .filter(Boolean);

    const combinedMedia = rawMedia
      ? (rawMedia.startsWith('[') ? rawMedia : `[${mediaKind}] ${rawMedia}`)
      : '';

    const levelTopic = topic ? `${cefr} - ${topic}` : cefr;
    const correctList = textAns ? textAns.split('|').map(s => s.trim()).filter(Boolean) : [];

    return {
      kaynak: kaynak,
      kaynak_notu: kaynakNotu,
      sinav_turu: exam,
      beceri: skill,
      soru_tipi: qType,
      seviye_konu: levelTopic,
      kazanim: outcome,
      ust_metin_veya_ses: combinedMedia,
      soru_kok: stem,
      secenekler_json: JSON.stringify(options),
      dogru_cevap_json: JSON.stringify(correctList),
      aciklama: explanation
    };
  }

  function setEditBanner() {
    const b = document.getElementById('wzEditBanner');
    const title = document.getElementById('wzTitle');
    const save = document.getElementById('wzSave');
    if (b) {
      b.style.display = editingQuestionId ? 'flex' : 'none';
      const id = document.getElementById('wzEditId');
      if (id) id.textContent = editingQuestionId;
    }
    if (title) title.textContent = editingQuestionId ? 'Soruyu Düzenle' : 'Soru Ekle';
    if (save) save.textContent = editingQuestionId ? '✓ Değişiklikleri Kaydet' : '✓ Havuzda Kaydet';
  }

  function ensureSelectValue(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    if (value && !Array.from(el.options).some(o => o.value === value)) {
      const o = document.createElement('option');
      o.value = value; o.textContent = value;
      el.appendChild(o);
    }
    if (value) el.value = value;
  }

  async function editQuestion(soruId) {
    await App.ensureFull([soruId]);
    const q = App.state.questions.find(x => String(x.soru_id) === String(soruId));
    if (!q) return App.showToast('Soru bulunamadı.');
    editingQuestionId = String(q.soru_id);
    resetQuestionForm();

    ensureSelectValue('qExam', q.sinav_turu);
    ensureSelectValue('qSkill', q.beceri);
    ensureSelectValue('qType', q.soru_tipi);
    const lt = String(q.seviye_konu || '');
    const sep = lt.indexOf(' - ');
    const cefr = sep >= 0 ? lt.slice(0, sep).trim() : lt.trim();
    const topic = sep >= 0 ? lt.slice(sep + 3).trim() : '';
    ensureSelectValue('qCefr', cefr);
    document.getElementById('qTopic').value = topic;
    document.getElementById('qOutcome').value = q.kazanim || '';
    document.getElementById('qPassage').value = q.ust_metin_veya_ses || '';
    document.getElementById('qStem').value = q.soru_kok || '';
    document.getElementById('qExplanation').value = q.aciklama || '';
    const qs_ = document.getElementById('qSource'); if (qs_) qs_.value = q.kaynak || '';
    const qn_ = document.getElementById('qSourceNote'); if (qn_) qn_.value = q.kaynak_notu || '';

    let opts = [], ans = [];
    try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
    try { ans = JSON.parse(q.dogru_cevap_json || '[]'); } catch { ans = []; }
    const box = document.getElementById('optionsContainer');
    if (box) {
      box.innerHTML = '';
      (Array.isArray(opts) && opts.length ? opts : ['', '']).forEach(o => addOptionRow(String(o)));
    }
    document.getElementById('qTextAnswer').value = (Array.isArray(ans) ? ans : []).join(' | ');
    previewQuestionMedia();

    setEditBanner();
    AdminUI.wzGo(1);
    showQuestionEditor(false);
  }

  function cancelEditQuestion() {
    closeQuestionEditor();
  }

  async function saveQuestionToPool() {
    const q = collectQuestionFromForm();
    if (!q.soru_kok && !q.ust_metin_veya_ses) {
      return App.showToast('Soru kökü veya üst içerik/bağlantı girilmelidir.');
    }

    if (editingQuestionId) {
      const editedId = editingQuestionId;
      const res = await App.apiCall({ action: 'updateQuestion', soru_id: editedId, updates: q });
      if (!res.ok) return App.showToast(res.error || 'Soru güncellenemedi.');
      App.showToast('Soru güncellendi.');
      editingQuestionId = '';
      resetQuestionForm();
      setEditBanner();
      await App.refreshAll();
      hideQuestionEditor();
      // Önizlemeden gelindiyse aynı soruya geri dön
      if (qp.returnTo === editedId) openQuestionPreview(editedId);
      qp.returnTo = '';
      return;
    }

    const res = await App.apiCall({ action: 'addQuestion', question: q });
    if (!res.ok) return App.showToast(res.error || 'Soru kaydedilemedi.');

    App.showToast('Soru havuza eklendi. Yeni soruyu yazabilir veya pencereyi kapatabilirsiniz.');
    resetQuestionForm();
    await App.refreshAll();
    editorSnapshot = editorState();
  }

  function parseJsonSafe(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return null;
    return JSON.parse(clean);
  }

  function fillFormFromJson() {
    try {
      const parsed = parseJsonSafe(document.getElementById('jsonPasteBox')?.value);
      const item = Array.isArray(parsed) ? parsed[0] : parsed;
      if (!item || typeof item !== 'object') return App.showToast('Geçerli bir JSON nesnesi girin.');

      if (item.sinav_turu) document.getElementById('qExam').value = item.sinav_turu;
      if (item.beceri) document.getElementById('qSkill').value = item.beceri;
      if (item.soru_tipi) document.getElementById('qType').value = item.soru_tipi;
      if (item.kazanim) document.getElementById('qOutcome').value = item.kazanim;
      if (item.ust_metin_veya_ses) {
        document.getElementById('qPassage').value = item.ust_metin_veya_ses;
        previewQuestionMedia();
      }
      if (item.soru_kok) document.getElementById('qStem').value = item.soru_kok;
      if (item.aciklama) document.getElementById('qExplanation').value = item.aciklama;

      const opts = Array.isArray(item.secenekler)
        ? item.secenekler
        : (Array.isArray(item.secenekler_json) ? item.secenekler_json
          : (typeof item.secenekler_json === 'string' ? JSON.parse(item.secenekler_json || '[]') : []));

      const rawAns = Array.isArray(item.dogru_cevap)
        ? item.dogru_cevap
        : (Array.isArray(item.dogru_cevap_json) ? item.dogru_cevap_json
          : (typeof item.dogru_cevap_json === 'string' ? JSON.parse(item.dogru_cevap_json || '[]') : []));
      const cleaned = App.stripOptionLetters(opts, rawAns);
      const ans = cleaned.changed ? cleaned.answers : rawAns;

      const optBox = document.getElementById('optionsContainer');
      if (optBox && Array.isArray(cleaned.opts) && cleaned.opts.length) {
        optBox.innerHTML = '';
        cleaned.opts.forEach(o => addOptionRow(String(o)));
      }
      if (Array.isArray(ans) && ans.length) {
        document.getElementById('qTextAnswer').value = ans.join(' | ');
      }

      App.showToast('JSON verisi forma aktarıldı.');
    } catch (err) {
      App.showToast('JSON ayrıştırma hatası: ' + err.message);
    }
  }

  async function bulkImportJsonQuestions() {
    try {
      const parsed = parseJsonSafe(document.getElementById('jsonPasteBox')?.value);
      const list = Array.isArray(parsed) ? parsed : (parsed ? [parsed] : []);
      if (!list.length) return App.showToast('Aktarılacak soru bulunamadı.');
      const defSrc = document.getElementById('jsonSourceDefault')?.value || '';
      if (defSrc) list.forEach(q => { if (q && typeof q === 'object' && !q.kaynak) q.kaynak = defSrc; });

      const res = await App.apiCall({ action: 'bulkAddQuestions', questions: list });
      if (!res.ok) return App.showToast(res.error || 'Toplu aktarım başarısız.');

      document.getElementById('jsonPasteBox').value = '';
      App.showToast(`${res.count || list.length} soru havuza aktarıldı. Medya eklemek için listeden seçip "Medya ekle"yi kullanın.`);
      await App.refreshAll();
      hideQuestionEditor();
      App.openPanel('panel-adm-pool');
      const mf = document.getElementById('poolFilterMedia');
      if (mf) { mf.value = 'none'; renderQuestionsPool(); }
    } catch (err) {
      App.showToast('JSON hatası: ' + err.message);
    }
  }

  /* ======================================================================
     SORU MEDYA EDİTÖRÜ (JSON ile eklenmiş sorulara ses/görsel/video/metin ekleme)
     ====================================================================== */
  const MEDIA_TYPE_INFO = {
    audio: { icon: '🎧', label: 'Ses' },
    image: { icon: '🖼️', label: 'Görsel' },
    video: { icon: '🎬', label: 'Video' },
    link: { icon: '🔗', label: 'Bağlantı' },
    text: { icon: '📄', label: 'Metin' }
  };

  const mediaEditor = { ids: [], items: [], mode: 'degistir', kind: 'Okuma Parçası' };

  function mediaTypesOfQuestion(q) {
    if (q._lite) return (q._ms || []).map(x => x[0]);
    return App.splitMedia(q.ust_metin_veya_ses).map(part => App.mediaTypeOf(part));
  }

  function mediaChipsHtml(q) {
    if (q._lite) {
      const ms = q._ms || [];
      if (!ms.length) return '<span class="me-chip me-chip-empty">Medya yok</span>';
      return ms.map(([type, txt]) => {
        const info = MEDIA_TYPE_INFO[type] || MEDIA_TYPE_INFO.text;
        const short = type === 'text' ? txt.slice(0, 42) + (txt.length > 42 ? '…' : '') : '';
        return `<span class="me-chip me-chip-${type}">${info.icon} ${info.label}${short ? ': ' + escapeHtml(short) : ''}</span>`;
      }).join('');
    }
    const parts = App.splitMedia(q.ust_metin_veya_ses);
    if (!parts.length) return '<span class="me-chip me-chip-empty">Medya yok</span>';
    return parts.map(part => {
      const type = App.mediaTypeOf(part);
      const info = MEDIA_TYPE_INFO[type] || MEDIA_TYPE_INFO.text;
      const content = App.mediaContentOf(part);
      const short = type === 'text' ? content.replace(/\s+/g, ' ').slice(0, 42) + (content.length > 42 ? '…' : '') : '';
      return `<span class="me-chip me-chip-${type}" title="${escapeAttr(content.slice(0, 300))}">${info.icon} ${info.label}${short ? ': ' + escapeHtml(short) : ''}</span>`;
    }).join('');
  }

  async function openMediaEditor(ids) {
    const list = (ids || []).filter(Boolean);
    if (!list.length) return App.showToast('Önce en az bir soru seçin.');
    if (list.length === 1) await App.ensureFull(list);

    mediaEditor.ids = list;
    mediaEditor.kind = 'Okuma Parçası';
    const single = list.length === 1;

    if (single) {
      const q = App.state.questions.find(x => x.soru_id === list[0]);
      mediaEditor.items = App.splitMedia(q?.ust_metin_veya_ses);
      mediaEditor.mode = 'degistir';
    } else {
      mediaEditor.items = [];
      mediaEditor.mode = 'ekle';
    }

    const q0 = single ? App.state.questions.find(x => x.soru_id === list[0]) : null;
    document.getElementById('meSubtitle').textContent = single
      ? `${list[0]} · ${(q0?.soru_kok || '(Üst içerik sorusu)').slice(0, 90)}`
      : `${list.length} soruya aynı medya uygulanacak (ör. ortak bir okuma metni veya dinleme kaydı).`;
    document.getElementById('meListTitle').textContent = single ? 'Bu sorunun medyası' : 'Eklenecek medya';
    document.getElementById('meModeBox').style.display = single ? 'none' : 'grid';
    const radios = document.querySelectorAll('input[name="meMode"]');
    radios.forEach(r => { r.checked = r.value === mediaEditor.mode; });

    document.getElementById('meDraft').value = '';
    document.getElementById('meDraftPreview').innerHTML = '';
    meSelectKind('Okuma Parçası');
    renderMediaEditorItems();
    updateMediaEditorSaveLabel();
    document.getElementById('mediaEditorModal').style.display = 'flex';
  }

  function openMediaEditorForSelected() {
    const ids = Array.from(document.querySelectorAll('.pool-row-check:checked')).map(cb => cb.value);
    openMediaEditor(ids);
  }

  function closeMediaEditor() {
    const modal = document.getElementById('mediaEditorModal');
    if (modal) modal.style.display = 'none';
    // Açık ses oynatıcılarını durdur
    modal?.querySelectorAll('audio, video').forEach(el => { try { el.pause(); } catch { /* yoksay */ } });
    const items = document.getElementById('meItems');
    if (items) items.innerHTML = '';
  }

  function meSelectKind(kind) {
    mediaEditor.kind = kind;
    document.querySelectorAll('.me-kind-btn').forEach(btn => {
      btn.className = (btn.dataset.kind === kind ? 'btn-primary' : 'btn-secondary') + ' btn-sm me-kind-btn';
    });
    const lbl = document.getElementById('meDraftLabel');
    const ta = document.getElementById('meDraft');
    if (kind.includes('Ses')) {
      lbl.textContent = 'Ses / MP3 Bağlantısı (Google Drive veya doğrudan MP3 URL)';
      ta.placeholder = 'Google Drive paylaşım bağlantısı veya MP3 URL yapıştırın...';
    } else if (kind.includes('Görsel')) {
      lbl.textContent = 'Görsel Bağlantısı (Google Drive görsel linki veya resim URL)';
      ta.placeholder = 'Görsel URL yapıştırın (https://...)';
    } else if (kind.includes('Video')) {
      lbl.textContent = 'Video Bağlantısı (YouTube, Google Drive video veya MP4 URL)';
      ta.placeholder = 'Video URL yapıştırın (YouTube veya Drive video linki)';
    } else {
      lbl.textContent = 'Metin / Okuma Parçası';
      ta.placeholder = 'Okuma parçasını veya yönerge metnini yazın...';
    }
    meDraftChanged();
  }

  function formatDraftMedia() {
    const raw = document.getElementById('meDraft')?.value.trim() || '';
    if (!raw) return '';
    return raw.startsWith('[') ? raw : `[${mediaEditor.kind}] ${raw}`;
  }

  function meDraftChanged() {
    const box = document.getElementById('meDraftPreview');
    if (!box) return;
    const formatted = formatDraftMedia();
    box.innerHTML = formatted ? App.renderMediaPlayerHtml(formatted, true) : '';
  }

  function meAddItem() {
    const formatted = formatDraftMedia();
    if (!formatted) return App.showToast('Önce bir bağlantı veya metin girin.');

    // Ses / görsel / video bir bağlantı olmalı; metin serbest
    const kindName = (formatted.match(/^\[([^\]]+)\]/) || [])[1] || '';
    if (/ses|görsel|video/i.test(kindName) && !/^https?:\/\//i.test(App.mediaContentOf(formatted))) {
      return App.showToast('Geçerli bir bağlantı girin (https:// ile başlamalı).');
    }
    if (formatted.includes(App.MEDIA_SEP.trim())) return App.showToast('Metin içinde "<<<MEDYA>>>" ifadesi kullanılamaz.');

    if (mediaEditor.items.includes(formatted)) return App.showToast('Bu medya listede zaten var.');
    mediaEditor.items.push(formatted);
    document.getElementById('meDraft').value = '';
    document.getElementById('meDraftPreview').innerHTML = '';
    renderMediaEditorItems();
    updateMediaEditorSaveLabel();
  }

  function meRemoveItem(index) {
    mediaEditor.items.splice(index, 1);
    renderMediaEditorItems();
    updateMediaEditorSaveLabel();
  }

  function meMoveItem(index, dir) {
    const j = index + dir;
    if (j < 0 || j >= mediaEditor.items.length) return;
    const arr = mediaEditor.items;
    [arr[index], arr[j]] = [arr[j], arr[index]];
    renderMediaEditorItems();
  }

  function meSetMode(mode) {
    mediaEditor.mode = mode;
    updateMediaEditorSaveLabel();
  }

  function renderMediaEditorItems() {
    const box = document.getElementById('meItems');
    if (!box) return;
    const single = mediaEditor.ids.length === 1;

    if (!mediaEditor.items.length) {
      box.innerHTML = `<p class="pf-muted" style="margin:0 0 12px;">${single ? 'Bu sorunun henüz medyası yok.' : 'Henüz eklenecek medya yok.'} Aşağıdan ekleyin.</p>`;
      return;
    }

    box.innerHTML = mediaEditor.items.map((item, i) => {
      const type = App.mediaTypeOf(item);
      const info = MEDIA_TYPE_INFO[type] || MEDIA_TYPE_INFO.text;
      return `
        <div class="me-item">
          <div class="me-item-head">
            <span class="me-chip me-chip-${type}">${info.icon} ${info.label}</span>
            <div class="row-flex" style="gap:4px;">
              <button type="button" class="btn-secondary btn-sm" ${i === 0 ? 'disabled' : ''} onclick="AdminModule.meMoveItem(${i}, -1)" aria-label="Yukarı taşı">▲</button>
              <button type="button" class="btn-secondary btn-sm" ${i === mediaEditor.items.length - 1 ? 'disabled' : ''} onclick="AdminModule.meMoveItem(${i}, 1)" aria-label="Aşağı taşı">▼</button>
              <button type="button" class="btn-danger btn-sm" onclick="AdminModule.meRemoveItem(${i})">Kaldır</button>
            </div>
          </div>
          ${App.renderMediaPlayerHtml(item, true)}
        </div>`;
    }).join('');
  }

  function updateMediaEditorSaveLabel() {
    const btn = document.getElementById('meSaveBtn');
    if (!btn) return;
    const n = mediaEditor.ids.length;
    btn.textContent = n === 1 ? '💾 Kaydet' : `💾 ${n} Soruya Uygula`;
  }

  async function saveMediaEditor() {
    const ids = mediaEditor.ids.slice();
    const single = ids.length === 1;
    const mode = single ? 'degistir' : mediaEditor.mode;

    // Bekleyen taslak varsa kullanıcı "Listeye Ekle"yi unutmuş olabilir
    if (document.getElementById('meDraft')?.value.trim()) {
      return App.showToast('Yazdığınız medya henüz listeye eklenmedi. "＋ Listeye Ekle"ye basın veya alanı temizleyin.');
    }

    if (!mediaEditor.items.length) {
      if (mode === 'ekle') return App.showToast('Eklenecek medya yok.');
      const msg = single
        ? 'Bu sorunun tüm medyası kaldırılacak. Devam edilsin mi?'
        : `${ids.length} sorunun mevcut medyası tamamen silinecek. Devam edilsin mi?`;
      if (!confirm(msg)) return;
    } else if (mode === 'degistir' && !single) {
      if (!confirm(`${ids.length} sorunun mevcut medyası silinip yerine bu liste konulacak. Devam edilsin mi?`)) return;
    }

    const btn = document.getElementById('meSaveBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Kaydediliyor…'; }

    const res = await App.apiCall({
      action: 'updateQuestionsMedia',
      soru_idler: ids,
      mod: mode,
      medya: App.joinMedia(mediaEditor.items)
    });

    if (btn) btn.disabled = false;
    updateMediaEditorSaveLabel();
    if (!res.ok) return App.showToast(res.error || 'Medya kaydedilemedi.');

    const missing = (res.bulunamayan || []).length;
    App.showToast(`${res.guncellenen} sorunun medyası güncellendi.${missing ? ` (${missing} soru bulunamadı)` : ''}`);
    closeMediaEditor();
    await App.refreshAll();
  }

  function mediaSummaryOf(q) {
    if (q._lite) {
      return (q._ms || []).map(([type, txt]) => {
        const info = MEDIA_TYPE_INFO[type] || MEDIA_TYPE_INFO.text;
        return type === 'text' ? txt : `${info.icon} ${info.label}`;
      }).join(' · ');
    }
    return mediaSummaryText(q.ust_metin_veya_ses);
  }

  function mediaSummaryText(raw) {
    const parts = App.splitMedia(raw);
    if (!parts.length) return '';
    return parts.map(part => {
      const type = App.mediaTypeOf(part);
      const info = MEDIA_TYPE_INFO[type] || MEDIA_TYPE_INFO.text;
      return type === 'text' ? App.mediaContentOf(part).replace(/\s+/g, ' ').slice(0, 80) : `${info.icon} ${info.label}`;
    }).join(' · ');
  }

  /** Yazdırılabilir kâğıtta: metinler olduğu gibi, ses/görsel/video için kısa not + bağlantı. */
  function paperMediaHtml(raw) {
    const parts = App.splitMedia(raw);
    return parts.map(part => {
      const type = App.mediaTypeOf(part);
      const content = App.mediaContentOf(part);
      if (type === 'text') {
        return `<div style="margin:6px 0; padding:8px; background:#f8fafc; border-radius:6px; white-space:pre-wrap;">${escapeHtml(content)}</div>`;
      }
      const info = MEDIA_TYPE_INFO[type] || MEDIA_TYPE_INFO.link;
      if (type === 'image') {
        const id = extractDriveId(content);
        const src = id ? `https://drive.google.com/thumbnail?id=${id}&sz=w900` : content;
        return `<div style="margin:6px 0;"><img src="${escapeAttr(src)}" alt="" style="max-width:100%; max-height:260px;" /></div>`;
      }
      return `<div style="margin:6px 0; font-size:0.85rem; color:#475569;">${info.icon} ${info.label}: ${escapeHtml(content)}</div>`;
    }).join('');
  }

  function extractDriveId(url) {
    const m = String(url).match(/\/d\/([a-zA-Z0-9_-]{10,})/) || String(url).match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    return m ? m[1] : '';
  }

  /* v8.2: soru kaynağı — '' belirtilmemiş · kendi · claude · dis (dış kaynak / telifli, yalnızca ödev testi) */
  const SRC_LABEL = { kendi: '✍️ Benim', claude: '🤖 Claude', dis: '© Dış kaynak' };
  function srcBadge(q) {
    const k = q && q.kaynak;
    if (!k || !SRC_LABEL[k]) return '';
    const cls = k === 'dis' ? 'badge badge-src-dis' : 'badge badge-src';
    const tip = k === 'dis' ? 'Dış kaynak (telifli): yalnızca Ödev Testi olarak atanabilir' : 'Soru kaynağı';
    return `<span class="${cls}" title="${tip}">${SRC_LABEL[k]}</span>`;
  }
  function isDis(q) { return q && q.kaynak === 'dis'; }

  async function applyPoolSource() {
    const ids = selectedPoolIds();
    if (!ids.length) return App.showToast('Önce soru seçin.');
    const v = document.getElementById('poolSrcSet')?.value || '';
    if (!v) return App.showToast('Bir kaynak seçin.');
    const kaynak = v === 'sil' ? '' : v;
    const note = (document.getElementById('poolSrcNote')?.value || '').trim();
    const body = { action: 'updateQuestionsSource', soru_idler: ids, kaynak };
    if (note || v === 'sil') body.kaynak_notu = note;
    const res = await App.apiCall(body);
    if (!res.ok) return App.showToast(res.error || 'Kaynak güncellenemedi.');
    App.state.questions.forEach(q => { if (ids.includes(String(q.soru_id))) { q.kaynak = kaynak; if (body.kaynak_notu !== undefined) q.kaynak_notu = note; } });
    App.showToast(`${res.count || ids.length} sorunun kaynağı güncellendi.`);
    const n = document.getElementById('poolSrcNote'); if (n) n.value = '';
    const sel = document.getElementById('poolSrcSet'); if (sel) sel.value = '';
    renderQuestionsPool();
  }

  function getFilteredPoolQuestions() {
    const examFilter = document.getElementById('poolFilterExam')?.value || '';
    const skillFilter = document.getElementById('poolFilterSkill')?.value || '';
    const mediaFilter = document.getElementById('poolFilterMedia')?.value || '';
    const typeFilter = document.getElementById('poolFilterType')?.value || '';
    const srcFilter = document.getElementById('poolFilterSource')?.value || '';

    return App.state.questions.filter(q => {
      if (srcFilter === 'none' && q.kaynak) return false;
      if (srcFilter && srcFilter !== 'none' && q.kaynak !== srcFilter) return false;
      if (examFilter && q.sinav_turu !== examFilter) return false;
      if (skillFilter && q.beceri !== skillFilter) return false;
      if (typeFilter && App.questionTypeOf(q) !== typeFilter) return false;
      if (mediaFilter) {
        const types = mediaTypesOfQuestion(q);
        if (mediaFilter === 'none' && types.length) return false;
        if (mediaFilter === 'any' && !types.length) return false;
        if (['audio', 'image', 'video', 'text'].includes(mediaFilter) && !types.includes(mediaFilter)) return false;
      }
      return true;
    });
  }

  function renderQuestionsPool() {
    const tbody = document.getElementById('poolTableBody');
    if (!tbody) return;

    const pe = document.getElementById('poolFilterExam')?.value || '';
    const ps = document.getElementById('poolFilterSkill')?.value || '';
    fillTypeSelect('poolFilterType', App.state.questions.filter(q => (!pe || q.sinav_turu === pe) && (!ps || q.beceri === ps)), 'Tüm Soru Tipleri');
    const list = getFilteredPoolQuestions();
    const countBadge = document.getElementById('poolCountBadge');
    if (countBadge) {
      const total = App.state.questions.length;
      countBadge.textContent = list.length === total ? `${total} soru` : `${list.length} / ${total} soru`;
    }
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="color:var(--muted);">Bu filtreye uyan soru bulunmuyor.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(q => `
      <tr class="pool-row" data-id="${escapeAttr(q.soru_id)}" title="Önizlemek için tıklayın">
        <td><input type="checkbox" class="pool-row-check" value="${escapeAttr(q.soru_id)}" /></td>
        <td><code>${escapeHtml(q.soru_id)}</code></td>
        <td><span class="badge">${escapeHtml(q.sinav_turu)}</span>${srcBadge(q) ? '<br>' + srcBadge(q) : ''}</td>
        <td><span class="badge">${escapeHtml(q.beceri)}</span></td>
        <td>
          <div class="pool-stem"><strong>${escapeHtml(q.soru_kok || '(Üst İçerik Sorusu)')}</strong></div>
          <div class="me-chips">${mediaChipsHtml(q)}</div>
        </td>
        <td>
          <div class="row-flex pool-acts" style="flex-wrap:nowrap;">
            <button type="button" class="btn-secondary btn-sm" title="Düzenle" aria-label="Düzenle" onclick="AdminModule.editQuestionFromPool('${escapeAttr(q.soru_id)}')">✏️</button>
            <button type="button" class="btn-secondary btn-sm" title="Medya" aria-label="Medya" onclick="AdminModule.openMediaEditor(['${escapeAttr(q.soru_id)}'])">🎧</button>
          </div>
        </td>
      </tr>
    `).join('');
    updatePoolSelBar();
  }

  function toggleSelectAllPool(checked) {
    // Yalnızca ekranda görünen (arama/sayfa filtresinden geçen) satırlar
    document.querySelectorAll('.pool-row-check').forEach(cb => {
      cb.checked = checked && cb.closest('tr').style.display !== 'none';
    });
    updatePoolSelBar();
  }

  async function deleteSingleQuestion(soruId) {
    if (!confirm('Bu soruyu havuzdan silmek istediğinize emin misiniz?')) return;
    const res = await App.apiCall({ action: 'deleteQuestion', soru_id: soruId });
    if (!res.ok) return App.showToast(res.error || 'Soru silinemedi.');
    App.showToast('Soru silindi.');
    await App.refreshAll();
  }

  async function deleteSelectedQuestions() {
    const ids = Array.from(document.querySelectorAll('.pool-row-check:checked')).map(cb => cb.value);
    if (!ids.length) return App.showToast('Silmek için en az bir soru seçin.');
    if (!confirm(`${ids.length} soruyu silmek istediğinize emin misiniz?`)) return;

    for (const id of ids) {
      await App.apiCall({ action: 'deleteQuestion', soru_id: id });
    }
    App.showToast('Seçili sorular silindi.');
    await App.refreshAll();
  }

  /* ======================================================================
     SINAV OLUŞTURUCU — filtre, toplu/rastgele ekleme, sıralama, önizleme
     Aynı kaydı / parçayı paylaşan sorular birlikte eklenir ve birlikte taşınır.
     ====================================================================== */
  const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const SKILL_ORDER = ['grammar & vocabulary', 'listening', 'reading', 'writing', 'speaking'];
  let examSel = [];                 // seçili soru kimlikleri (sınav sırası)
  let ebPreviewMode = 'student';    // 'student' | 'paper'
  let ebPreviewOpen = false;

  function hashText(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return String(h >>> 0);
  }

  /** Ortak kayıt (ses) veya ortak uzun parça (okuma metni) anahtarı; yoksa ''. */
  function groupKeyOf(q) {
    if (q._groupKey !== undefined) return q._groupKey;
    if (q._gk !== undefined) { q._groupKey = q._gk; return q._gk; }
    let key = '';
    const parts = App.splitMedia(q.ust_metin_veya_ses);
    const audio = parts.find(p => App.mediaTypeOf(p) === 'audio');
    if (audio) {
      const c = App.mediaContentOf(audio);
      key = 'a:' + (App.extractDriveFileId(c) || c.slice(0, 200));
    } else {
      const text = parts.filter(p => App.mediaTypeOf(p) === 'text').map(p => App.mediaContentOf(p)).join('\n');
      if (text.length >= 120) key = 't:' + hashText(String(q.sinav_turu || '') + '|' + text);
    }
    q._groupKey = key;
    return key;
  }

  function levelsOf(q) {
    const m = String(q.seviye_konu || '').toUpperCase().match(/\b(A1|A2|B1|B2|C1|C2)\b(?:\s*-\s*(A1|A2|B1|B2|C1|C2)\b)?/);
    if (!m) return [];
    const a = LEVELS.indexOf(m[1]);
    const b = m[2] ? LEVELS.indexOf(m[2]) : a;
    return LEVELS.slice(Math.min(a, b), Math.max(a, b) + 1);
  }
  function levelLabel(q) {
    const lv = levelsOf(q);
    return lv.length ? (lv.length > 1 ? `${lv[0]}-${lv[lv.length - 1]}` : lv[0]) : '';
  }

  const keepGroups = () => document.getElementById('ebKeepGroups')?.checked !== false;
  const qById = id => App.state.questions.find(q => String(q.soru_id) === String(id));

  /** Bir soru eklenince/çıkarılınca birlikte hareket edecek kimlikler (havuz sırasıyla). */
  function unitIdsOf(q) {
    const key = keepGroups() ? groupKeyOf(q) : '';
    if (!key) return [q.soru_id];
    return App.state.questions.filter(x => groupKeyOf(x) === key).map(x => x.soru_id);
  }

  function ebFilterValues() {
    return {
      exam: document.getElementById('ebExam')?.value || '',
      skill: document.getElementById('ebSkill')?.value || '',
      type: document.getElementById('ebType')?.value || '',
      level: document.getElementById('ebLevel')?.value || '',
      media: document.getElementById('ebMedia')?.value || '',
      text: (document.getElementById('ebSearch')?.value || '').trim().toLowerCase()
    };
  }

  function ebFiltered() {
    const f = ebFilterValues();
    return App.state.questions.filter(q => {
      if (f.exam && q.sinav_turu !== f.exam) return false;
      if (f.skill && q.beceri !== f.skill) return false;
      if (f.type && App.questionTypeOf(q) !== f.type) return false;
      if (f.level && !levelsOf(q).includes(f.level)) return false;
      if (f.media) {
        const types = mediaTypesOfQuestion(q);
        if (f.media === 'none' && types.length) return false;
        if (f.media !== 'none' && !types.includes(f.media)) return false;
      }
      if (f.text) {
        const hay = `${q.soru_id} ${q.soru_kok} ${q.kazanim} ${q.seviye_konu} ${q.soru_tipi} ${App.questionTypeOf(q)}`.toLowerCase();
        if (!hay.includes(f.text)) return false;
      }
      return true;
    });
  }

  function ebFillSelect(id, values, allLabel) {
    const el = document.getElementById(id);
    if (!el) return;
    const cur = el.value;
    el.innerHTML = `<option value="">${allLabel}</option>` +
      values.map(v => `<option value="${escapeAttr(v)}">${escapeHtml(v)}</option>`).join('');
    if (values.includes(cur)) el.value = cur;
  }

  /** Soru tipi listesi: sayılarla ("Cloze Test (50)"), seçili sınav/beceriye göre daralır. */
  function fillTypeSelect(id, qs, allLabel) {
    const el = document.getElementById(id);
    if (!el) return;
    const cur = el.value;
    const cnt = new Map();
    qs.forEach(q => { const t = App.questionTypeOf(q); cnt.set(t, (cnt.get(t) || 0) + 1); });
    const names = Array.from(cnt.keys()).sort((a, b) => a.localeCompare(b, 'tr'));
    el.innerHTML = `<option value="">${allLabel}</option>` +
      names.map(v => `<option value="${escapeAttr(v)}">${escapeHtml(v)} (${cnt.get(v)})</option>`).join('');
    if (names.includes(cur)) el.value = cur;
  }

  function renderExamBuilder() {
    const list = document.getElementById('ebList');
    if (!list) return;
    const qs = App.state.questions;

    // Filtre seçenekleri havuzdaki gerçek değerlerden
    const uniq = arr => Array.from(new Set(arr.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'tr'));
    ebFillSelect('ebExam', uniq(qs.map(q => q.sinav_turu)), 'Tüm sınavlar');
    ebFillSelect('ebSkill', uniq(qs.map(q => q.beceri)), 'Tüm beceriler');
    fillTypeSelect('ebType', qs.filter(q => (!document.getElementById('ebExam')?.value || q.sinav_turu === document.getElementById('ebExam').value) &&
      (!document.getElementById('ebSkill')?.value || q.beceri === document.getElementById('ebSkill').value)), 'Tüm soru tipleri');
    ebFillSelect('ebLevel', LEVELS.filter(l => qs.some(q => levelsOf(q).includes(l))), 'Tüm seviyeler');

    ebAutoSync();

    // Silinmiş soruları seçimden düşür
    examSel = examSel.filter(id => qById(id));
    ebRenderList();
    ebRenderSelected();
  }

  function ebRenderList() {
    const list = document.getElementById('ebList');
    if (!list) return;
    if (!App.state.questions.length) {
      list.innerHTML = '<p class="eb-empty">Havuzda henüz soru yok.</p>';
      return;
    }
    const rows = ebFiltered();
    const selSet = new Set(examSel);
    const notSel = rows.filter(q => !selSet.has(q.soru_id)).length;
    const cnt = document.getElementById('ebFilterCount');
    if (cnt) cnt.textContent = `${rows.length} soru filtrede · ${notSel} tanesi henüz eklenmedi`;

    const LIMIT = 400;
    list.innerHTML = rows.length ? rows.slice(0, LIMIT).map(q => {
      const key = keepGroups() ? groupKeyOf(q) : '';
      const size = key ? App.state.questions.filter(x => groupKeyOf(x) === key).length : 1;
      const on = selSet.has(q.soru_id);
      return `
        <label class="eb-row ${on ? 'on' : ''}">
          <input type="checkbox" ${on ? 'checked' : ''} onchange="AdminModule.ebToggle('${escapeAttr(q.soru_id)}')" />
          <span class="eb-row-main">
            <span class="eb-tags">
              <span class="badge">${escapeHtml(q.sinav_turu)}</span>
              <span class="badge">${escapeHtml(q.beceri)}</span>
              <span class="badge">${escapeHtml(App.questionTypeOf(q))}</span>${srcBadge(q)}
              ${levelLabel(q) ? `<span class="badge">${escapeHtml(levelLabel(q))}</span>` : ''}
              ${size > 1 ? `<span class="badge eb-grp" title="Ortak kayıt/parça: birlikte eklenir">🔗 ${size}'lü grup</span>` : ''}
            </span>
            <span class="eb-stem">${escapeHtml(String(q.soru_kok || mediaSummaryOf(q) || '').slice(0, 160))}</span>
          </span>
        </label>`;
    }).join('') + (rows.length > LIMIT ? `<p class="eb-empty">İlk ${LIMIT} soru gösteriliyor; filtreyi daraltın.</p>` : '')
      : '<p class="eb-empty">Bu filtreye uyan soru yok.</p>';
  }

  /** Seçili listeyi bloklara ayırır (ardışık aynı grup = tek blok). */
  function ebBlocks() {
    const blocks = [];
    examSel.forEach(id => {
      const q = qById(id);
      const key = q && keepGroups() ? groupKeyOf(q) : '';
      const last = blocks[blocks.length - 1];
      if (key && last && last.key === key) last.ids.push(id);
      else blocks.push({ key, ids: [id] });
    });
    return blocks;
  }

  function ebRenderSelected() {
    const box = document.getElementById('ebSelList');
    if (!box) return;
    const cnt = document.getElementById('ebSelCount');
    if (cnt) cnt.textContent = `${examSel.length} soru`;
    updateEbSticky();

    const sum = document.getElementById('ebSelSummary');
    if (sum) {
      const by = {};
      examSel.forEach(id => { const q = qById(id); if (q) by[q.beceri || '—'] = (by[q.beceri || '—'] || 0) + 1; });
      sum.innerHTML = Object.keys(by).map(k => `<span class="badge">${escapeHtml(k)}: ${by[k]}</span>`).join('');
    }

    if (!examSel.length) {
      box.innerHTML = '<p class="eb-empty">Henüz soru eklenmedi. Soldan işaretleyin veya "Filtredekilerin hepsini ekle"yi kullanın.</p>';
    } else {
      let n = 0;
      box.innerHTML = ebBlocks().map(b => `
        <div class="eb-block ${b.ids.length > 1 ? 'is-group' : ''}">
          ${b.ids.map((id, i) => {
            const q = qById(id);
            n++;
            return `
              <div class="eb-sel-row">
                <span class="eb-no">${n}</span>
                <span class="eb-sel-main">
                  <small>${escapeHtml(q.beceri || '')}${levelLabel(q) ? ' · ' + escapeHtml(levelLabel(q)) : ''}</small>
                  <span>${escapeHtml(String(q.soru_kok || mediaSummaryOf(q) || '').slice(0, 90))}</span>
                </span>
                ${i === 0 ? `
                  <span class="eb-sel-btns">
                    <button type="button" class="btn-secondary btn-sm" title="Yukarı" onclick="AdminModule.ebMove('${escapeAttr(id)}', -1)">↑</button>
                    <button type="button" class="btn-secondary btn-sm" title="Aşağı" onclick="AdminModule.ebMove('${escapeAttr(id)}', 1)">↓</button>
                    <button type="button" class="btn-secondary btn-sm" title="Çıkar" onclick="AdminModule.ebRemove('${escapeAttr(id)}')">✕</button>
                  </span>` : ''}
              </div>`;
          }).join('')}
        </div>`).join('');
    }
    if (ebPreviewOpen) ebRenderPreview();
  }

  function ebAddIds(ids) {
    const have = new Set(examSel);
    let added = 0;
    ids.forEach(id => { if (!have.has(id)) { examSel.push(id); have.add(id); added++; } });
    return added;
  }

  function ebToggle(soruId) {
    const q = qById(soruId);
    if (!q) return;
    const ids = unitIdsOf(q);
    if (examSel.includes(soruId)) {
      const drop = new Set(ids);
      examSel = examSel.filter(id => !drop.has(id));
    } else {
      ebAddIds(ids);
      if (ids.length > 1) App.showToast(`Ortak kayıt/parça: ${ids.length} soru birlikte eklendi.`);
    }
    ebRenderList();
    ebRenderSelected();
  }

  function ebAddFiltered() {
    const ids = [];
    ebFiltered().forEach(q => unitIdsOf(q).forEach(id => { if (!ids.includes(id)) ids.push(id); }));
    const added = ebAddIds(ids);
    App.showToast(added ? `${added} soru eklendi.` : 'Filtredeki soruların hepsi zaten ekli.');
    ebRenderList();
    ebRenderSelected();
  }

  function ebAddRandom() {
    const n = Math.max(1, Number(document.getElementById('ebRandN')?.value) || 1);
    const selSet = new Set(examSel);
    const seen = new Set();
    const units = [];
    ebFiltered().forEach(q => {
      if (selSet.has(q.soru_id) || seen.has(q.soru_id)) return;
      const ids = unitIdsOf(q).filter(id => !selSet.has(id));
      ids.forEach(id => seen.add(id));
      if (ids.length) units.push(ids);
    });
    if (!units.length) return App.showToast('Filtrede eklenmemiş soru kalmadı.');
    for (let i = units.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [units[i], units[j]] = [units[j], units[i]];
    }
    let added = 0;
    for (const u of units) {
      if (added >= n) break;
      added += ebAddIds(u);
    }
    App.showToast(added > n
      ? `${added} soru eklendi (ortak kayıt/parça grupları bölünmediği için ${n}'den fazla).`
      : `${added} soru rastgele eklendi.`);
    ebRenderList();
    ebRenderSelected();
  }

  function ebMove(soruId, dir) {
    const blocks = ebBlocks();
    const i = blocks.findIndex(b => b.ids.includes(soruId));
    const j = i + dir;
    if (i < 0 || j < 0 || j >= blocks.length) return;
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
    examSel = blocks.flatMap(b => b.ids);
    ebRenderSelected();
  }

  function ebRemove(soruId) {
    const block = ebBlocks().find(b => b.ids.includes(soruId));
    const drop = new Set(block ? block.ids : [soruId]);
    examSel = examSel.filter(id => !drop.has(id));
    ebRenderList();
    ebRenderSelected();
  }

  function ebClear() {
    if (examSel.length && !confirm(`${examSel.length} soruluk seçim temizlensin mi?`)) return;
    examSel = [];
    ebRenderList();
    ebRenderSelected();
  }

  /** Beceri sırasına göre diz (Grammar → Listening → Reading → Writing → Speaking), sonra seviyeye. */
  function ebSortBySkill() {
    const rank = q => {
      const i = SKILL_ORDER.indexOf(String(q.beceri || '').toLowerCase());
      return i === -1 ? SKILL_ORDER.length : i;
    };
    const lvl = q => { const l = levelsOf(q); return l.length ? LEVELS.indexOf(l[0]) : 99; };
    const blocks = ebBlocks().map((b, idx) => ({ b, idx, q: qById(b.ids[0]) }));
    blocks.sort((x, y) => rank(x.q) - rank(y.q) || lvl(x.q) - lvl(y.q) || x.idx - y.idx);
    examSel = blocks.flatMap(x => x.b.ids);
    ebRenderSelected();
    App.showToast('Sorular beceri ve seviyeye göre sıralandı.');
  }

  function ebTogglePreview(mode) {
    if (mode) { ebPreviewMode = mode; ebPreviewOpen = true; } else ebPreviewOpen = !ebPreviewOpen;
    const wrap = document.getElementById('ebPreviewWrap');
    if (wrap) wrap.style.display = ebPreviewOpen ? 'block' : 'none';
    document.querySelectorAll('.eb-prev-tab').forEach(t => t.classList.toggle('active', t.dataset.mode === ebPreviewMode));
    const btn = document.getElementById('ebPreviewBtn');
    if (btn) btn.textContent = ebPreviewOpen ? '👁 Önizlemeyi gizle' : '👁 Önizleme';
    if (ebPreviewOpen) ebRenderPreview();
  }

  /** Bloklar halinde: ortak medya bir kez, altında o bloğun soruları. */
  function examBlocksForPrint(qs) {
    const blocks = [];
    qs.forEach((q, idx) => {
      const key = groupKeyOf(q);
      const last = blocks[blocks.length - 1];
      if (key && last && last.key === key) last.items.push({ q, no: idx + 1 });
      else blocks.push({ key, items: [{ q, no: idx + 1 }] });
    });
    return blocks;
  }

  function studentPreviewHtml(qs) {
    return examBlocksForPrint(qs).map(b => {
      const first = b.items[0].q;
      const range = b.items.length > 1 ? `Soru ${b.items[0].no}–${b.items[b.items.length - 1].no}` : '';
      const parts = App.splitMedia(first.ust_metin_veya_ses);
      const audio = parts.some(p => App.mediaTypeOf(p) === 'audio');
      const rest = App.joinMedia(parts.filter(p => App.mediaTypeOf(p) !== 'audio'));
      const shared = `
        ${audio ? `<div class="run-audio-group">🎧 Dinleme kaydı${range ? ` · ${range} için ortak` : ''} (önizlemede çalınmaz)</div>` : ''}
        ${rest ? App.renderMediaPlayerHtml(rest, true) : ''}`;
      const cards = b.items.map(({ q, no }) => {
        let opts = [];
        try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
        return `
          <div class="quiz-question-card eb-prev-card">
            <div class="row-flex"><strong>Soru ${no} / ${qs.length}</strong>${q.beceri ? `<span class="badge">${escapeHtml(q.beceri)}</span>` : ''}${levelLabel(q) ? `<span class="badge">${escapeHtml(levelLabel(q))}</span>` : ''}</div>
            <p class="quiz-question-stem">${escapeHtml(q.soru_kok || '')}</p>
            ${opts.length ? `<div class="options-list">${opts.map((o, i) => `
              <div class="option-item"><span class="option-letter">${String.fromCharCode(65 + i)}</span><span class="option-text">${escapeHtml(o)}</span></div>`).join('')}</div>`
              : `<div class="eb-open-hint">✍️ Açık uçlu yanıt (${/speaking|konuşma/i.test(q.beceri + q.soru_tipi) ? 'ses kaydı' : 'yazılı'})</div>`}
          </div>`;
      }).join('');
      return `<div class="eb-prev-block">${shared}${cards}</div>`;
    }).join('');
  }

  function paperSheetHtml(qs, title, withPrintBtn) {
    return `
      <div class="card eb-paper" style="background:#fff; color:#111;">
        <div class="row-flex" style="justify-content:space-between;">
          <h3 style="margin:0;">${escapeHtml(title)}</h3>
          ${withPrintBtn ? '<button type="button" class="btn-primary btn-sm" onclick="window.print()">Yazdır / PDF Kaydet</button>' : ''}
        </div>
        <hr style="margin:12px 0;" />
        ${examBlocksForPrint(qs).map(b => {
          const first = b.items[0].q;
          const range = b.items.length > 1 ? `<div style="font-weight:700; margin-top:10px;">Soru ${b.items[0].no}–${b.items[b.items.length - 1].no} için:</div>` : '';
          return `
            <div style="margin-bottom:14px;">
              ${range}${paperMediaHtml(first.ust_metin_veya_ses)}
              ${b.items.map(({ q, no }) => {
                let opts = [];
                try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
                return `
                  <div style="margin:10px 0 0;">
                    <strong>Soru ${no}.</strong> <span>[${escapeHtml(q.beceri)}]</span>
                    <div style="margin:6px 0;">${escapeHtml(q.soru_kok || '')}</div>
                    ${opts.map((o, i) => `<div style="margin-left:14px;">${String.fromCharCode(65 + i)}) ${escapeHtml(o)}</div>`).join('')}
                  </div>`;
              }).join('')}
            </div>`;
        }).join('')}
        ${qs.some(isDis) ? '<p style="margin-top:18px;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:8px;">Bu çalışma kağıdındaki bazı sorular yayınevlerine aittir; yalnızca ders içi ve ödev amaçlı kullanılır, çoğaltılıp satılamaz.</p>' : ''}
      </div>`;
  }

  function ebRenderPreview() {
    const box = document.getElementById('ebPreview');
    if (!box) return;
    const qs = getSelectedExamQuestions();
    if (!qs.length) { box.innerHTML = '<p class="eb-empty">Önizlemek için soru ekleyin.</p>'; return; }
    if (App.needsFull(examSel)) {
      box.innerHTML = '<p class="eb-empty">⏳ Sorular yükleniyor…</p>';
      App.ensureFull(examSel).then(ok => { if (ok) ebRenderPreview(); else box.innerHTML = '<p class="eb-empty">Sorular yüklenemedi. Sayfayı yenileyip tekrar deneyin.</p>'; });
      return;
    }
    const title = document.getElementById('examSheetTitle')?.value.trim() || 'Sınav';
    box.innerHTML = ebPreviewMode === 'paper' ? paperSheetHtml(qs, title, false) : studentPreviewHtml(qs);
  }

  function getSelectedExamQuestions() {
    return examSel.map(qById).filter(Boolean);
  }

  /* ======================================================================
     OTOMATİK OLUŞTURUCU — şablona göre (blueprints.js) havuzdan seçim
     - Hedef öğrencinin daha önce aldığı sınavlardaki sorular hariç tutulur
     - Tüm öğrenciler arasında az kullanılan sorular önceliklidir
     - Seviyeler A1→C1 arasına eşit yayılır; ortak kayıt/parça grupları bölünmez
     ====================================================================== */
  const BP = () => (typeof ExamBlueprints !== 'undefined' ? ExamBlueprints : null);

  function studentsForTarget(target) {
    const students = App.state.users.filter(u => u.rol === 'ogrenci');
    const t = String(target || '').trim().toLowerCase();
    if (!t || t === 'tumu') return students;
    const one = students.filter(u => String(u.kullanici_adi).toLowerCase() === t);
    if (one.length) return one;
    return students.filter(u => String(u.grup_sinif || '').trim().toLowerCase() === t);
  }

  /** Hedefteki öğrencilerin daha önce atanmış sınavlarında yer alan soru kimlikleri. */
  function seenIdsForTarget(target) {
    const users = studentsForTarget(target);
    const seen = new Set();
    if (!users.length) return seen;
    const names = new Set(users.map(u => String(u.kullanici_adi).toLowerCase()));
    const groups = new Set(users.map(u => String(u.grup_sinif || '').toLowerCase()).filter(g => g && g !== 'bireysel'));
    (App.state.assignments || []).forEach(a => {
      const meta = parseJson(a.soru_veya_icerik_json, {});
      if (!Array.isArray(meta.question_ids)) return;
      const tgt = String(a.hedef_kullanici_veya_grup || '').trim().toLowerCase();
      if (tgt === 'tumu' || names.has(tgt) || groups.has(tgt)) meta.question_ids.forEach(id => seen.add(String(id)));
    });
    return seen;
  }

  /** Her sorunun kaç sınav şablonunda kullanıldığı (öğrenci kopyaları hariç). */
  function usageCounts() {
    const use = {};
    (App.state.assignments || []).forEach(a => {
      if (a.kaynak_odev_id) return;
      const meta = parseJson(a.soru_veya_icerik_json, {});
      (meta.question_ids || []).forEach(id => { use[id] = (use[id] || 0) + 1; });
    });
    return use;
  }

  /** Havuzu birimlere (tek soru veya ortak kayıt/parça grubu) ayırır. */
  /** Otomatik oluşturucudaki seviye aralığı (En düşük – En yüksek). Boşsa sınır yok. */
  function autoLevelRange() {
    const lo = document.getElementById('ebAutoLevelMin')?.value || '';
    const hi = document.getElementById('ebAutoLevelMax')?.value || '';
    if (!lo && !hi) return null;
    let a = lo ? LEVELS.indexOf(lo) : 0;
    let b = hi ? LEVELS.indexOf(hi) : LEVELS.length - 1;
    if (a > b) [a, b] = [b, a];
    return { a, b, label: a === b ? LEVELS[a] : `${LEVELS[a]}–${LEVELS[b]}` };
  }

  function unitLevelSpan(u) {
    const idx = [];
    u.qs.forEach(q => levelsOf(q).forEach(l => idx.push(LEVELS.indexOf(l))));
    return idx.length ? { lo: Math.min(...idx), hi: Math.max(...idx) } : null;
  }

  function poolUnits(exam, range) {
    const byKey = new Map();
    const units = [];
    const allowDis = (document.getElementById('onlineExamCategory')?.value || '') === 'odev';
    App.state.questions.filter(q => q.sinav_turu === exam && (allowDis || !isDis(q))).forEach(q => {
      const key = groupKeyOf(q);
      if (key && byKey.has(key)) { byKey.get(key).qs.push(q); return; }
      const u = { key, qs: [q] };
      if (key) byKey.set(key, u);
      units.push(u);
    });
    units.forEach(u => {
      const lv = u.qs.map(q => { const l = levelsOf(q); return l.length ? LEVELS.indexOf(l[0]) : 2; });
      u.level = Math.min(...lv);
      u.ids = u.qs.map(q => q.soru_id);
    });
    if (!range) return units;
    // Seviye filtresi: grup (ortak metin/kayıt) bölünmez; seviyesi yazılmamış sorular hariç tutulur
    const kept = [];
    let unlabeled = 0;
    units.forEach(u => {
      const sp = unitLevelSpan(u);
      if (!sp) { unlabeled += u.ids.length; return; }
      if (sp.hi >= range.a && sp.lo <= range.b) kept.push(u);
    });
    kept.unlabeled = unlabeled;
    return kept;
  }

  function sectionUnits(units, bolum) {
    return units.filter(u => BP().matches(u.qs[0], bolum));
  }

  /** k birimi seviye sırasına göre eşit aralıklarla seç (k=1 → orta seviye). */
  function pickSpread(cands, k) {
    if (k >= cands.length) return cands.slice();
    const out = [];
    const used = new Set();
    for (let i = 0; i < k; i++) {
      let pos = Math.floor(((i + 0.5) * cands.length) / k);
      while (used.has(pos) && pos < cands.length - 1) pos++;
      while (used.has(pos) && pos > 0) pos--;
      used.add(pos);
      out.push(cands[pos]);
    }
    return out;
  }

  function generateFromBlueprint(exam, mod, target, withWriting, range) {
    const bp = BP() && BP().get(exam, mod);
    if (!bp) return { ok: false, error: 'Bu sınav için şablon yok.' };
    const seen = seenIdsForTarget(target);
    const use = usageCounts();
    const units = poolUnits(exam, range);
    const taken = new Set();
    const report = [];
    const order = [];

    bp.bolumler.forEach(b => {
      if (b.ops && !withWriting) return;
      const all = sectionUnits(units, b);
      const avail = all.filter(u => !u.ids.some(id => seen.has(id) || taken.has(id)));
      // Seviye sırası; aynı seviyede az kullanılan ve rastgele
      const scored = avail.map(u => ({ u, use: u.ids.reduce((n, id) => n + (use[id] || 0), 0), r: Math.random() }));
      scored.sort((x, y) => x.u.level - y.u.level || x.use - y.use || x.r - y.r);
      const cands = scored.map(x => x.u);

      let chosen = [];
      if (b.birim === 'grup') {
        chosen = pickSpread(cands, b.sayi);
      } else {
        // İstenen soru sayısına ulaşan en az sayıda birimi seç (gruplar bölünmez)
        const total = list => list.reduce((t, u) => t + u.ids.length, 0);
        const singles = cands.filter(u => u.ids.length === 1);
        if (singles.length >= b.sayi) {
          chosen = pickSpread(singles, b.sayi);
        } else {
          for (let k = 1; k <= cands.length; k++) {
            chosen = pickSpread(cands, k);
            if (total(chosen) >= b.sayi) break;
          }
        }
      }
      chosen.sort((x, y) => x.level - y.level);
      chosen.forEach(u => u.ids.forEach(id => { taken.add(id); order.push(id); }));

      const gotUnits = chosen.length;
      const gotQs = chosen.reduce((t, u) => t + u.ids.length, 0);
      const need = b.sayi;
      const got = b.birim === 'grup' ? gotUnits : gotQs;
      let durum = 'ok';
      let mesaj = '';
      if (got < need) {
        durum = 'eksik';
        const seenOnly = all.length >= need;
        mesaj = !all.length
          ? 'Havuzda bu tipte soru yok.'
          : (seenOnly ? 'Kalan sorular bu öğrenciye daha önce verilmiş.' : `Havuzda yalnızca ${all.length} ${b.birim === 'grup' ? 'grup' : 'soru'} var.`);
      }
      report.push({ ad: b.ad, need, birim: b.birim, gotUnits, gotQs, durum, mesaj });
    });
    const seenInExam = units.reduce((n, u) => n + u.ids.filter(id => seen.has(id)).length, 0);
    return { ok: true, ids: order, report, sure: bp.sure, dinleme: bp.dinleme, seenCount: seenInExam };
  }

  function ebAutoSync() {
    const bp = BP();
    const examSel_ = document.getElementById('ebAutoExam');
    if (!bp || !examSel_) return;
    if (!examSel_.options.length) {
      const counts = {};
      App.state.questions.forEach(q => { counts[q.sinav_turu] = (counts[q.sinav_turu] || 0) + 1; });
      examSel_.innerHTML = bp.exams().map(e => `<option value="${escapeAttr(e)}">${escapeHtml(e)}${counts[e] ? ` (${counts[e]} soru)` : ' (havuz boş)'}</option>`).join('');
      const firstWithQs = bp.exams().find(e => counts[e]);
      if (firstWithQs) examSel_.value = firstWithQs;
    }
    const exam = examSel_.value;
    const modeSel = document.getElementById('ebAutoMode');
    if (modeSel) {
      const cur = modeSel.value || 'kisa';
      modeSel.innerHTML = ['kisa', 'uzun', 'tam'].map(m => {
        const x = bp.get(exam, m);
        return `<option value="${m}">${bp.MODLAR[m]}${x ? ` (~${x.sure} dk)` : ''}</option>`;
      }).join('');
      modeSel.value = cur;
    }
    const note = document.getElementById('ebAutoNote');
    if (note) note.textContent = bp.note(exam);
    ebAutoRestoreLevel();
    ebAutoLevelInfo();
  }

  function ebAutoExamChanged() {
    ebAutoSync();
    const rep = document.getElementById('ebAutoReport');
    if (rep) rep.innerHTML = '';
  }

  function ebAutoLevelChanged() {
    try { localStorage.setItem('bil_auto_level', JSON.stringify({ lo: document.getElementById('ebAutoLevelMin')?.value || '', hi: document.getElementById('ebAutoLevelMax')?.value || '' })); } catch { /* sorun değil */ }
    const rep = document.getElementById('ebAutoReport');
    if (rep) rep.innerHTML = '';
    ebAutoLevelInfo();
  }

  function ebAutoLevelInfo() {
    const info = document.getElementById('ebAutoLevelInfo');
    if (!info) return;
    const range = autoLevelRange();
    const exam = document.getElementById('ebAutoExam')?.value;
    if (!range || !exam) { info.textContent = 'Seviye sınırı yok: havuzdaki tüm seviyeler kullanılır.'; return; }
    const u = poolUnits(exam, range);
    const total = App.state.questions.filter(q => q.sinav_turu === exam).length;
    info.innerHTML = `${escapeHtml(range.label)} aralığında <strong>${u.reduce((n, x) => n + x.ids.length, 0)}</strong> / ${total} soru kullanılacak${u.unlabeled ? ` · ${u.unlabeled} seviyesiz soru hariç` : ''}.`;
  }

  function ebAutoRestoreLevel() {
    try {
      const d = JSON.parse(localStorage.getItem('bil_auto_level') || 'null');
      if (!d) return;
      const lo = document.getElementById('ebAutoLevelMin'), hi = document.getElementById('ebAutoLevelMax');
      if (lo && !lo.dataset.restored) { lo.value = d.lo || ''; hi.value = d.hi || ''; lo.dataset.restored = '1'; }
    } catch { /* sorun değil */ }
  }

  function ebAutoTargetChanged(v) {
    const t = document.getElementById('onlineExamTarget');
    if (t) t.value = v;
  }

  function ebAutoGenerate() {
    const exam = document.getElementById('ebAutoExam')?.value;
    const mod = document.getElementById('ebAutoMode')?.value || 'kisa';
    const target = document.getElementById('ebAutoTarget')?.value || 'tumu';
    const withWriting = Boolean(document.getElementById('ebAutoWriting')?.checked);
    if (!exam) return;
    if (examSel.length && !confirm(`Mevcut ${examSel.length} soruluk seçim, otomatik oluşturulan sınavla değiştirilsin mi?`)) return;

    const range = autoLevelRange();
    const res = generateFromBlueprint(exam, mod, target, withWriting, range);
    if (!res.ok) return App.showToast(res.error);
    examSel = res.ids;

    // Form alanlarını şablona göre doldur
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set('examSheetTitle', `${exam} ${BP().MODLAR[mod]}${range ? ' (' + range.label + ')' : ''}`);
    set('onlineExamDuration', res.sure);
    set('onlineExamListenPlays', String(res.dinleme));
    set('onlineExamCategory', mod === 'tam' ? 'practice' : 'placement');
    set('onlineExamTarget', target);
    const ebExamEl = document.getElementById('ebExam');
    if (ebExamEl && Array.from(ebExamEl.options).some(o => o.value === exam)) ebExamEl.value = exam;

    const rep = document.getElementById('ebAutoReport');
    if (rep) {
      const missing = res.report.filter(r => r.durum !== 'ok');
      rep.innerHTML = `
        <div class="eb-auto-sum ${missing.length ? 'warn' : 'ok'}">
          ${missing.length
            ? `⚠ ${res.ids.length} soru seçildi; ${missing.length} bölüm eksik kaldı. Havuza soru ekleyin veya listeden elle tamamlayın.`
            : `✓ ${res.ids.length} soruluk sınav hazır (~${res.sure} dk). Aşağıdaki listeden düzenleyip önizleyebilirsiniz.`}
          ${range ? `<br><small>Seviye filtresi: <strong>${escapeHtml(range.label)}</strong> — bu aralığın dışındaki sorular kullanılmadı.</small>` : ''}
          ${res.seenCount ? `<br><small>Hedefin bu sınavdan daha önce gördüğü ${res.seenCount} soru hariç tutuldu.</small>` : ''}
        </div>
        <table class="eb-auto-table">
          <thead><tr><th>Bölüm</th><th>İstenen</th><th>Seçilen</th><th></th></tr></thead>
          <tbody>${res.report.map(r => `
            <tr class="${r.durum !== 'ok' ? 'is-missing' : ''}">
              <td>${escapeHtml(r.ad)}</td>
              <td>${r.need} ${r.birim === 'grup' ? 'grup' : 'soru'}</td>
              <td>${r.birim === 'grup' ? `${r.gotUnits} grup (${r.gotQs} soru)` : `${r.gotQs} soru`}</td>
              <td>${r.durum === 'ok' ? '✓' : `⚠ ${escapeHtml(r.mesaj)}`}</td>
            </tr>`).join('')}</tbody>
        </table>`;
    }
    ebRenderList();
    ebRenderSelected();
    App.showToast(`${res.ids.length} soru otomatik seçildi.`);
  }

  /** Havuz durumu: her bölümde kaç birim var, bu şablonla kaç form çıkar. */
  function ebPoolStatus() {
    const exam = document.getElementById('ebAutoExam')?.value;
    const target = document.getElementById('ebAutoTarget')?.value || 'tumu';
    const rep = document.getElementById('ebAutoReport');
    const bp = BP();
    if (!exam || !rep || !bp) return;
    const range = autoLevelRange();
    const units = poolUnits(exam, range);
    const seen = seenIdsForTarget(target);
    const showSeen = target !== 'tumu' && seen.size > 0;

    const rows = [];
    const forms = { kisa: Infinity, uzun: Infinity, tam: Infinity };
    const seenForms = { kisa: Infinity, uzun: Infinity, tam: Infinity };
    const byName = new Map();
    ['kisa', 'uzun', 'tam'].forEach(m => {
      const x = bp.get(exam, m);
      (x ? x.bolumler : []).forEach(b => {
        if (b.ops) return;
        const all = sectionUnits(units, b);
        const fresh = all.filter(u => !u.ids.some(id => seen.has(id)));
        const count = list => (b.birim === 'grup' ? list.length : list.reduce((t, u) => t + u.ids.length, 0));
        forms[m] = Math.min(forms[m], Math.floor(count(all) / b.sayi));
        seenForms[m] = Math.min(seenForms[m], Math.floor(count(fresh) / b.sayi));
        if (!byName.has(b.ad)) byName.set(b.ad, { ad: b.ad, birim: b.birim, have: count(all), fresh: count(fresh), need: {} });
        byName.get(b.ad).need[m] = b.sayi;
      });
    });
    byName.forEach(v => rows.push(v));
    const fmt = n => (isFinite(n) ? n : 0);

    rep.innerHTML = `
      <div class="eb-auto-sum">📊 <strong>${escapeHtml(exam)}</strong> havuzu: ${App.state.questions.filter(q => q.sinav_turu === exam).length} soru${range ? ` · seviye filtresi <strong>${escapeHtml(range.label)}</strong>: ${units.reduce((n, u) => n + u.ids.length, 0)} soru${units.unlabeled ? ` (${units.unlabeled} seviyesiz soru hariç)` : ''}` : ''}.
        Bu havuzla çıkabilecek tam form sayısı → Kısa: <strong>${fmt(forms.kisa)}</strong> · Uzun: <strong>${fmt(forms.uzun)}</strong> · Tam: <strong>${fmt(forms.tam)}</strong>
        ${showSeen ? `<br><small>Seçili hedef için (görülen sorular hariç) → Kısa: ${fmt(seenForms.kisa)} · Uzun: ${fmt(seenForms.uzun)} · Tam: ${fmt(seenForms.tam)}</small>` : ''}
        <br><small>Tekrarsız 1 seviye tespit + 2 deneme için her satırda en az "Tam" sütununun 3 katı kadar soru önerilir.</small>
      </div>
      <table class="eb-auto-table">
        <thead><tr><th>Bölüm</th><th>Havuzda</th>${showSeen ? '<th>Hedefin görmediği</th>' : ''}<th>Kısa</th><th>Uzun</th><th>Tam</th></tr></thead>
        <tbody>${rows.map(r => {
          const low = r.have < (r.need.tam || r.need.uzun || r.need.kisa || 0);
          return `<tr class="${low ? 'is-missing' : ''}">
            <td>${escapeHtml(r.ad)}</td>
            <td>${r.have} ${r.birim === 'grup' ? 'grup' : 'soru'}</td>
            ${showSeen ? `<td>${r.fresh}</td>` : ''}
            <td>${r.need.kisa || '–'}</td><td>${r.need.uzun || '–'}</td><td>${r.need.tam || '–'}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>`;
  }

  async function assignOnlineExamFromSelection() {
    const title = document.getElementById('examSheetTitle')?.value.trim() || 'Seviye Tespit Sınavı';
    const category = document.getElementById('onlineExamCategory')?.value || 'placement';
    const target = document.getElementById('onlineExamTarget')?.value || 'tumu';
    const duration = Number(document.getElementById('onlineExamDuration')?.value) || 40;
    const openVal = document.getElementById('onlineExamOpen')?.value || '';
    const closeVal = document.getElementById('onlineExamClose')?.value || '';
    const openMs = openVal ? new Date(openVal).getTime() : 0;
    const closeMs = closeVal ? new Date(closeVal).getTime() : 0;
    if (closeMs && closeMs <= Date.now()) return App.showToast('Kapanış zamanı geçmişte olamaz.');
    if (openMs && closeMs && closeMs <= openMs) return App.showToast('Kapanış zamanı açılıştan sonra olmalı.');
    if (closeMs && (closeMs - Math.max(openMs, Date.now())) < duration * 60000 &&
      !confirm(`Açılış–kapanış aralığı sınav süresinden (${duration} dk) kısa. Öğrenciler pencerenin sonunda başlarsa süreleri kapanıştan sonra biter. Yine de atansın mı?`)) return;
    const fmtWin = ms => new Date(ms).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const windowText = openMs || closeMs
      ? ` Sınav aralığı: ${openMs ? fmtWin(openMs) : 'şimdi'} – ${closeMs ? fmtWin(closeMs) : 'süresiz'}.`
      : '';
    const listenRaw = document.getElementById('onlineExamListenPlays')?.value;
    const listenPlays = listenRaw === undefined || listenRaw === '' ? 1 : Number(listenRaw);
    const selectedQs = getSelectedExamQuestions();

    if (!selectedQs.length) return App.showToast('Önce sınava soru ekleyin (soldan işaretleyin veya filtredekilerin hepsini ekleyin).');

    // v8.2: dış kaynaklı (telifli) sorular yalnızca Ödev Testi olarak atanabilir
    let cat = category;
    const disN = selectedQs.filter(isDis).length;
    if (disN && cat !== 'odev') {
      if (!confirm(`Bu testte ${disN} dış kaynaklı (telifli) soru var. Bu sorular yalnızca "Ödev Testi" olarak atanabilir.\n\nTest "Ödev Testi" olarak atansın mı?`)) return;
      cat = 'odev';
      const sel = document.getElementById('onlineExamCategory'); if (sel) sel.value = 'odev';
    }

    const examType = selectedQs[0].sinav_turu || 'Genel İngilizce (A1-C1)';
    const modulLabel = cat === 'practice' ? 'Practice Test' : (cat === 'odev' ? 'Ödev Testi' : 'Seviye Tespit Sınavı');

    const res = await App.apiCall({
      action: 'createAssignment',
      assignment: {
        baslik: title,
        sinav_turu: examType,
        modul: modulLabel,
        hedef_kullanici_veya_grup: target,
        soru_veya_icerik_json: JSON.stringify({
          prompt: `${selectedQs.length} soruluk ${modulLabel} (${duration} dakika).${windowText}`,
          test_category: cat,
          question_ids: selectedQs.map(q => q.soru_id),
          duration_min: duration,
          audio_max_plays: listenPlays,
          acilis_ms: openMs || undefined,
          kapanis_ms: closeMs || undefined,
          yonerge_dili: (document.getElementById('onlineExamLang')?.value || undefined)
        })
      }
    });

    if (!res.ok) return App.showToast(res.error || 'Sınav atanamadı.');
    App.showToast(`"${title}" (${modulLabel}) öğrenci paneline atandı.`);
    await App.refreshAll();
    App.openPanel('panel-adm-assignments');
  }

  async function buildPrintableExamSheet() {
    await App.ensureFull(examSel);
    const title = document.getElementById('examSheetTitle')?.value.trim() || 'Çalışma Kağıdı';
    const qs = getSelectedExamQuestions();
    const preview = document.getElementById('printableExamPreview');
    if (!preview) return;
    if (!qs.length) return App.showToast('Önce sınava soru ekleyin.');
    preview.innerHTML = paperSheetHtml(qs, title, true);
    preview.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderNoteFlashcardPreview() {
    const raw = document.getElementById('admNoteVocab')?.value || '';
    const box = document.getElementById('admVocabFlashPreview');
    if (!box) return;

    const words = raw.split(',').map(s => s.trim()).filter(Boolean);
    box.innerHTML = words.map(w => `<span class="badge">🃏 ${escapeHtml(w)}</span>`).join('');
  }

  async function saveAdminNote() {
    const student = document.getElementById('admNoteStudent')?.value.trim() || '';
    const group = document.getElementById('admNoteGroup')?.value || 'Bireysel';
    const title = document.getElementById('admNoteTitle')?.value.trim() || '';
    const body = document.getElementById('admNoteBody')?.value.trim() || '';
    const vocabRaw = document.getElementById('admNoteVocab')?.value || '';

    if (!title || !body) return App.showToast('Konu başlığı ve ders notu zorunludur.');

    const words = vocabRaw.split(',').map(s => s.trim()).filter(Boolean);

    const res = await App.apiCall({
      action: 'addNote',
      note: {
        ogrenci_kullanici_adi: student,
        grup_sinif: student ? group : 'tumu',
        konu_basligi: title,
        not_icerigi: body,
        ek_kelimeler_json: JSON.stringify(words),
        paylasim_durumu: 'paylasildi'
      }
    });

    if (!res.ok) return App.showToast(res.error || 'Not kaydedilemedi.');

    document.getElementById('admNoteTitle').value = '';
    document.getElementById('admNoteBody').value = '';
    document.getElementById('admNoteVocab').value = '';
    renderNoteFlashcardPreview();

    App.showToast('Ders notu ve kelime kartları kaydedildi.');
    await App.refreshAll();
  }

  async function saveStageNote() {
    const student = document.getElementById('stageNoteStudent')?.value.trim() || '';
    const title = document.getElementById('stageNoteTitle')?.value.trim() || '';
    const body = document.getElementById('stageNoteBody')?.value.trim() || '';
    const vocabRaw = document.getElementById('stageNoteVocab')?.value || '';

    if (!title || !body) {
      return App.showToast('Canlı ders konusu ve not içeriği zorunludur.');
    }

    const words = vocabRaw.split(',').map(s => s.trim()).filter(Boolean);
    const res = await App.apiCall({
      action: 'addNote',
      note: {
        ogrenci_kullanici_adi: student,
        grup_sinif: student ? 'Bireysel' : 'tumu',
        konu_basligi: title,
        not_icerigi: body,
        ek_kelimeler_json: JSON.stringify(words),
        paylasim_durumu: 'paylasildi'
      }
    });

    if (!res.ok) return App.showToast(res.error || 'Canlı ders notu kaydedilemedi.');

    document.getElementById('stageNoteTitle').value = '';
    document.getElementById('stageNoteBody').value = '';
    document.getElementById('stageNoteVocab').value = '';

    try { localStorage.removeItem(STAGE_DRAFT_KEY); } catch { /* sorun değil */ }
    stageNoteFlash('Not kaydedildi ve öğrenci paneline aktarıldı');
    App.showToast('Canlı ders notu kaydedildi ve öğrenci paneline aktarıldı.');
    await App.refreshAll();
  }

  function renderAdminNotes() {
    const box = document.getElementById('admNotesList');
    if (!box) return;

    if (!App.state.notes.length) {
      box.innerHTML = `<p style="color:var(--muted); margin:0;">Henüz ders notu eklenmemiş.</p>`;
      return;
    }

    box.innerHTML = App.state.notes.slice().reverse().map(n => `
      <div style="padding:12px 0; border-bottom:1px solid var(--border);">
        <div class="row-flex">
          <strong>${escapeHtml(n.konu_basligi)}</strong>
          <span class="badge">${escapeHtml(n.grup_sinif || 'Bireysel')}</span>
          ${n.ogrenci_kullanici_adi ? `<span class="badge">@${escapeHtml(n.ogrenci_kullanici_adi)}</span>` : ''}
          <small style="color:var(--muted);">${escapeHtml(n.ders_tarihi || '')}</small>
        </div>
        <p style="margin:6px 0 0; white-space:pre-wrap;">${escapeHtml(n.not_icerigi)}</p>
      </div>
    `).join('');
  }

  // ---- ödev materyalleri (PDF yükleme / bağlantı / YouTube)
  let asnMaterials = [];
  const ASN_DEFAULTS = {
    'Writing': { text: 1, audio: 0, file: 1, done: 0 },
    'Speaking': { text: 0, audio: 1, file: 0, done: 0 },
    'Pronunciation': { text: 0, audio: 1, file: 0, done: 0 },
    'Reading': { text: 1, audio: 0, file: 1, done: 0 },
    'Listening': { text: 1, audio: 0, file: 1, done: 0 },
    'Grammar': { text: 1, audio: 0, file: 1, done: 0 },
    'Vocabulary': { text: 1, audio: 0, file: 1, done: 0 },
    'Translation': { text: 1, audio: 0, file: 1, done: 0 },
    'Worksheet / PDF Çalışma': { text: 0, audio: 0, file: 1, done: 0 },
    'Video İzleme': { text: 1, audio: 0, file: 0, done: 0 },
    'Okuma Kitabı': { text: 1, audio: 0, file: 0, done: 0 },
    'Proje / Araştırma': { text: 1, audio: 0, file: 1, done: 0 },
    'Tekrar / Revizyon': { text: 0, audio: 0, file: 0, done: 1 },
    'Genel Ödev': { text: 1, audio: 0, file: 1, done: 0 },
    'Duyuru / Bilgilendirme': { text: 0, audio: 0, file: 0, done: 1 },
    'Seviye Tespit / Test': { text: 1, audio: 0, file: 1, done: 0 }
  };

  function asnModuleChanged() {
    const d = ASN_DEFAULTS[document.getElementById('asnModule')?.value];
    if (!d) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
    set('asnRText', d.text); set('asnRAudio', d.audio); set('asnRFile', d.file); set('asnRDone', d.done);
  }

  function renderAsnMaterials() {
    const box = document.getElementById('asnMatList');
    if (!box) return;
    if (!asnMaterials.length) { box.innerHTML = '<small class="ws-muted">Henüz materyal eklenmedi.</small>'; return; }
    box.innerHTML = asnMaterials.map((m, i) => `
      <div class="asn-mat-row">
        <span>${m.file_id ? (m.mime === 'application/pdf' ? '📄' : (/^audio\//.test(m.mime || '') ? '🎧' : '🖼')) : (/youtu/i.test(m.url || '') ? '▶' : '🔗')}
          <strong>${escapeHtml(m.ad || 'Materyal')}</strong>
          <small class="ws-muted">${m.file_id ? 'Drive’a yüklendi' : escapeHtml(String(m.url || '').slice(0, 60))}</small></span>
        <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.asnRemoveMat(${i})">✕</button>
      </div>`).join('');
  }

  function asnAddLink() {
    const url = document.getElementById('asnMatUrl')?.value.trim() || '';
    let name = document.getElementById('asnMatName')?.value.trim() || '';
    if (!/^https?:\/\/\S+$/i.test(url)) return App.showToast('Geçerli bir bağlantı girin (https:// ile başlamalı).');
    if (!name) name = /youtu/i.test(url) ? 'YouTube videosu' : 'Bağlantı';
    asnMaterials.push({ ad: name, url });
    document.getElementById('asnMatUrl').value = '';
    document.getElementById('asnMatName').value = '';
    renderAsnMaterials();
  }

  async function asnAddFile(ev) {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    if (f.size > 9 * 1024 * 1024) return App.showToast('Dosya 9 MB altında olmalıdır.');
    if (asnMaterials.length >= 12) return App.showToast('En fazla 12 materyal eklenebilir.');
    const entry = { ad: f.name, mime: f.type || 'application/pdf', uploading: true };
    asnMaterials.push(entry);
    renderAsnMaterials();
    App.showToast('Dosya yükleniyor…');
    const res = await App.uploadBlob(f, 'materyal', { materyal: true });
    asnMaterials = asnMaterials.filter(x => x !== entry);
    if (!res.ok) { renderAsnMaterials(); return App.showToast(res.error || 'Dosya yüklenemedi.'); }
    asnMaterials.push({ ad: f.name, file_id: res.file_id, mime: res.mime || f.type });
    renderAsnMaterials();
    App.showToast('Dosya eklendi.');
  }

  function asnRemoveMat(i) { asnMaterials.splice(i, 1); renderAsnMaterials(); }

  async function createAssignment() {
    const title = document.getElementById('asnTitle')?.value.trim() || '';
    const mod = document.getElementById('asnModule')?.value || 'Writing';
    const target = document.getElementById('asnTarget')?.value || 'tumu';
    const prompt = document.getElementById('asnPrompt')?.value.trim() || '';
    const dueRaw = document.getElementById('asnDue')?.value || '';
    const chk = id => !!document.getElementById(id)?.checked;

    if (!title) return App.showToast('Görev başlığı zorunludur.');
    if (!prompt && !asnMaterials.length) return App.showToast('Yönerge yazın veya en az bir materyal ekleyin.');
    if (asnMaterials.some(m => m.uploading)) return App.showToast('Dosya yükleniyor, lütfen bekleyin.');

    const meta = { prompt };
    const yanit = { metin: chk('asnRText'), ses: chk('asnRAudio'), dosya: chk('asnRFile'), sadece_onay: chk('asnRDone') };
    meta.yanit = yanit;
    if (yanit.ses) meta.audio = true;
    if (asnMaterials.length) meta.materyaller = asnMaterials.map(m => (m.file_id ? { ad: m.ad, file_id: m.file_id, mime: m.mime } : { ad: m.ad, url: m.url }));
    if (dueRaw) {
      const ms = new Date(dueRaw).getTime();
      if (isFinite(ms)) meta.son_tarih_ms = ms;
    }

    const res = await App.apiCall({
      action: 'createAssignment',
      assignment: {
        baslik: title,
        sinav_turu: 'Genel İngilizce (A1-C1)',
        modul: mod,
        hedef_kullanici_veya_grup: target,
        soru_veya_icerik_json: JSON.stringify(meta)
      }
    });

    if (!res.ok) return App.showToast(res.error || 'Görev atanamadı.');

    document.getElementById('asnTitle').value = '';
    document.getElementById('asnPrompt').value = '';
    const due = document.getElementById('asnDue'); if (due) due.value = '';
    asnMaterials = [];
    renderAsnMaterials();
    App.showToast('Görev başarıyla atandı.');
    await App.refreshAll();
  }

  async function deleteAssignment(odevId, title) {
    if (!confirm(`"${title}" görevini silmek istediğinize emin misiniz?`)) return;
    const res = await App.apiCall({ action: 'deleteAssignment', odev_id: odevId });
    if (!res.ok) return App.showToast(res.error || 'Görev silinemedi.');
    App.showToast('Görev silindi.');
    await App.refreshAll();
  }

  function assignmentMetaHtml(a) {
    let m = null;
    try { m = JSON.parse(a.soru_veya_icerik_json); } catch { m = null; }
    if (!m || typeof m !== 'object') return '';
    const bits = [];
    if (m.son_tarih_ms) bits.push(`<span class="badge">⏰ Son teslim: ${escapeHtml(new Date(Number(m.son_tarih_ms)).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }))}</span>`);
    if (m.yanit) {
      const y = [m.yanit.metin && 'yazı', m.yanit.ses && 'ses', m.yanit.dosya && 'dosya/foto', m.yanit.sadece_onay && 'tamamladım'].filter(Boolean);
      if (y.length) bits.push(`<span class="badge">Yanıt: ${y.join(' · ')}</span>`);
    }
    const mats = Array.isArray(m.materyaller) && m.materyaller.length ? `<div style="margin:6px 0;"><span class="pf-k">📎 Materyaller</span>${App.renderMaterialsHtml(m.materyaller)}</div>` : '';
    // v6.7: sınav / practice şablonunda yönerge dili seçimi (öğrenci teslim satırlarında değil)
    if (Array.isArray(m.question_ids) && !String(a.kaynak_odev_id || '').trim()) {
      const cur = m.yonerge_dili === 'tr' || m.yonerge_dili === 'en' ? m.yonerge_dili : '';
      const opt = (v, t) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${t}</option>`;
      bits.push(`<label class="badge" style="display:inline-flex; gap:6px; align-items:center; cursor:default;">🌐 Yönerge dili:
        <select onchange="AdminModule.setAssignmentLang('${escapeAttr(a.odev_id)}', this)" style="width:auto; padding:2px 6px; margin:0;">
          ${opt('', 'Otomatik')}${opt('tr', 'Türkçe')}${opt('en', 'English')}</select></label>`);
    }
    return (bits.length ? `<div class="row-flex" style="margin:6px 0;">${bits.join('')}</div>` : '') + mats;
  }

  async function setAssignmentLang(odevId, sel) {
    const val = sel ? sel.value : '';
    if (sel) sel.disabled = true;
    const res = await App.apiCall({ action: 'updateAssignmentMeta', odev_id: odevId, patch: { yonerge_dili: val } });
    if (sel) sel.disabled = false;
    if (!res.ok) { App.showToast(res.error || 'Yönerge dili değiştirilemedi.'); await App.refreshAll(); return; }
    // Yerel durumu da güncelle (tam yenilemeye gerek yok)
    (App.state.assignments || []).forEach(a => {
      if (String(a.odev_id) !== String(odevId) && String(a.kaynak_odev_id || '') !== String(odevId)) return;
      try {
        const m = JSON.parse(a.soru_veya_icerik_json || '{}');
        if (val) m.yonerge_dili = val; else delete m.yonerge_dili;
        a.soru_veya_icerik_json = JSON.stringify(m);
      } catch (e) { /* düz metin */ }
    });
    App.showToast(`Yönerge dili: ${val === 'tr' ? 'Türkçe' : val === 'en' ? 'English' : 'Otomatik'}. Öğrenciler sınavı bir sonraki açışta bu dilde görür.`);
  }

  function renderAdminAssignments() {
    const div = document.getElementById('admAssignmentsList');
    if (!div) return;

    if (!App.state.assignments.length) {
      div.innerHTML = `<p style="color:var(--muted);">Henüz ödev veya teslim yok.</p>`;
      return;
    }

    div.innerHTML = App.state.assignments.slice().reverse().map(a => {
      let promptText = '';
      try { promptText = JSON.parse(a.soru_veya_icerik_json).prompt || a.soru_veya_icerik_json; }
      catch { promptText = a.soru_veya_icerik_json || ''; }

      let parsedAns = null;
      let studentAns = '';
      let audioData = '';
      let audioFileId = '';
      let attachments = [];

      try {
        parsedAns = JSON.parse(a.ogrenci_cevabi_json);
        studentAns = parsedAns.response_text || parsedAns.note || (parsedAns.tamamlandi_isareti ? '✅ Öğrenci "Tamamladım" olarak işaretledi' : '');
        audioData = parsedAns.audio_data_url || '';
        if (parsedAns.audio_file_id) audioFileId = parsedAns.audio_file_id;
        if (Array.isArray(parsedAns.ekler)) attachments = parsedAns.ekler;
      } catch {
        studentAns = a.ogrenci_cevabi_json || '';
      }

      const reportHtml = parsedAns ? buildPlacementReportHtml(a, parsedAns) : '';

      return `
        <div class="card" data-odev="${escapeAttr(a.odev_id)}">
          <div class="row-flex" style="justify-content:space-between;">
            <div class="row-flex">
              <strong>${escapeHtml(a.baslik)}</strong>
              <span class="badge">${escapeHtml(a.modul)}</span>
              <span class="badge">${escapeHtml(a.sinav_turu)}</span>
              <span class="badge">Hedef: ${escapeHtml(a.hedef_kullanici_veya_grup)}</span>
              <span class="badge">Onay: ${escapeHtml(a.onay_durumu)}</span>
            </div>
            <button type="button" class="btn-danger btn-sm" onclick="AdminModule.deleteAssignment('${escapeAttr(a.odev_id)}', '${escapeAttr(a.baslik)}')">
              Görevi Sil
            </button>
          </div>
          <p style="margin:8px 0;"><strong>Yönerge:</strong> ${escapeHtml(promptText)}</p>
          ${assignmentMetaHtml(a)}
          <div style="padding:10px 12px; border-radius:10px; background:var(--surface-sunk); border:1px solid var(--border);">
            <strong>Öğrenci Yanıtı:</strong> ${escapeHtml(studentAns || 'Henüz teslim yapılmadı')}
            ${audioData ? App.renderMediaPlayerHtml(audioData, true) : ''}
            ${audioFileId ? `<div style="margin-top:8px;"><span class="pf-k">🎙 Ses kaydı · ${escapeHtml(formatDuration(parsedAns.audio_sure_sn))}</span>${App.renderUploadedFileHtml(audioFileId, 'audio', 'Öğrenci kaydı')}</div>` : ''}
            ${attachments.length ? `<div style="margin-top:8px;"><span class="pf-k">📎 Ekler</span>${attachments.map(f => App.renderUploadedFileHtml(f.file_id, f.mime === 'application/pdf' ? 'pdf' : 'image', f.ad)).join('')}</div>` : ''}
            ${parsedAns && Array.isArray(parsedAns.answers) && parsedAns.answers.length ? `<div style="margin-top:8px;"><button type="button" class="btn-primary btn-sm" onclick="ReportModule.open('${escapeAttr(a.odev_id)}', 'admin')">📄 Tam Rapor</button> <button type="button" class="btn-secondary btn-sm" onclick="ReportModule.openAndPrint('${escapeAttr(a.odev_id)}', 'admin')">🖨 PDF</button> <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.openStudentProfile('${escapeAttr(String(a.hedef_kullanici_veya_grup))}')">Öğrenci Profili</button></div>` : ''}
            ${reportHtml}
          </div>

          ${a.ai_taslak_geri_bildirim ? `
            <div style="padding:10px 12px; border-radius:10px; background:#eff6ff; border:1px solid #93c5fd; margin-top:8px;">
              <strong>AI Taslak:</strong>
              <pre style="white-space:pre-wrap; margin:4px 0 0; font-family:inherit;">${escapeHtml(a.ai_taslak_geri_bildirim)}</pre>
            </div>
          ` : ''}

          <div class="row-flex" style="margin-top:10px;">
            <button type="button" class="btn-accent btn-sm" onclick="AdminModule.triggerAiDraft('${escapeAttr(a.odev_id)}', '${escapeAttr(a.sinav_turu)}', '${escapeAttr(promptText)}', '${escapeAttr(studentAns)}')">
              AI Taslak Oluştur
            </button>
          </div>

          <label>Öğretmen Geri Bildirimi</label>
          <textarea id="adm-fb-${escapeAttr(a.odev_id)}">${escapeHtml(a.ogretmen_geri_bildirim || '')}</textarea>
          <label>Puan / Band</label>
          <input type="text" id="adm-sc-${escapeAttr(a.odev_id)}" value="${escapeAttr(String(a.puan || ''))}" placeholder="ör: 88/100 veya Band 7.5" />
          <div style="margin-top:10px;">
            <button type="button" class="btn-primary btn-sm" onclick="AdminModule.approveReview('${escapeAttr(a.odev_id)}', '${escapeAttr(a.hedef_kullanici_veya_grup)}')">
              Onayla ve Öğrenciye Gönder
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  async function triggerAiDraft(odevId, examType, promptText, studentText) {
    App.showToast('AI değerlendirme taslağı hazırlanıyor...');
    const res = await App.apiCall({
      action: 'generateAiDraft',
      odev_id: odevId,
      sinav_turu: examType,
      gorev: promptText,
      ogrenci_metni: studentText
    });

    if (!res.ok) return App.showToast(res.error || 'AI taslağı oluşturulamadı.');
    App.showToast('AI taslağı hazırlandı.');
    await App.refreshAll();
  }

  async function approveReview(odevId, targetUsername) {
    const feedback = document.getElementById(`adm-fb-${odevId}`)?.value.trim() || '';
    const score = document.getElementById(`adm-sc-${odevId}`)?.value.trim() || '';

    const res = await App.apiCall({
      action: 'reviewAssignment',
      odev_id: odevId,
      ogretmen_kullanici_adi: targetUsername,
      ogretmen_geri_bildirim: feedback,
      puan: score
    });

    if (!res.ok) return App.showToast(res.error || 'Onay kaydedilemedi.');
    App.showToast('Geri bildirim onaylandı ve öğrenciye iletildi.');
    await App.refreshAll();
  }

  function populateSettingsForm() {
    const s = App.state.settings || {};
    const qUrl = document.getElementById('admSetQuestionsJsonUrl');
    const mUrl = document.getElementById('admSetMaterialsJsonUrl');
    const ghUrl = document.getElementById('admSetGithubUrl');

    if (qUrl) qUrl.value = s.questions_json_url || '';
    if (mUrl) mUrl.value = s.materials_json_url || '';
    if (ghUrl) ghUrl.value = s.github_repo_base_url || '';
  }

  async function saveSettings() {
    const qUrl = document.getElementById('admSetQuestionsJsonUrl')?.value.trim() || '';
    const mUrl = document.getElementById('admSetMaterialsJsonUrl')?.value.trim() || '';
    const ghUrl = document.getElementById('admSetGithubUrl')?.value.trim() || '';
    const gemKey = document.getElementById('admSetGeminiKey')?.value.trim() || '';

    const payload = {
      questions_json_url: qUrl,
      materials_json_url: mUrl,
      github_repo_base_url: ghUrl
    };
    if (gemKey) payload.gemini_api_key = gemKey;

    const res = await App.apiCall({ action: 'updateSettings', settings: payload });
    if (!res.ok) return App.showToast(res.error || 'Ayarlar kaydedilemedi.');

    const keyInput = document.getElementById('admSetGeminiKey');
    if (keyInput) keyInput.value = '';

    App.showToast('Sistem ayarları kaydedildi.');
    await App.refreshAll();
  }

  /* ======================================================================
     SAHNE MODU (v5): büyük yazı, odak modu, klavye, soru arama, hızlı not/kelime
     ====================================================================== */
  const STAGE_FS_KEY = 'bil_stage_fs';
  const STAGE_DRAFT_KEY = 'bil_stage_note_draft';
  let stageFs = 1;            // yazı ölçeği (0 .. 5)
  let stageFocusOn = false;
  let stageDraftTimer = null;

  function stageLoadPrefs() {
    try { const raw = localStorage.getItem(STAGE_FS_KEY); const v = Number(raw); if (raw !== null && v >= 0 && v <= 5) stageFs = v; } catch { /* sorun değil */ }
  }
  function stageApplyFont() {
    const ov = document.getElementById('stageOverlay');
    if (ov) ov.style.setProperty('--stage-fs', String([1.0, 1.15, 1.35, 1.6, 1.9, 2.3][stageFs]));
  }

  // ---- Tema ve renkler (Koyu / Standart, yazı rengi, vurgu rengi) ----
  const STAGE_THEME_KEY = 'bil_stage_theme';
  const STAGE_TEXT_COLORS = {
    dark: [['Varsayılan', ''], ['Sarı', '#fde047'], ['Turkuaz', '#67e8f9'], ['Yeşil', '#86efac'], ['Pembe', '#f9a8d4'], ['Turuncu', '#fdba74'], ['Lavanta', '#c4b5fd']],
    light: [['Varsayılan', ''], ['Lacivert', '#1d4ed8'], ['Gül', '#be123c'], ['Yeşil', '#047857'], ['Kehribar', '#b45309'], ['Mor', '#6d28d9'], ['Deniz', '#0e7490']]
  };
  const STAGE_ACCENTS = [['İndigo', '#4f46e5'], ['Gökyüzü', '#0ea5e9'], ['Zümrüt', '#10b981'], ['Gül', '#f43f5e'], ['Turuncu', '#f97316'], ['Mor', '#8b5cf6'], ['Altın', '#eab308']];
  let stageTheme = { mode: 'dark', text: { dark: '', light: '' }, accent: '' };

  function stageThemeLoad() {
    try {
      const d = JSON.parse(localStorage.getItem(STAGE_THEME_KEY) || 'null');
      if (d && typeof d === 'object') {
        stageTheme = {
          mode: d.mode === 'light' ? 'light' : 'dark',
          text: { dark: String(d.text?.dark || ''), light: String(d.text?.light || '') },
          accent: String(d.accent || '')
        };
      }
    } catch { /* sorun değil */ }
  }
  function stageThemeSave() { try { localStorage.setItem(STAGE_THEME_KEY, JSON.stringify(stageTheme)); } catch { /* sorun değil */ } }

  function stageApplyTheme() {
    const ov = document.getElementById('stageOverlay');
    if (!ov) return;
    const light = stageTheme.mode === 'light';
    const txt = stageTheme.text[light ? 'light' : 'dark'];
    ov.classList.toggle('light', light);
    ov.classList.toggle('has-text', Boolean(txt));
    ov.classList.toggle('has-accent', Boolean(stageTheme.accent));
    if (txt) ov.style.setProperty('--stage-text', txt); else ov.style.removeProperty('--stage-text');
    if (stageTheme.accent) ov.style.setProperty('--stage-accent', stageTheme.accent); else ov.style.removeProperty('--stage-accent');
    const b = document.getElementById('stageThemeBtn');
    if (b) { b.textContent = light ? '☀️' : '🌙'; b.title = light ? 'Standart tema (koyuya geç)' : 'Koyu tema (standarta geç)'; }
    stageRenderPalette();
  }

  /** mode verilmezse koyu ↔ standart arasında geçer. */
  function stageSetTheme(mode) {
    stageTheme.mode = mode ? (mode === 'light' ? 'light' : 'dark') : (stageTheme.mode === 'light' ? 'dark' : 'light');
    stageThemeSave();
    stageApplyTheme();
  }
  function stagePickText(color) {
    stageTheme.text[stageTheme.mode] = color || '';
    stageThemeSave(); stageApplyTheme();
  }
  function stagePickAccent(color) {
    stageTheme.accent = color || '';
    stageThemeSave(); stageApplyTheme();
  }
  function stageThemeReset() {
    stageTheme = { mode: stageTheme.mode, text: { dark: '', light: '' }, accent: '' };
    stageThemeSave(); stageApplyTheme();
  }
  function stagePaletteToggle() {
    const p = document.getElementById('stagePalette');
    if (!p) return;
    p.classList.toggle('open');
    stageRenderPalette();
  }
  function stagePaletteClose() { document.getElementById('stagePalette')?.classList.remove('open'); }

  function stageRenderPalette() {
    const p = document.getElementById('stagePalette');
    if (!p) return;
    const light = stageTheme.mode === 'light';
    const curText = stageTheme.text[light ? 'light' : 'dark'];
    const sw = (list, cur, fn, plain) => list.map(([name, c]) => {
      const on = (c || '') === (cur || '');
      const bg = c || (plain ? (light ? '#0f172a' : '#f8fafc') : '#4f46e5');
      return `<button type="button" class="stage-sw${on ? ' on' : ''}" style="background:${bg}" title="${escapeAttr(name)}" aria-label="${escapeAttr(name)}" onclick="AdminModule.${fn}('${c}')">${on ? '✓' : ''}</button>`;
    }).join('');
    p.innerHTML = `
      <div class="stage-pal-head"><strong>🎨 Renkler</strong><button type="button" onclick="AdminModule.stagePaletteClose()" aria-label="Kapat">✕</button></div>
      <div class="stage-pal-row">
        <span>Tema</span>
        <div class="stage-pal-seg">
          <button type="button" class="${light ? '' : 'on'}" onclick="AdminModule.stageSetTheme('dark')">🌙 Koyu</button>
          <button type="button" class="${light ? 'on' : ''}" onclick="AdminModule.stageSetTheme('light')">☀️ Standart</button>
        </div>
      </div>
      <div class="stage-pal-row"><span>Yazı rengi</span><div class="stage-sw-row">${sw(STAGE_TEXT_COLORS[light ? 'light' : 'dark'], curText, 'stagePickText', true)}</div></div>
      <div class="stage-pal-row"><span>Vurgu rengi</span><div class="stage-sw-row">${sw([['Varsayılan', '']].concat(STAGE_ACCENTS), stageTheme.accent, 'stagePickAccent', false)}</div></div>
      <div class="stage-pal-foot"><button type="button" onclick="AdminModule.stageThemeReset()">↺ Varsayılana dön</button></div>`;
  }

  async function testDrive() {
    App.showToast('Drive bağlantısı test ediliyor…');
    const res = await App.apiCall({ action: 'testDriveUpload' });
    if (res.ok) App.showToast('✓ ' + res.mesaj);
    else alert(res.error || 'Test başarısız. Kod.gs güncel sürümü dağıtılmamış olabilir.');
  }

  const STAGE_LAST_KEY = 'bil_stage_last';

  function openStageMode(examFilter) {
    stageAnswerVisible = false;
    stageLoadPrefs();
    stageApplyFont();
    stageThemeLoad();
    stageApplyTheme();
    const si = document.getElementById('stageSearch');
    if (si) si.value = '';
    stageSearch('');
    const ov = document.getElementById('stageOverlay');
    ov?.classList.add('active');
    ov?.classList.toggle('focus', stageFocusOn);
    stageRestoreDraft();
    if (typeof examFilter === 'string' && examFilter) {
      stageStartWith(App.state.questions.filter(q => q.sinav_turu === examFilter), `${examFilter} (tüm sorular)`, 'filter');
    } else {
      stageShowStart();
    }
  }

  // ---- Açılış ekranı: ne gösterelim?
  function stageShowStart() {
    stageMode = 'start';
    stageAnswerVisible = false;
    stageSearch('');
    stageQueueClose();
    renderStageBoard();
    stageUpdateHeader();
  }

  function stageUpdateHeader() {
    const lab = document.getElementById('stageSourceLabel');
    if (lab) lab.textContent = stageMode === 'start' ? 'Kaynak seç' : (stageSource.label || 'Kaynak');
    const cnt = document.getElementById('stageQueueCount');
    if (cnt) cnt.textContent = stageMode === 'start' ? '0' : String(stageQuestions.length);
    const pk = document.getElementById('stagePackCount');
    if (pk) pk.textContent = String(stagePackOf(stageStudentUser()).length);
    const ov = document.getElementById('stageOverlay');
    ov?.classList.toggle('is-start', stageMode === 'start');
  }

  function stageStartWith(list, label, kind, startIndex = 0) {
    stageQuestions = list.slice();
    stageSource = { kind: kind || '', label: label || '' };
    stageIndex = Math.max(0, Math.min(startIndex, Math.max(0, stageQuestions.length - 1)));
    stageMode = 'board';
    stageAnswerVisible = false;
    stageSearch('');
    stageQueueClose();
    renderStageBoard();
    stageUpdateHeader();
    stageSaveLast();
  }

  function stageSaveLast() {
    try {
      localStorage.setItem(STAGE_LAST_KEY, JSON.stringify({
        label: stageSource.label, kind: stageSource.kind, index: stageIndex, plan: stageSource.plan || '',
        ids: stageQuestions.map(q => q.soru_id), t: Date.now()
      }));
    } catch { /* sorun değil */ }
  }

  function stageLast() {
    try {
      const d = JSON.parse(localStorage.getItem(STAGE_LAST_KEY) || 'null');
      if (!d || !Array.isArray(d.ids)) return null;
      if (d.kind === 'plan' && d.plan) {
        const pl = (App.state.lessonPlans || []).find(p => p.plan_id === d.plan);
        if (!pl) return null;
        return Object.assign(d, { list: LessonPrep.toStageItems(pl) });
      }
      const list = d.ids.map(id => App.state.questions.find(q => q.soru_id === id)).filter(Boolean);
      return list.length || d.kind === 'empty' ? Object.assign(d, { list }) : null;
    } catch { return null; }
  }


  // ---- Ders planı: öğrenciye özel materyal (v6)
  function stageOpenOverlay() {
    const ov = document.getElementById('stageOverlay');
    if (ov && !ov.classList.contains('active')) {
      stageAnswerVisible = false;
      stageLoadPrefs();
      stageApplyFont();
      ov.classList.add('active');
      ov.classList.toggle('focus', stageFocusOn);
      stageRestoreDraft();
    }
  }

  async function stageStartPlan(id) {
    const plan = (App.state.lessonPlans || []).find(p => p.plan_id === id);
    if (!plan) return;
    try { await App.ensureFull((JSON.parse(plan.ogeler_json || '[]') || []).filter(x => x.tur === 'havuz').map(x => x.soru_id)); } catch { /* sahne tek tek tamamlar */ }
    const items = LessonPrep.toStageItems(plan);
    stageOpenOverlay();
    const sel = document.getElementById('stageNoteStudent');
    if (sel) sel.value = plan.ogrenci_kullanici_adi;
    const tt = document.getElementById('stageNoteTitle');
    if (tt && !tt.value) tt.value = plan.baslik || '';
    stageStartWith(items, plan.baslik, 'plan');
    stageSource.plan = plan.plan_id;
    stageSource.student = lcs(plan.ogrenci_kullanici_adi);
    stageUpdateHeader();
    stageSaveLast();
  }

  function stageStudentUser() {
    const q = stageQuestions[stageIndex];
    return lcs((q && q._student) || stageSource.student || document.getElementById('stageNoteStudent')?.value || '');
  }

  const STAGE_PACK_KEY = 'bil_stage_pack';
  function stagePackLoad() { try { return JSON.parse(localStorage.getItem(STAGE_PACK_KEY) || '{}') || {}; } catch { return {}; } }
  function stagePackSave(p) { try { localStorage.setItem(STAGE_PACK_KEY, JSON.stringify(p)); } catch { /* sorun değil */ } }
  function stagePackOf(u) { return stagePackLoad()[u] || []; }

  function stageCardOf(q) {
    const arr = r => { try { const v = JSON.parse(r || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
    const passage = App.splitMedia(String(q.ust_metin_veya_ses || ''))
      .filter(p => App.mediaTypeOf(p) === 'text').map(p => App.mediaContentOf(p)).join('\n').trim();
    const konu = String(q.seviye_konu || '').split('/').slice(1).join('/').trim() || String(q.seviye_konu || '').trim();
    return {
      key: String(q.soru_id),
      tur: 'hata',
      baslik: stageSource.label || 'Ders',
      kaynak: 'ders',
      icerik: { soru_kok: q.soru_kok || '', ust_metin: passage, secenekler: arr(q.secenekler_json), dogru_cevap: arr(q.dogru_cevap_json), aciklama: q.aciklama || '', konu, not: '' }
    };
  }

  function stageToggleError() {
    const q = stageQuestions[stageIndex];
    if (!q || stageMode !== 'board') return;
    const u = stageStudentUser();
    if (!u) { App.showToast('Önce öğrenci seçin (sağdaki "Öğrenci" kutusu).'); return; }
    const pack = stagePackLoad();
    const list = pack[u] || [];
    const i = list.findIndex(c => c.key === String(q.soru_id));
    if (i >= 0) list.splice(i, 1); else list.push(stageCardOf(q));
    pack[u] = list;
    stagePackSave(pack);
    stageUpdateHeader();
    renderStageBoard();
  }

  async function stageSendPack() {
    const u = stageStudentUser();
    if (!u) { App.showToast('Önce öğrenci seçin.'); return; }
    const list = stagePackOf(u);
    if (!list.length) { App.showToast('Gönderilecek kart yok. Sorularda "Hata defterine ekle"ye basın.'); return; }
    const res = await App.apiCall({ action: 'addStudentCards', ogrenci_kullanici_adi: u, cards: list.map(c => { const { key, ...rest } = c; return rest; }) });
    if (!res.ok) { App.showToast(res.error || 'Kartlar gönderilemedi.'); return; }
    const pack = stagePackLoad(); delete pack[u]; stagePackSave(pack);
    stageUpdateHeader();
    renderStageBoard();
    App.showToast(`${res.data.eklenen} kart öğrencinin Hata Defteri'ne gönderildi${res.data.atlanan ? ` (${res.data.atlanan} zaten vardı)` : ''}.`);
  }

  async function stageSaveToPool() {
    const q = stageQuestions[stageIndex];
    if (!q || q._kind !== 'adhoc' || q._havuz) return;
    const stu = App.state.users.find(x => lcs(x.kullanici_adi) === stageStudentUser());
    const arr = r => { try { return JSON.parse(r || '[]'); } catch { return []; } };
    const res = await App.apiCall({ action: 'addQuestion', question: {
      sinav_turu: q.sinav_turu && q.sinav_turu !== 'Ders' ? q.sinav_turu : (stu?.hedef_sinav || 'Genel İngilizce (A1-C1)'),
      beceri: q.beceri || 'Grammar & Vocabulary',
      soru_tipi: q.soru_tipi || 'Çoktan Seçmeli (Tek Cevap)',
      seviye_konu: q.seviye_konu ? `B2 / ${q.seviye_konu}` : 'B2 / Ders',
      kazanim: q.kazanim || '',
      ust_metin_veya_ses: q.ust_metin_veya_ses || '',
      soru_kok: q.soru_kok,
      secenekler: arr(q.secenekler_json),
      dogru_cevap: arr(q.dogru_cevap_json),
      aciklama: q.aciklama || ''
    } });
    if (!res.ok) { App.showToast(res.error || 'Havuza kaydedilemedi.'); return; }
    const newId = res.data?.soru_id || 'kayitli';
    q._havuz = newId;
    if (q._plan) LessonPrep.markPooled(q._plan, q._pi, newId);
    renderStageBoard();
    App.showToast('Soru havuza kaydedildi.');
  }

  function stageAddWord(i) {
    const q = stageQuestions[stageIndex];
    const el = document.getElementById('stageNoteVocab');
    if (!q || q._kind !== 'words' || !el) return;
    const list = i === -1 ? q.kelimeler : [q.kelimeler[i]];
    const cur = el.value.trim();
    const add = list.filter(Boolean).map(w => `${w.kelime}${w.anlam ? ':' + String(w.anlam).replace(/,/g, ' /') : ''}`);
    el.value = [cur, ...add].filter(Boolean).join(', ');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    stageNoteFlash(`${add.length} kelime ders kelimelerine eklendi — "Notu kaydet" ile öğrenciye flash kart olur`);
  }

  function stageTitleOf(q) {
    const ic = { file: '🖼', note: '📝', link: '🔗', words: '🃏' }[q._kind];
    if (ic) return `${ic} ${q.baslik || ''}`;
    return String(q.soru_kok || '(üst içerik)');
  }

  /** Soru olmayan öğeler (dosya, not, bağlantı, kelime listesi) için sahne gövdesi. */
  function stageOtherBoardHtml(q) {
    const nav = `<div class="stage-nav">
        <button type="button" class="btn-secondary" onclick="AdminModule.prevStageQuestion()">← Önceki</button>
        <button type="button" class="btn-primary" onclick="AdminModule.nextStageQuestion()">Sonraki →</button></div>`;
    const head = (label) => `<div class="stage-qhead"><div><span class="badge">${escapeHtml(label)}</span></div>
        <span class="stage-counter">Öğe ${stageIndex + 1} / ${stageQuestions.length}</span></div>`;
    if (q._kind === 'file') return `${head('Görsel / PDF')}<h2 class="stage-stem">${escapeHtml(q.baslik || '')}</h2>
        <div class="stage-file" data-fid="${escapeAttr(q.file_id)}" data-mime="${escapeAttr(q.mime || '')}"><p class="stage-muted">Yükleniyor…</p></div>${nav}`;
    if (q._kind === 'note') return `${head('Not')}<h2 class="stage-stem">${escapeHtml(q.baslik || '')}</h2>
        <div class="stage-note-body">${escapeHtml(q.metin || '')}</div>${nav}`;
    if (q._kind === 'link') {
      const isYt = /youtu\.?be/i.test(q.url || '');
      return `${head('Bağlantı / Video')}<h2 class="stage-stem">${escapeHtml(q.baslik || '')}</h2>
        ${isYt ? `<div class="stage-media">${App.renderMediaPlayerHtml('[Video] ' + q.url, false)}</div>` : ''}
        <p><a class="btn-secondary" href="${escapeAttr(q.url)}" target="_blank" rel="noopener noreferrer">↗ Yeni sekmede aç</a></p>${nav}`;
    }
    // words
    return `${head('Kelime listesi')}<h2 class="stage-stem">${escapeHtml(q.baslik || 'Kelime listesi')}</h2>
      <div class="stage-words">${(q.kelimeler || []).map((w, i) => `<div class="stage-word"><b>${escapeHtml(w.kelime)}</b><span>${escapeHtml(w.anlam || '')}</span>
        <button type="button" onclick="AdminModule.stageAddWord(${i})" title="Öğrencinin flash kartlarına ekle">🃏</button></div>`).join('')}</div>
      <p><button type="button" class="btn-accent btn-sm" onclick="AdminModule.stageAddWord(-1)">🃏 Hepsini flash karta ekle</button></p>${nav}`;
  }

  async function stageHydrateFiles(board) {
    for (const el of board.querySelectorAll('.stage-file')) {
      const res = await App.fetchUploadedUrl(el.dataset.fid);
      if (!el.isConnected) return;
      if (!res.ok) { el.innerHTML = `<p class="stage-muted">Dosya açılamadı: ${escapeHtml(res.error || '')}</p>`; continue; }
      const mime = res.mimeType || el.dataset.mime || '';
      el.innerHTML = /^image\//i.test(mime)
        ? `<a href="${escapeAttr(res.url)}" target="_blank" rel="noopener"><img class="stage-img" src="${escapeAttr(res.url)}" alt="" /></a>`
        : `<iframe class="stage-pdf" src="${escapeAttr(res.url)}" title="PDF"></iframe>`;
    }
  }

  function stageResume() {
    const d = stageLast();
    if (!d) return;
    stageStartWith(d.list, d.label, d.kind, d.index || 0);
    if (d.kind === 'plan') { stageSource.plan = d.plan; stageSource.student = (d.list[0] && d.list[0]._student) || ''; stageUpdateHeader(); }
  }

  function stageTestsList() {
    const seen = new Set();
    const out = [];
    (App.state.assignments || []).slice().reverse().forEach(a => {
      const meta = parseJson(a.soru_veya_icerik_json, {});
      const ids = Array.isArray(meta.question_ids) ? meta.question_ids : [];
      if (!ids.length) return;
      const key = `${a.baslik}|${ids.join(',')}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ key, title: a.baslik || '(adsız)', ids, target: a.hedef_kullanici_veya_grup || '', odev: a.odev_id });
    });
    return out;
  }

  function stageStartTest(idx) {
    const t = stageTestsList()[idx];
    if (!t) return;
    const list = t.ids.map(id => App.state.questions.find(q => q.soru_id === id)).filter(Boolean);
    stageStartWith(list, t.title, 'test');
  }

  function stageFilteredPool() {
    const f = stageFilter;
    return App.state.questions.filter(q => {
      if (f.exam && q.sinav_turu !== f.exam) return false;
      if (f.skill && q.beceri !== f.skill) return false;
      if (f.type && App.questionTypeOf(q) !== f.type) return false;
      if (f.level && !levelsOf(q).includes(f.level)) return false;
      return true;
    });
  }

  function stageSetFilter(key, val) {
    stageFilter[key] = key === 'shuffle' ? Boolean(val) : val;
    if (key === 'exam' || key === 'skill') stageFilter.type = '';
    renderStageBoard();
  }

  function stageStartFilter() {
    let list = stageFilteredPool();
    if (stageFilter.shuffle) {
      list = list.slice();
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    }
    const f = stageFilter;
    const label = [f.exam, f.type, f.level, f.skill].filter(Boolean).join(' · ') || 'Tüm sorular';
    stageStartWith(list, label, 'filter');
  }

  function stageWrongIdsOf(username) {
    const u = lcs(username);
    const ids = [];
    (App.state.assignments || []).forEach(a => {
      if (lcs(a.hedef_kullanici_veya_grup) !== u) return;
      const p = parseJson(a.ogrenci_cevabi_json, {});
      (Array.isArray(p.answers) ? p.answers : []).forEach(it => {
        if (it && it.is_correct === false && it.soru_id && !ids.includes(it.soru_id)) ids.push(it.soru_id);
      });
    });
    return ids.filter(id => App.state.questions.some(q => q.soru_id === id));
  }

  function stageSetStudent(v) { stageFilter.student = v; renderStageBoard(); }

  function stageStartWrong() {
    const u = stageFilter.student;
    if (!u) return;
    const ids = stageWrongIdsOf(u);
    const st = App.state.users.find(x => lcs(x.kullanici_adi) === lcs(u));
    stageStartWith(ids.map(id => App.state.questions.find(q => q.soru_id === id)), `${st?.ad_soyad || u} – yanlışlar`, 'wrong');
  }

  function stageStartEmpty() {
    stageStartWith([], 'Boş sahne', 'empty');
  }

  function renderStageStart(board) {
    const pool = App.state.questions;
    const f = stageFilter;
    const uniq = arr => Array.from(new Set(arr.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'tr'));
    const sel = (key, opts, allLabel) => `<select onchange="AdminModule.stageSetFilter('${key}', this.value)">
      <option value="">${allLabel}</option>${opts.map(o => `<option value="${escapeAttr(o.v)}" ${f[key] === o.v ? 'selected' : ''}>${escapeHtml(o.t)}</option>`).join('')}</select>`;
    const base = pool.filter(q => (!f.exam || q.sinav_turu === f.exam) && (!f.skill || q.beceri === f.skill));
    const cnt = new Map();
    base.forEach(q => { const t = App.questionTypeOf(q); cnt.set(t, (cnt.get(t) || 0) + 1); });
    const typeOpts = Array.from(cnt.keys()).sort((a, b) => a.localeCompare(b, 'tr')).map(t => ({ v: t, t: `${t} (${cnt.get(t)})` }));
    const matched = stageFilteredPool().length;

    const tests = stageTestsList();
    const plansAll = (App.state.lessonPlans || []).map(p => ({
      plan_id: p.plan_id, baslik: p.baslik, ders_tarihi: p.ders_tarihi,
      n: parseJson(p.ogeler_json, []).length,
      stuName: (App.state.users.find(u => lcs(u.kullanici_adi) === lcs(p.ogrenci_kullanici_adi)) || {}).ad_soyad || p.ogrenci_kullanici_adi
    })).sort((a, b) => String(b.ders_tarihi || '').localeCompare(String(a.ders_tarihi || '')));
    const last = stageLast();
    const students = App.state.users.filter(u => u.rol === 'ogrenci');
    const wrongN = f.student ? stageWrongIdsOf(f.student).length : 0;

    board.innerHTML = `
      <h2 class="stage-start-title">Bugün ne gösterelim?</h2>
      <div class="stage-start-grid">
        <section class="stage-card">
          <h3>📚 Ders planlarım</h3>
          ${plansAll.length ? `<div class="stage-test-list">${plansAll.slice(0, 40).map(p => `
            <button type="button" class="stage-test" onclick="AdminModule.stageStartPlan('${escapeAttr(p.plan_id)}')">
              <b>${escapeHtml(p.baslik)}</b> <small>${escapeHtml(p.stuName)} · ${escapeHtml(p.ders_tarihi || '')} · ${p.n} öğe</small></button>`).join('')}</div>`
            : '<p class="stage-muted">Henüz ders planı yok. Menüden <b>Ders Hazırlığı</b> ile öğrenciye özel plan oluşturun.</p>'}
        </section>

        <section class="stage-card">
          <h3>📝 Hazırladığım testlerden</h3>
          ${tests.length ? `<div class="stage-test-list">${tests.slice(0, 40).map((t, i) => `
            <button type="button" class="stage-test" onclick="AdminModule.stageStartTest(${i})">
              <b>${escapeHtml(t.title)}</b> <small>${t.ids.length} soru · ${escapeHtml(t.target)}</small></button>`).join('')}</div>`
            : '<p class="stage-muted">Henüz soru içeren bir test/ödev yok. "Sınav Oluştur" ile hazırlayın.</p>'}
        </section>

        <section class="stage-card">
          <h3>🔎 Filtreyle seç</h3>
          <div class="stage-filter-row">
            ${sel('exam', uniq(pool.map(q => q.sinav_turu)).map(v => ({ v, t: v })), 'Tüm sınavlar')}
            ${sel('skill', uniq(base.map(q => q.beceri)).map(v => ({ v, t: v })), 'Tüm beceriler')}
            ${sel('type', typeOpts, 'Tüm soru tipleri')}
            ${sel('level', LEVELS.filter(l => base.some(q => levelsOf(q).includes(l))).map(v => ({ v, t: v })), 'Tüm seviyeler')}
          </div>
          <label class="stage-check"><input type="checkbox" ${f.shuffle ? 'checked' : ''} onchange="AdminModule.stageSetFilter('shuffle', this.checked)"> Rastgele sırala</label>
          <button type="button" class="btn-primary" ${matched ? '' : 'disabled'} onclick="AdminModule.stageStartFilter()">▶ Başlat · ${matched} soru</button>
        </section>

        <section class="stage-card">
          <h3>🧑‍🎓 Öğrencinin yanlışlarından</h3>
          <select onchange="AdminModule.stageSetStudent(this.value)">
            <option value="">-- Öğrenci seçin --</option>
            ${students.map(u => `<option value="${escapeAttr(u.kullanici_adi)}" ${f.student === u.kullanici_adi ? 'selected' : ''}>${escapeHtml(u.ad_soyad)} (@${escapeHtml(u.kullanici_adi)})</option>`).join('')}
          </select>
          <p class="stage-muted">${f.student ? (wrongN ? `${wrongN} farklı yanlış soru var.` : 'Bu öğrencinin yanlış yaptığı soru bulunamadı.') : 'Çözdüğü testlerde yanlış yaptığı sorular tek listede açılır.'}</p>
          <button type="button" class="btn-primary" ${wrongN ? '' : 'disabled'} onclick="AdminModule.stageStartWrong()">▶ Başlat</button>
        </section>

        <section class="stage-card">
          <h3>⬜ Boş sahne</h3>
          <p class="stage-muted">Soru olmadan sadece not alanı. Ders sırasında Ctrl+K ile soru arayıp sıraya ekleyebilirsiniz.</p>
          <button type="button" class="btn-secondary" onclick="AdminModule.stageStartEmpty()">Boş sahneyi aç</button>
        </section>

        ${last ? `<section class="stage-card">
          <h3>↩ Son kaldığım yer</h3>
          <p class="stage-muted"><b>${escapeHtml(last.label || 'Önceki oturum')}</b> · soru ${Math.min((last.index || 0) + 1, Math.max(last.list.length, 1))} / ${last.list.length}</p>
          <button type="button" class="btn-accent" onclick="AdminModule.stageResume()">Devam et</button>
        </section>` : ''}
      </div>`;
  }

  // ---- Sıra (ders planı): soru ekle / çıkar / taşı
  function stageQueueToggle() {
    const box = document.getElementById('stageQueue');
    if (!box) return;
    if (box.classList.contains('open')) { stageQueueClose(); return; }
    box.classList.add('open');
    stageRenderQueue();
  }
  function stageQueueClose() { document.getElementById('stageQueue')?.classList.remove('open'); }

  function stageRenderQueue() {
    const box = document.getElementById('stageQueue');
    if (!box || !box.classList.contains('open')) return;
    box.innerHTML = `<div class="stage-queue-head"><b>📋 Ders sırası (${stageQuestions.length})</b>
        <button type="button" onclick="AdminModule.stageQueueClose()">✕</button></div>` +
      (stageQuestions.length ? stageQuestions.map((q, i) => `
        <div class="stage-queue-row ${stageMode === 'board' && i === stageIndex ? 'cur' : ''}">
          <button type="button" class="q-main" onclick="AdminModule.stageGo(${i})"><b>${i + 1}.</b> ${escapeHtml(stageTitleOf(q).slice(0, 70))}
            <small>${escapeHtml(q._kind && q._kind !== 'q' && q._kind !== 'adhoc' ? '' : App.questionTypeOf(q))}</small></button>
          <button type="button" title="Yukarı" onclick="AdminModule.stageMoveInQueue(${i}, -1)">↑</button>
          <button type="button" title="Aşağı" onclick="AdminModule.stageMoveInQueue(${i}, 1)">↓</button>
          <button type="button" title="Sıradan çıkar" onclick="AdminModule.stageRemoveFromQueue(${i})">✕</button>
        </div>`).join('') : '<div class="stage-search-none">Sıra boş. Ctrl+K ile soru arayıp ekleyin.</div>');
  }

  function stageQueueChanged() {
    if (stageIndex >= stageQuestions.length) stageIndex = Math.max(0, stageQuestions.length - 1);
    stageSaveLast();
    stageUpdateHeader();
    stageRenderQueue();
    if (stageMode === 'board') renderStageBoard();
  }

  /** Soruyu sıraya ekler. where: 'next' (şu sorudan sonra) | 'end'. */
  function stageAddToQueue(id, where) {
    const q = App.state.questions.find(x => x.soru_id === id);
    if (!q) return;
    const exist = stageQuestions.findIndex(x => x.soru_id === id);
    if (exist >= 0) { stageGo(exist); return; }
    const at = where === 'end' || !stageQuestions.length ? stageQuestions.length
      : (stageMode === 'board' ? stageIndex + 1 : stageQuestions.length);
    stageQuestions.splice(at, 0, q);
    if (!stageSource.label || stageSource.kind === 'empty') stageSource = { kind: stageSource.kind || 'manual', label: stageSource.label || 'Elle hazırlanan sıra' };
    stageMode = 'board';
    if (where !== 'end') stageIndex = at; // "şuradan sonra ekle ve aç"
    stageAnswerVisible = false;
    stageSearch('');
    const si = document.getElementById('stageSearch'); if (si) si.value = '';
    stageQueueChanged();
    if (where === 'end') stageNoteFlash('Sıraya eklendi');
  }

  function stageRemoveFromQueue(i) {
    if (i < 0 || i >= stageQuestions.length) return;
    stageQuestions.splice(i, 1);
    if (i < stageIndex) stageIndex--;
    stageQueueChanged();
  }

  function stageMoveInQueue(i, d) {
    const j = i + d;
    if (j < 0 || j >= stageQuestions.length) return;
    [stageQuestions[i], stageQuestions[j]] = [stageQuestions[j], stageQuestions[i]];
    if (stageIndex === i) stageIndex = j; else if (stageIndex === j) stageIndex = i;
    stageQueueChanged();
  }

  function closeStageMode() {
    stageSaveDraft();
    stagePaletteClose();
    stageHl = {};
    document.getElementById('stageOverlay')?.classList.remove('active');
  }

  function stageIsOpen() { return document.getElementById('stageOverlay')?.classList.contains('active'); }

  function stageGo(i) {
    if (!stageQuestions.length) return;
    stageMode = 'board';
    stageIndex = ((i % stageQuestions.length) + stageQuestions.length) % stageQuestions.length;
    stageAnswerVisible = false;
    stageSearch('');
    const si = document.getElementById('stageSearch');
    if (si) si.value = '';
    renderStageBoard();
    stageUpdateHeader();
    stageSaveLast();
    stageRenderQueue();
    document.getElementById('stageBoardContent')?.scrollTo?.(0, 0);
  }
  function nextStageQuestion() { stageGo(stageIndex + 1); }
  function prevStageQuestion() { stageGo(stageIndex - 1); }

  function toggleStageAnswer() {
    stageAnswerVisible = !stageAnswerVisible;
    renderStageBoard();
  }

  function stageFont(d) {
    stageFs = Math.max(0, Math.min(5, stageFs + d));
    try { localStorage.setItem(STAGE_FS_KEY, String(stageFs)); } catch { /* sorun değil */ }
    stageApplyFont();
  }

  function stageFocus() {
    stageFocusOn = !stageFocusOn;
    document.getElementById('stageOverlay')?.classList.toggle('focus', stageFocusOn);
    const b = document.getElementById('stageFocusBtn');
    if (b) b.classList.toggle('on', stageFocusOn);
  }

  function stageHelp() {
    const el = document.getElementById('stageHelp');
    if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
  }

  function stageSearch(raw) {
    const box = document.getElementById('stageSearchResults');
    if (!box) return;
    const q = String(raw || '').trim().toLocaleLowerCase('tr');
    if (q.length < 2) { box.classList.remove('open'); box.innerHTML = ''; return; }
    const hits = [];
    App.state.questions.forEach(x => {
      if (hits.length >= 8) return;
      const hay = [x.soru_kok, x.seviye_konu, x.beceri, x.soru_id, x.kazanim, App.questionTypeOf(x)].join(' ').toLocaleLowerCase('tr');
      if (hay.includes(q)) hits.push(x);
    });
    box.innerHTML = hits.length
      ? hits.map(x => {
        const i = stageQuestions.findIndex(y => y.soru_id === x.soru_id);
        return `<div class="stage-sr-row">
          <button type="button" class="sr-main" onclick="AdminModule.stageAddToQueue('${escapeAttr(x.soru_id)}', 'next')">
            ${i >= 0 ? `<b>${i + 1}.</b> ` : '<b>＋</b> '}${escapeHtml(String(x.soru_kok || '(üst içerik)').slice(0, 80))}
            <small>${escapeHtml(App.questionTypeOf(x))} · ${escapeHtml(x.sinav_turu || '')}</small></button>
          ${i >= 0 ? '<span class="sr-in">sırada</span>' : `<button type="button" class="sr-end" title="Sıranın sonuna ekle" onclick="AdminModule.stageAddToQueue('${escapeAttr(x.soru_id)}', 'end')">Sona</button>`}
        </div>`;
      }).join('')
      : '<div class="stage-search-none">Eşleşen soru yok.</div>';
    box.classList.add('open');
  }

  function stageActionsHtml(q) {
    const u = stageStudentUser();
    const inPack = u && stagePackOf(u).some(c => c.key === String(q.soru_id));
    const stu = App.state.users.find(x => lcs(x.kullanici_adi) === u);
    return `<div class="stage-actions">
      <button type="button" id="stageHlClear" style="display:none" onclick="AdminModule.stageHlClear()" title="Bu sorudaki tüm fosforlu işaretleri sil">🧹 İşaretleri temizle</button>
      <button type="button" class="${inPack ? 'on' : ''}" onclick="AdminModule.stageToggleError()">${inPack ? '✓ Hata defterine eklenecek (geri al)' : '📓 Hata defterine ekle'}</button>
      ${q._kind === 'adhoc' ? (q._havuz ? '<span class="stage-actions-note">🗂 Havuzda kayıtlı</span>' : '<button type="button" onclick="AdminModule.stageSaveToPool()">➕ Havuza kaydet</button>') : ''}
      <span class="stage-actions-note">${stu ? 'Öğrenci: ' + escapeHtml(stu.ad_soyad) : 'Öğrenci seçilmedi (sağdaki kutudan seçin)'} · Göndermek için üstteki 📤</span>
    </div>`;
  }

  /** Sahne listesindeki kopya hâlâ hafifse, havuzda tam hali inmişse alanları ona taşır. */
  function stageHydrate(q) {
    const full = App.state.questions.find(x => x.soru_id === q.soru_id);
    if (!full || full === q) return;
    if (full._gone) { q._gone = 1; return; }
    if (full._lite) return;
    const keep = {};
    ['_plan', '_pi', '_student', '_kind'].forEach(k => { if (q[k] !== undefined) keep[k] = q[k]; });
    Object.assign(q, full, keep);
    delete q._lite; delete q._ms;
  }

  function renderStageBoard() {
    const board = document.getElementById('stageBoardContent');
    if (!board) return;

    if (stageMode === 'start') {
      const pr = document.querySelector('#stageProgress span');
      if (pr) pr.style.width = '0%';
      renderStageStart(board);
      return;
    }
    const prog = document.querySelector('#stageProgress span');
    if (prog) prog.style.width = stageQuestions.length ? `${((stageIndex + 1) / stageQuestions.length) * 100}%` : '0%';

    if (!stageQuestions.length) {
      board.innerHTML = `<p class="stage-muted">Sahnede soru yok. <b>Ctrl+K</b> ile soru arayıp sıraya ekleyebilir, sağ taraftan ders notu alabilirsiniz.</p>
        <button type="button" class="btn-secondary" onclick="AdminModule.stageShowStart()">☰ Kaynak seç</button>`;
      return;
    }

    const q = stageQuestions[stageIndex];
    if (q._lite) stageHydrate(q);
    if (q._lite && !q._gone && !q._tried) {
      // Tam soru henüz inmedi: bu soruyu ve sıradaki birkaçını çek, sonra yeniden çiz
      q._tried = 1;
      board.innerHTML = '<p class="stage-muted">⏳ Soru yükleniyor…</p>';
      App.ensureFull(stageQuestions.slice(stageIndex, stageIndex + 6).map(x => x.soru_id)).then(() => {
        if (stageIsOpen() && stageQuestions[stageIndex] === q) renderStageBoard();
      });
      return;
    }
    if (stageQuestions[stageIndex + 1] && stageQuestions[stageIndex + 1]._lite) {
      App.ensureFull(stageQuestions.slice(stageIndex + 1, stageIndex + 7).map(x => x.soru_id));   // arka planda hazırla
    }
    if (['file', 'note', 'link', 'words'].includes(q._kind)) {
      board.innerHTML = stageOtherBoardHtml(q);
      if (q._kind === 'file') stageHydrateFiles(board);
      App.hydrateDriveAudioPlayers(board);
      return;
    }
    let opts = [];
    let ans = [];
    try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
    try { ans = JSON.parse(q.dogru_cevap_json || '[]'); } catch { ans = []; }
    const isAns = o => stageAnswerVisible && ans.map(a => String(a).trim().toLowerCase()).includes(String(o).trim().toLowerCase());

    board.innerHTML = `
      <div class="stage-qhead">
        <div>
          <span class="badge">${escapeHtml(q.sinav_turu)}</span>
          <span class="badge">${escapeHtml(q.beceri)}</span>
          <span class="badge">${escapeHtml(q.seviye_konu || '')}</span>
        </div>
        <span class="stage-counter">Soru ${stageIndex + 1} / ${stageQuestions.length}</span>
      </div>

      <div class="stage-media">${App.renderMediaPlayerHtml(q.ust_metin_veya_ses, false)}</div>
      <h2 class="stage-stem">${escapeHtml(q.soru_kok || '')}</h2>

      ${opts.length ? `
        <div class="stage-opts">
          ${opts.map((o, i) => `
            <div class="option-item stage-opt ${isAns(o) ? 'is-correct' : ''}">
              <strong class="option-letter">${String.fromCharCode(65 + i)}</strong>
              <span>${escapeHtml(o)}</span>
              ${isAns(o) ? '<em class="stage-tick">✓</em>' : ''}
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${stageAnswerVisible ? `
        <div class="stage-answer">
          <div><strong>Doğru Yanıt:</strong> ${escapeHtml(ans.join(' | ') || 'Belirtilmemiş')}</div>
          ${q.aciklama ? `<div style="margin-top:8px;"><strong>Açıklama:</strong> ${escapeHtml(q.aciklama)}</div>` : ''}
        </div>
      ` : ''}

      <div class="stage-nav">
        <button type="button" class="btn-secondary" onclick="AdminModule.prevStageQuestion()">← Önceki</button>
        <button type="button" class="btn-accent" onclick="AdminModule.toggleStageAnswer()">
          ${stageAnswerVisible ? 'Çözümü Gizle' : 'Çözümü Göster'}
        </button>
        <button type="button" class="btn-primary" onclick="AdminModule.nextStageQuestion()">Sonraki →</button>
      </div>
      ${stageActionsHtml(q)}
    `;

    App.hydrateDriveAudioPlayers(board);
    stageHlRender();
  }

  // ---- Fosforlu kalem (highlighter): sorudaki metni seç → renk seç. Sadece ekranda; öğrenciye gitmez, Sheet'e yazılmaz.
  const HL_COLORS = [['y', 'Sarı', '#fde047'], ['g', 'Yeşil', '#86efac'], ['p', 'Pembe', '#f9a8d4'], ['c', 'Turkuaz', '#67e8f9']];
  let stageHl = {};   // soru_id → { blokAnahtarı: [{ s, e, c }] }  (s/e: bloktaki karakter sırası)

  /** İşaretlenebilir metin blokları: okuma parçası, soru kökü, şıklar. */
  function stageHlBlocks() {
    const board = document.getElementById('stageBoardContent');
    if (!board) return [];
    const out = [];
    board.querySelectorAll('.stage-media div[style*="surface-sunk"] > div').forEach((el, i) => out.push({ key: 'm' + i, el }));
    const st = board.querySelector('.stage-stem');
    if (st) out.push({ key: 's', el: st });
    board.querySelectorAll('.stage-opt > span').forEach((el, i) => out.push({ key: 'o' + i, el }));
    return out;
  }

  /** Aralıklar çakışmaz: yeni işaret eskinin üstünü keser; color=null ise o aralık silinir. */
  function hlAdd(list, s, e, c) {
    const out = [];
    list.forEach(x => {
      if (x.e <= s || x.s >= e) { out.push(x); return; }
      if (x.s < s) out.push({ s: x.s, e: s, c: x.c });
      if (x.e > e) out.push({ s: e, e: x.e, c: x.c });
    });
    if (c) out.push({ s, e, c });
    return out.sort((p, q) => p.s - q.s);
  }

  function hlWrap(el, s, e, c) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const todo = [];
    let pos = 0;
    let n;
    while ((n = walker.nextNode())) {
      const len = n.nodeValue.length;
      const a = Math.max(s, pos), b = Math.min(e, pos + len);
      if (a < b) todo.push({ n, a: a - pos, b: b - pos });
      pos += len;
    }
    todo.forEach(({ n: node, a: from, b: to }) => {
      let mid = node;
      if (from > 0) mid = node.splitText(from);
      if (to - from < mid.nodeValue.length) mid.splitText(to - from);
      const m = document.createElement('mark');
      m.className = 'stage-hl';
      m.dataset.c = c;
      mid.parentNode.insertBefore(m, mid);
      m.appendChild(mid);
    });
  }

  function stageHlRender() {
    const board = document.getElementById('stageBoardContent');
    if (!board) return;
    board.querySelectorAll('mark.stage-hl').forEach(m => {
      const p = m.parentNode;
      while (m.firstChild) p.insertBefore(m.firstChild, m);
      p.removeChild(m);
      p.normalize();
    });
    const q = stageQuestions[stageIndex];
    const data = q ? stageHl[q.soru_id] : null;
    let any = false;
    if (data) {
      stageHlBlocks().forEach(({ key, el }) => (data[key] || []).forEach(h => { hlWrap(el, h.s, h.e, h.c); any = true; }));
    }
    const btn = document.getElementById('stageHlClear');
    if (btn) btn.style.display = any ? '' : 'none';
  }

  /** Seçili metni boyar; color=null ise seçili yerdeki işareti siler. */
  function stageHighlight(color) {
    const sel = window.getSelection();
    const q = stageQuestions[stageIndex];
    if (!sel || sel.isCollapsed || !sel.rangeCount || !q) return;
    const range = sel.getRangeAt(0);
    stageHlBlocks().forEach(({ key, el }) => {
      if (!range.intersectsNode(el)) return;
      const full = document.createRange();
      full.selectNodeContents(el);
      const r = range.cloneRange();
      if (r.compareBoundaryPoints(Range.START_TO_START, full) < 0) r.setStart(full.startContainer, full.startOffset);
      if (r.compareBoundaryPoints(Range.END_TO_END, full) > 0) r.setEnd(full.endContainer, full.endOffset);
      const pre = document.createRange();
      pre.selectNodeContents(el);
      pre.setEnd(r.startContainer, r.startOffset);
      const s = pre.toString().length;
      const e = s + r.toString().length;
      if (e <= s) return;
      if (!stageHl[q.soru_id]) stageHl[q.soru_id] = {};
      const d = stageHl[q.soru_id];
      d[key] = hlAdd(d[key] || [], s, e, color);
    });
    sel.removeAllRanges();
    document.getElementById('stageSelBar')?.classList.remove('show');
    stageHlRender();
  }

  function stageHlClear() {
    const q = stageQuestions[stageIndex];
    if (q) delete stageHl[q.soru_id];
    stageHlRender();
  }

  // ---- hızlı kelime / not yakalama: soru üzerinde metin seç → tek tık ekle
  function stageSelBar() {
    let bar = document.getElementById('stageSelBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'stageSelBar';
      bar.className = 'stage-selbar';
      bar.innerHTML = `<button type="button" data-k="vocab">＋ Kelime</button><button type="button" data-k="note">＋ Nota ekle</button>
        <span class="stage-selbar-sep" data-k-only="hl"></span>
        ${HL_COLORS.map(([k, name, c]) => `<button type="button" class="hl-dot" data-h="${k}" style="background:${c}" title="Fosforlu kalem: ${name}" aria-label="${name}"></button>`).join('')}
        <button type="button" class="hl-erase" data-h="" title="Seçili yerdeki işareti sil" aria-label="İşareti sil">⌫</button>`;
      bar.addEventListener('mousedown', e => e.preventDefault());
      bar.addEventListener('click', e => {
        const h = e.target.closest('button[data-h]');
        if (h) { stageHighlight(h.dataset.h || null); return; }
        const b = e.target.closest('button[data-k]');
        if (b) stageCapture(b.dataset.k);
      });
      document.getElementById('stageOverlay')?.appendChild(bar);
    }
    return bar;
  }

  function stageSelectedText() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return '';
    const board = document.getElementById('stageBoardContent');
    if (!board || !board.contains(sel.anchorNode)) return '';
    return sel.toString().replace(/\s+/g, ' ').trim();
  }

  function stageUpdateSelBar() {
    const bar = stageSelBar();
    const txt = stageSelectedText();
    const q = stageQuestions[stageIndex];
    const canHl = Boolean(q) && !['file', 'note', 'link', 'words'].includes(q._kind);
    if (!txt || txt.length > 4000 || (txt.length > 200 && !canHl)) { bar.classList.remove('show'); return; }
    const r = window.getSelection().getRangeAt(0).getBoundingClientRect();
    bar.style.left = `${Math.max(8, Math.min(window.innerWidth - 330, r.left))}px`;
    bar.style.top = `${Math.max(60, r.top - 48)}px`;
    const short = txt.length <= 200;
    bar.querySelector('[data-k="vocab"]').style.display = short && txt.split(' ').length <= 5 ? '' : 'none';
    bar.querySelector('[data-k="note"]').style.display = short ? '' : 'none';
    bar.querySelectorAll('.hl-dot, .hl-erase, .stage-selbar-sep').forEach(el => { el.style.display = canHl ? '' : 'none'; });
    bar.classList.add('show');
  }

  function stageCapture(kind) {
    const txt = stageSelectedText();
    if (!txt) return;
    if (kind === 'vocab') {
      const el = document.getElementById('stageNoteVocab');
      const list = el.value.split(',').map(x => x.trim()).filter(Boolean);
      const word = txt.replace(/[.,;:!?"“”()]/g, '').trim();
      if (word && !list.some(x => x.toLowerCase() === word.toLowerCase())) list.push(word);
      el.value = list.join(', ');
      stageNoteFlash(`“${word}” kelime listesine eklendi`);
    } else {
      const el = document.getElementById('stageNoteBody');
      el.value = (el.value ? el.value.replace(/\s+$/, '') + '\n' : '') + '• ' + txt;
      stageNoteFlash('Not alanına eklendi');
    }
    window.getSelection().removeAllRanges();
    document.getElementById('stageSelBar')?.classList.remove('show');
    stageSaveDraft();
  }

  function stageNoteFlash(text) {
    const el = document.getElementById('stageNoteStatus');
    if (!el) return;
    el.textContent = '✓ ' + text;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // ---- not taslağı: kapanırsa/yenilenirse kaybolmaz
  function stageSaveDraft() {
    try {
      const d = {
        s: document.getElementById('stageNoteStudent')?.value || '',
        t: document.getElementById('stageNoteTitle')?.value || '',
        b: document.getElementById('stageNoteBody')?.value || '',
        v: document.getElementById('stageNoteVocab')?.value || ''
      };
      if (d.t || d.b || d.v) localStorage.setItem(STAGE_DRAFT_KEY, JSON.stringify(d));
      else localStorage.removeItem(STAGE_DRAFT_KEY);
    } catch { /* sorun değil */ }
  }
  function stageRestoreDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(STAGE_DRAFT_KEY) || 'null');
      if (!d) return;
      const set = (id, v) => { const el = document.getElementById(id); if (el && !el.value) el.value = v || ''; };
      set('stageNoteTitle', d.t); set('stageNoteBody', d.b); set('stageNoteVocab', d.v);
      if (d.s) set('stageNoteStudent', d.s);
      if (d.t || d.b || d.v) stageNoteFlash('Kaydedilmemiş not taslağı geri yüklendi');
    } catch { /* sorun değil */ }
  }

  document.addEventListener('input', e => {
    if (e.target.closest?.('.stage-notes-pane')) {
      clearTimeout(stageDraftTimer);
      stageDraftTimer = setTimeout(stageSaveDraft, 400);
    }
  });
  document.addEventListener('change', e => {
    if (e.target && e.target.id === 'stageNoteStudent' && stageIsOpen() && stageMode === 'board') { stageUpdateHeader(); renderStageBoard(); }
  });
  document.addEventListener('mouseup', () => { if (stageIsOpen()) setTimeout(stageUpdateSelBar, 0); });
  document.addEventListener('keyup', e => { if (stageIsOpen() && e.key.startsWith('Arrow') && e.shiftKey) stageUpdateSelBar(); });

  document.addEventListener('keydown', e => {
    if (!stageIsOpen()) return;
    const tag = document.activeElement?.tagName;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag || '');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('stageSearch')?.focus(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); saveStageNote(); return; }
    if (e.key === 'Escape') {
      const si = document.getElementById('stageSearch');
      if (document.getElementById('stageSearchResults')?.classList.contains('open')) { stageSearch(''); if (si) si.value = ''; si?.blur(); }
      else if (typing) document.activeElement.blur();
      else closeStageMode();
      e.stopPropagation();
      return;
    }
    if (typing) return;
    if (stageMode === 'start') return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); nextStageQuestion(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prevStageQuestion(); }
    else if (e.key === ' ' || e.key.toLowerCase() === 's') { e.preventDefault(); toggleStageAnswer(); }
    else if (e.key.toLowerCase() === 'f') { stageFocus(); }
    else if (e.key === '+' || e.key === '=') stageFont(1);
    else if (e.key === '-') stageFont(-1);
  });
  document.addEventListener('click', e => {
    if (stageIsOpen() && !e.target.closest('.stage-search-wrap')) document.getElementById('stageSearchResults')?.classList.remove('open');
  });

  /* ======================================================================
     ÖĞRENCİ PROFİLİ & TEST DETAYI
     ====================================================================== */
  const profileState = {
    username: '',
    tab: 'overview',          // overview | tests | tasks
    open: {},                 // odev_id -> açık mı
    filter: {}                // odev_id -> all | wrong | blank | review
  };

  const lcs = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();

  function parseJson(raw, fallback) {
    if (raw && typeof raw === 'object') return raw;
    try {
      const v = JSON.parse(raw || '');
      return v === null || v === undefined ? fallback : v;
    } catch { return fallback; }
  }

  function formatDuration(sec) {
    const n = Number(sec);
    if (!isFinite(n) || n <= 0) return '—';
    const m = Math.floor(n / 60);
    const s = n % 60;
    if (m === 0) return `${s} sn`;
    return s ? `${m} dk ${s} sn` : `${m} dk`;
  }

  function toDate(v) {
    if (!v) return null;
    const str = String(v).trim();
    const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str) ? str.replace(' ', 'T') : str);
    return isNaN(d.getTime()) ? null : d;
  }

  function formatDate(d) {
    if (!d) return '—';
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
      d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }

  function formatShortDate(d) {
    return d ? d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }) : '';
  }

  function isTestRow(row, parsedAns) {
    const meta = parseJson(row.soru_veya_icerik_json, {});
    return Array.isArray(meta.question_ids) || Array.isArray(parsedAns.answers);
  }

  function isPlacementRow(row) {
    // Öğrenci tarafındaki isPlacementAssignment ile aynı kural
    const meta = parseJson(row.soru_veya_icerik_json, {});
    if (meta.test_category === 'practice') return false;
    if (meta.test_category === 'placement') return true;
    const m = lcs(row.modul);
    const title = lcs(row.baslik);
    return m.includes('seviye tespit') || title.includes('seviye tespit') || title.includes('placement');
  }

  function splitLevelTopic(raw) {
    const parts = String(raw || '').split(' - ');
    return { level: (parts[0] || '').trim(), topic: parts.slice(1).join(' - ').trim() };
  }

  function answerStatus(item) {
    const given = String(item.cevap || '').trim();
    const blank = !given || given.startsWith('(Boş');
    if (item.is_correct === true) return 'correct';
    if (item.is_correct === false) return blank ? 'blank' : 'wrong';
    return 'review';
  }

  /** Öğrencinin tüm görev/test kayıtlarını tek listede toplar. */
  function collectStudentWork(stu) {
    const username = lcs(stu.kullanici_adi);
    const group = lcs(stu.grup_sinif);
    const all = App.state.assignments || [];

    const own = all.filter(a => lcs(a.hedef_kullanici_veya_grup) === username);
    const copiedSources = new Set(own.map(a => String(a.kaynak_odev_id || '')).filter(Boolean));

    // Grup/tümü şablonları: öğrenci henüz kendi kopyasını oluşturmadıysa "bekliyor" sayılır
    const pendingTemplates = all.filter(a => {
      const t = lcs(a.hedef_kullanici_veya_grup);
      if (t === username) return false;
      const matches = t === 'tumu' || (group && group !== 'bireysel' && t === group);
      return matches && !copiedSources.has(String(a.odev_id));
    });

    const build = (row, isTemplate) => {
      const parsed = isTemplate ? {} : parseJson(row.ogrenci_cevabi_json, {});
      const answers = Array.isArray(parsed.answers) ? parsed.answers : [];
      const test = isTestRow(row, parsed);
      const done = !isTemplate && lcs(row.durum) === 'tamamlandi';
      const pool = App.state.questions || [];

      const enriched = answers.map((item, idx) => {
        const q = pool.find(x => x.soru_id === item.soru_id) || {};
        const lt = splitLevelTopic(q.seviye_konu);
        return Object.assign({}, item, {
          soru_no: item.soru_no || (idx + 1),
          konu: item.konu || lt.topic || q.kazanim || '',
          seviye: item.seviye || lt.level || '',
          soru_kok: item.soru_kok || q.soru_kok || '',
          aciklama: q.aciklama || '',
          secenekler: parseJson(q.secenekler_json, []),
          status: answerStatus(item)
        });
      });

      const graded = enriched.filter(x => x.is_correct === true || x.is_correct === false);
      const correct = enriched.filter(x => x.is_correct === true).length;
      const submittedAt = toDate(parsed.submitted_at) || toDate(row.guncelleme_tarihi);

      return {
        row,
        odevId: String(row.odev_id),
        title: row.baslik || 'Görev',
        modul: row.modul || '',
        isTest: test,
        isPlacement: isPlacementRow(row),
        isTemplate,
        done,
        answers: enriched,
        graded: graded.length,
        correct,
        pct: graded.length ? Math.round((correct / graded.length) * 100) : null,
        submittedAt,
        durationSec: Number(parsed.duration_sec) || 0,
        limitMin: Number(parsed.time_limit_min) || Number(parseJson(row.soru_veya_icerik_json, {}).duration_min) || 0,
        notes: parseJson(row.ogretmen_soru_notlari_json, {}),
        scores: parseJson(row.ogretmen_soru_puanlari_json, {}),
        startedAt: toDate(parsed.started_at),
        timeUp: parsed.time_up === true,
        general: row.ogretmen_geri_bildirim || '',
        shared: lcs(row.onay_durumu) === 'onaylandi',
        responseText: parsed.response_text || '',
        score: row.puan || ''
      };
    };

    const items = own.map(r => build(r, false)).concat(pendingTemplates.map(r => build(r, true)));
    return items;
  }

  function initials(name) {
    return String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
  }

  async function openStudentProfile(username) {
    if (!username) return;
    const u = String(username).trim().toLowerCase();
    const ids = [];
    (App.state.assignments || []).forEach(a => {
      if (String(a.hedef_kullanici_veya_grup || '').trim().toLowerCase() !== u) return;
      try { (JSON.parse(a.ogrenci_cevabi_json || '{}').answers || []).forEach(x => x && x.soru_id && ids.push(x.soru_id)); } catch { /* yok say */ }
    });
    if (ids.length) await App.ensureFull(ids);
    profileState.username = username;
    profileState.tab = 'overview';
    renderStudentProfile();
    App.openPanel('panel-adm-student-profile');
  }

  function closeStudentProfile() {
    App.openPanel('panel-adm-students');
  }

  function setProfileTab(tab) {
    profileState.tab = tab;
    renderStudentProfile();
  }

  function toggleProfileAttempt(odevId) {
    profileState.open[odevId] = !profileState.open[odevId];
    renderStudentProfile();
  }

  function setAttemptFilter(odevId, filter) {
    profileState.filter[odevId] = filter;
    renderStudentProfile();
  }

  /* ---------- Grafikler (tek seri, tek ton) ---------- */
  function buildTrendChartHtml(attempts) {
    const pts = attempts.filter(a => a.pct !== null);
    if (pts.length < 2) {
      return `<p class="pf-muted" style="margin:0;">Gelişim grafiği için en az iki puanlanmış test gerekir.</p>`;
    }
    const W = 640, H = 200, L = 38, R = 22, T = 18, B = 30;
    const innerW = W - L - R, innerH = H - T - B;
    const x = i => L + (pts.length === 1 ? innerW / 2 : (innerW * i) / (pts.length - 1));
    const y = v => T + innerH - (innerH * v) / 100;

    const grid = [0, 50, 100].map(v => `
      <line class="pf-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"></line>
      <text class="pf-axis" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');

    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ');
    const step = Math.ceil(pts.length / 7);

    const dots = pts.map((p, i) => `
      <circle class="pf-dot" cx="${x(i).toFixed(1)}" cy="${y(p.pct).toFixed(1)}" r="5">
        <title>${escapeHtml(p.title)} · %${p.pct} (${p.correct}/${p.graded}) · ${escapeHtml(formatDate(p.submittedAt))}</title>
      </circle>
      ${i % step === 0 || i === pts.length - 1 ? `<text class="pf-axis" x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${escapeHtml(formatShortDate(p.submittedAt))}</text>` : ''}`).join('');

    const last = pts[pts.length - 1];
    const lastLabel = `<text class="pf-endlabel" x="${Math.min(x(pts.length - 1), W - R - 4).toFixed(1)}" y="${(y(last.pct) - 12).toFixed(1)}" text-anchor="end">%${last.pct}</text>`;

    return `
      <svg viewBox="0 0 ${W} ${H}" class="pf-chart" role="img" aria-label="Test doğruluk yüzdesinin zamana göre gelişimi">
        ${grid}
        <path class="pf-line" d="${path}"></path>
        ${dots}
        ${lastLabel}
      </svg>`;
  }

  function buildBarListHtml(rows, emptyText) {
    if (!rows.length) return `<p class="pf-muted" style="margin:0;">${emptyText}</p>`;
    return rows.map(r => `
      <div class="pf-bar-row">
        <div class="pf-bar-head">
          <span class="pf-bar-name">${escapeHtml(r.name)}</span>
          <span class="pf-bar-val">${r.ok}/${r.graded} · %${r.pct}</span>
        </div>
        <div class="pf-bar-track"><div class="pf-bar-fill" style="width:${r.pct}%"></div></div>
      </div>`).join('');
  }

  function aggregateBy(attempts, keyFn) {
    const map = {};
    attempts.forEach(a => a.answers.forEach(item => {
      if (item.is_correct !== true && item.is_correct !== false) return;
      const key = keyFn(item);
      if (!key) return;
      if (!map[key]) map[key] = { name: key, ok: 0, graded: 0 };
      map[key].graded++;
      if (item.is_correct === true) map[key].ok++;
    }));
    return Object.values(map).map(r => Object.assign(r, { pct: Math.round((r.ok / r.graded) * 100) }));
  }

  /* ---------- Sekmeler ---------- */
  function renderOverviewTab(testAttempts) {
    const skills = aggregateBy(testAttempts, i => i.beceri || 'Genel').sort((a, b) => a.pct - b.pct);
    const topics = aggregateBy(testAttempts, i => i.konu).sort((a, b) => a.pct - b.pct || b.graded - a.graded).slice(0, 6);
    const weakOnly = topics.filter(t => t.pct < 100);

    return `
      <div class="grid-2">
        <div class="card">
          <h3>Gelişim Grafiği</h3>
          <p class="pf-muted">Her testin doğruluk yüzdesi (0–100), teslim sırasına göre.</p>
          ${buildTrendChartHtml(testAttempts)}
        </div>
        <div class="card">
          <h3>Beceri Özeti</h3>
          <p class="pf-muted">Tüm testlerdeki doğru oranı. En zayıf beceri en üstte.</p>
          ${buildBarListHtml(skills, 'Henüz puanlanmış test yok.')}
        </div>
      </div>
      <div class="card">
        <h3>Zayıf Konular</h3>
        <p class="pf-muted">Sorulara girilen "Konu" alanına göre, doğru oranı en düşük konular.</p>
        ${weakOnly.length
          ? buildBarListHtml(weakOnly, '')
          : `<p class="pf-muted" style="margin:0;">${testAttempts.length ? 'Konu bilgisi girilmiş sorularda hatası bulunan bir konu yok.' : 'Henüz puanlanmış test yok.'}</p>`}
      </div>`;
  }

  function renderQuestionRow(attemptId, item, note, score) {
    const labelMap = { correct: '✓ Doğru', wrong: '✕ Yanlış', blank: '○ Boş', review: '✎ İnceleme' };
    const given = String(item.cevap || '');
    const longText = given.length > 100 || /writing|yazma/i.test(item.beceri || '');
    let answerHtml;
    if (item.audio_file_id) {
      answerHtml = `<div class="pf-audio"><span class="pf-k">🎙 Ses kaydı · ${escapeHtml(formatDuration(item.audio_sure_sn))}</span>${App.renderUploadedFileHtml(item.audio_file_id, 'audio', `Soru ${item.soru_no} kaydı`)}</div>
        ${given && !given.startsWith('(Ses') ? `<div class="pf-written"><span class="pf-k">Not / transkript</span>${escapeHtml(given)}</div>` : ''}`;
    } else if (item.audio_data_url) {
      answerHtml = `<div class="pf-audio"><span class="pf-k">🎙 Ses kaydı (eski sistem)</span>${App.renderMediaPlayerHtml(item.audio_data_url, true)}</div>`;
    } else if (item.audio_yuklenemedi) {
      answerHtml = `<div class="pf-warn">⚠ Öğrenci ses kaydı almış ama dosya yüklenememiş (${escapeHtml(formatDuration(item.audio_sure_sn))}).</div>`;
    } else if (longText) {
      answerHtml = `<div class="pf-written"><span class="pf-k">Öğrencinin yazdığı · ${item.kelime || String(given).trim().split(/\s+/).filter(Boolean).length} kelime</span>${escapeHtml(given).replace(/\n/g, '<br>')}</div>`;
    } else {
      answerHtml = `<div><span class="pf-k">Öğrenci</span> ${escapeHtml(given || '—')}</div>`;
    }
    const extras = [];
    if (item.sure_sn) extras.push(`⏱ ${formatDuration(item.sure_sn)}`);
    if (item.isaretli) extras.push('🚩 işaretledi');
    if (item.degisiklik) extras.push(`✎ ${item.degisiklik}× değiştirdi`);
    if (item.dinleme) extras.push(`🎧 ${item.dinleme} dinleme`);
    const needsScore = item.is_correct !== true && item.is_correct !== false;
    return `
      <div class="pf-q pf-q-${item.status}">
        <div class="pf-q-head">
          <div class="row-flex">
            <strong>Soru ${escapeHtml(String(item.soru_no))}</strong>
            ${item.beceri ? `<span class="badge">${escapeHtml(item.beceri)}</span>` : ''}
            ${item.seviye ? `<span class="badge">${escapeHtml(item.seviye)}</span>` : ''}
            ${item.konu ? `<span class="badge">${escapeHtml(item.konu)}</span>` : ''}
          </div>
          <span class="pf-status pf-status-${item.status}">${labelMap[item.status]}</span>
        </div>
        ${item.soru_kok ? `<div class="pf-q-stem">${escapeHtml(item.soru_kok)}</div>` : ''}
        <div class="pf-q-answers">
          ${answerHtml}
          ${item.dogru_cevap ? `<div><span class="pf-k">Doğru</span> ${escapeHtml(item.dogru_cevap)}</div>` : ''}
        </div>
        ${extras.length ? `<div class="pf-extras">${extras.map(escapeHtml).join(' · ')}</div>` : ''}
        ${item.aciklama ? `<details class="pf-expl"><summary>Çözüm notu</summary><div>${escapeHtml(item.aciklama)}</div></details>` : ''}
        <div class="pf-note-row">
          <textarea class="pf-note" data-qid="${escapeAttr(item.soru_id || '')}" rows="1" placeholder="Bu soru için öğrenciye not yazın...">${escapeHtml(note || '')}</textarea>
          <label class="pf-score-wrap" title="${needsScore ? 'Yazılı / konuşma cevabı için öğretmen puanı' : 'İsteğe bağlı öğretmen puanı'}">Puan
            <input type="text" inputmode="decimal" class="pf-score-in" data-qid="${escapeAttr(item.soru_id || '')}" value="${escapeAttr(score || '')}" placeholder="${needsScore ? '0-100' : '—'}" />
          </label>
        </div>
      </div>`;
  }

  function renderAttemptCard(a, prev) {
    const open = !!profileState.open[a.odevId];
    const filter = profileState.filter[a.odevId] || 'all';
    const delta = prev && prev.pct !== null && a.pct !== null ? a.pct - prev.pct : null;
    const deltaHtml = delta === null ? '' : (delta === 0
      ? '<span class="pf-delta flat">＝ değişmedi</span>'
      : `<span class="pf-delta ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '▲ +' : '▼ '}${delta} puan</span>`);

    const counts = { wrong: 0, blank: 0, review: 0 };
    a.answers.forEach(i => { if (counts[i.status] !== undefined) counts[i.status]++; });

    const skillBadges = aggregateBy([a], i => i.beceri || 'Genel')
      .map(s => `<span class="badge">${escapeHtml(s.name)}: ${s.ok}/${s.graded}</span>`).join('');

    const filtered = a.answers.filter(i => filter === 'all' || i.status === filter);
    const chips = [
      ['all', `Tümü (${a.answers.length})`],
      ['wrong', `Yanlış (${counts.wrong})`],
      ['blank', `Boş (${counts.blank})`],
      ['review', `İnceleme (${counts.review})`]
    ].map(([k, label]) => `<button type="button" class="${filter === k ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="AdminModule.setAttemptFilter('${escapeAttr(a.odevId)}','${k}')">${label}</button>`).join('');

    const startEnd = a.startedAt && a.submittedAt
      ? `${a.startedAt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} → ${a.submittedAt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` : '';
    const timeNote = a.durationSec && a.limitMin
      ? `${formatDuration(a.durationSec)} / ${a.limitMin} dk`
      : (a.durationSec ? formatDuration(a.durationSec) : (a.limitMin ? `Süre kaydı yok (${a.limitMin} dk sınav)` : '—'));

    return `
      <div class="card pf-attempt" data-attempt="${escapeAttr(a.odevId)}">
        <div class="pf-attempt-head">
          <div>
            <div class="row-flex">
              <strong class="pf-attempt-title">${escapeHtml(a.title)}</strong>
              <span class="badge">${a.isPlacement ? 'Seviye Tespit' : 'Practice Test'}</span>
              ${a.shared ? '<span class="badge">Yorum paylaşıldı</span>' : ''}
            </div>
            <div class="pf-meta">
              <span>📅 ${escapeHtml(formatDate(a.submittedAt))}</span>
              <span>⏱ ${escapeHtml(timeNote)}${startEnd ? ' (' + escapeHtml(startEnd) + ')' : ''}</span>
              ${a.timeUp ? '<span>⚠ süre dolunca otomatik teslim</span>' : ''}
              <span>${a.answers.length} soru</span>
            </div>
          </div>
          <div class="pf-attempt-score">
            <div class="pf-score">${a.pct === null ? '—' : '%' + a.pct}</div>
            <div class="pf-score-sub">${a.graded ? `${a.correct}/${a.graded} doğru` : 'Puanlanmadı'}</div>
            ${deltaHtml}
          </div>
        </div>
        <div class="row-flex" style="margin-top:10px;">${skillBadges}</div>
        <div class="row-flex" style="margin-top:12px;">
          <button type="button" class="${open ? 'btn-secondary' : 'btn-accent'} btn-sm" onclick="AdminModule.toggleProfileAttempt('${escapeAttr(a.odevId)}')">
            ${open ? '▲ Analizi Gizle' : '▼ Soru Soru Analiz'}
          </button>
          <button type="button" class="btn-primary btn-sm" onclick="ReportModule.open('${escapeAttr(a.odevId)}', 'admin')">📄 Tam Rapor</button>
          <button type="button" class="btn-secondary btn-sm" onclick="ReportModule.openAndPrint('${escapeAttr(a.odevId)}', 'admin')">🖨 PDF</button>
        </div>
        ${open ? `
          <div class="pf-attempt-body" data-attempt-body="${escapeAttr(a.odevId)}">
            <div class="row-flex" style="margin:14px 0 10px;">${chips}</div>
            ${filtered.length ? filtered.map(i => renderQuestionRow(a.odevId, i, a.notes[i.soru_id], a.scores[i.soru_id])).join('') : '<p class="pf-muted">Bu filtreye uyan soru yok.</p>'}
            <div class="pf-comment-box">
              <label style="margin-top:0;">Genel Öğretmen Yorumu</label>
              <textarea class="pf-general" rows="3" placeholder="Bu test için genel değerlendirmenizi yazın...">${escapeHtml(a.general)}</textarea>
              <label class="pf-share"><input type="checkbox" class="pf-share-input" ${a.shared ? 'checked' : ''} />
                <span>Öğrenciye gönder <small>(bildirim gider; testin puanı öğrencinin Ödevlerim ekranında görünür hale gelir)</small></span>
              </label>
              <div style="margin-top:12px;">
                <button type="button" class="btn-primary" onclick="AdminModule.saveProfileComments('${escapeAttr(a.odevId)}')">💾 Yorumları Kaydet</button>
              </div>
            </div>
          </div>` : ''}
      </div>`;
  }

  function renderTestsTab(testAttempts) {
    if (!testAttempts.length) {
      return `<div class="card"><p class="pf-muted" style="margin:0;">Bu öğrenci henüz bir test tamamlamamış.</p></div>`;
    }
    // Eski → yeni sıralı listede fark hesaplanır, ekranda yeni → eski gösterilir
    const chrono = testAttempts.slice();
    return chrono.map((a, idx) => renderAttemptCard(a, chrono[idx - 1])).reverse().join('');
  }

  function renderTasksTab(otherWork) {
    if (!otherWork.length) {
      return `<div class="card"><p class="pf-muted" style="margin:0;">Bekleyen veya teslim edilmiş başka görev yok.</p></div>`;
    }
    return otherWork.map(w => {
      const status = w.done ? (w.shared ? 'Onaylandı' : 'İnceleme bekliyor') : 'Bekliyor';
      return `
        <div class="card">
          <div class="pf-attempt-head">
            <div>
              <div class="row-flex">
                <strong class="pf-attempt-title">${escapeHtml(w.title)}</strong>
                <span class="badge">${escapeHtml(w.modul)}</span>
                <span class="badge">${escapeHtml(status)}</span>
                ${w.isTest ? '<span class="badge">Süreli test</span>' : ''}
              </div>
              ${w.done ? `<div class="pf-meta"><span>📅 ${escapeHtml(formatDate(w.submittedAt))}</span>${w.score ? `<span>Puan: ${escapeHtml(String(w.score))}</span>` : ''}</div>` : ''}
            </div>
            ${w.done ? `<button type="button" class="btn-secondary btn-sm" onclick="App.openPanel('panel-adm-assignments')">İncele &amp; Onayla →</button>` : ''}
          </div>
          ${w.done && w.responseText ? `<div class="pf-q-stem" style="margin-top:10px;">${escapeHtml(String(w.responseText).slice(0, 600))}</div>` : ''}
          ${w.done && w.general ? `<div class="pf-expl-static"><strong>Öğretmen:</strong> ${escapeHtml(w.general)}</div>` : ''}
        </div>`;
    }).join('');
  }

  function renderStudentProfile() {
    const root = document.getElementById('studentProfileRoot');
    if (!root) return;

    const stu = App.state.users.find(u => u.kullanici_adi === profileState.username);
    if (!stu) {
      root.innerHTML = `<div class="card"><p class="pf-muted" style="margin:0;">Öğrenci bulunamadı. Silinmiş olabilir.</p>
        <div style="margin-top:12px;"><button type="button" class="btn-secondary btn-sm" onclick="AdminModule.closeStudentProfile()">← Öğrenci listesine dön</button></div></div>`;
      return;
    }

    const work = collectStudentWork(stu);
    const byDate = (a, b) => (a.submittedAt ? a.submittedAt.getTime() : 0) - (b.submittedAt ? b.submittedAt.getTime() : 0);
    const testAttempts = work.filter(w => w.done && w.isTest && w.answers.length).sort(byDate);
    const otherWork = work.filter(w => !(w.done && w.isTest && w.answers.length));
    const pendingCount = work.filter(w => !w.done).length;

    const scored = testAttempts.filter(a => a.pct !== null);
    const avg = scored.length ? Math.round(scored.reduce((s, a) => s + a.pct, 0) / scored.length) : null;
    const lastTest = scored[scored.length - 1];
    const prevTest = scored[scored.length - 2];
    const withTime = testAttempts.filter(a => a.durationSec > 0);
    const avgTime = withTime.length ? Math.round(withTime.reduce((s, a) => s + a.durationSec, 0) / withTime.length) : 0;
    const lastDelta = lastTest && prevTest ? lastTest.pct - prevTest.pct : null;

    const students = App.state.users.filter(u => u.rol === 'ogrenci');
    const switcher = students.map(s =>
      `<option value="${escapeAttr(s.kullanici_adi)}" ${s.kullanici_adi === stu.kullanici_adi ? 'selected' : ''}>${escapeHtml(s.ad_soyad)}</option>`).join('');

    const tabBtn = (key, label) =>
      `<button type="button" class="pf-tab ${profileState.tab === key ? 'active' : ''}" onclick="AdminModule.setProfileTab('${key}')">${label}</button>`;

    let body = '';
    if (profileState.tab === 'tests') body = renderTestsTab(testAttempts);
    else if (profileState.tab === 'tasks') body = renderTasksTab(otherWork);
    else body = renderOverviewTab(testAttempts);

    root.innerHTML = `
      <div class="pf-toolbar">
        <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.closeStudentProfile()">← Öğrenciler</button>
        <select class="pf-switch" onchange="AdminModule.openStudentProfile(this.value)" aria-label="Öğrenci değiştir">${switcher}</select>
      </div>

      <div class="card pf-header">
        <div class="pf-avatar">${escapeHtml(initials(stu.ad_soyad))}</div>
        <div class="pf-header-main">
          <h2 class="pf-name">${escapeHtml(stu.ad_soyad)}</h2>
          <div class="row-flex">
            <span class="badge">@${escapeHtml(stu.kullanici_adi)}</span>
            <span class="badge">🎯 ${escapeHtml(stu.hedef_sinav || '—')}</span>
            <span class="badge">${escapeHtml(stu.grup_sinif || 'Bireysel')}</span>
            <span class="badge">${escapeHtml(stu.durum || 'aktif')}</span>
          </div>
        </div>
        <div class="row-flex pf-actions">
          <button type="button" class="btn-accent btn-sm" onclick="App.impersonateStudent('${escapeAttr(stu.kullanici_adi)}')">👁 Öğrenci Gözüyle Gör</button>
          <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.resetStudentPassword('${escapeAttr(stu.id)}', '${escapeAttr(stu.kullanici_adi)}')">🔑 Şifre Sıfırla</button>
        </div>
      </div>

      <div class="grid-4 pf-kpis">
        <div class="card kpi-colorful"><div class="stat-val">${testAttempts.length}</div><div class="stat-lbl">Tamamlanan Test</div></div>
        <div class="card kpi-colorful"><div class="stat-val">${avg === null ? '—' : '%' + avg}</div><div class="stat-lbl">Ortalama Doğruluk</div></div>
        <div class="card kpi-colorful"><div class="stat-val">${lastTest ? '%' + lastTest.pct : '—'}</div><div class="stat-lbl">Son Test${lastDelta === null ? '' : (lastDelta === 0 ? ' (＝)' : ` (${lastDelta > 0 ? '▲ +' : '▼ '}${lastDelta})`)}</div></div>
        <div class="card kpi-colorful"><div class="stat-val" style="font-size:${avgTime ? '1.5rem' : '1.8rem'};">${avgTime ? formatDuration(avgTime) : '—'}</div><div class="stat-lbl">Ortalama Test Süresi · ${pendingCount} bekleyen görev</div></div>
      </div>

      <div class="pf-tabs">
        ${tabBtn('overview', '📊 Genel Bakış')}
        ${tabBtn('tests', `📝 Testler (${testAttempts.length})`)}
        ${tabBtn('tasks', `📌 Diğer Görevler (${otherWork.length})`)}
      </div>

      ${body}
    `;

    autosizeNotes(root);
  }

  function autosizeNotes(root) {
    root.querySelectorAll('textarea.pf-note').forEach(t => {
      const fit = () => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 160) + 'px'; };
      fit();
      t.addEventListener('input', fit);
    });
  }

  async function saveProfileComments(odevId) {
    const root = document.getElementById('studentProfileRoot');
    const body = Array.from(root?.querySelectorAll('.pf-attempt-body') || []).find(el => el.dataset.attemptBody === odevId);
    if (!body) return;

    const notes = {};
    body.querySelectorAll('textarea.pf-note').forEach(t => {
      const qid = t.dataset.qid;
      const val = t.value.trim();
      if (qid && val) notes[qid] = val;
    });

    // Filtre nedeniyle gizli kalan soruların mevcut notları silinmesin
    const stu = App.state.users.find(u => u.kullanici_adi === profileState.username);
    const attempt = stu ? collectStudentWork(stu).find(w => w.odevId === odevId) : null;
    if (attempt) {
      const visible = new Set(Array.from(body.querySelectorAll('textarea.pf-note')).map(t => t.dataset.qid));
      Object.keys(attempt.notes || {}).forEach(qid => {
        if (!visible.has(qid) && attempt.notes[qid]) notes[qid] = attempt.notes[qid];
      });
    }

    const scores = {};
    body.querySelectorAll('input.pf-score-in').forEach(inp => {
      const v = inp.value.trim().replace(',', '.');
      if (inp.dataset.qid && v) scores[inp.dataset.qid] = v;
    });
    if (attempt) {
      const visibleScores = new Set(Array.from(body.querySelectorAll('input.pf-score-in')).map(i => i.dataset.qid));
      Object.keys(attempt.scores || {}).forEach(qid => {
        if (!visibleScores.has(qid) && attempt.scores[qid]) scores[qid] = attempt.scores[qid];
      });
    }
    const bad = Object.values(scores).find(v => !/^\d{1,3}(\.\d{1,2})?$/.test(v));
    if (bad !== undefined) return App.showToast(`"${bad}" geçerli bir puan değil. 0-100 arası sayı girin.`);

    const general = body.querySelector('textarea.pf-general')?.value.trim() || '';
    const share = Boolean(body.querySelector('.pf-share-input')?.checked);

    if (share && !general && !Object.keys(notes).length && !Object.keys(scores).length) {
      return App.showToast('Göndermek için en az bir yorum yazın.');
    }

    const res = await App.apiCall({
      action: 'saveTeacherComments',
      odev_id: odevId,
      genel_yorum: general,
      soru_notlari: notes,
      soru_puanlari: scores,
      paylas: share
    });

    if (!res.ok) return App.showToast(res.error || 'Yorumlar kaydedilemedi.');
    App.showToast(share ? 'Yorumlar kaydedildi ve öğrenciye gönderildi.' : 'Yorumlar taslak olarak kaydedildi.');
    await App.refreshAll();
  }

  function transliterateAscii(str) {
    const map = {
      'ç': 'c', 'Ç': 'c', 'ğ': 'g', 'Ğ': 'g',
      'ı': 'i', 'İ': 'i', 'ö': 'o', 'Ö': 'o',
      'ş': 's', 'Ş': 's', 'ü': 'u', 'Ü': 'u'
    };
    return String(str || '')
      .split('')
      .map(ch => map[ch] || ch)
      .join('')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }


  /* ======================================================================
     SORU PENCERESİ — Yeni soru / Düzenle / JSON aktar (Soru Havuzu üstünde açılır)
     ====================================================================== */
  let editorSnapshot = '';
  function editorState() {
    try { return JSON.stringify([collectQuestionFromForm(), document.getElementById('jsonPasteBox')?.value || '']); }
    catch { return ''; }
  }
  function showQuestionEditor(withJson) {
    const m = document.getElementById('qEditorModal');
    if (!m) return;
    if (withJson) {
      document.getElementById('poolSplit')?.classList.remove('json-hidden');
      const t = document.getElementById('poolJsonToggle');
      if (t) t.textContent = '{ } JSON panelini gizle';
    }
    m.style.display = 'flex';
    document.body.classList.add('q-modal-open');
    editorSnapshot = editorState();
    setTimeout(() => {
      const f = withJson ? document.getElementById('jsonPasteBox') : document.getElementById(editingQuestionId ? 'qStem' : 'qExam');
      try { f?.focus({ preventScroll: true }); } catch { /* yok say */ }
    }, 30);
  }
  function hideQuestionEditor() {
    const m = document.getElementById('qEditorModal');
    if (!m) return;
    if (document.getElementById('poolJsonCard')?.classList.contains('is-full')) AdminUI.poolJsonFull(false);
    m.querySelectorAll('audio, video').forEach(el => { try { el.pause(); } catch { /* yok say */ } });
    m.style.display = 'none';
    if (!isPreviewOpen()) document.body.classList.remove('q-modal-open');
  }
  function isEditorOpen() { return document.getElementById('qEditorModal')?.style.display === 'flex'; }

  function openQuestionEditor(mode) {
    if (mode !== 'json' || editingQuestionId) {
      if (editingQuestionId) { editingQuestionId = ''; setEditBanner(); }
      resetQuestionForm();
      AdminUI.wzGo(1);
    }
    qp.returnTo = '';
    showQuestionEditor(mode === 'json');
  }

  function closeQuestionEditor() {
    if (editorState() !== editorSnapshot &&
        !confirm('Kaydedilmemiş değişiklikler var. Pencere kapatılsın mı?')) return;
    const back = qp.returnTo;
    if (editingQuestionId) { editingQuestionId = ''; resetQuestionForm(); setEditBanner(); AdminUI.wzGo(1); }
    qp.returnTo = '';
    hideQuestionEditor();
    if (back) openQuestionPreview(back);
  }

  function editQuestionFromPool(id) {
    qp.returnTo = '';
    editQuestion(id);
  }

  /* ======================================================================
     SORU ÖNİZLEME PENCERESİ — satıra tıklayınca; ‹ › ile filtrelenmiş listede gezinme
     ====================================================================== */
  const qp = { id: '', returnTo: '' };
  function isPreviewOpen() { return document.getElementById('qPreviewModal')?.style.display === 'flex'; }

  /** Tablodaki sırayla (sıralama + arama dahil) gezilecek soru kimlikleri. */
  function poolNavIds() {
    const body = document.getElementById('poolTableBody');
    if (!body) return [];
    const q = (body.closest('table')?.parentElement?.querySelector('.tk-search')?.value || '').trim().toLowerCase();
    return Array.from(body.querySelectorAll('tr.pool-row'))
      .filter(tr => !q || tr.textContent.toLowerCase().includes(q))
      .map(tr => tr.dataset.id);
  }

  function poolRowClick(e) {
    if (e.target.closest('input, button, a, label, audio, video, .act-wrap')) return;
    const tr = e.target.closest('tr.pool-row');
    if (tr) openQuestionPreview(tr.dataset.id);
  }

  function sameAnswer(a, b) {
    const n = v => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
    return n(a) === n(b);
  }

  function previewBodyHtml(q) {
    let opts = [], ans = [];
    try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
    try { ans = JSON.parse(q.dogru_cevap_json || '[]'); } catch { ans = []; }
    if (!Array.isArray(opts)) opts = [];
    if (!Array.isArray(ans)) ans = [ans];
    const key = groupKeyOf(q);
    const mates = key ? App.state.questions.filter(x => groupKeyOf(x) === key).length : 1;
    const media = String(q.ust_metin_veya_ses || '').trim();
    const optHtml = opts.length ? `<div class="options-list">${opts.map((o, i) => {
      const ok = ans.some(a => sameAnswer(a, o));
      return `<div class="option-item qp-opt${ok ? ' is-correct' : ''}"><span class="option-letter">${String.fromCharCode(65 + i)}</span><span class="option-text">${escapeHtml(o)}</span>${ok ? '<span class="qp-ok">✓ Doğru</span>' : ''}</div>`;
    }).join('')}</div>`
      : `<div class="eb-open-hint">✍️ Açık uçlu yanıt${ans.length && ans.join('') ? ` · Beklenen: <b>${escapeHtml(ans.join(' | '))}</b>` : ''}</div>`;
    const meta = [
      q.seviye_konu ? `<div><span>Seviye / konu</span>${escapeHtml(q.seviye_konu)}</div>` : '',
      q.kazanim ? `<div><span>Kazanım</span>${escapeHtml(q.kazanim)}</div>` : '',
      q.aciklama ? `<div><span>Açıklama</span>${escapeHtml(q.aciklama)}</div>` : '',
      mates > 1 ? `<div><span>Ortak kayıt/parça</span>${mates} soru aynı ${key.startsWith('a:') ? 'dinleme kaydını' : 'okuma parçasını'} paylaşıyor</div>` : ''
    ].join('');
    return `
      ${media ? `<div class="qp-media">${App.renderMediaPlayerHtml(media, false)}</div>` : ''}
      <p class="quiz-question-stem qp-stem">${escapeHtml(q.soru_kok || '(Üst içerik sorusu)')}</p>
      ${optHtml}
      ${meta ? `<div class="qp-meta">${meta}</div>` : ''}`;
  }

  async function openQuestionPreview(id) {
    let q = qById(id);
    const modal = document.getElementById('qPreviewModal');
    if (!q || !modal) return App.showToast('Soru bulunamadı.');
    const body = document.getElementById('qpBody');
    body.querySelectorAll('audio, video').forEach(el => { try { el.pause(); } catch { /* yok say */ } });
    qp.id = String(q.soru_id);
    const nav = poolNavIds();
    const i = nav.indexOf(qp.id);
    if (q._lite) {
      // Tam soru henüz inmedi: pencereyi hemen aç, soruyu çekince doldur
      body.innerHTML = '<p class="eb-empty">⏳ Soru yükleniyor…</p>';
      modal.style.display = 'flex';
      document.body.classList.add('q-modal-open');
      await App.ensureFull([id]);
      if (qp.id !== String(id)) return;      // bu arada başka soruya geçildi
      q = qById(id);
      if (!q || q._lite) { body.innerHTML = '<p class="eb-empty">Soru yüklenemedi.</p>'; return; }
    }
    // Komşu soruları arka planda hazırla (ileri/geri gezinme anında olsun)
    if (i >= 0) App.ensureFull(nav.slice(Math.max(0, i - 2), i + 6));
    document.getElementById('qpPos').textContent = i >= 0 ? `${i + 1} / ${nav.length}` : '';
    document.getElementById('qpTitle').innerHTML = [q.sinav_turu, q.beceri, levelLabel(q), q.soru_tipi]
      .filter(Boolean).map(t => `<span class="badge">${escapeHtml(t)}</span>`).join('') + `<code class="qp-id">${escapeHtml(q.soru_id)}</code>`;
    body.innerHTML = previewBodyHtml(q);
    body.scrollTop = 0;
    App.hydrateDriveAudioPlayers(body);
    modal.style.display = 'flex';
    document.body.classList.add('q-modal-open');
  }

  function closeQuestionPreview() {
    const modal = document.getElementById('qPreviewModal');
    if (!modal) return;
    modal.querySelectorAll('audio, video').forEach(el => { try { el.pause(); } catch { /* yok say */ } });
    modal.style.display = 'none';
    document.getElementById('qpBody').innerHTML = '';
    if (!isEditorOpen()) document.body.classList.remove('q-modal-open');
  }

  function qpStep(dir) {
    const nav = poolNavIds();
    if (!nav.length) return;
    let i = nav.indexOf(qp.id);
    i = i < 0 ? 0 : (i + dir + nav.length) % nav.length;
    openQuestionPreview(nav[i]);
  }

  function qpEdit() {
    const id = qp.id;
    closeQuestionPreview();
    editQuestion(id);
    qp.returnTo = id;
  }

  function qpMedia() {
    const id = qp.id;
    closeQuestionPreview();
    openMediaEditor([id]);
  }

  async function qpDelete() {
    const id = qp.id;
    if (!confirm(`${id} numaralı soru havuzdan silinsin mi?`)) return;
    const nav = poolNavIds();
    const next = nav[nav.indexOf(id) + 1] || nav[nav.indexOf(id) - 1] || '';
    const res = await App.apiCall({ action: 'deleteQuestion', soru_id: id });
    if (!res.ok) return App.showToast(res.error || 'Soru silinemedi.');
    App.showToast('Soru silindi.');
    await App.refreshAll();
    if (next && qById(next)) openQuestionPreview(next); else closeQuestionPreview();
  }

  document.addEventListener('keydown', e => {
    if (isPreviewOpen()) {
      const tag = (e.target.tagName || '').toLowerCase();
      if (e.key === 'Escape') { closeQuestionPreview(); e.preventDefault(); return; }
      if (['input', 'textarea', 'select', 'audio', 'video'].includes(tag)) return;
      if (e.key === 'ArrowRight') { qpStep(1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { qpStep(-1); e.preventDefault(); }
      return;
    }
    if (e.key === 'Escape' && isEditorOpen()
        && document.getElementById('mediaEditorModal')?.style.display !== 'flex'
        && !document.getElementById('poolJsonCard')?.classList.contains('is-full')) {
      closeQuestionEditor();
    }
  }, true);

  /* ======================================================================
     HAVUZ SEÇİM ŞERİDİ — seçim yapılınca görünür
     ====================================================================== */
  function selectedPoolIds() {
    return Array.from(document.querySelectorAll('.pool-row-check:checked')).map(cb => cb.value);
  }
  function updatePoolSelBar() {
    const bar = document.getElementById('poolSelBar');
    if (!bar) return;
    const n = selectedPoolIds().length;
    bar.style.display = n ? 'flex' : 'none';
    const t = document.getElementById('poolSelText');
    if (t) t.textContent = `${n} soru seçildi`;
    const all = document.getElementById('poolSelectAll');
    if (all && !n) all.checked = false;
  }
  function clearPoolSelection() {
    document.querySelectorAll('.pool-row-check:checked').forEach(cb => { cb.checked = false; });
    updatePoolSelBar();
  }
  function examFromSelectedPool() {
    const ids = selectedPoolIds();
    if (!ids.length) return App.showToast('Önce soru seçin.');
    const before = examSel.length;
    let extra = 0;
    ids.forEach(id => {
      const q = qById(id);
      if (!q) return;
      const unit = unitIdsOf(q);
      extra += unit.length - 1;
      ebAddIds(unit);
    });
    const added = examSel.length - before;
    clearPoolSelection();
    App.openPanel('panel-adm-exam');
    renderExamBuilder();
    App.showToast(`${added} soru sınava eklendi${extra > 0 ? ' (ortak kayıt/parça soruları dahil)' : ''}.`);
  }

  /* ======================================================================
     SINAV OLUŞTUR — alttaki sabit özet çubuğu
     ====================================================================== */
  function updateEbSticky() {
    const el = document.getElementById('ebStickySummary');
    if (!el) return;
    if (!examSel.length) { el.textContent = 'Henüz soru seçilmedi'; return; }
    const dur = document.getElementById('onlineExamDuration')?.value || '?';
    const lp = document.getElementById('onlineExamListenPlays')?.value;
    const listen = lp === '0' ? 'sınırsız dinleme' : `${lp || 1} dinleme`;
    const tSel = document.getElementById('onlineExamTarget');
    const target = tSel?.selectedOptions?.[0]?.textContent?.trim() || 'Tümü';
    el.textContent = `${examSel.length} soru · ${dur} dk · ${listen} · ${target}`;
  }
  function ebStickyPreview() {
    if (!examSel.length) return App.showToast('Önizlemek için önce soru ekleyin.');
    ebTogglePreview(ebPreviewMode || 'student');
    document.getElementById('ebPreviewWrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  document.addEventListener('DOMContentLoaded', () => {
    ['onlineExamDuration', 'onlineExamListenPlays', 'onlineExamTarget'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.addEventListener('input', updateEbSticky); el.addEventListener('change', updateEbSticky); }
    });
  });

  function escapeAttr(s) {
    return escapeHtml(s).replace(/`/g, '&#96;');
  }

  return {
    renderAll,
    previewGeneratedUsername,
    generateStudentCode,
    deleteInviteCode,
    deleteStudentAccount,
    updateStudentExam,
    resetStudentPassword,
    renderStudentsAndAnalytics,
    renderStudentDetailBreakdown,
    openStudentProfile,
    closeStudentProfile,
    setProfileTab,
    toggleProfileAttempt,
    setAttemptFilter,
    saveProfileComments,
    selectMediaKind,
    previewQuestionMedia,
    addOptionRow,
    saveQuestionToPool,
    fillFormFromJson,
    bulkImportJsonQuestions,
    openQuestionEditor, closeQuestionEditor, editQuestionFromPool,
    openQuestionPreview, closeQuestionPreview, qpStep, qpEdit, qpDelete, qpMedia,
    poolRowClick, updatePoolSelBar, clearPoolSelection, examFromSelectedPool, ebStickyPreview,
    stageHighlight, stageHlClear,
    stageSetTheme, stagePickText, stagePickAccent, stageThemeReset, stagePaletteToggle, stagePaletteClose,
    ebAutoGenerate, ebAutoExamChanged, ebAutoTargetChanged, ebAutoLevelChanged, ebPoolStatus,
    ebRender: renderExamBuilder, ebToggle, ebAddFiltered, ebAddRandom, ebMove, ebRemove, ebClear, ebSortBySkill, ebTogglePreview,
    renderQuestionsPool,
    applyPoolSource,
    toggleSelectAllPool,
    deleteSingleQuestion,
    deleteSelectedQuestions,
    openMediaEditor,
    openMediaEditorForSelected,
    closeMediaEditor,
    meSelectKind,
    meDraftChanged,
    meAddItem,
    meRemoveItem,
    meMoveItem,
    meSetMode,
    saveMediaEditor,
    assignOnlineExamFromSelection,
    buildPrintableExamSheet,
    renderNoteFlashcardPreview,
    saveAdminNote,
    saveStageNote,
    createAssignment,
    deleteAssignment,
    setAssignmentLang,
    triggerAiDraft,
    approveReview,
    saveSettings,
    testDrive,
    asnModuleChanged,
    asnAddLink,
    asnAddFile,
    asnRemoveMat,
    editQuestion,
    cancelEditQuestion,
    openStageMode,
    stageShowStart, stageStartTest, stageSetFilter, stageStartFilter, stageSetStudent, stageStartWrong, stageStartEmpty, stageResume,
    stageStartPlan, stageToggleError, stageSendPack, stageSaveToPool, stageAddWord,
    stageQueueToggle, stageQueueClose, stageAddToQueue, stageRemoveFromQueue, stageMoveInQueue,
    closeStageMode,
    nextStageQuestion,
    prevStageQuestion,
    toggleStageAnswer,
    stageGo,
    stageSearch,
    stageFont,
    stageFocus,
    stageHelp
  };
})();

document.addEventListener('DOMContentLoaded', () => {
  AdminModule.addOptionRow('');
  AdminModule.addOptionRow('');
  AdminModule.addOptionRow('');
  AdminModule.addOptionRow('');
});
