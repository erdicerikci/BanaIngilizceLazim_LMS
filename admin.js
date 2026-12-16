/* ==========================================================================
   Bana İngilizce Lazım LMS — Yönetici Paneli Modülleri (admin.js)
   ========================================================================== */

const AdminModule = (() => {
  let stageQuestions = [];
  let stageIndex = 0;
  let stageAnswerVisible = false;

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
    populateSettingsForm();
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
      'Genel İngilizce (A1-C1)', 'YDS', 'YÖKDİL', 'YDT',
      'IELTS', 'TOEFL', 'PTE', 'iTEP', 'Linguaskill'
    ];

    if (quickDelBody) {
      quickDelBody.innerHTML = students.length ? students.map(s => `
        <tr>
          <td><strong>${escapeHtml(s.ad_soyad)}</strong></td>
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
              ${examOptions.map(ex => `<option value="${escapeAttr(ex)}" ${s.hedef_sinav === ex ? 'selected' : ''}>${escapeHtml(ex)}</option>`).join('')}
            </select>
          </td>
          <td><span class="badge">${escapeHtml(s.durum || 'aktif')}</span></td>
          <td>
            <div class="row-flex">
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
              <span><strong>${escapeHtml(s.ad_soyad)}</strong> (@${escapeHtml(s.kullanici_adi)}) · <em>${escapeHtml(s.hedef_sinav)}</em></span>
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
    const newPass = prompt(`${username} için yeni şifre girin (en az 6 karakter):`);
    if (!newPass) return;
    if (newPass.length < 6) return App.showToast('Şifre en az 6 karakter olmalıdır.');

    const hash = await App.sha256(newPass);
    const res = await App.apiCall({
      action: 'resetStudentPassword',
      id: userId,
      yeni_sifre_hash: hash
    });

    if (!res.ok) return App.showToast(res.error || 'Şifre sıfırlanamadı.');
    App.showToast(`${username} kullanıcısının şifresi güncellendi.`);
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
    const box = document.getElementById('studentDetailBreakdown');
    const username = document.getElementById('detailStudentSelect')?.value || '';
    if (!box) return;

    if (!username) {
      box.innerHTML = `<p style="color:var(--muted); margin:0;">Detayını görmek için yukarıdan bir öğrenci seçin.</p>`;
      return;
    }

    const stu = App.state.users.find(u => u.kullanici_adi === username);
    const items = App.state.assignments.filter(a => {
      const t = String(a.hedef_kullanici_veya_grup || '').toLowerCase();
      return t === 'tumu' || t === username.toLowerCase() || (stu?.grup_sinif && t === String(stu.grup_sinif).toLowerCase());
    });

    if (!items.length) {
      box.innerHTML = `<p style="color:var(--muted); margin:0;">Bu öğrenci için kayıtlı görev veya seviye tespit verisi yok.</p>`;
      return;
    }

    box.innerHTML = items.map(a => {
      let parsed = {};
      try { parsed = JSON.parse(a.ogrenci_cevabi_json || '{}'); } catch { parsed = {}; }
      const answers = Array.isArray(parsed.answers) ? parsed.answers : [];

      return `
        <div style="padding:12px; border:1px solid var(--border); border-radius:10px; margin-bottom:10px; background:var(--surface-sunk);">
          <div class="row-flex" style="justify-content:space-between;">
            <strong>${escapeHtml(a.baslik)}</strong>
            <div>
              <span class="badge">${escapeHtml(a.modul)}</span>
              <span class="badge">${escapeHtml(a.durum)}</span>
              ${a.puan ? `<span class="badge">Puan: ${escapeHtml(String(a.puan))}</span>` : ''}
            </div>
          </div>
          ${answers.length
            ? buildPlacementReportHtml(a, parsed)
            : `<div style="margin-top:6px; font-size:0.86rem; color:var(--muted);">Yanıt: ${escapeHtml(parsed.response_text || a.ogrenci_cevabi_json || 'Henüz yok')}</div>`
          }
        </div>
      `;
    }).join('');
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
      <button type="button" class="btn-secondary btn-sm" onclick="this.parentElement.remove()">✕</button>
    `;
    container.appendChild(row);
  }

  function resetQuestionForm() {
    ['qTopic', 'qOutcome', 'qPassage', 'qStem', 'qTextAnswer', 'qExplanation'].forEach(id => {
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
    const skill = document.getElementById('qSkill')?.value || 'Grammar &amp; Vocabulary';
    const qType = document.getElementById('qType')?.value || 'Çoktan Seçmeli (Tek Cevap)';
    const cefr = document.getElementById('qCefr')?.value || 'B1';
    const topic = document.getElementById('qTopic')?.value.trim() || '';
    const outcome = document.getElementById('qOutcome')?.value.trim() || '';
    const mediaKind = document.getElementById('qMediaKind')?.value || 'Okuma Parçası';
    const rawMedia = document.getElementById('qPassage')?.value.trim() || '';
    const stem = document.getElementById('qStem')?.value.trim() || '';
    const textAns = document.getElementById('qTextAnswer')?.value.trim() || '';
    const explanation = document.getElementById('qExplanation')?.value.trim() || '';

    const options = Array.from(document.querySelectorAll('.q-option-input'))
      .map(inp => inp.value.trim())
      .filter(Boolean);

    const combinedMedia = rawMedia
      ? (rawMedia.startsWith('[') ? rawMedia : `[${mediaKind}] ${rawMedia}`)
      : '';

    const levelTopic = topic ? `${cefr} - ${topic}` : cefr;
    const correctList = textAns ? textAns.split('|').map(s => s.trim()).filter(Boolean) : [];

    return {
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

  async function saveQuestionToPool() {
    const q = collectQuestionFromForm();
    if (!q.soru_kok && !q.ust_metin_veya_ses) {
      return App.showToast('Soru kökü veya üst içerik/bağlantı girilmelidir.');
    }

    const res = await App.apiCall({ action: 'addQuestion', question: q });
    if (!res.ok) return App.showToast(res.error || 'Soru kaydedilemedi.');

    App.showToast('Soru havuza eklendi.');
    resetQuestionForm();
    await App.refreshAll();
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
        : (typeof item.secenekler_json === 'string' ? JSON.parse(item.secenekler_json || '[]') : []);

      const optBox = document.getElementById('optionsContainer');
      if (optBox && Array.isArray(opts) && opts.length) {
        optBox.innerHTML = '';
        opts.forEach(o => addOptionRow(String(o)));
      }

      const ans = Array.isArray(item.dogru_cevap)
        ? item.dogru_cevap
        : (typeof item.dogru_cevap_json === 'string' ? JSON.parse(item.dogru_cevap_json || '[]') : []);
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

      const res = await App.apiCall({ action: 'bulkAddQuestions', questions: list });
      if (!res.ok) return App.showToast(res.error || 'Toplu aktarım başarısız.');

      document.getElementById('jsonPasteBox').value = '';
      App.showToast(`${res.count || list.length} soru havuza aktarıldı.`);
      await App.refreshAll();
    } catch (err) {
      App.showToast('JSON hatası: ' + err.message);
    }
  }

  function getFilteredPoolQuestions() {
    const examFilter = document.getElementById('poolFilterExam')?.value || '';
    const skillFilter = document.getElementById('poolFilterSkill')?.value || '';

    return App.state.questions.filter(q => {
      if (examFilter && q.sinav_turu !== examFilter) return false;
      if (skillFilter && q.beceri !== skillFilter) return false;
      return true;
    });
  }

  function renderQuestionsPool() {
    const tbody = document.getElementById('poolTableBody');
    if (!tbody) return;

    const list = getFilteredPoolQuestions();
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="color:var(--muted);">Kayıtlı soru bulunmuyor.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(q => `
      <tr>
        <td><input type="checkbox" class="pool-row-check" value="${escapeAttr(q.soru_id)}" /></td>
        <td><code>${escapeHtml(q.soru_id)}</code></td>
        <td><span class="badge">${escapeHtml(q.sinav_turu)}</span></td>
        <td><span class="badge">${escapeHtml(q.beceri)}</span></td>
        <td>
          <div><strong>${escapeHtml(q.soru_kok || '(Üst İçerik Sorusu)')}</strong></div>
          ${q.ust_metin_veya_ses ? App.renderMediaPlayerHtml(q.ust_metin_veya_ses, true) : ''}
        </td>
        <td>
          <button type="button" class="btn-danger btn-sm" onclick="AdminModule.deleteSingleQuestion('${escapeAttr(q.soru_id)}')">Sil</button>
        </td>
      </tr>
    `).join('');
  }

  function toggleSelectAllPool(checked) {
    document.querySelectorAll('.pool-row-check').forEach(cb => {
      cb.checked = checked;
    });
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

  function renderExamBuilder() {
    const box = document.getElementById('examBuilderCheckboxes');
    if (!box) return;

    if (!App.state.questions.length) {
      box.innerHTML = `<p style="color:var(--muted); margin:0;">Havuzda henüz soru yok.</p>`;
      return;
    }

    box.innerHTML = App.state.questions.map((q, i) => `
      <label class="option-item">
        <input type="checkbox" class="exam-q-check" value="${escapeAttr(q.soru_id)}" />
        <span><strong>${i + 1}.</strong> [${escapeHtml(q.sinav_turu)} · ${escapeHtml(q.beceri)}] ${escapeHtml(q.soru_kok || q.ust_metin_veya_ses || '')}</span>
      </label>
    `).join('');
  }

  function getSelectedExamQuestions() {
    const checkedIds = Array.from(document.querySelectorAll('.exam-q-check:checked')).map(cb => cb.value);
    if (checkedIds.length) {
      return checkedIds.map(id => App.state.questions.find(q => q.soru_id === id)).filter(Boolean);
    }
    return getFilteredPoolQuestions();
  }

  async function assignOnlineExamFromSelection() {
    const title = document.getElementById('examSheetTitle')?.value.trim() || 'Seviye Tespit Sınavı';
    const category = document.getElementById('onlineExamCategory')?.value || 'placement';
    const target = document.getElementById('onlineExamTarget')?.value || 'tumu';
    const duration = Number(document.getElementById('onlineExamDuration')?.value) || 40;
    const selectedQs = getSelectedExamQuestions();

    if (!selectedQs.length) return App.showToast('Sınava dahil edilecek soru bulunamadı.');

    const examType = selectedQs[0].sinav_turu || 'Genel İngilizce (A1-C1)';
    const modulLabel = category === 'practice' ? 'Practice Test' : 'Seviye Tespit Sınavı';

    const res = await App.apiCall({
      action: 'createAssignment',
      assignment: {
        baslik: title,
        sinav_turu: examType,
        modul: modulLabel,
        hedef_kullanici_veya_grup: target,
        soru_veya_icerik_json: JSON.stringify({
          prompt: `${selectedQs.length} soruluk ${modulLabel} (${duration} dakika).`,
          test_category: category,
          question_ids: selectedQs.map(q => q.soru_id),
          duration_min: duration
        })
      }
    });

    if (!res.ok) return App.showToast(res.error || 'Sınav atanamadı.');
    App.showToast(`"${title}" (${modulLabel}) öğrenci paneline atandı.`);
    await App.refreshAll();
  }

  function buildPrintableExamSheet() {
    const title = document.getElementById('examSheetTitle')?.value.trim() || 'Çalışma Kağıdı';
    const qs = getSelectedExamQuestions();
    const preview = document.getElementById('printableExamPreview');
    if (!preview) return;

    if (!qs.length) return App.showToast('Yazdırılacak soru bulunamadı.');

    preview.innerHTML = `
      <div class="card" style="background:#fff; color:#111;">
        <div class="row-flex" style="justify-content:space-between;">
          <h3 style="margin:0;">${escapeHtml(title)}</h3>
          <button type="button" class="btn-primary btn-sm" onclick="window.print()">Yazdır / PDF Kaydet</button>
        </div>
        <hr style="margin:12px 0;" />
        ${qs.map((q, idx) => {
          let opts = [];
          try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
          return `
            <div style="margin-bottom:16px;">
              <strong>Soru ${idx + 1}.</strong> <span>[${escapeHtml(q.beceri)}]</span>
              ${q.ust_metin_veya_ses ? `<div style="margin:6px 0; padding:8px; background:#f8fafc; border-radius:6px;">${escapeHtml(q.ust_metin_veya_ses)}</div>` : ''}
              <div style="margin:6px 0;">${escapeHtml(q.soru_kok || '')}</div>
              ${opts.map((o, i) => `<div style="margin-left:14px;">${String.fromCharCode(65 + i)}) ${escapeHtml(o)}</div>`).join('')}
            </div>
          `;
        }).join('')}
      </div>
    `;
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

  async function createAssignment() {
    const title = document.getElementById('asnTitle')?.value.trim() || '';
    const mod = document.getElementById('asnModule')?.value || 'Writing';
    const target = document.getElementById('asnTarget')?.value || 'tumu';
    const prompt = document.getElementById('asnPrompt')?.value.trim() || '';

    if (!title || !prompt) return App.showToast('Görev başlığı ve yönergesi zorunludur.');

    const res = await App.apiCall({
      action: 'createAssignment',
      assignment: {
        baslik: title,
        sinav_turu: 'Genel İngilizce (A1-C1)',
        modul: mod,
        hedef_kullanici_veya_grup: target,
        soru_veya_icerik_json: JSON.stringify({ prompt })
      }
    });

    if (!res.ok) return App.showToast(res.error || 'Görev atanamadı.');

    document.getElementById('asnTitle').value = '';
    document.getElementById('asnPrompt').value = '';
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

      try {
        parsedAns = JSON.parse(a.ogrenci_cevabi_json);
        studentAns = parsedAns.response_text || parsedAns.note || '';
        audioData = parsedAns.audio_data_url || '';
      } catch {
        studentAns = a.ogrenci_cevabi_json || '';
      }

      const reportHtml = parsedAns ? buildPlacementReportHtml(a, parsedAns) : '';

      return `
        <div class="card">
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
          <div style="padding:10px 12px; border-radius:10px; background:var(--surface-sunk); border:1px solid var(--border);">
            <strong>Öğrenci Yanıtı:</strong> ${escapeHtml(studentAns || 'Henüz teslim yapılmadı')}
            ${audioData ? App.renderMediaPlayerHtml(audioData, true) : ''}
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

  function openStageMode(examFilter = '') {
    stageQuestions = examFilter
      ? App.state.questions.filter(q => q.sinav_turu === examFilter)
      : [...App.state.questions];
    stageIndex = 0;
    stageAnswerVisible = false;

    const sel = document.getElementById('stageExamFilter');
    if (sel) sel.value = examFilter;

    document.getElementById('stageOverlay')?.classList.add('active');
    renderStageBoard();
  }

  function closeStageMode() {
    document.getElementById('stageOverlay')?.classList.remove('active');
  }

  function nextStageQuestion() {
    if (!stageQuestions.length) return;
    stageIndex = (stageIndex + 1) % stageQuestions.length;
    stageAnswerVisible = false;
    renderStageBoard();
  }

  function prevStageQuestion() {
    if (!stageQuestions.length) return;
    stageIndex = (stageIndex - 1 + stageQuestions.length) % stageQuestions.length;
    stageAnswerVisible = false;
    renderStageBoard();
  }

  function toggleStageAnswer() {
    stageAnswerVisible = !stageAnswerVisible;
    renderStageBoard();
  }

  function renderStageBoard() {
    const board = document.getElementById('stageBoardContent');
    if (!board) return;

    if (!stageQuestions.length) {
      board.innerHTML = `<p style="color:#94a3b8;">Bu filtre için gösterilecek soru bulunmuyor. Sağ taraftan canlı ders notu almaya devam edebilirsiniz.</p>`;
      return;
    }

    const q = stageQuestions[stageIndex];
    let opts = [];
    let ans = [];
    try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
    try { ans = JSON.parse(q.dogru_cevap_json || '[]'); } catch { ans = []; }

    board.innerHTML = `
      <div class="row-flex" style="justify-content:space-between; margin-bottom:12px;">
        <div>
          <span class="badge">${escapeHtml(q.sinav_turu)}</span>
          <span class="badge">${escapeHtml(q.beceri)}</span>
          <span class="badge">${escapeHtml(q.seviye_konu || '')}</span>
        </div>
        <span class="badge">Soru ${stageIndex + 1} / ${stageQuestions.length}</span>
      </div>

      ${App.renderMediaPlayerHtml(q.ust_metin_veya_ses, false)}
      <h2 style="margin:12px 0; font-size:1.3rem;">${escapeHtml(q.soru_kok || '')}</h2>

      ${opts.length ? `
        <div style="margin:12px 0; display:flex; flex-direction:column; gap:8px;">
          ${opts.map((o, i) => `
            <div class="option-item">
              <strong class="option-letter">${String.fromCharCode(65 + i)}</strong>
              <span>${escapeHtml(o)}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${stageAnswerVisible ? `
        <div style="margin-top:14px; padding:12px; border-radius:10px; background:#064e3b; border:1px solid #10b981; color:#ecfdf5;">
          <div><strong>Doğru Yanıt:</strong> ${escapeHtml(ans.join(' | ') || 'Belirtilmemiş')}</div>
          ${q.aciklama ? `<div style="margin-top:6px;"><strong>Açıklama:</strong> ${escapeHtml(q.aciklama)}</div>` : ''}
        </div>
      ` : ''}

      <div class="row-flex" style="justify-content:space-between; margin-top:18px;">
        <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.prevStageQuestion()">← Önceki Soru</button>
        <button type="button" class="btn-accent btn-sm" onclick="AdminModule.toggleStageAnswer()">
          ${stageAnswerVisible ? 'Çözümü Gizle' : 'Çözümü Göster'}
        </button>
        <button type="button" class="btn-primary btn-sm" onclick="AdminModule.nextStageQuestion()">Sonraki Soru →</button>
      </div>
    `;

    App.hydrateDriveAudioPlayers(board);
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
    selectMediaKind,
    previewQuestionMedia,
    addOptionRow,
    saveQuestionToPool,
    fillFormFromJson,
    bulkImportJsonQuestions,
    renderQuestionsPool,
    toggleSelectAllPool,
    deleteSingleQuestion,
    deleteSelectedQuestions,
    assignOnlineExamFromSelection,
    buildPrintableExamSheet,
    renderNoteFlashcardPreview,
    saveAdminNote,
    saveStageNote,
    createAssignment,
    deleteAssignment,
    triggerAiDraft,
    approveReview,
    saveSettings,
    openStageMode,
    closeStageMode,
    nextStageQuestion,
    prevStageQuestion,
    toggleStageAnswer
  };
})();

document.addEventListener('DOMContentLoaded', () => {
  AdminModule.addOptionRow('');
  AdminModule.addOptionRow('');
  AdminModule.addOptionRow('');
  AdminModule.addOptionRow('');
});
