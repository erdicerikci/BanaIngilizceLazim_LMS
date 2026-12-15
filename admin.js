/* ==========================================================================
   Bana İngilizce Lazım LMS — Yönetici Paneli Modülleri (admin.js)
   ========================================================================== */

const AdminModule = (() => {
  let stageQuestions = [];
  let stageIndex = 0;

  function renderAll() {
    renderDashboardStats();
    renderInviteCodesTable();
    renderStudentsAndAnalytics();
    renderQuestionsPool();
    renderExamBuilderList();
    renderAdminNotes();
    renderAdminAssignments();
    loadSettingsIntoForm();
  }

  function renderDashboardStats() {
    const students = App.state.users.filter(u => u.rol === 'ogrenci');
    const pendingReview = App.state.assignments.filter(a => a.onay_durumu === 'inceleme_bekliyor').length;

    const kpiGrid = document.getElementById('admDashboardKpis');
    if (kpiGrid) {
      kpiGrid.innerHTML = `
        <div class="card">
          <div class="stat-val">${students.length}</div>
          <div class="stat-lbl">Kayıtlı Öğrenci</div>
        </div>
        <div class="card">
          <div class="stat-val">${App.state.questions.length}</div>
          <div class="stat-lbl">Soru Havuzu</div>
        </div>
        <div class="card">
          <div class="stat-val">${pendingReview}</div>
          <div class="stat-lbl">İnceleme Bekleyen Teslim</div>
        </div>
        <div class="card">
          <div class="stat-val">${App.state.notes.length}</div>
          <div class="stat-lbl">Ders Notu Kaydı</div>
        </div>
      `;
    }

    const recentEl = document.getElementById('admRecentActivity');
    if (recentEl) {
      const items = App.state.assignments.slice(-4).reverse();
      recentEl.innerHTML = items.length
        ? items.map(a => `
            <div style="padding:9px 0; border-bottom:1px solid var(--border);">
              <strong>${escapeHtml(a.baslik)}</strong>
              <span class="badge">${escapeHtml(a.modul)}</span>
              <span class="badge">${escapeHtml(a.durum)}</span>
            </div>
          `).join('')
        : `<p style="color:var(--muted); margin:0;">Henüz görev kaydı bulunmuyor.</p>`;
    }
  }

  // ==================== ÖĞRENCİ EKLE & KOD YÖNETİMİ ====================
  function previewGeneratedUsername() {
    const nameEl = document.getElementById('addStuFullName');
    const prevEl = document.getElementById('addStuUsernamePreview');
    if (!nameEl || !prevEl) return;

    const base = transliterateAscii(nameEl.value.trim()) || 'ad_soyad';
    const taken = new Set(App.state.users.map(u => String(u.kullanici_adi || '').toLowerCase()));
    let candidate = base;
    let i = 2;
    while (taken.has(candidate)) {
      candidate = `${base}_${i}`;
      i++;
    }
    prevEl.textContent = candidate;
  }

  async function generateStudentCode() {
    const ad_soyad = document.getElementById('addStuFullName').value.trim();
    const hedef_sinav = document.getElementById('addStuExam').value;
    const grup_sinif = document.getElementById('addStuGroup').value || 'Bireysel';

    if (!ad_soyad) {
      return App.showToast('Lütfen önce öğrencinin adını ve soyadını girin.');
    }

    const res = await App.apiCall({
      action: 'generateInviteCode',
      rol: App.state.currentUser.rol,
      ad_soyad,
      hedef_sinav,
      grup_sinif
    });

    if (!res.ok) return App.showToast(res.error || 'Kod üretilemedi.');

    const box = document.getElementById('generatedCodeResult');
    box.style.display = 'block';
    box.innerHTML = `
      <div class="row-flex" style="justify-content:space-between;">
        <div>
          <div><strong>Ad Soyad:</strong> ${escapeHtml(res.data.ad_soyad)} • <strong>Hedef:</strong> ${escapeHtml(res.data.hedef_sinav)}</div>
          <div style="margin-top:6px;">
            <strong>Kullanıcı Adı:</strong> <span class="code-chip">${escapeHtml(res.data.uretilen_kullanici_adi)}</span>
            <strong style="margin-left:10px;">Kod:</strong> <span class="code-chip">${escapeHtml(String(res.data.kod))}</span>
          </div>
        </div>
        <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.copyCodeSummary('${escapeAttr(res.data.uretilen_kullanici_adi)}', '${escapeAttr(String(res.data.kod))}')">
          Bilgileri Kopyala
        </button>
      </div>
    `;

    App.showToast('Kod ve kullanıcı adı üretildi.');
    await App.refreshAll();
  }

  function copyCodeSummary(username, code) {
    navigator.clipboard?.writeText(`Kullanıcı Adı: ${username} | Kod: ${code}`);
    App.showToast('Kullanıcı adı ve kod kopyalandı.');
  }

  function renderInviteCodesTable() {
    const tb = document.getElementById('inviteCodesTableBody');
    if (!tb) return;

    const codes = App.state.inviteCodes || [];
    tb.innerHTML = codes.slice().reverse().map(c => `
      <tr>
        <td><span class="code-chip" style="font-size:0.88rem; padding:3px 8px;">${escapeHtml(String(c.kod))}</span></td>
        <td>${escapeHtml(c.ad_soyad)}</td>
        <td><code>${escapeHtml(c.uretilen_kullanici_adi)}</code></td>
        <td><span class="badge">${escapeHtml(c.hedef_sinav)}</span></td>
        <td><span class="badge">${escapeHtml(c.durum)}</span></td>
        <td>
          <button type="button" class="btn-danger btn-sm" onclick="AdminModule.deleteInviteCode('${escapeAttr(c.kod_id)}', '${escapeAttr(String(c.kod))}')">
            Kodu Sil
          </button>
        </td>
      </tr>
    `).join('') || `<tr><td colspan="6" style="color:var(--muted);">Henüz üretilmiş kod yok.</td></tr>`;
  }

  async function deleteInviteCode(kodId, codeStr) {
    if (!confirm(`"${codeStr}" davet kodunu silmek istediğinize emin misiniz?`)) return;
    const res = await App.apiCall({ action: 'deleteInviteCode', kod_id: kodId });
    if (!res.ok) return App.showToast(res.error || 'Kod silinemedi.');
    App.showToast('Kod silindi.');
    await App.refreshAll();
  }

  // ==================== ÖĞRENCİ YÖNETİMİ, DETAY & GRAFİKLER ====================
  function renderStudentsAndAnalytics() {
    const students = App.state.users.filter(u => u.rol === 'ogrenci');

    const impSel = document.getElementById('impersonateSelect');
    if (impSel) {
      const currentVal = impSel.value;
      impSel.innerHTML = `<option value="">-- Kendi Yönetici Görünümüm --</option>` +
        students.map(s => `<option value="${escapeAttr(s.kullanici_adi)}">${escapeHtml(s.ad_soyad)} (${escapeHtml(s.kullanici_adi)})</option>`).join('');
      impSel.value = currentVal;
    }

    const groupFilter = document.getElementById('analyticsGroupFilter');
    if (groupFilter) {
      const groups = [...new Set(students.map(s => s.grup_sinif || 'Bireysel'))];
      const curG = groupFilter.value;
      groupFilter.innerHTML = `<option value="ALL">Tüm Gruplar / Öğrenciler</option>` +
        groups.map(g => `<option value="${escapeAttr(g)}">${escapeHtml(g)}</option>`).join('');
      groupFilter.value = groups.includes(curG) ? curG : 'ALL';
    }

    const detailSel = document.getElementById('detailStudentSelect');
    if (detailSel) {
      const curD = detailSel.value;
      detailSel.innerHTML = `<option value="">-- Öğrenci Seçin --</option>` +
        students.map(s => `<option value="${escapeAttr(s.kullanici_adi)}">${escapeHtml(s.ad_soyad)} (${escapeHtml(s.hedef_sinav)})</option>`).join('');
      detailSel.value = students.some(s => s.kullanici_adi === curD) ? curD : (students[0]?.kullanici_adi || '');
    }

    const tb = document.getElementById('studentsManageBody');
    if (tb) {
      const exams = ['Genel İngilizce (A1-C1)', 'YDS', 'YÖKDİL', 'YDT', 'IELTS', 'TOEFL', 'PTE', 'iTEP', 'Linguaskill'];
      tb.innerHTML = students.map(s => {
        const opts = exams.map(ex =>
          `<option value="${escapeAttr(ex)}" ${s.hedef_sinav === ex ? 'selected' : ''}>${escapeHtml(ex)}</option>`
        ).join('');

        return `
          <tr>
            <td><strong>${escapeHtml(s.ad_soyad)}</strong><br><small style="color:var(--muted);">${escapeHtml(s.grup_sinif || 'Bireysel')}</small></td>
            <td><code>${escapeHtml(s.kullanici_adi)}</code></td>
            <td>
              <select id="exam-sel-${escapeAttr(s.id)}" style="width:auto; min-width:155px; padding:6px 8px;">${opts}</select>
            </td>
            <td><span class="badge">${escapeHtml(s.durum)}</span></td>
            <td>
              <div class="row-flex">
                <button type="button" class="btn-danger btn-sm" onclick="AdminModule.confirmChangeExam('${escapeAttr(s.id)}', '${escapeAttr(s.ad_soyad)}')">
                  Sınavı Değiştir
                </button>
                <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.resetPasswordPrompt('${escapeAttr(s.id)}', '${escapeAttr(s.ad_soyad)}')">
                  Şifre Sıfırla
                </button>
                <button type="button" class="btn-accent btn-sm" onclick="App.impersonateStudent('${escapeAttr(s.kullanici_adi)}')">
                  Ön İzle
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('') || `<tr><td colspan="5" style="color:var(--muted);">Henüz kayıtlı öğrenci yok.</td></tr>`;
    }

    renderComparisonChart(students);
    renderStudentDetailBreakdown();
  }

  function renderStudentDetailBreakdown() {
    const box = document.getElementById('studentDetailBreakdown');
    const username = document.getElementById('detailStudentSelect')?.value;
    if (!box) return;

    const stu = App.state.users.find(u => u.kullanici_adi === username);
    if (!stu) {
      box.innerHTML = `<p style="color:var(--muted); margin:0;">Detay görmek için bir öğrenci seçin.</p>`;
      return;
    }

    const items = App.state.assignments.filter(a => {
      const target = String(a.hedef_kullanici_veya_grup || '').toLowerCase();
      return target === String(stu.kullanici_adi).toLowerCase() ||
        (stu.grup_sinif && target === String(stu.grup_sinif).toLowerCase()) ||
        target === 'tumu';
    });

    if (!items.length) {
      box.innerHTML = `<p style="color:var(--muted); margin:0;">${escapeHtml(stu.ad_soyad)} için henüz sınav, seviye tespit veya ödev kaydı yok.</p>`;
      return;
    }

    box.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Görev / Sınav / Seviye Tespit</th>
            <th>Modül</th>
            <th>Durum</th>
            <th>Puan / Sonuç</th>
            <th>Güncelleme</th>
          </tr>
        </thead>
        <tbody>
          ${items.slice().reverse().map(a => `
            <tr>
              <td><strong>${escapeHtml(a.baslik)}</strong></td>
              <td><span class="badge">${escapeHtml(a.modul)}</span></td>
              <td>${escapeHtml(a.durum)}</td>
              <td><strong>${escapeHtml(String(a.puan || '-'))}</strong></td>
              <td><small style="color:var(--muted);">${escapeHtml(a.guncelleme_tarihi || '')}</small></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  async function confirmChangeExam(userId, studentName) {
    const sel = document.getElementById(`exam-sel-${userId}`);
    const newExam = sel ? sel.value : '';
    if (!newExam) return;

    if (!confirm(`DİKKAT: ${studentName} adlı öğrencinin hedef sınavını "${newExam}" olarak değiştirmek istediğinize emin misiniz?`)) return;

    const res = await App.apiCall({
      action: 'updateUser',
      id: userId,
      updates: { hedef_sinav: newExam }
    });

    if (!res.ok) return App.showToast(res.error || 'Sınav güncellenemedi.');
    App.showToast(`${studentName} hedef sınavı "${newExam}" olarak güncellendi.`);
    await App.refreshAll();
  }

  async function resetPasswordPrompt(userId, studentName) {
    const newPass = prompt(`${studentName} için yeni şifre girin (en az 6 karakter):`);
    if (!newPass || newPass.length < 6) {
      return App.showToast('Şifre en az 6 karakter olmalı.');
    }
    const hash = await App.sha256(newPass);
    const res = await App.apiCall({
      action: 'resetStudentPassword',
      rol: App.state.currentUser.rol,
      id: userId,
      yeni_sifre_hash: hash
    });
    if (!res.ok) return App.showToast(res.error || 'Şifre sıfırlanamadı.');
    App.showToast(`${studentName} şifresi sıfırlandı.`);
  }

  function renderComparisonChart(students) {
    const chartBox = document.getElementById('studentComparisonChart');
    if (!chartBox) return;

    const selectedGroup = document.getElementById('analyticsGroupFilter')?.value || 'ALL';
    const filteredStudents = selectedGroup === 'ALL'
      ? students
      : students.filter(s => (s.grup_sinif || 'Bireysel') === selectedGroup);

    if (!filteredStudents.length) {
      chartBox.innerHTML = `<p style="color:var(--muted); margin:0;">Karşılaştırılacak öğrenci verisi bulunmuyor.</p>`;
      return;
    }

    const rows = filteredStudents.map(stu => {
      const stuSubs = App.state.assignments.filter(a => {
        const target = String(a.hedef_kullanici_veya_grup || '').toLowerCase();
        const isTarget = target === String(stu.kullanici_adi).toLowerCase() || target === String(stu.grup_sinif || '').toLowerCase();
        return isTarget && a.ogrenci_cevabi_json;
      });

      let scoreSum = 0;
      let scoreCount = 0;
      stuSubs.forEach(sub => {
        const match = String(sub.puan || sub.ogrenci_cevabi_json || '').match(/(\d{1,3})\s*%/);
        if (match) {
          scoreSum += Number(match[1]);
          scoreCount++;
        }
      });

      const avgScore = scoreCount ? Math.round(scoreSum / scoreCount) : 0;
      return {
        label: stu.ad_soyad,
        subLabel: `${stu.hedef_sinav} • ${stuSubs.length} teslim`,
        avg: avgScore
      };
    });

    const barWidth = 90;
    const gap = 36;
    const svgW = Math.max(520, rows.length * (barWidth + gap) + 90);
    const svgH = 240;

    const barsSvg = rows.map((r, idx) => {
      const h = Math.round((r.avg / 100) * 140);
      const x = 60 + idx * (barWidth + gap);
      const y = 175 - h;
      return `
        <g>
          <text x="${x + barWidth / 2}" y="${Math.max(24, y - 8)}" text-anchor="middle" font-size="13" font-weight="bold" fill="#1b2540">%${r.avg}</text>
          <rect x="${x}" y="${y}" width="${barWidth}" height="${Math.max(4, h)}" rx="8" fill="#3b4f9e"></rect>
          <text x="${x + barWidth / 2}" y="198" text-anchor="middle" font-size="12" font-weight="bold" fill="#1b2540">${escapeHtml(r.label.split(' ')[0])}</text>
          <text x="${x + barWidth / 2}" y="216" text-anchor="middle" font-size="10" fill="#5c6b8a">${escapeHtml(r.subLabel)}</text>
        </g>
      `;
    }).join('');

    chartBox.innerHTML = `
      <div style="overflow-x:auto;">
        <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">
          <line x1="40" y1="175" x2="${svgW - 20}" y2="175" stroke="#cbd6eb" stroke-width="2"></line>
          ${barsSvg}
        </svg>
      </div>
    `;
  }

  // ==================== SORU HAVUZU, MEDYA EKLEME & TOPLU SİLME ====================
  function onMediaKindChange() {
    const kind = document.getElementById('qMediaKind')?.value || 'Okuma Parçası';
    const ta = document.getElementById('qPassage');
    if (!ta) return;

    const placeholders = {
      'Okuma Parçası': 'Okuma parçasını buraya yapıştırın...',
      'Ses Bağlantısı (Drive/URL)': 'Google Drive ses linkini veya .mp3 URL adresini buraya yapıştırın...',
      'Görsel Bağlantısı (URL)': 'Görselin web linkini buraya yapıştırın...',
      'Video Bağlantısı (URL)': 'Videonun linkini buraya yapıştırın...',
      'Yönerge': 'Soru veya görev yönergesini yazın...'
    };
    ta.placeholder = placeholders[kind] || 'İçerik girin...';
  }

  function addOptionRow(val = '', checked = false) {
    const container = document.getElementById('optionsContainer');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'option-item';
    row.innerHTML = `
      <label><input type="checkbox" class="opt-correct" ${checked ? 'checked' : ''} /> Doğru</label>
      <input type="text" class="opt-text" value="${escapeAttr(val)}" placeholder="Şık metni..." />
      <button type="button" class="btn-secondary btn-sm" onclick="this.parentElement.remove()">Sil</button>
    `;
    container.appendChild(row);
  }

  function fillFormFromJson() {
    try {
      const raw = document.getElementById('jsonPasteBox').value.trim();
      if (!raw) return App.showToast('Önce JSON yapıştırın.');
      const parsed = JSON.parse(raw);
      const obj = Array.isArray(parsed) ? parsed[0] : parsed;
      if (!obj) return;

      if (obj.sinav_turu) document.getElementById('qExam').value = obj.sinav_turu;
      if (obj.beceri) document.getElementById('qSkill').value = obj.beceri;
      if (obj.soru_tipi) document.getElementById('qType').value = obj.soru_tipi;
      if (obj.seviye) document.getElementById('qCefr').value = obj.seviye;
      if (obj.konu) document.getElementById('qTopic').value = obj.konu;
      if (obj.kazanim) document.getElementById('qOutcome').value = obj.kazanim;
      if (obj.materyal_turu) document.getElementById('qMediaKind').value = obj.materyal_turu;
      if (obj.ust_metin_veya_ses) document.getElementById('qPassage').value = obj.ust_metin_veya_ses;
      if (obj.soru_kok) document.getElementById('qStem').value = obj.soru_kok;
      if (obj.aciklama) document.getElementById('qExplanation').value = obj.aciklama;

      const opts = obj.secenekler_json || obj.secenekler || [];
      const correctList = obj.dogru_cevap_json || obj.dogru_cevap || [];
      const arrAns = Array.isArray(correctList) ? correctList : (correctList ? [correctList] : []);

      if (Array.isArray(opts) && opts.length) {
        const cont = document.getElementById('optionsContainer');
        cont.innerHTML = '';
        opts.forEach(opt => addOptionRow(String(opt), arrAns.includes(opt)));
        document.getElementById('qTextAnswer').value = '';
      } else if (arrAns.length) {
        document.getElementById('qTextAnswer').value = arrAns.join(' | ');
      }

      App.showToast('JSON verisi soru formuna aktarıldı.');
    } catch (e) {
      App.showToast('Geçersiz JSON: ' + e.message);
    }
  }

  async function bulkImportJsonQuestions() {
    try {
      const raw = document.getElementById('jsonPasteBox').value.trim();
      if (!raw) return App.showToast('Önce JSON dizisini yapıştırın.');
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : [parsed];

      App.showToast(`${list.length} soru havuza aktarılıyor...`);
      const res = await App.apiCall({ action: 'bulkAddQuestions', questions: list });
      if (!res.ok) return App.showToast(res.error || 'Toplu aktarım başarısız.');

      document.getElementById('jsonPasteBox').value = '';
      App.showToast(`${res.count} soru tek seferde havuza eklendi!`);
      await App.refreshAll();
    } catch (e) {
      App.showToast('Geçersiz JSON: ' + e.message);
    }
  }

  async function saveQuestionToPool() {
    const optRows = Array.from(document.querySelectorAll('#optionsContainer .option-item'));
    const secenekler = optRows.map(r => r.querySelector('.opt-text').value.trim()).filter(Boolean);
    const dogruSecenekler = optRows
      .filter(r => r.querySelector('.opt-correct').checked)
      .map(r => r.querySelector('.opt-text').value.trim())
      .filter(Boolean);

    const textAns = document.getElementById('qTextAnswer').value.trim();
    const dogruCevap = secenekler.length ? dogruSecenekler : (textAns ? textAns.split('|').map(s => s.trim()) : []);

    const cefr = document.getElementById('qCefr').value;
    const topic = document.getElementById('qTopic').value.trim();
    const mediaKind = document.getElementById('qMediaKind').value;
    const rawPassage = document.getElementById('qPassage').value.trim();
    const encodedPassage = rawPassage ? `[${mediaKind}] ${rawPassage}` : '';

    const question = {
      sinav_turu: document.getElementById('qExam').value,
      beceri: document.getElementById('qSkill').value,
      soru_tipi: document.getElementById('qType').value,
      seviye_konu: topic ? `${cefr} / ${topic}` : cefr,
      kazanim: document.getElementById('qOutcome').value.trim(),
      ust_metin_veya_ses: encodedPassage,
      soru_kok: document.getElementById('qStem').value.trim(),
      secenekler_json: secenekler,
      dogru_cevap_json: dogruCevap,
      aciklama: document.getElementById('qExplanation').value.trim()
    };

    if (!question.soru_kok && !question.ust_metin_veya_ses) {
      return App.showToast('Soru kökü veya içerik/bağlantı alanı girin.');
    }

    const res = await App.apiCall({ action: 'addQuestion', question });
    if (!res.ok) return App.showToast(res.error || 'Soru kaydedilemedi.');

    App.showToast('Soru havuza eklendi.');
    document.getElementById('qStem').value = '';
    document.getElementById('qPassage').value = '';
    document.getElementById('qExplanation').value = '';
    await App.refreshAll();
  }

  function renderQuestionsPool() {
    const tb = document.getElementById('poolTableBody');
    if (!tb) return;

    const selAll = document.getElementById('poolSelectAll');
    if (selAll) selAll.checked = false;

    const examFilter = document.getElementById('poolFilterExam')?.value || '';
    const list = examFilter
      ? App.state.questions.filter(q => String(q.sinav_turu) === examFilter)
      : App.state.questions;

    tb.innerHTML = list.slice().reverse().map(q => {
      const hasMedia = Boolean(String(q.ust_metin_veya_ses || '').trim());
      return `
        <tr>
          <td><input type="checkbox" class="pool-row-check" value="${escapeAttr(q.soru_id)}" /></td>
          <td><code>${escapeHtml(q.soru_id)}</code></td>
          <td>${escapeHtml(q.sinav_turu)}</td>
          <td>${escapeHtml(q.beceri)}</td>
          <td>
            <div>${escapeHtml(q.soru_kok || '(Görev)')}</div>
            ${hasMedia ? `<small style="color:var(--primary); font-weight:600;">${escapeHtml(q.ust_metin_veya_ses)}</small>` : ''}
          </td>
          <td>
            <div class="row-flex">
              <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.attachMediaToQuestion('${escapeAttr(q.soru_id)}', 'Ses Bağlantısı (Drive/URL)', 'MP3 / Google Drive ses bağlantısını yapıştırın:')">🎧 Dinleme Ekle</button>
              <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.attachMediaToQuestion('${escapeAttr(q.soru_id)}', 'Görsel Bağlantısı (URL)', 'Görsel bağlantısını yapıştırın:')">🖼 Görsel Ekle</button>
              <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.attachMediaToQuestion('${escapeAttr(q.soru_id)}', 'Video Bağlantısı (URL)', 'Video bağlantısını yapıştırın:')">🎬 Video Ekle</button>
              <button type="button" class="btn-accent btn-sm" onclick="AdminModule.openStageWithQuestion('${escapeAttr(q.soru_id)}')">Sahneye Al</button>
              <button type="button" class="btn-danger btn-sm" onclick="AdminModule.deleteQuestion('${escapeAttr(q.soru_id)}')">Sil</button>
            </div>
          </td>
        </tr>
      `;
    }).join('') || `<tr><td colspan="6" style="color:var(--muted);">Havuzda soru bulunmuyor.</td></tr>`;
  }

  async function attachMediaToQuestion(soruId, labelKind, promptMsg) {
    const existing = App.state.questions.find(q => q.soru_id === soruId);
    const currentClean = String(existing?.ust_metin_veya_ses || '').replace(/^\[[^\]]+\]\s*/, '');
    const link = prompt(promptMsg, currentClean);
    if (link === null) return;

    const trimmed = link.trim();
    const updatedValue = trimmed ? `[${labelKind}] ${trimmed}` : '';

    const res = await App.apiCall({
      action: 'updateQuestion',
      soru_id: soruId,
      updates: { ust_metin_veya_ses: updatedValue }
    });

    // Eğer arka uçta updateQuestion henüz yoksa ekleme/güncelleme fallback
    if (!res.ok) {
      await App.apiCall({
        action: 'deleteQuestion',
        soru_id: soruId
      });
      await App.apiCall({
        action: 'addQuestion',
        question: Object.assign({}, existing, { ust_metin_veya_ses: updatedValue })
      });
    }

    App.showToast(`${labelKind} soruya kaydedildi.`);
    await App.refreshAll();
  }

  function toggleSelectAllPool(checked) {
    document.querySelectorAll('.pool-row-check').forEach(cb => {
      cb.checked = checked;
    });
  }

  async function deleteSelectedQuestions() {
    const ids = Array.from(document.querySelectorAll('.pool-row-check:checked')).map(cb => cb.value);
    if (!ids.length) {
      return App.showToast('Lütfen önce silmek istediğiniz soruları seçin.');
    }

    if (!confirm(`Seçili ${ids.length} soruyu soru havuzundan kalıcı olarak silmek istediğinize emin misiniz?`)) {
      return;
    }

    App.showToast(`${ids.length} soru siliniyor...`);
    for (const id of ids) {
      await App.apiCall({ action: 'deleteQuestion', soru_id: id });
    }
    App.showToast(`${ids.length} soru silindi.`);
    await App.refreshAll();
  }

  async function deleteQuestion(soru_id) {
    if (!confirm('Bu soruyu havuzdan silmek istediğinize emin misiniz?')) return;
    await App.apiCall({ action: 'deleteQuestion', soru_id });
    App.showToast('Soru havuzdan çıkarıldı.');
    await App.refreshAll();
  }

  function renderExamBuilderList() {
    const selBox = document.getElementById('examBuilderCheckboxes');
    if (!selBox) return;

    selBox.innerHTML = App.state.questions.map(q => `
      <label class="option-item" style="cursor:pointer;">
        <input type="checkbox" class="exam-q-check" value="${escapeAttr(q.soru_id)}" />
        <span><strong>[${escapeHtml(q.sinav_turu)} • ${escapeHtml(q.beceri)}]</strong> ${escapeHtml(q.soru_kok || q.soru_id)}</span>
      </label>
    `).join('') || `<p style="color:var(--muted);">Önce soru havuzuna soru ekleyin.</p>`;
  }

  async function assignOnlineExamFromSelection() {
    const title = document.getElementById('examSheetTitle').value.trim() || 'Seviye Tespit Sınavı';
    const targetVal = document.getElementById('onlineExamTarget')?.value || 'tumu';
    const durationMin = Number(document.getElementById('onlineExamDuration')?.value) || 40;
    const checkedIds = Array.from(document.querySelectorAll('.exam-q-check:checked')).map(c => c.value);

    const chosen = checkedIds.length
      ? App.state.questions.filter(q => checkedIds.includes(q.soru_id))
      : App.state.questions;

    if (!chosen.length) {
      return App.showToast('Önce havuza soru ekleyin veya listeden soru seçin.');
    }

    const matchedStudent = App.state.users.find(u => u.kullanici_adi === targetVal);
    const examType = matchedStudent ? matchedStudent.hedef_sinav : (chosen[0].sinav_turu || 'iTEP');

    const res = await App.apiCall({
      action: 'createAssignment',
      assignment: {
        baslik: title,
        sinav_turu: examType,
        modul: 'Seviye Tespit / Test',
        hedef_kullanici_veya_grup: targetVal,
        soru_veya_icerik_json: {
          prompt: `Bu sınav ${chosen.length} sorudan oluşmaktadır ve süreniz ${durationMin} dakikadır.`,
          question_ids: chosen.map(q => q.soru_id),
          duration_min: durationMin
        }
      }
    });

    if (!res.ok) return App.showToast(res.error || 'Sınav atanamadı.');
    App.showToast(`"${title}" (${durationMin} dk) öğrencinin paneline süreli sınav olarak atandı!`);
    await App.refreshAll();
  }

  function buildPrintableExamSheet() {
    const title = document.getElementById('examSheetTitle').value.trim() || 'Sınav / Çalışma Kağıdı';
    const checkedIds = Array.from(document.querySelectorAll('.exam-q-check:checked')).map(c => c.value);
    const chosen = checkedIds.length
      ? App.state.questions.filter(q => checkedIds.includes(q.soru_id))
      : App.state.questions;

    const previewEl = document.getElementById('printableExamPreview');
    if (!chosen.length) {
      previewEl.innerHTML = `<p style="color:var(--muted);">Çıktı için soru seçin veya havuza soru ekleyin.</p>`;
      return;
    }

    const questionsHtml = chosen.map((q, idx) => {
      let opts = [];
      try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
      return `
        <div style="margin-bottom:18px; padding-bottom:12px; border-bottom:1px dashed #cbd5e1;">
          <div><strong>Q${idx + 1}.</strong> ${escapeHtml(q.soru_kok || '')}</div>
          ${q.ust_metin_veya_ses ? `<div style="margin:6px 0; font-size:0.9rem; color:#334155;">${escapeHtml(q.ust_metin_veya_ses)}</div>` : ''}
          ${opts.length ? `<ul style="margin:6px 0 0 18px;">${opts.map(o => `<li>${escapeHtml(o)}</li>`).join('')}</ul>` : ''}
        </div>
      `;
    }).join('');

    const keyHtml = chosen.map((q, idx) => {
      let ans = [];
      try { ans = JSON.parse(q.dogru_cevap_json || '[]'); } catch { ans = []; }
      return `<li><strong>Q${idx + 1}:</strong> ${escapeHtml(ans.join(', ') || '-')} ${q.aciklama ? `— <em>${escapeHtml(q.aciklama)}</em>` : ''}</li>`;
    }).join('');

    previewEl.innerHTML = `
      <div class="card" id="printableSheetCard">
        <div class="row-flex" style="justify-content:space-between;">
          <h2 style="margin:0;">${escapeHtml(title)}</h2>
          <button type="button" class="btn-primary btn-sm no-print" onclick="window.print()">🖨️ PDF / Yazdır</button>
        </div>
        <hr style="border:0; border-top:1px solid var(--border); margin:14px 0;" />
        ${questionsHtml}
        <div style="margin-top:24px; padding-top:14px; border-top:2px solid var(--primary-dark);">
          <h3>Cevap Anahtarı & Açıklamalar</h3>
          <ol style="padding-left:20px;">${keyHtml}</ol>
        </div>
      </div>
    `;
  }

  // ==================== CANLI DERS NOT DEFTERİ & FLASH KART ====================
  function renderNoteFlashcardPreview() {
    const raw = document.getElementById('admNoteVocab')?.value || '';
    const box = document.getElementById('admVocabFlashPreview');
    if (!box) return;

    const words = raw.split(',').map(w => w.trim()).filter(Boolean);
    if (!words.length) {
      box.innerHTML = `<small style="color:var(--muted);">Kelime yazdıkça burada flash kart önizlemesi oluşur.</small>`;
      return;
    }

    box.innerHTML = words.map(w => `
      <span class="badge" style="padding:7px 12px; font-size:0.84rem;">🃏 ${escapeHtml(w)}</span>
    `).join('');
  }

  async function saveAdminNote() {
    const studentSel = document.getElementById('admNoteStudent');
    const selectedStudent = studentSel ? studentSel.value : '';
    const groupVal = document.getElementById('admNoteGroup').value;

    const note = {
      ogrenci_kullanici_adi: selectedStudent === '__ALL__' ? '' : selectedStudent,
      grup_sinif: selectedStudent === '__ALL__' ? 'tumu' : groupVal,
      konu_basligi: document.getElementById('admNoteTitle').value.trim(),
      not_icerigi: document.getElementById('admNoteBody').value.trim(),
      ek_kelimeler_json: document.getElementById('admNoteVocab').value.split(',').map(s => s.trim()).filter(Boolean),
      paylasim_durumu: 'paylasildi'
    };

    if (!note.konu_basligi || !note.not_icerigi) {
      return App.showToast('Konu başlığı ve ders notu gerekli.');
    }

    const res = await App.apiCall({ action: 'addNote', note });
    if (!res.ok) return App.showToast(res.error || 'Not kaydedilemedi.');

    App.showToast('Ders notu ve kelime kartları kaydedildi.');
    document.getElementById('admNoteTitle').value = '';
    document.getElementById('admNoteBody').value = '';
    await App.refreshAll();
  }

  function renderAdminNotes() {
    const students = App.state.users.filter(u => u.rol === 'ogrenci');

    const noteStuSel = document.getElementById('admNoteStudent');
    if (noteStuSel) {
      const cur = noteStuSel.value;
      noteStuSel.innerHTML = `<option value="">-- Öğrenci Seçin --</option><option value="__ALL__">Tüm Öğrenciler</option>` +
        students.map(s => `<option value="${escapeAttr(s.kullanici_adi)}">${escapeHtml(s.ad_soyad)} (${escapeHtml(s.kullanici_adi)})</option>`).join('');
      noteStuSel.value = cur;
    }

    const groups = [...new Set(students.map(s => s.grup_sinif).filter(Boolean))];
    const targetOptionsHtml =
      `<option value="tumu">Tümü</option>` +
      students.map(s => `<option value="${escapeAttr(s.kullanici_adi)}">Öğrenci: ${escapeHtml(s.ad_soyad)} (${escapeHtml(s.hedef_sinav)})</option>`).join('') +
      groups.map(g => `<option value="${escapeAttr(g)}">Grup / Sınıf: ${escapeHtml(g)}</option>`).join('');

    const asnTargetSel = document.getElementById('asnTarget');
    if (asnTargetSel) {
      const curA = asnTargetSel.value;
      asnTargetSel.innerHTML = targetOptionsHtml;
      asnTargetSel.value = curA || 'tumu';
    }

    const onlineExamTargetSel = document.getElementById('onlineExamTarget');
    if (onlineExamTargetSel) {
      const curO = onlineExamTargetSel.value;
      onlineExamTargetSel.innerHTML = targetOptionsHtml;
      onlineExamTargetSel.value = curO || 'tumu';
    }

    const div = document.getElementById('admNotesList');
    if (!div) return;

    div.innerHTML = App.state.notes.slice().reverse().map(n => {
      let words = [];
      try { words = JSON.parse(n.ek_kelimeler_json || '[]'); } catch { words = String(n.ek_kelimeler_json || '').split(',').map(s => s.trim()).filter(Boolean); }

      return `
        <div style="border-bottom:1px solid var(--border); padding:12px 0;">
          <div class="row-flex">
            <strong>${escapeHtml(n.konu_basligi)}</strong>
            <span class="badge">${escapeHtml(n.ders_tarihi)}</span>
            <span class="badge">${escapeHtml(n.ogrenci_kullanici_adi || n.grup_sinif || 'Genel')}</span>
          </div>
          <p style="margin:6px 0; white-space:pre-wrap;">${escapeHtml(n.not_icerigi)}</p>
          ${words.length ? `<div class="row-flex" style="margin-top:6px;">${words.map(w => `<span class="badge">🃏 ${escapeHtml(String(w))}</span>`).join('')}</div>` : ''}
        </div>
      `;
    }).join('') || `<p style="color:var(--muted);">Henüz ders notu yok.</p>`;
  }

  // ==================== CANLI DERS SAHNE MODU ====================
  function openStageMode(filterExam = '') {
    stageQuestions = filterExam
      ? App.state.questions.filter(q => String(q.sinav_turu) === filterExam)
      : App.state.questions.slice();
    stageIndex = 0;

    document.getElementById('stageOverlay').classList.add('active');
    renderStageCard();
  }

  function openStageWithQuestion(soruId) {
    const idx = App.state.questions.findIndex(q => q.soru_id === soruId);
    stageQuestions = App.state.questions.slice();
    stageIndex = idx >= 0 ? idx : 0;
    document.getElementById('stageOverlay').classList.add('active');
    renderStageCard();
  }

  function closeStageMode() {
    document.getElementById('stageOverlay').classList.remove('active');
  }

  function renderStageMediaHtml(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    const match = str.match(/^\[([^\]]+)\]\s*(.*)$/);
    const kind = match ? match[1] : '';
    const content = match ? match[2] : str;

    if (/^https?:\/\//i.test(content)) {
      if (kind.toLowerCase().includes('görsel') || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(content)) {
        return `<div class="stage-passage"><img src="${escapeAttr(content)}" alt="Soru Görseli" style="max-width:100%; max-height:340px; border-radius:10px; display:block;" /></div>`;
      }
      if (kind.toLowerCase().includes('ses') || /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(content)) {
        return `<div class="stage-passage"><audio controls src="${escapeAttr(content)}" style="width:100%;"></audio></div>`;
      }
      return `<div class="stage-passage"><strong>${escapeHtml(kind || 'Bağlantı')}:</strong> <a href="${escapeAttr(content)}" target="_blank" rel="noopener">${escapeHtml(content)}</a></div>`;
    }

    return `<div class="stage-passage">${kind ? `<div class="badge" style="margin-bottom:8px;">${escapeHtml(kind)}</div>` : ''}<div style="white-space:pre-wrap;">${escapeHtml(content)}</div></div>`;
  }

  function renderStageCard() {
    const board = document.getElementById('stageBoardContent');
    if (!board) return;

    if (!stageQuestions.length) {
      board.innerHTML = `<p style="color:var(--muted);">Sahneye yansıtılacak soru bulunmuyor.</p>`;
      return;
    }

    const q = stageQuestions[stageIndex];
    let opts = [];
    try { opts = JSON.parse(q.secenekler_json || '[]'); } catch { opts = []; }
    let ans = [];
    try { ans = JSON.parse(q.dogru_cevap_json || '[]'); } catch { ans = []; }

    board.innerHTML = `
      <div class="row-flex" style="justify-content:space-between; margin-bottom:12px;">
        <div class="row-flex">
          <span class="badge">${escapeHtml(q.sinav_turu)}</span>
          <span class="badge">${escapeHtml(q.beceri)}</span>
          <span class="badge">${escapeHtml(q.soru_tipi)}</span>
          <span class="badge">Soru ${stageIndex + 1} / ${stageQuestions.length}</span>
        </div>
        <div class="row-flex">
          <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.prevStageQuestion()">← Önceki</button>
          <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.nextStageQuestion()">Sonraki →</button>
        </div>
      </div>

      ${renderStageMediaHtml(q.ust_metin_veya_ses)}
      <h2 style="font-size:1.3rem; margin:12px 0;">${escapeHtml(q.soru_kok || '')}</h2>

      <div class="stage-options">
        ${opts.map(o => `<div class="stage-option-card">${escapeHtml(o)}</div>`).join('')}
      </div>

      <div class="row-flex" style="margin-top:14px;">
        <button type="button" class="btn-accent btn-sm" onclick="document.getElementById('stageAnswerBox').classList.toggle('visible')">
          Cevabı & Açıklamayı Göster / Gizle
        </button>
        <button type="button" class="btn-secondary btn-sm" onclick="AdminModule.sendStageQuestionToNote()">
          + Bu Soruyu Ders Notuna Aktar
        </button>
      </div>

      <div id="stageAnswerBox" class="stage-answer-box">
        <strong>Doğru Cevap:</strong> ${escapeHtml(ans.join(' | ') || 'Belirtilmemiş')}
        ${q.aciklama ? `<div style="margin-top:6px;"><strong>Açıklama:</strong> ${escapeHtml(q.aciklama)}</div>` : ''}
      </div>
    `;
  }

  function nextStageQuestion() {
    if (!stageQuestions.length) return;
    stageIndex = (stageIndex + 1) % stageQuestions.length;
    renderStageCard();
  }

  function prevStageQuestion() {
    if (!stageQuestions.length) return;
    stageIndex = (stageIndex - 1 + stageQuestions.length) % stageQuestions.length;
    renderStageCard();
  }

  function sendStageQuestionToNote() {
    const q = stageQuestions[stageIndex];
    if (!q) return;
    const bodyEl = document.getElementById('admNoteBody');
    const titleEl = document.getElementById('admNoteTitle');
    if (titleEl && !titleEl.value.trim()) {
      titleEl.value = `${q.sinav_turu} - ${q.beceri} Canlı Pratik`;
    }
    if (bodyEl) {
      bodyEl.value = (bodyEl.value + `\n[Soru ${q.soru_id}] ${q.soru_kok || ''}`).trim();
    }
    closeStageMode();
    App.openPanel('panel-adm-notes');
    App.showToast('Soru Canlı Ders Not Defterine eklendi.');
  }

  // ==================== ÖDEVLER, AI TASLAK & ÖĞRETMEN ONAYI ====================
  async function createAssignment() {
    const targetVal = document.getElementById('asnTarget').value || 'tumu';
    const matchedStudent = App.state.users.find(u => u.kullanici_adi === targetVal);

    const assignment = {
      baslik: document.getElementById('asnTitle').value.trim(),
      sinav_turu: matchedStudent ? matchedStudent.hedef_sinav : 'Genel İngilizce (A1-C1)',
      modul: document.getElementById('asnModule').value,
      hedef_kullanici_veya_grup: targetVal,
      soru_veya_icerik_json: { prompt: document.getElementById('asnPrompt').value.trim() }
    };

    if (!assignment.baslik) return App.showToast('Görev başlığı girin.');

    const res = await App.apiCall({ action: 'createAssignment', assignment });
    if (!res.ok) return App.showToast(res.error || 'Görev atanamadı.');

    App.showToast('Görev atandı.');
    document.getElementById('asnTitle').value = '';
    document.getElementById('asnPrompt').value = '';
    await App.refreshAll();
  }

  async function triggerAiDraft(odevId, examType, promptText, studentText) {
    App.showToast('AI taslak hazırlanıyor...');
    const res = await App.apiCall({
      action: 'generateAiDraft',
      rol: App.state.currentUser.rol,
      odev_id: odevId,
      sinav_turu: examType,
      gorev: promptText,
      ogrenci_metni: studentText
    });

    if (!res.ok) return App.showToast(res.error || 'AI taslak alınamadı.');
    App.showToast('AI taslak hazırlandı.');
    await App.refreshAll();
  }

  async function approveReview(odevId, studentUsername) {
    const fb = document.getElementById(`adm-fb-${odevId}`).value;
    const sc = document.getElementById(`adm-sc-${odevId}`).value;

    const res = await App.apiCall({
      action: 'reviewAssignment',
      odev_id: odevId,
      ogretmen_kullanici_adi: studentUsername,
      ogretmen_geri_bildirim: fb,
      puan: sc,
      onay_durumu: 'onaylandi'
    });

    if (!res.ok) return App.showToast(res.error || 'Onaylanamadı.');
    App.showToast('Geri bildirim onaylandı ve öğrenciye gönderildi.');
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

      let studentAns = '';
      try { studentAns = JSON.parse(a.ogrenci_cevabi_json).response_text || JSON.stringify(JSON.parse(a.ogrenci_cevabi_json)); }
      catch { studentAns = a.ogrenci_cevabi_json || ''; }

      return `
        <div class="card">
          <div class="row-flex">
            <strong>${escapeHtml(a.baslik)}</strong>
            <span class="badge">${escapeHtml(a.modul)}</span>
            <span class="badge">${escapeHtml(a.sinav_turu)}</span>
            <span class="badge">Hedef: ${escapeHtml(a.hedef_kullanici_veya_grup)}</span>
            <span class="badge">Onay: ${escapeHtml(a.onay_durumu)}</span>
          </div>
          <p style="margin:8px 0;"><strong>Yönerge:</strong> ${escapeHtml(promptText)}</p>
          <div style="padding:10px 12px; border-radius:10px; background:var(--surface-sunk); border:1px solid var(--border);">
            <strong>Öğrenci Yanıtı:</strong> ${escapeHtml(studentAns || 'Henüz teslim yapılmadı')}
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

  // ==================== SİSTEM AYARLARI ====================
  function loadSettingsIntoForm() {
    const s = App.state.settings || {};
    const gh = document.getElementById('admSetGithubUrl');
    const qj = document.getElementById('admSetQuestionsJsonUrl');
    const mj = document.getElementById('admSetMaterialsJsonUrl');
    if (gh && s.github_repo_base_url !== undefined) gh.value = s.github_repo_base_url;
    if (qj && s.questions_json_url !== undefined) qj.value = s.questions_json_url;
    if (mj && s.materials_json_url !== undefined) mj.value = s.materials_json_url;
  }

  async function saveSettings() {
    const payloadSettings = {
      github_repo_base_url: document.getElementById('admSetGithubUrl').value.trim(),
      questions_json_url: document.getElementById('admSetQuestionsJsonUrl').value.trim(),
      materials_json_url: document.getElementById('admSetMaterialsJsonUrl').value.trim()
    };
    const keyVal = document.getElementById('admSetGeminiKey').value.trim();
    if (keyVal) payloadSettings.gemini_api_key = keyVal;

    const res = await App.apiCall({ action: 'updateSettings', settings: payloadSettings });
    if (!res.ok) return App.showToast(res.error || 'Ayarlar kaydedilemedi.');
    App.showToast('Sistem ayarları kaydedildi.');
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
    copyCodeSummary,
    deleteInviteCode,
    renderStudentDetailBreakdown,
    confirmChangeExam,
    resetPasswordPrompt,
    renderComparisonChart,
    onMediaKindChange,
    addOptionRow,
    fillFormFromJson,
    bulkImportJsonQuestions,
    saveQuestionToPool,
    renderQuestionsPool,
    attachMediaToQuestion,
    toggleSelectAllPool,
    deleteSelectedQuestions,
    deleteQuestion,
    assignOnlineExamFromSelection,
    buildPrintableExamSheet,
    renderNoteFlashcardPreview,
    saveAdminNote,
    openStageMode,
    openStageWithQuestion,
    closeStageMode,
    prevStageQuestion,
    nextStageQuestion,
    sendStageQuestionToNote,
    createAssignment,
    triggerAiDraft,
    approveReview,
    saveSettings
  };
})();
