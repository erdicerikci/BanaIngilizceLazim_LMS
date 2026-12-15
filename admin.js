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
      let detailedAnswers = [];

      try {
        parsedAns = JSON.parse(a.ogrenci_cevabi_json);
        studentAns = parsedAns.response_text || parsedAns.note || '';
        audioData = parsedAns.audio_data_url || '';
        if (Array.isArray(parsedAns.answers)) detailedAnswers = parsedAns.answers;
      } catch {
        studentAns = a.ogrenci_cevabi_json || '';
      }

      const detailsHtml = detailedAnswers.length ? `
        <div style="margin-top:10px; padding:10px 12px; border-radius:10px; background:#fff; border:1px solid var(--border); max-height:320px; overflow-y:auto;">
          <strong>Öğrenci Cevap Dökümü (${detailedAnswers.length} Soru):</strong>
          ${detailedAnswers.map((item, idx) => {
            const qNum = item.soru_no || (idx + 1);
            const mark = item.is_correct === true ? '✅ Doğru' : (item.is_correct === false ? '❌ Yanlış' : '📝 İnceleme');
            return `
              <div style="padding:8px 0; border-bottom:1px solid var(--border); font-size:0.86rem;">
                <div><strong>Soru ${qNum}</strong> <span class="badge">${escapeHtml(item.beceri || '')}</span> <span class="badge">${mark}</span></div>
                ${item.soru_kok ? `<div style="margin-top:4px; color:var(--muted);">${escapeHtml(item.soru_kok)}</div>` : ''}
                <div style="margin-top:4px;"><strong>Öğrenci Cevabı:</strong> ${escapeHtml(item.cevap || '-')}</div>
                ${item.dogru_cevap ? `<div style="color:var(--muted); font-size:0.8rem;">Doğru Yanıt: ${escapeHtml(item.dogru_cevap)}</div>` : ''}
                ${item.audio_data_url ? App.renderMediaPlayerHtml(item.audio_data_url, true) : ''}
              </div>
            `;
          }).join('')}
        </div>
      ` : '';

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
            ${detailsHtml}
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
