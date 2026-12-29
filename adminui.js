/* ==========================================================================
   Bana İngilizce Lazım LMS — Yönetici Arayüz Katmanı (adminui.js)
   - TableKit: tablolara arama, sıralama, sayfalama, durum rozeti, "⋯" işlem menüsü
   - Genel Kontrol: bugün yapılacaklar, öğrenci durumu, başarı grafikleri
   - Genel arama (öğrenci / soru / ödev) ve mobil alt menü
   - Soru ekleme sihirbazı: 3 adım, canlı öğrenci önizlemesi, doğrulama
   ========================================================================== */

const AdminUI = (() => {
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const escAttr = s => esc(s).replace(/`/g, '&#96;');
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const parse = (raw, fb) => {
    if (raw && typeof raw === 'object') return raw;
    try { const v = JSON.parse(raw || ''); return v === null || v === undefined ? fb : v; } catch { return fb; }
  };
  const toDate = v => {
    if (!v) return null;
    const str = String(v).trim();
    const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str) ? str.replace(' ', 'T') : str);
    return isNaN(d.getTime()) ? null : d;
  };
  const daysAgo = d => d ? Math.floor((Date.now() - d.getTime()) / 86400000) : null;

  /* ======================================================================
     TABLEKIT — arama, sıralama, sayfalama, durum rozeti, işlem menüsü
     ====================================================================== */
  const TK = (() => {
    const states = new WeakMap();
    const STATUS = {
      aktif: ['ok', 'Aktif'], pasif: ['mute', 'Pasif'], bekliyor: ['warn', 'Bekliyor'],
      kullanildi: ['mute', 'Kullanıldı'], tamamlandi: ['ok', 'Tamamlandı'],
      inceleme_bekliyor: ['warn', 'İnceleme bekliyor'], onaylandi: ['ok', 'Onaylandı']
    };

    function enhance(table) {
      if (!table || states.has(table) || table.dataset.tk === 'off') return;
      const tbody = table.tBodies[0];
      if (!tbody) return;
      const st = { q: '', sortCol: -1, dir: 1, page: 1, size: 10, applying: false };
      states.set(table, st);

      const host = table.parentElement;
      const bar = document.createElement('div');
      bar.className = 'tk-bar';
      bar.innerHTML = `
        <input type="search" class="tk-search" placeholder="Tabloda ara…" />
        <span class="tk-count"></span>
        <select class="tk-size" title="Sayfa başına satır"><option value="10">10</option><option value="25">25</option><option value="50">50</option></select>`;
      const pager = document.createElement('div');
      pager.className = 'tk-pager';
      host.insertBefore(bar, table);
      table.after(pager);
      st.bar = bar; st.pager = pager;

      bar.querySelector('.tk-search').addEventListener('input', e => { st.q = lc(e.target.value); st.page = 1; apply(table); });
      bar.querySelector('.tk-size').addEventListener('change', e => { st.size = Number(e.target.value); st.page = 1; apply(table); });
      pager.addEventListener('click', e => {
        const b = e.target.closest('button[data-p]');
        if (!b) return;
        st.page = Number(b.dataset.p);
        apply(table);
      });

      // Başlık tıklayınca sırala
      Array.from(table.tHead?.rows[0]?.cells || []).forEach((th, i) => {
        const label = th.textContent.trim();
        if (!label || th.querySelector('input') || /[iİ]şlem/i.test(label)) return;
        th.classList.add('tk-sortable');
        th.addEventListener('click', () => {
          if (st.sortCol === i) { st.dir = -st.dir; if (st.dir === 1 && st.sortCol === i && st._flip) { st.sortCol = -1; st._flip = false; } else st._flip = st.dir === -1; }
          else { st.sortCol = i; st.dir = 1; st._flip = false; }
          apply(table);
        });
      });

      st.mo = new MutationObserver(() => { if (!st.applying) apply(table); });
      st.mo.observe(tbody, { childList: true });
      apply(table);
    }

    function cellKey(td) {
      const t = td.textContent.trim();
      const n = parseFloat(t.replace('%', '').replace(',', '.'));
      return /^[\d.,%\s/-]+$/.test(t) && !isNaN(n) ? n : t.toLocaleLowerCase('tr');
    }

    function decorate(table, rows) {
      const heads = Array.from(table.tHead?.rows[0]?.cells || []).map(th => th.textContent.trim());
      rows.forEach(tr => {
        if (tr.dataset.tkDone === '1') return;
        tr.dataset.tkDone = '1';
        Array.from(tr.cells).forEach((td, i) => {
          const h = heads[i] || '';
          // Durum rozeti
          if (/durum|onay/i.test(h) && (!td.children.length || (td.children.length === 1 && td.firstElementChild.classList.contains('badge')))) {
            const key = lc(td.textContent).replace(/\s+/g, '_');
            const hit = STATUS[key];
            if (hit) td.innerHTML = `<span class="st st-${hit[0]}">${hit[1]}</span>`;
          }
          // İşlem hücresi
          if (/[iİ]şlem/i.test(h)) {
            const btns = Array.from(td.querySelectorAll('button'));
            if (btns.length > 2) {
              const wrap = document.createElement('div');
              wrap.className = 'act-wrap';
              const more = document.createElement('button');
              more.type = 'button';
              more.className = 'act-more';
              more.title = 'İşlemler';
              more.textContent = '⋯';
              const menu = document.createElement('div');
              menu.className = 'act-menu';
              btns.forEach(b => { b.classList.remove('btn-sm'); menu.appendChild(b); });
              more.addEventListener('click', e => {
                e.stopPropagation();
                const open = menu.classList.contains('open');
                document.querySelectorAll('.act-menu.open').forEach(m => m.classList.remove('open'));
                menu.classList.toggle('open', !open);
              });
              wrap.append(more, menu);
              td.innerHTML = '';
              td.appendChild(wrap);
            } else {
              td.classList.add('act-inline');
            }
          }
        });
      });
    }

    function apply(table) {
      const st = states.get(table);
      const tbody = table.tBodies[0];
      st.applying = true;
      try {
        const all = Array.from(tbody.rows).filter(tr => !tr.classList.contains('tk-empty'));
        const real = all.filter(tr => tr.cells.length > 1 || !tr.cells[0]?.hasAttribute('colspan'));
        all.forEach(tr => { if (tr.dataset.tkI === undefined) tr.dataset.tkI = String(all.indexOf(tr)); });
        decorate(table, real);

        let rows = real.filter(tr => !st.q || lc(tr.textContent).includes(st.q));
        if (st.sortCol >= 0) {
          rows.sort((a, b) => {
            const x = cellKey(a.cells[st.sortCol] || { textContent: '' });
            const y = cellKey(b.cells[st.sortCol] || { textContent: '' });
            const r = (typeof x === 'number' && typeof y === 'number') ? x - y : String(x).localeCompare(String(y), 'tr');
            return r * st.dir;
          });
        } else {
          rows.sort((a, b) => Number(a.dataset.tkI) - Number(b.dataset.tkI));
        }
        // sıra uygula
        rows.forEach(tr => tbody.appendChild(tr));
        real.filter(tr => !rows.includes(tr)).forEach(tr => { tr.style.display = 'none'; });

        const pages = Math.max(1, Math.ceil(rows.length / st.size));
        if (st.page > pages) st.page = pages;
        const from = (st.page - 1) * st.size;
        rows.forEach((tr, i) => { tr.style.display = i >= from && i < from + st.size ? '' : 'none'; });

        // boş durum
        let empty = tbody.querySelector('tr.tk-empty');
        const colspan = table.tHead?.rows[0]?.cells.length || 1;
        if (!rows.length && real.length) {
          if (!empty) { empty = document.createElement('tr'); empty.className = 'tk-empty'; tbody.appendChild(empty); }
          empty.innerHTML = `<td colspan="${colspan}" class="tk-empty-td">Aramanızla eşleşen kayıt yok.</td>`;
        } else if (empty) empty.remove();

        // başlık oku
        Array.from(table.tHead?.rows[0]?.cells || []).forEach((th, i) => {
          th.dataset.sort = i === st.sortCol ? (st.dir === 1 ? 'asc' : 'desc') : '';
        });

        st.bar.querySelector('.tk-count').textContent = real.length ? (rows.length === real.length ? `${real.length} kayıt` : `${rows.length} / ${real.length} kayıt`) : '';
        st.bar.style.display = real.length > 5 || st.q ? 'flex' : 'none';

        // sayfalayıcı
        if (pages <= 1) { st.pager.innerHTML = ''; }
        else {
          const btn = (p, label, on, dis) => `<button type="button" data-p="${p}" class="${on ? 'on' : ''}" ${dis ? 'disabled' : ''}>${label}</button>`;
          let html = btn(st.page - 1, '‹', false, st.page === 1);
          const win = [];
          for (let p = 1; p <= pages; p++) if (p === 1 || p === pages || Math.abs(p - st.page) <= 1) win.push(p);
          let last = 0;
          win.forEach(p => { if (p - last > 1) html += '<span class="tk-gap">…</span>'; html += btn(p, p, p === st.page, false); last = p; });
          html += btn(st.page + 1, '›', false, st.page === pages);
          st.pager.innerHTML = html;
        }
      } finally {
        if (st.mo) st.mo.takeRecords(); // kendi değişikliklerimiz döngü yaratmasın
        st.applying = false;
      }
    }

    function scan() {
      document.querySelectorAll('.content table').forEach(enhance);
    }

    function setSearch(tableId, text) {
      const body = document.getElementById(tableId);
      const table = body?.closest('table');
      if (!table) return;
      enhance(table);
      const st = states.get(table);
      st.q = lc(text); st.page = 1;
      const inp = st.bar.querySelector('.tk-search');
      if (inp) inp.value = text;
      apply(table);
    }

    document.addEventListener('click', () => document.querySelectorAll('.act-menu.open').forEach(m => m.classList.remove('open')));
    return { scan, setSearch };
  })();

  /* ======================================================================
     GENEL KONTROL
     ====================================================================== */
  let dashMode = 'group';

  function allAttempts() {
    const users = App.state.users || [];
    return (App.state.assignments || []).filter(a => lc(a.durum) === 'tamamlandi').map(a => {
      const p = parse(a.ogrenci_cevabi_json, {});
      const answers = Array.isArray(p.answers) ? p.answers : [];
      if (!answers.length) return null;
      const graded = answers.filter(x => x.is_correct === true || x.is_correct === false);
      const ok = answers.filter(x => x.is_correct === true).length;
      const u = users.find(x => lc(x.kullanici_adi) === lc(a.hedef_kullanici_veya_grup));
      return {
        a, answers, graded: graded.length, ok,
        pct: graded.length ? Math.round(ok / graded.length * 100) : null,
        date: toDate(p.submitted_at) || toDate(a.guncelleme_tarihi) || new Date(0),
        user: u
      };
    }).filter(Boolean).sort((x, y) => x.date - y.date);
  }

  function barRows(items) {
    if (!items.length) return '<p class="ws-muted" style="margin:0;">Henüz puanlanmış test teslimi yok.</p>';
    return items.map(it => `
      <div class="rp-bar-row" title="${escAttr(it.tip || '')}">
        <div class="rp-bar-label">${esc(it.label)}</div>
        <div class="rp-bar-track"><div class="rp-bar-fill" style="width:${Math.max(2, it.pct)}%"></div></div>
        <div class="rp-bar-end">${esc(it.end)}</div>
      </div>`).join('');
  }

  function trendSvg(points) {
    if (points.length < 2) return '<p class="ws-muted" style="margin:0;">Grafik için en az 2 puanlanmış test teslimi gerekir.</p>';
    const W = 720, H = 190, L = 34, R = 56, T = 14, B = 26;
    const x = i => L + (i * (W - L - R)) / (points.length - 1);
    const y = v => T + (1 - v / 100) * (H - T - B);
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ');
    const last = points[points.length - 1];
    const grid = [0, 50, 100].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e2e8f0" stroke-width="1"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#64748b">${v}</text>`).join('');
    const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.pct)}" r="${i === points.length - 1 ? 5 : 3.5}" fill="#4f46e5" stroke="#fff" stroke-width="2"><title>${esc(p.label)} — %${p.pct}</title></circle>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Son testlerde başarı yüzdesi">
      ${grid}
      <path d="${path}" fill="none" stroke="#4f46e5" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${dots}
      <text x="${x(points.length - 1) + 10}" y="${y(last.pct) + 4}" font-size="13" font-weight="800" fill="#312e81">%${last.pct}</text>
      <text x="${L}" y="${H - 6}" font-size="11" fill="#64748b">${esc(points[0].short)}</text>
      <text x="${W - R}" y="${H - 6}" text-anchor="end" font-size="11" fill="#64748b">${esc(last.short)}</text>
    </svg>`;
  }

  function renderDashboard() {
    const users = App.state.users || [];
    const students = users.filter(u => u.rol === 'ogrenci');
    const assignments = App.state.assignments || [];
    const notifs = App.state.notifications || [];
    const attempts = allAttempts();

    const pendingReviews = assignments.filter(a => lc(a.durum) === 'tamamlandi' && lc(a.onay_durumu) !== 'onaylandi');
    const openQuestions = notifs.filter(n => n.tip === 'hocaya_soru' && lc(n.okundu_mu) !== 'evet');
    const overdue = assignments.filter(a => {
      if (lc(a.durum) === 'tamamlandi') return false;
      const t = lc(a.hedef_kullanici_veya_grup);
      if (!students.some(s => lc(s.kullanici_adi) === t)) return false;
      const d = daysAgo(toDate(a.guncelleme_tarihi));
      return d !== null && d >= 7;
    });
    const graded = attempts.filter(x => x.pct !== null);
    const avg = graded.length ? Math.round(graded.reduce((t, x) => t + x.pct, 0) / graded.length) : null;

    const badge = document.getElementById('navPendingBadge');
    if (badge) { badge.textContent = pendingReviews.length; badge.style.display = pendingReviews.length ? 'inline-flex' : 'none'; }

    const kpi = document.getElementById('admDashboardKpis');
    if (kpi) {
      const k = (v, l, extra) => `<div class="card kpi-colorful ${extra || ''}"><div class="stat-val">${v}</div><div class="stat-lbl">${l}</div></div>`;
      kpi.innerHTML =
        k(students.length, 'Öğrenci') +
        k(pendingReviews.length, 'İnceleme Bekleyen', pendingReviews.length ? 'kpi-hot' : '') +
        k(openQuestions.length, 'Cevap Bekleyen Soru', openQuestions.length ? 'kpi-hot' : '') +
        k(avg === null ? '—' : '%' + avg, 'Genel Test Ortalaması');
    }

    // Bugün yapılacaklar
    const todo = document.getElementById('admTodoList');
    if (todo) {
      const items = [];
      pendingReviews.slice(-5).reverse().forEach(a => {
        const isTest = Boolean(parse(a.soru_veya_icerik_json, {}).question_ids);
        const target = String(a.hedef_kullanici_veya_grup);
        items.push({ icon: '📝', title: `${esc(a.baslik)}`, sub: `${esc(target)} teslim etti — inceleme bekliyor`,
          btn: isTest ? 'Raporu Aç' : 'İncele',
          act: isTest ? `ReportModule.open('${escAttr(a.odev_id)}','admin')` : `App.openPanel('panel-adm-assignments')` });
      });
      openQuestions.slice(-4).reverse().forEach(n => {
        const m = String(n.baslik || '').match(/\(([^)]+)\)/);
        const stu = m ? m[1] : '';
        items.push({ icon: '💬', title: esc(n.baslik), sub: esc(String(n.mesaj || '').slice(0, 90)), btn: 'Yanıtla',
          act: `App.replyStudentQuestionPrompt('${escAttr(stu)}','${escAttr(n.ilgili_id || '')}','${escAttr(n.bildirim_id)}')` });
      });
      overdue.slice(0, 4).forEach(a => {
        items.push({ icon: '⏰', title: esc(a.baslik), sub: `${esc(a.hedef_kullanici_veya_grup)} — ${daysAgo(toDate(a.guncelleme_tarihi))} gündür bekliyor`, btn: 'Profil',
          act: `AdminModule.openStudentProfile('${escAttr(a.hedef_kullanici_veya_grup)}')` });
      });
      todo.innerHTML = items.length ? items.map(t => `
        <div class="ws-todo">
          <div class="ws-todo-icon">${t.icon}</div>
          <div class="ws-todo-main"><strong>${t.title}</strong><small>${t.sub}</small></div>
          <button type="button" class="btn-primary btn-sm" onclick="${t.act}">${t.btn}</button>
        </div>`).join('') : '<div class="ws-empty">✅ Bekleyen iş yok. Her şey yolunda.</div>';
    }

    // Öğrenci durumu
    const stBox = document.getElementById('admStudentStatus');
    if (stBox) {
      const rows = students.map(s => {
        const last = toDate(s.son_giris);
        const d = daysAgo(last);
        const mine = assignments.filter(a => lc(a.hedef_kullanici_veya_grup) === lc(s.kullanici_adi));
        const done = mine.filter(a => lc(a.durum) === 'tamamlandi').length;
        let cls = 'mute', label = 'Hiç giriş yapmadı';
        if (last) {
          if (d <= 3) { cls = 'ok'; label = d === 0 ? 'Bugün aktif' : `${d} gün önce`; }
          else if (d <= 7) { cls = 'warn'; label = `${d} gün önce`; }
          else { cls = 'bad'; label = `${d} gündür yok`; }
        }
        return { s, cls, label, done, total: mine.length, d: last ? d : 9999 };
      }).sort((a, b) => b.d - a.d);
      stBox.innerHTML = rows.length ? `
        <div class="ds-list">${rows.slice(0, 8).map(r => `
          <div class="ds-row" onclick="AdminModule.openStudentProfile('${escAttr(r.s.kullanici_adi)}')">
            <div class="ds-name"><strong>${esc(r.s.ad_soyad)}</strong><small>${r.done}/${r.total} görev tamamlandı</small></div>
            <span class="st st-${r.cls}">${esc(r.label)}</span>
          </div>`).join('')}</div>
        ${rows.length > 8 ? `<p class="ws-muted" style="margin:8px 0 0;">+${rows.length - 8} öğrenci daha — <a href="#" onclick="App.openPanel('panel-adm-students'); return false;">tümünü gör</a></p>` : ''}`
        : '<p class="ws-muted" style="margin:0;">Henüz öğrenci yok. "Öğrenci Ekle" ile davet kodu üretin.</p>';
    }

    // Grafikler
    const gBox = document.getElementById('admChartGroups');
    if (gBox) {
      const agg = new Map();
      graded.forEach(x => {
        const key = dashMode === 'group' ? (x.user?.grup_sinif || 'Grupsuz') : (x.user?.ad_soyad || x.a.hedef_kullanici_veya_grup);
        if (!agg.has(key)) agg.set(key, { ok: 0, n: 0, tests: 0 });
        const g = agg.get(key); g.ok += x.ok; g.n += x.graded; g.tests++;
      });
      const items = [...agg.entries()].map(([k, v]) => {
        const pct = Math.round(v.ok / v.n * 100);
        return { label: k, pct, end: `%${pct} · ${v.tests} test`, tip: `${k}: ${v.ok}/${v.n} doğru` };
      }).sort((a, b) => b.pct - a.pct).slice(0, 10);
      gBox.innerHTML = `
        <div class="row-flex" style="margin-bottom:10px;">
          <button type="button" class="${dashMode === 'group' ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="AdminUI.setDashMode('group')">Gruplar</button>
          <button type="button" class="${dashMode === 'student' ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="AdminUI.setDashMode('student')">Öğrenciler</button>
        </div>${barRows(items)}`;
    }

    const sBox = document.getElementById('admChartSkills');
    if (sBox) {
      const agg = new Map();
      graded.forEach(x => x.answers.forEach(it => {
        if (it.is_correct !== true && it.is_correct !== false) return;
        const k = it.beceri || 'Genel';
        if (!agg.has(k)) agg.set(k, { ok: 0, n: 0 });
        const g = agg.get(k); g.n++; if (it.is_correct) g.ok++;
      }));
      const items = [...agg.entries()].map(([k, v]) => {
        const pct = Math.round(v.ok / v.n * 100);
        return { label: k, pct, end: `%${pct} · ${v.n} soru`, tip: `${k}: ${v.ok}/${v.n}` };
      }).sort((a, b) => a.pct - b.pct);
      sBox.innerHTML = `<p class="ws-muted" style="margin:0 0 8px;">Tüm öğrenciler — zayıftan güçlüye.</p>${barRows(items)}`;
    }

    const tBox = document.getElementById('admChartTrend');
    if (tBox) {
      const pts = graded.slice(-12).map(x => ({
        pct: x.pct,
        label: `${x.user?.ad_soyad || x.a.hedef_kullanici_veya_grup} · ${x.a.baslik}`,
        short: x.date.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' })
      }));
      tBox.innerHTML = trendSvg(pts);
    }

    const actBox = document.getElementById('admRecentActivity');
    if (actBox) {
      const recent = assignments.slice(-6).reverse();
      actBox.innerHTML = recent.length ? recent.map(a => `
        <div class="ds-row">
          <div class="ds-name"><strong>${esc(a.baslik)}</strong><small>${esc(a.modul)} · Hedef: ${esc(a.hedef_kullanici_veya_grup)}</small></div>
          <span class="st st-${lc(a.onay_durumu) === 'onaylandi' ? 'ok' : (lc(a.durum) === 'tamamlandi' ? 'warn' : 'mute')}">${lc(a.onay_durumu) === 'onaylandi' ? 'Onaylandı' : (lc(a.durum) === 'tamamlandi' ? 'İnceleme bekliyor' : 'Bekliyor')}</span>
        </div>`).join('') : '<p class="ws-muted" style="margin:0;">Henüz görev veya teslim hareketi yok.</p>';
    }
  }

  function setDashMode(m) { dashMode = m; renderDashboard(); }

  function goAssignments() {
    App.openPanel('panel-adm-assignments');
    document.getElementById('asnTarget')?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function goAddQuestion() {
    App.openPanel('panel-adm-pool');
    AdminModule.openQuestionEditor('new');
  }

  /* ======================================================================
     GENEL ARAMA
     ====================================================================== */
  let gsTimer = null;
  function gsearch(q) {
    clearTimeout(gsTimer);
    gsTimer = setTimeout(() => runSearch(q), 100);
  }

  function runSearch(raw) {
    const box = document.getElementById('gsearchResults');
    if (!box) return;
    const q = lc(raw);
    if (q.length < 2) { box.classList.remove('open'); box.innerHTML = ''; return; }
    const stu = (App.state.users || []).filter(u => u.rol === 'ogrenci' && (lc(u.ad_soyad).includes(q) || lc(u.kullanici_adi).includes(q))).slice(0, 5);
    const qs = (App.state.questions || []).filter(x => lc(x.soru_kok).includes(q) || lc(x.soru_id).includes(q) || lc(x.seviye_konu).includes(q) || lc(x.kazanim).includes(q)).slice(0, 5);
    const asn = (App.state.assignments || []).filter(a => lc(a.baslik).includes(q) || lc(a.hedef_kullanici_veya_grup).includes(q)).slice(-5).reverse();
    const group = (title, arr) => arr.length ? `<div class="gs-h">${title}</div>${arr.join('')}` : '';
    const html =
      group('Öğrenciler', stu.map(u => `<button type="button" class="gs-i" onclick="AdminUI.gsGo('stu','${escAttr(u.kullanici_adi)}')">👤 <b>${esc(u.ad_soyad)}</b> <small>@${esc(u.kullanici_adi)} · ${esc(u.grup_sinif || '')}</small></button>`)) +
      group('Sorular', qs.map(x => `<button type="button" class="gs-i" onclick="AdminUI.gsGo('q','${escAttr(x.soru_id)}')">❓ <b>${esc(String(x.soru_kok || '(üst içerik)').slice(0, 70))}</b> <small>${esc(x.beceri)} · ${esc(x.seviye_konu)}</small></button>`)) +
      group('Ödevler & Testler', asn.map(a => `<button type="button" class="gs-i" onclick="AdminUI.gsGo('asn','${escAttr(a.odev_id)}')">📝 <b>${esc(a.baslik)}</b> <small>${esc(a.hedef_kullanici_veya_grup)} · ${esc(a.durum)}</small></button>`));
    box.innerHTML = html || '<div class="gs-empty">Sonuç bulunamadı.</div>';
    box.classList.add('open');
  }

  function gsGo(kind, id) {
    document.getElementById('gsearchResults')?.classList.remove('open');
    const inp = document.getElementById('gsearchInput');
    if (inp) inp.value = '';
    if (kind === 'stu') return AdminModule.openStudentProfile(id);
    if (kind === 'q') {
      App.openPanel('panel-adm-pool');
      ['poolFilterExam', 'poolFilterMedia', 'poolFilterSkill'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
      AdminModule.renderQuestionsPool();
      TK.setSearch('poolTableBody', id);
      return document.getElementById('poolTableBody')?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    App.openPanel('panel-adm-assignments');
    setTimeout(() => {
      const card = document.querySelector(`[data-odev="${CSS.escape(id)}"]`);
      if (card) { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 2200); }
    }, 60);
  }

  document.addEventListener('keydown', e => {
    const inp = document.getElementById('gsearchInput');
    if (!inp || document.getElementById('gsearchWrap')?.style.display === 'none') return;
    if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) { e.preventDefault(); inp.focus(); }
    if (e.key === 'Escape') { document.getElementById('gsearchResults')?.classList.remove('open'); inp.blur(); }
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#gsearchWrap')) document.getElementById('gsearchResults')?.classList.remove('open');
  });

  /* ======================================================================
     MOBİL ALT MENÜ
     ====================================================================== */
  function onShell() {
    const admin = App.isEffectiveAdmin();
    const wrap = document.getElementById('gsearchWrap');
    if (wrap) wrap.style.display = admin ? 'block' : 'none';
    const nav = document.getElementById('mobileNav');
    if (!nav) return;
    const guest = !!App.state.guest;
    const items = admin
      ? [['panel-adm-dashboard', '🏠', 'Panel'], ['panel-adm-students', '👥', 'Öğrenci'], ['panel-adm-pool', '❓', 'Sorular'], ['panel-adm-assignments', '✅', 'Ödevler']]
      : guest
        ? [['panel-practice', '🎯', 'Bugün'], ['panel-guest-premium', '⭐', 'Premium']]
        : [['panel-stu-workspace', '🏠', 'Masam'], ['panel-practice', '🎯', 'Pratik'], ['panel-stu-tests', '📝', 'Testler'], ['panel-stu-assignments', '✍️', 'Ödevler']];
    nav.innerHTML = items.map(([id, ic, lb]) => `<button type="button" data-panel="${id}" onclick="App.openPanel('${id}'); AdminUI.closeMore()"><span>${ic}</span>${lb}</button>`).join('') +
      (guest
        ? `<button type="button" onclick="App.leaveGuest('code_register')"><span>🔑</span>Kodum var</button><button type="button" onclick="App.leaveGuest('student_login')"><span>🚪</span>Giriş</button>`
        : `<button type="button" onclick="AdminUI.openMore()"><span>☰</span>Daha</button>`);
    nav.classList.toggle('guest-nav', guest);
    nav.classList.add('show');
    onPanel(document.querySelector('.panel.active')?.id);
  }

  function onPanel(panelId) {
    document.querySelectorAll('#mobileNav button[data-panel]').forEach(b => {
      const menuId = panelId === 'panel-adm-student-profile' ? 'panel-adm-students' : panelId;
      b.classList.toggle('active', b.dataset.panel === menuId);
    });
  }

  function openMore() {
    const admin = App.isEffectiveAdmin();
    const card = document.getElementById('mobileMoreCard');
    const sheet = document.getElementById('mobileMore');
    if (!card || !sheet) return;
    const go = (id, ic, lb) => `<button type="button" onclick="App.openPanel('${id}'); AdminUI.closeMore()"><span>${ic}</span>${lb}</button>`;
    card.innerHTML = `<div class="mm-grid">
      ${admin ? `
        ${go('panel-adm-exam', '📝', 'Sınav Oluştur')}
        ${go('panel-adm-add-student', '➕', 'Öğrenci Ekle')}
        ${go('panel-adm-lessonprep', '🎓', 'Ders Hazırlığı')}
        ${go('panel-adm-documents', '📁', 'Belgeler')}
        ${go('panel-adm-notes', '📚', 'Ders & Notlar')}
        ${go('panel-adm-settings', '⚙️', 'Ayarlar')}
        ${go('panel-adm-ads', '📣', 'Reklamlar')}
        <button type="button" onclick="AdminUI.closeMore(); AdminModule.openStageMode()"><span>🎥</span>Sahne Modu</button>
        <button type="button" onclick="AdminUI.closeMore(); document.getElementById('gsearchInput').focus()"><span>🔎</span>Ara</button>` : `
        ${go('panel-stu-vocab', '🃏', 'Flash Kartlar')}
        ${go('panel-stu-errors', '📓', 'Hata Defterim')}
        ${go('panel-stu-notes', '📚', 'Ders Notlarım')}
        ${go('panel-stu-documents', '📁', 'Belgelerim')}`}
      <button type="button" onclick="AdminUI.closeMore(); App.openPasswordModal(false)"><span>🔑</span>Şifre</button>
      <button type="button" onclick="AdminUI.closeMore(); App.logout()"><span>🚪</span>Çıkış</button>
    </div>`;
    sheet.style.display = 'flex';
  }
  function closeMore() { const s = document.getElementById('mobileMore'); if (s) s.style.display = 'none'; }

  /* ======================================================================
     SORU EKLEME SİHİRBAZI
     ====================================================================== */
  let wzStep = 1;
  const val = id => (document.getElementById(id)?.value || '').trim();

  function typeKind() {
    const t = val('qType');
    if (/True|Yes/i.test(t)) return 'tf';
    if (/Yazılı|Konuşma/i.test(t)) return 'free';
    if (/Kısa|Cümle Tamamlama|Boşluk/i.test(t)) return 'short';
    return 'choice';
  }

  function options() {
    return Array.from(document.querySelectorAll('#optionsContainer .q-option-input')).map(i => i.value.trim());
  }

  function validateStep(n) {
    const errs = [];
    const kind = typeKind();
    if (n === 1) {
      if (!val('qTopic')) errs.push({ warn: true, msg: 'Konu boş. Konu girilirse öğrenci profilindeki "zayıf konu" analizleri çalışır.' });
    }
    if (n === 2) {
      const stem = val('qStem'), media = val('qPassage');
      if (!stem && !media) errs.push({ msg: 'Soru kökü veya bir içerik/medya girilmelidir.' });
      const mk = val('qMediaKind');
      if (media && /Görsel|Video|Ses/.test(mk) && !media.startsWith('[') && !/^https?:\/\//i.test(media)) {
        errs.push({ msg: 'Görsel / video / ses için geçerli bir bağlantı (https://...) girin.' });
      }
    }
    if (n === 3 && (kind === 'choice' || kind === 'tf')) {
      const all = options();
      const filled = all.filter(Boolean);
      if (filled.length < 2) errs.push({ msg: 'En az 2 dolu şık gerekli.' });
      if (all.length !== filled.length && filled.length >= 2) errs.push({ warn: true, msg: 'Boş şık satırları kaydedilmeyecek.' });
      const dup = filled.find((o, i) => filled.findIndex(x => lc(x) === lc(o)) !== i);
      if (dup) errs.push({ msg: `"${dup}" şıkkı birden fazla kez yazılmış.` });
      const answers = val('qTextAnswer').split('|').map(s => s.trim()).filter(Boolean);
      if (!answers.length) errs.push({ msg: 'Doğru yanıt girilmedi.' });
      else {
        const missing = answers.filter(a => !filled.some(o => lc(o) === lc(a)));
        if (missing.length) errs.push({ msg: `Doğru yanıt şıklarda yok: ${missing.map(m => '"' + m + '"').join(', ')}. Şık metniyle birebir aynı olmalı.` });
      }
    }
    return errs;
  }

  function showErrors(errs) {
    const box = document.getElementById('wzErrors');
    if (!box) return;
    box.innerHTML = errs.map(e => `<div class="wz-err ${e.warn ? 'warn' : ''}">${e.warn ? '⚠' : '✕'} ${esc(e.msg)}</div>`).join('');
  }

  function wzGo(n) {
    wzStep = Math.max(1, Math.min(3, n));
    document.querySelectorAll('#qWizard .wz-step').forEach(el => el.classList.toggle('active', Number(el.dataset.step) === wzStep));
    document.querySelectorAll('#qWizard .wz-tab').forEach(el => {
      const s = Number(el.dataset.step);
      el.classList.toggle('active', s === wzStep);
      el.classList.toggle('done', s < wzStep);
    });
    const badge = document.getElementById('wzStepBadge');
    if (badge) badge.textContent = `Adım ${wzStep} / 3`;
    document.getElementById('wzPrev').style.visibility = wzStep === 1 ? 'hidden' : 'visible';
    document.getElementById('wzNext').style.display = wzStep === 3 ? 'none' : 'inline-flex';
    document.getElementById('wzSave').style.display = wzStep === 3 ? 'inline-flex' : 'none';
    showErrors([]);
    wzApplyType();
    wzPreview();
  }

  function wzNext() {
    const errs = validateStep(wzStep);
    showErrors(errs);
    if (errs.some(e => !e.warn)) return;
    wzGo(wzStep + 1);
    if (errs.length) showErrors(errs);
  }
  function wzPrev() { wzGo(wzStep - 1); }

  function wzApplyType() {
    const kind = typeKind();
    const optBox = document.getElementById('wzOptionsBox');
    if (optBox) optBox.style.display = (kind === 'choice' || kind === 'tf') ? 'block' : 'none';
    const ansHint = document.getElementById('qTextAnswer');
    if (ansHint) ansHint.placeholder = kind === 'free' ? 'Yazma/konuşma için gerekmez (öğretmen puanlar)' : (kind === 'short' ? 'Kabul edilen cevaplar, | ile ayırın' : 'ör: although | even though');
    const t = val('qType');
    const filled = options().filter(Boolean);
    if (kind === 'tf' && !filled.length) {
      const set = /Yes/i.test(t) ? ['Yes', 'No', 'Not Given'] : ['True', 'False', 'Not Given'];
      const c = document.getElementById('optionsContainer');
      if (c) { c.innerHTML = ''; set.forEach(o => AdminModule.addOptionRow(o)); }
    }
  }

  function renderPicker() {
    const box = document.getElementById('wzAnswerPicker');
    if (!box) return;
    const kind = typeKind();
    const filled = options().filter(Boolean);
    if (!(kind === 'choice' || kind === 'tf') || !filled.length) { box.innerHTML = ''; return; }
    const cur = val('qTextAnswer').split('|').map(s => lc(s)).filter(Boolean);
    box.innerHTML = '<span class="wz-hint">Tıklayarak doğru şıkkı seç:</span> ' + filled.map((o, i) =>
      `<button type="button" class="wz-chip ${cur.includes(lc(o)) ? 'on' : ''}" onclick="AdminUI.wzPick(${i})">${String.fromCharCode(65 + i)}) ${esc(o)}</button>`).join('');
  }

  function wzPick(i) {
    const filled = options().filter(Boolean);
    const o = filled[i];
    if (o === undefined) return;
    const multi = /Çoklu/.test(val('qType'));
    const inp = document.getElementById('qTextAnswer');
    if (!multi) { inp.value = o; }
    else {
      const cur = inp.value.split('|').map(s => s.trim()).filter(Boolean);
      const at = cur.findIndex(x => lc(x) === lc(o));
      if (at >= 0) cur.splice(at, 1); else cur.push(o);
      inp.value = cur.join(' | ');
    }
    wzPreview();
  }

  function wzPreview() {
    const body = document.getElementById('wzPreviewBody');
    if (!body) return;
    const kind = typeKind();
    const mk = val('qMediaKind'), raw = val('qPassage');
    const media = raw ? (raw.startsWith('[') ? raw : `[${mk}] ${raw}`) : '';
    const opts = options().filter(Boolean);
    const answers = val('qTextAnswer').split('|').map(s => lc(s.trim())).filter(Boolean);
    let input = '';
    if (kind === 'choice' || kind === 'tf') {
      input = opts.length ? `<div class="options-list">${opts.map((o, i) => `
        <div class="option-item ${answers.includes(lc(o)) ? 'wz-correct' : ''}"><span class="option-letter">${String.fromCharCode(65 + i)}</span><span class="option-text">${esc(o)}</span>${answers.includes(lc(o)) ? '<span class="wz-tick">✓ doğru</span>' : ''}</div>`).join('')}</div>`
        : '<p class="ws-muted">Şıklar adım 3\'te eklenecek.</p>';
    } else if (/Konuşma/.test(val('qType'))) {
      input = '<div class="rec-box"><button type="button" class="btn-accent btn-sm" disabled>🎙️ Kaydı Başlat</button> <span class="rec-timer">00:00</span></div>';
    } else {
      input = '<textarea rows="3" disabled placeholder="Öğrenci yanıtı buraya yazılır..."></textarea>';
    }
    const topic = val('qTopic');
    body.innerHTML = `
      <div class="quiz-question-card" style="margin:0;">
        <div class="row-flex"><strong>Soru</strong><span class="badge">${esc(val('qSkill'))}</span><span class="badge">${esc(val('qCefr'))}${topic ? ' · ' + esc(topic) : ''}</span></div>
        ${media ? App.renderMediaPlayerHtml(media, false) : ''}
        <p class="quiz-question-stem">${val('qStem') ? esc(val('qStem')) : '<span class="ws-muted">Soru kökü henüz yazılmadı</span>'}</p>
        ${input}
        ${val('qExplanation') ? `<div class="err-expl"><b>Çözüm notu:</b> ${esc(val('qExplanation'))}</div>` : ''}
      </div>`;
    if (media) App.hydrateDriveAudioPlayers(body);
    renderPicker();
  }

  async function wzSave() {
    for (let n = 1; n <= 3; n++) {
      const errs = validateStep(n).filter(e => !e.warn);
      if (errs.length) { wzGo(n); showErrors(errs); return; }
    }
    await AdminModule.saveQuestionToPool();
    if (!val('qStem') && !val('qPassage')) { wzGo(1); }
  }

  function wzOptRemove(btn) {
    btn.parentElement.remove();
    document.querySelectorAll('#optionsContainer > div').forEach((row, i) => {
      const L = String.fromCharCode(65 + i);
      const b = row.querySelector('.badge'); if (b) b.textContent = `${L})`;
      const inp = row.querySelector('input'); if (inp) inp.placeholder = `${L} şıkkı...`;
    });
    wzPreview();
  }

  function initWizard() {
    document.getElementById('qType')?.addEventListener('change', () => { wzApplyType(); wzPreview(); });
    ['qSkill', 'qCefr', 'qExam'].forEach(id => document.getElementById(id)?.addEventListener('change', wzPreview));
    wzGo(1);
  }

  function afterRender() {
    TK.scan();
    renderDashboard();
    onShell();
  }

  /* ======================================================================
     SORU HAVUZU BÖLMESİ — sürüklenebilir ayraç, JSON panelini gizleme, tam ekran
     ====================================================================== */
  const SPLIT_KEY = 'bil_pool_split_pct';
  const JSON_HIDDEN_KEY = 'bil_pool_json_hidden';
  const SPLIT_DEFAULT = 58;
  const SPLIT_MIN = 40;
  const SPLIT_MAX = 80;

  const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* yok say */ } };

  function poolSetSplit(pct, save) {
    const split = document.getElementById('poolSplit');
    if (!split) return;
    const v = Math.max(SPLIT_MIN, Math.min(SPLIT_MAX, Number(pct) || SPLIT_DEFAULT));
    split.style.setProperty('--pool-left', v + '%');
    if (save) lsSet(SPLIT_KEY, String(Math.round(v)));
  }

  function poolApplyJsonHidden(hidden) {
    const split = document.getElementById('poolSplit');
    const btn = document.getElementById('poolJsonToggle');
    if (split) split.classList.toggle('json-hidden', hidden);
    if (btn) btn.textContent = hidden ? '{ } JSON panelini göster' : '{ } JSON panelini gizle';
  }

  function poolToggleJson() {
    const split = document.getElementById('poolSplit');
    if (!split) return;
    const hidden = !split.classList.contains('json-hidden');
    if (hidden) poolJsonFull(false);
    poolApplyJsonHidden(hidden);
    lsSet(JSON_HIDDEN_KEY, hidden ? '1' : '0');
  }

  function poolJsonFull(force) {
    const card = document.getElementById('poolJsonCard');
    const btn = document.getElementById('poolJsonFullBtn');
    if (!card) return;
    const on = typeof force === 'boolean' ? force : !card.classList.contains('is-full');
    if (on) {
      poolApplyJsonHidden(false);
      lsSet(JSON_HIDDEN_KEY, '0');
    }
    card.classList.toggle('is-full', on);
    document.body.classList.toggle('pool-full-open', on);
    if (btn) btn.textContent = on ? '🗗 Küçült' : '⛶ Tam ekran';
    if (on) document.getElementById('jsonPasteBox')?.focus();
  }

  function initPoolSplit() {
    const split = document.getElementById('poolSplit');
    const handle = document.getElementById('poolSplitHandle');
    if (!split || !handle) return;

    poolSetSplit(lsGet(SPLIT_KEY) || SPLIT_DEFAULT, false);
    poolApplyJsonHidden(lsGet(JSON_HIDDEN_KEY) === '1');

    let dragging = false;
    const onMove = e => {
      if (!dragging) return;
      const rect = split.getBoundingClientRect();
      if (!rect.width) return;
      poolSetSplit(((e.clientX - rect.left) / rect.width) * 100, false);
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      split.classList.remove('dragging');
      const cur = parseFloat(split.style.getPropertyValue('--pool-left')) || SPLIT_DEFAULT;
      lsSet(SPLIT_KEY, String(Math.round(cur)));
    };

    handle.addEventListener('pointerdown', e => {
      dragging = true;
      split.classList.add('dragging');
      try { handle.setPointerCapture(e.pointerId); } catch { /* eski tarayıcı */ }
      e.preventDefault();
    });
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
    handle.addEventListener('dblclick', () => poolSetSplit(SPLIT_DEFAULT, true));
    handle.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const cur = parseFloat(split.style.getPropertyValue('--pool-left')) || SPLIT_DEFAULT;
      poolSetSplit(cur + (e.key === 'ArrowRight' ? 3 : -3), true);
      e.preventDefault();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && document.getElementById('poolJsonCard')?.classList.contains('is-full')) {
        poolJsonFull(false);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', initWizard);
  document.addEventListener('DOMContentLoaded', initPoolSplit);

  return {
    afterRender, renderDashboard, setDashMode, goAssignments, goAddQuestion,
    gsearch, gsGo, onShell, onPanel, openMore, closeMore,
    wzGo, wzNext, wzPrev, wzPick, wzPreview, wzSave, wzOptRemove,
    poolToggleJson, poolJsonFull,
    TableKit: TK
  };
})();
