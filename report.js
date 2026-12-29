/* ==========================================================================
   Bana İngilizce Lazım LMS — Tam Test Raporu (report.js) — v7.8: şıklar ve parçalar tam
   Yönetici ve öğrenci aynı raporu görür (öğrenci sürümünde öğretmen notları yalnızca
   paylaşıldıysa görünür). Raporda: skor özeti, beceri/konu analizi, zaman dökümü
   (başlangıç, teslim, soru bazlı süre, geçişler), soru soru cevaplar (yazılı metin,
   ses kaydı), doğru cevap ve açıklama, öğretmen notu/puanı. Yazdır / PDF destekler.
   ========================================================================== */

const ReportModule = (() => {
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const escAttr = s => esc(s).replace(/`/g, '&#96;');
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const parse = (raw, fb) => {
    if (raw && typeof raw === 'object') return raw;
    try { const v = JSON.parse(raw || ''); return v === null || v === undefined ? fb : v; } catch { return fb; }
  };

  function toDate(v) {
    if (!v) return null;
    const str = String(v).trim();
    const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str) ? str.replace(' ', 'T') : str);
    return isNaN(d.getTime()) ? null : d;
  }
  function fmtDateTime(d) {
    if (!d) return '—';
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' }) + ' · ' +
      d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  function fmtDur(sec) {
    const n = Math.round(Number(sec));
    if (!isFinite(n) || n <= 0) return '—';
    const m = Math.floor(n / 60), s = n % 60;
    if (m === 0) return `${s} sn`;
    return s ? `${m} dk ${s} sn` : `${m} dk`;
  }
  function mmss(sec) {
    const s = Math.max(0, Math.round(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  function wc(t) { return String(t || '').trim().split(/\s+/).filter(Boolean).length; }

  function statusOf(item) {
    const given = String(item.cevap || '').trim();
    const blank = !given || given.startsWith('(Boş');
    if (item.is_correct === true) return 'correct';
    if (item.is_correct === false) return blank ? 'blank' : 'wrong';
    if (blank && !item.audio_file_id) return 'blank';
    return 'review';
  }

  // ---------- model ----------
  function buildModel(row) {
    const parsed = parse(row.ogrenci_cevabi_json, {});
    const meta = parse(row.soru_veya_icerik_json, {});
    const pool = App.state.questions || [];
    const notes = parse(row.ogretmen_soru_notlari_json, {});
    const scores = parse(row.ogretmen_soru_puanlari_json, {});
    const username = lc(row.hedef_kullanici_veya_grup);
    const stu = (App.state.users || []).find(u => lc(u.kullanici_adi) === username) ||
      (lc(App.getEffectiveUser()?.kullanici_adi) === username ? App.getEffectiveUser() : null);

    const answers = (Array.isArray(parsed.answers) ? parsed.answers : []).map((item, idx) => {
      const q = pool.find(x => x.soru_id === item.soru_id) || {};
      const lt = String(q.seviye_konu || '').split(' - ');
      const o = Object.assign({}, item, {
        soru_no: item.soru_no || idx + 1,
        konu: item.konu || lt.slice(1).join(' - ').trim() || q.kazanim || '',
        seviye: item.seviye || lt[0].trim() || '',
        tip: item.tip || (q.soru_id ? App.questionTypeOf(q) : ''),
        soru_kok: q.soru_kok || item.soru_kok || '',
        secenekler: (() => { const o = parse(q.secenekler_json, []); return Array.isArray(o) ? o : []; })(),
        aciklama: q.aciklama || '',
        media: q.ust_metin_veya_ses || '',
        ogretmen_notu: notes[item.soru_id] || '',
        ogretmen_puani: scores[item.soru_id] || ''
      });
      o.status = statusOf(o);
      return o;
    });

    const graded = answers.filter(a => a.is_correct === true || a.is_correct === false);
    const correct = answers.filter(a => a.is_correct === true).length;
    const hasQTimes = answers.some(a => Number(a.sure_sn) > 0);
    const startedAt = toDate(parsed.started_at);
    const submittedAt = toDate(parsed.submitted_at) || toDate(row.guncelleme_tarihi);

    return {
      odevId: String(row.odev_id),
      title: row.baslik || 'Test',
      modul: row.modul || '',
      student: stu ? { name: stu.ad_soyad, username: stu.kullanici_adi, group: stu.grup_sinif, exam: stu.hedef_sinav } : { name: username, username },
      answers,
      graded: graded.length,
      correct,
      wrong: answers.filter(a => a.status === 'wrong').length,
      blank: answers.filter(a => a.status === 'blank').length,
      review: answers.filter(a => a.status === 'review').length,
      pct: graded.length ? Math.round((correct / graded.length) * 100) : null,
      startedAt,
      submittedAt,
      receivedAt: toDate(parsed.server_received_at),
      durationSec: Number(parsed.duration_sec) || 0,
      limitMin: Number(parsed.time_limit_min) || Number(meta.duration_min) || 0,
      timeUp: parsed.time_up === true,
      transitions: Array.isArray(parsed.gecisler) ? parsed.gecisler : [],
      device: parsed.cihaz_kontrolu || null,
      late: parsed.gec_teslim === true,
      hasQTimes,
      trimmed: parsed.kirpildi === true,
      general: row.ogretmen_geri_bildirim || '',
      shared: lc(row.onay_durumu) === 'onaylandi',
      scoreText: row.puan || '',
      teacherScoreSum: Object.values(scores).reduce((t, v) => t + (Number(v) || 0), 0),
      teacherScoreCount: Object.keys(scores).length
    };
  }

  // ---------- parçalar ----------
  function barRow(label, valuePct, endLabel) {
    const w = Math.max(2, Math.min(100, valuePct));
    return `<div class="rp-bar-row"><div class="rp-bar-label">${esc(label)}</div>
      <div class="rp-bar-track"><div class="rp-bar-fill" style="width:${w}%"></div></div>
      <div class="rp-bar-end">${esc(endLabel)}</div></div>`;
  }

  function groupBy(answers, keyFn) {
    const map = new Map();
    answers.forEach(a => {
      const k = keyFn(a) || 'Belirtilmemiş';
      if (!map.has(k)) map.set(k, { name: k, graded: 0, ok: 0, total: 0 });
      const g = map.get(k);
      g.total++;
      if (a.is_correct === true || a.is_correct === false) { g.graded++; if (a.is_correct) g.ok++; }
    });
    return Array.from(map.values());
  }

  function kpiHtml(m) {
    const used = m.limitMin && m.durationSec ? Math.round((m.durationSec / (m.limitMin * 60)) * 100) : null;
    const avg = m.answers.length && m.durationSec ? Math.round(m.durationSec / m.answers.length) : 0;
    return `
      <div class="rp-kpis">
        <div class="rp-kpi"><div class="rp-kpi-val">${m.pct === null ? '—' : '%' + m.pct}</div><div class="rp-kpi-lbl">${m.graded ? `${m.correct}/${m.graded} doğru` : 'Puanlanmadı'}</div></div>
        <div class="rp-kpi"><div class="rp-kpi-val ok">${m.correct}</div><div class="rp-kpi-lbl">Doğru</div></div>
        <div class="rp-kpi"><div class="rp-kpi-val bad">${m.wrong}</div><div class="rp-kpi-lbl">Yanlış</div></div>
        <div class="rp-kpi"><div class="rp-kpi-val mute">${m.blank}</div><div class="rp-kpi-lbl">Boş</div></div>
        <div class="rp-kpi"><div class="rp-kpi-val">${m.review}</div><div class="rp-kpi-lbl">Öğretmen incelemesi</div></div>
        <div class="rp-kpi"><div class="rp-kpi-val">${esc(fmtDur(m.durationSec))}</div><div class="rp-kpi-lbl">Toplam süre${m.limitMin ? ` / ${m.limitMin} dk${used !== null ? ` (%${used})` : ''}` : ''}</div></div>
        <div class="rp-kpi"><div class="rp-kpi-val">${avg ? esc(fmtDur(avg)) : '—'}</div><div class="rp-kpi-lbl">Soru başına ortalama</div></div>
        ${m.teacherScoreCount ? `<div class="rp-kpi"><div class="rp-kpi-val">${Math.round(m.teacherScoreSum * 10) / 10}</div><div class="rp-kpi-lbl">Öğretmen puanı toplamı (${m.teacherScoreCount} soru)</div></div>` : ''}
      </div>`;
  }

  function analysisHtml(m) {
    const sk = groupBy(m.answers, a => a.beceri).filter(g => g.graded > 0)
      .sort((a, b) => a.ok / a.graded - b.ok / b.graded);
    const tp = groupBy(m.answers, a => a.konu).filter(g => g.graded > 0 && g.name !== 'Belirtilmemiş')
      .sort((a, b) => a.ok / a.graded - b.ok / b.graded);
    const ty = groupBy(m.answers, a => a.tip).filter(g => g.graded > 0 && g.name !== 'Belirtilmemiş')
      .sort((a, b) => a.ok / a.graded - b.ok / b.graded);
    if (!sk.length && !tp.length) return '';
    const rows = list => list.map(g => barRow(g.name, Math.round((g.ok / g.graded) * 100), `${g.ok}/${g.graded} · %${Math.round((g.ok / g.graded) * 100)}`)).join('');
    return `
      <section class="rp-sec">
        <h3>Beceri ve Konu Analizi</h3>
        <div class="rp-two">
          <div><h4>Beceriler <small>(zayıftan güçlüye)</small></h4>${sk.length ? rows(sk) : '<p class="rp-muted">Puanlanan beceri yok.</p>'}</div>
          <div><h4>Konular <small>(zayıftan güçlüye)</small></h4>${tp.length ? rows(tp.slice(0, 8)) : '<p class="rp-muted">Konu bilgisi girilmiş soru yok.</p>'}</div>
        </div>
        ${ty.length > 1 ? `<div style="margin-top:14px;"><h4>Soru Tipleri <small>(zayıftan güçlüye)</small></h4>${rows(ty)}</div>` : ''}
      </section>`;
  }

  function timeHtml(m) {
    const items = m.answers;
    const total = items.reduce((t, a) => t + (Number(a.sure_sn) || 0), 0);
    const maxT = Math.max(1, ...items.map(a => Number(a.sure_sn) || 0));
    const slowest = items.slice().sort((a, b) => (b.sure_sn || 0) - (a.sure_sn || 0)).slice(0, items.length > 4 ? 3 : 0).filter(a => a.sure_sn > 0).map(a => a.soru_no);

    const timeline = `
      <div class="rp-timeline">
        <div><span class="rp-k">Başlangıç</span><strong>${esc(fmtDateTime(m.startedAt))}</strong></div>
        <div><span class="rp-k">Teslim</span><strong>${esc(fmtDateTime(m.submittedAt))}</strong></div>
        ${m.receivedAt ? `<div><span class="rp-k">Sunucuya ulaşma</span><strong>${esc(fmtDateTime(m.receivedAt))}</strong></div>` : ''}
        <div><span class="rp-k">Toplam süre</span><strong>${esc(fmtDur(m.durationSec))}${m.limitMin ? ` (sınır ${m.limitMin} dk)` : ''}</strong></div>
        <div><span class="rp-k">Teslim şekli</span><strong>${m.timeUp ? '⏱ Süre dolduğu için otomatik teslim' : '✔ Öğrenci kendisi teslim etti'}</strong></div>
        ${m.late ? `<div><span class="rp-k">Zaman penceresi</span><strong>⚠ Kapanış ve sınav süresi dolduktan sonra teslim edildi</strong></div>` : ''}
        ${m.device ? `<div><span class="rp-k">Cihaz kontrolü</span><strong>🎧 ${esc(m.device.hoparlor || '-')} · 🎤 ${esc(m.device.mikrofon || '-')} · 📦 ${esc(m.device.sesler || '-')}</strong></div>` : ''}
      </div>`;

    if (!m.hasQTimes) {
      return `<section class="rp-sec"><h3>Zaman Dökümü</h3>${timeline}
        <p class="rp-muted">Bu test soru bazlı süre takibi eklenmeden önce çözüldüğü için soru süreleri kaydedilmedi.</p></section>`;
    }

    const bars = items.map(a => barRow(`Soru ${a.soru_no}`, Math.round(((a.sure_sn || 0) / maxT) * 100),
      `${mmss(a.sure_sn || 0)}${slowest.includes(a.soru_no) ? ' ▲' : ''}${a.isaretli ? ' 🚩' : ''}`)).join('');

    const flow = m.transitions.length
      ? `<h4>Gezinme Akışı <small>(${m.transitions.length} geçiş${m.trimmed ? ', ilk kayıtlar kırpıldı' : ''})</small></h4>
         <div class="rp-flow">${m.transitions.slice(0, 80).map(t => `<span class="rp-chip">S${esc(t[0])} <small>${mmss(t[1])}</small></span>`).join('<span class="rp-arrow">→</span>')}</div>`
      : '';

    const revisits = items.filter(a => (a.ziyaret || 0) > 1).map(a => `Soru ${a.soru_no} (${a.ziyaret}×)`).join(', ');
    const changed = items.filter(a => (a.degisiklik || 0) > 0).map(a => `Soru ${a.soru_no} (${a.degisiklik}×)`).join(', ');

    return `
      <section class="rp-sec">
        <h3>Zaman Dökümü</h3>
        ${timeline}
        <h4>Soru Bazlı Süre <small>(${items.length > 4 ? '▲ en uzun 3 soru · ' : ''}toplam ${esc(fmtDur(total))})</small></h4>
        <div class="rp-bars">${bars}</div>
        ${flow}
        <div class="rp-notes-line">
          ${revisits ? `<div><span class="rp-k">Tekrar dönülen sorular</span> ${esc(revisits)}</div>` : ''}
          ${changed ? `<div><span class="rp-k">Cevabı değiştirilen sorular</span> ${esc(changed)}</div>` : ''}
        </div>
      </section>`;
  }

  /** v7.8: Okuma parçası / görsel / dinleme raporda tam gösterilir. Aynı parçayı paylaşan ardışık
   *  sorularda parça bir kez basılır, sonrakilerde "yukarıdaki parça" notu çıkar. */
  function mediaBlock(media, soruNo, ctx) {
    if (!media) return '';
    const key = String(media).trim();
    if (ctx && ctx.lastKey === key) {
      return `<div class="rp-passage-ref">📄 Soru ${esc(ctx.firstNo)} ile aynı parça (yukarıda)</div>`;
    }
    if (ctx) { ctx.lastKey = key; ctx.firstNo = soruNo; }
    const parts = App.splitMedia ? App.splitMedia(media) : [media];
    return parts.map(p => {
      const type = App.mediaTypeOf ? App.mediaTypeOf(p) : 'text';
      if (type === 'text') {
        const raw = App.mediaContentOf ? App.mediaContentOf(p) : p;
        const kind = (String(p).match(/^\[([^\]]+)\]/) || [])[1];
        return `<div class="rp-passage"><div class="rp-k">${esc(kind || 'Okuma parçası / bağlam')}</div><div class="rp-passage-text">${esc(raw)}</div></div>`;
      }
      if (type === 'audio') {
        return `<div class="rp-media no-print-audio">${App.renderMediaPlayerHtml(p, true)}</div><div class="print-only rp-print-note">🎧 Bu soruda dinleme kaydı var.</div>`;
      }
      return `<div class="rp-media">${App.renderMediaPlayerHtml(p, true)}</div>`;
    }).join('');
  }

  /** v7.8: Şıkların tamamı; öğrencinin seçtiği ve doğru şık işaretli. */
  function optionsHtml(a) {
    const opts = Array.isArray(a.secenekler) ? a.secenekler : [];
    if (!opts.length) return '';
    const norm = x => String(x || '').trim().toLowerCase();
    const split = x => String(x || '').split(' | ').map(norm).filter(v => v && !v.startsWith('(boş') && !v.startsWith('(ses'));
    const picked = new Set(split(a.cevap));
    const right = new Set(split(a.dogru_cevap));
    return `<div class="rp-opts">${opts.map((o, i) => {
      const n = norm(o), isP = picked.has(n), isR = right.has(n);
      const cls = isR ? 'ok' : (isP ? 'bad' : '');
      const tag = isP && isR ? '✓ öğrencinin seçimi · doğru' : isP ? '✕ öğrencinin seçimi' : isR ? '✓ doğru cevap' : '';
      return `<div class="rp-opt ${cls}"><span class="rp-opt-l">${String.fromCharCode(65 + i)}</span><span class="rp-opt-t">${esc(o)}</span>${tag ? `<span class="rp-opt-tag">${tag}</span>` : ''}</div>`;
    }).join('')}</div>`;
  }

  /** v6.8: Çoklu seçim ("Choose THREE letters") maddeleri raporda tek kart olarak gösterilir. Puan sayımı değişmez. */
  function displayList(answers) {
    const out = [];
    answers.forEach(a => {
      const last = out[out.length - 1];
      if (a.grup && last && last._grup && last.soru_id === a.soru_id && last.grup === a.grup) {
        last._items.push(a);
        return;
      }
      out.push(a.grup ? Object.assign({}, a, { _grup: true, _items: [a] }) : a);
    });
    return out.map(g => {
      if (!g._grup) return g;
      const n = g._items.length;
      const ok = g._items.filter(x => x.is_correct === true).length;
      const sel = g.grup_secim || g._items.map(x => x.cevap).filter(x => x && !String(x).startsWith('(Boş')).join(' | ');
      const anyGiven = g._items.some(x => x.cevap && !String(x.cevap).startsWith('(Boş'));
      return Object.assign(g, {
        soru_no: g.grup,
        dogru_cevap: g.grup_dogru || g.dogru_cevap,
        _ordered: g.grup_tur === 'kelime',
        cevap: anyGiven ? sel : '(Boş bırakıldı)',
        sure_sn: g._items.reduce((s, x) => s + (Number(x.sure_sn) || 0), 0),
        status: ok === n ? 'correct' : (!anyGiven ? 'blank' : (ok ? 'partial' : 'wrong')),
        _label: ok === n ? `✓ ${ok}/${n} doğru` : (!anyGiven ? `○ Boş (0/${n})` : (ok ? `${ok}/${n} doğru` : `✕ 0/${n} doğru`))
      });
    });
  }

  function questionHtml(a, audience, m) {
    const label = a._label || { correct: '✓ Doğru', wrong: '✕ Yanlış', blank: '○ Boş', review: '✎ İnceleme' }[a.status];
    const given = String(a.cevap || '');
    const isLongText = given.length > 120 || /writing|yazma/i.test(a.beceri || '');
    const showTeacher = audience === 'admin' || m.shared;

    let answerBlock;
    if (a.audio_file_id) {
      answerBlock = `
        <div class="rp-audio no-print-audio">
          <div class="rp-k">Ses kaydı · ${esc(mmss(a.audio_sure_sn || 0))}</div>
          ${App.renderUploadedFileHtml(a.audio_file_id, 'audio', `Soru ${a.soru_no} kaydı`)}
        </div>
        ${given && !given.startsWith('(Ses') ? `<div class="rp-written"><div class="rp-k">Not / transkript</div>${esc(given)}</div>` : ''}`;
    } else if (a.audio_data_url) {
      answerBlock = `<div class="rp-audio no-print-audio"><div class="rp-k">Ses kaydı (eski sistem)</div>${App.renderMediaPlayerHtml(a.audio_data_url, true)}</div>`;
    } else if (a.audio_yuklenemedi) {
      answerBlock = `<div class="rp-warn">⚠ Öğrenci ses kaydı aldı ancak dosya yüklenemedi (süre ${esc(mmss(a.audio_sure_sn || 0))}).</div>`;
    } else if (isLongText) {
      answerBlock = `<div class="rp-written"><div class="rp-k">Öğrencinin yazdığı metin · ${a.kelime || wc(given)} kelime</div>${esc(given).replace(/\n/g, '<br>') || '—'}</div>`;
    } else {
      answerBlock = `<div class="rp-ans"><span class="rp-k">Öğrenci</span> ${esc(given || '—')}</div>`;
    }

    return `
      <div class="rp-q rp-q-${a.status}">
        <div class="rp-q-head">
          <div class="rp-q-title">
            <strong>${a._grup ? 'Sorular' : 'Soru'} ${esc(a.soru_no)}</strong>${a._grup && !a._ordered ? '<span class="rp-badge">sıra önemsiz</span>' : ''}
            ${a.beceri ? `<span class="rp-badge">${esc(a.beceri)}</span>` : ''}
            ${a.seviye ? `<span class="rp-badge">${esc(a.seviye)}</span>` : ''}
            ${a.konu ? `<span class="rp-badge">${esc(a.konu)}</span>` : ''}
            ${a.isaretli ? '<span class="rp-badge flag">🚩 işaretlendi</span>' : ''}
          </div>
          <div class="rp-q-right">
            ${a.sure_sn ? `<span class="rp-time">⏱ ${esc(mmss(a.sure_sn))}</span>` : ''}
            <span class="rp-status rp-status-${a.status}">${label}</span>
          </div>
        </div>
        ${mediaBlock(a.media, a.soru_no, m._mctx)}
        ${a.soru_kok ? `<div class="rp-stem">${esc(a.soru_kok)}</div>` : ''}
        ${optionsHtml(a)}
        ${answerBlock}
        ${a.dogru_cevap ? `<div class="rp-ans rp-correct"><span class="rp-k">Doğru cevap</span> ${esc(a.dogru_cevap)}</div>` : ''}
        ${a.aciklama ? `<div class="rp-expl"><span class="rp-k">Açıklama</span> ${esc(a.aciklama)}</div>` : ''}
        ${a.dinleme ? `<div class="rp-muted">🎧 Dinleme sayısı: ${esc(a.dinleme)}</div>` : ''}
        ${(a.degisiklik || 0) > 0 ? `<div class="rp-muted">✎ Cevap ${esc(a.degisiklik)} kez değiştirildi</div>` : ''}
        ${showTeacher && (a.ogretmen_notu || a.ogretmen_puani) ? `
          <div class="rp-teacher">
            <span class="rp-k">Öğretmen</span>
            ${a.ogretmen_puani ? `<span class="rp-tscore">Puan: ${esc(a.ogretmen_puani)}</span>` : ''}
            ${a.ogretmen_notu ? `<div>${esc(a.ogretmen_notu).replace(/\n/g, '<br>')}</div>` : ''}
          </div>` : ''}
      </div>`;
  }

  function buildHtml(m, audience) {
    const showTeacherGeneral = (audience === 'admin' || m.shared) && m.general;
    return `
      <div class="rp-sheet">
        <header class="rp-head">
          <div>
            <div class="rp-brand">Bana İngilizce Lazım</div>
            <h2 class="rp-title">${esc(m.title)} — Test Raporu</h2>
            <div class="rp-sub">${esc(m.student.name || '')}${m.student.username ? ` (@${esc(m.student.username)})` : ''}${m.student.group ? ` · ${esc(m.student.group)}` : ''}${m.student.exam ? ` · ${esc(m.student.exam)}` : ''}</div>
          </div>
          <div class="rp-date">Rapor tarihi<br><strong>${esc(fmtDateTime(new Date()))}</strong></div>
        </header>
        ${kpiHtml(m)}
        ${analysisHtml(m)}
        ${timeHtml(m)}
        <section class="rp-sec">
          <h3>Soru Soru Cevaplar</h3>
          ${(m._mctx = { lastKey: null, firstNo: null }) && m.answers.length ? displayList(m.answers).map(a => questionHtml(a, audience, m)).join('') : '<p class="rp-muted">Bu teslimde soru bazlı cevap kaydı yok.</p>'}
        </section>
        ${showTeacherGeneral ? `<section class="rp-sec"><h3>Öğretmen Yorumu</h3><div class="rp-teacher-general">${esc(m.general).replace(/\n/g, '<br>')}</div></section>` : ''}
        <footer class="rp-foot">Bu rapor Bana İngilizce Lazım LMS tarafından oluşturulmuştur.</footer>
      </div>`;
  }

  // ---------- gösterim ----------
  function findRow(odevId) {
    return (App.state.assignments || []).find(a => String(a.odev_id) === String(odevId));
  }

  function rowQuestionIds(row) {
    const ids = [];
    try { (parse(row.ogrenci_cevabi_json, {}).answers || []).forEach(a => a && a.soru_id && ids.push(a.soru_id)); } catch { /* yok say */ }
    try { (parse(row.soru_veya_icerik_json, {}).question_ids || []).forEach(id => ids.push(id)); } catch { /* yok say */ }
    return ids;
  }

  async function open(odevId, audience) {
    const row = findRow(odevId);
    if (!row) return App.showToast('Rapor için kayıt bulunamadı.');
    const ids = rowQuestionIds(row);
    if (App.needsFull(ids)) await App.ensureFull(ids);
    const m = buildModel(row);
    const modal = document.getElementById('reportModal');
    const body = document.getElementById('reportBody');
    if (!modal || !body) return;
    body.innerHTML = buildHtml(m, audience || 'admin');
    modal.dataset.odev = odevId;
    modal.style.display = 'flex';
    document.body.classList.add('report-open');
    body.scrollTop = 0;
  }

  function close() {
    const modal = document.getElementById('reportModal');
    if (modal) modal.style.display = 'none';
    document.body.classList.remove('report-open');
  }

  function print() {
    document.body.classList.add('report-printing');
    const done = () => { document.body.classList.remove('report-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    // Yazdırmada oynatıcıların yerine bilgi satırı çıkar (CSS .print-only)
    setTimeout(() => window.print(), 80);
  }

  async function openAndPrint(odevId, audience) {
    await open(odevId, audience);
    setTimeout(print, 250);
  }

  /** Öğrencinin test sonu ekranında raporu doğrudan bir kutuya çizer. */
  function renderInline(odevId, targetId, audience) {
    const row = findRow(odevId);
    const target = document.getElementById(targetId);
    if (!row || !target) return false;
    const m = buildModel(row);
    target.innerHTML = `
      <div class="rp-inline">
        <div class="row-flex" style="justify-content:flex-end; margin-bottom:8px;">
          <button type="button" class="btn-accent btn-sm" onclick="ReportModule.openAndPrint('${escAttr(odevId)}','${audience || 'student'}')">🖨 Yazdır / PDF Olarak Kaydet</button>
        </div>
        ${buildHtml(m, audience || 'student')}
      </div>`;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  }

  return { buildModel, buildHtml, open, close, print, openAndPrint, renderInline };
})();
