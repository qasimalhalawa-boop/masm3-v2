/* Masm3 Main SPA Application — Home, Library, Diagrams Explorer, Mistakes Review, Stats, Settings */
const Masm3UI = (() => {
  let DATA = { chapters: [], terms: [], abbreviations: [], diagrams: [], notes: [] };
  const mainEl = document.getElementById('mainContent');
  const homeNavBtn = document.getElementById('homeNavBtn');
  const voiceQuickLabel = document.getElementById('voiceQuickLabel');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const themeIconSun = document.getElementById('themeIconSun');
  const themeIconMoon = document.getElementById('themeIconMoon');

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg) {
    const wrap = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => { el.remove(); }, 3200);
  }

  function confirmDialog(title, message, onOk) {
    const modal = document.getElementById('confirmModal');
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    modal.classList.remove('hidden');
    const okBtn = document.getElementById('confirmOkBtn');
    const cancelBtn = document.getElementById('confirmCancelBtn');
    const cleanup = () => {
      modal.classList.add('hidden');
      okBtn.replaceWith(okBtn.cloneNode(true));
      cancelBtn.replaceWith(cancelBtn.cloneNode(true));
    };
    okBtn.addEventListener('click', () => { cleanup(); onOk(); });
    cancelBtn.addEventListener('click', cleanup);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    themeIconSun.classList.toggle('hidden', theme === 'dark');
    themeIconMoon.classList.toggle('hidden', theme !== 'dark');
  }

  function syncVoiceBadge() {
    const vi = Masm3Audio.getVoiceInfo(Masm3Store.get().voice);
    voiceQuickLabel.textContent = vi.short;
  }

  function bindGlobalNav(root = document) {
    root.querySelectorAll('[data-nav]').forEach(btn => {
      btn.addEventListener('click', () => navigate(btn.dataset.nav));
    });
  }

  // Compute progress statistics from local store
  function computeStats() {
    const s = Masm3Store.get();
    const totalTerms = DATA.terms.length;
    const practicedKeys = Object.keys(s.practiced);
    let practicedCount = 0, masteredCount = 0, totalRight = 0, totalWrong = 0;

    for (const k of practicedKeys) {
      const p = s.practiced[k];
      practicedCount++;
      totalRight += p.right;
      totalWrong += p.wrong;
      if (p.right >= 1 && p.right > p.wrong) masteredCount++;
    }
    const accuracy = (totalRight + totalWrong) ? Math.round((totalRight / (totalRight + totalWrong)) * 100) : 0;
    const mistakesList = Object.values(s.mistakes);

    const chapterStats = DATA.chapters.map(ch => {
      const chTerms = DATA.terms.filter(t => t.chapters.includes(ch.id));
      const done = chTerms.filter(t => s.practiced[t.id] || (ch.id === 'abbr' && Object.keys(s.practiced).some(pk => pk.startsWith('abbr_')))).length;
      let doneExact = 0;
      if (ch.id === 'abbr') {
        doneExact = DATA.abbreviations.filter(a => Object.keys(s.practiced).some(pk => pk.startsWith(`abbr_${a.id}_`))).length;
      } else if (ch.id === 'diagrams') {
        doneExact = DATA.diagrams.reduce((acc, d) => acc + d.items.filter(it => s.practiced[`diag_${d.id}_${it.num}`] || s.practiced[`write_${d.id}_${it.num}`] || s.practiced[`label_${d.id}_${it.num}`]).length, 0);
      } else {
        doneExact = chTerms.filter(t => s.practiced[t.id]).length;
      }
      const denom = ch.id === 'abbr' ? DATA.abbreviations.length : (ch.id === 'diagrams' ? DATA.diagrams.reduce((a, d) => a + d.items.length, 0) : chTerms.length);
      return { ch, done: doneExact, total: denom, pct: denom ? Math.round((doneExact / denom) * 100) : 0 };
    });

    const systemStats = DATA.diagrams.map(d => {
      const done = d.items.filter(it =>
        s.practiced[`diag_${d.id}_${it.num}`] ||
        s.practiced[`write_${d.id}_${it.num}`] ||
        s.practiced[`label_${d.id}_${it.num}`]
      ).length;
      return { d, done, total: d.items.length, pct: d.items.length ? Math.round((done / d.items.length) * 100) : 0 };
    });

    return { totalTerms, practicedCount, masteredCount, needsReview: mistakesList.length, accuracy, totalRight, totalWrong, chapterStats, systemStats, mistakesList };
  }

  // Category Arabic labels
  const CAT_LABELS = {
    combining_form: 'صيغة ربط',
    prefix: 'بادئة',
    suffix: 'لاحقة',
    medical_term: 'مصطلح طبي',
    medical_specialty: 'اختصاص طبي',
    anatomical_term: 'تركيب تشريحي',
    abbreviation: 'اختصار طبي',
  };

  // =========================================================================
  // HOME SCREEN (All 10 required sections)
  // =========================================================================
  function renderHome() {
    const st = computeStats();
    const activeQuiz = Masm3Store.get().activeQuiz;
    const totalDiagLabels = DATA.diagrams.reduce((a, d) => a + d.items.length, 0);

    mainEl.innerHTML = `
      <div class="page-enter">
        <section class="hero">
          <div class="hero-copy">
            <div class="hero-sublabel">جامعة بوليتكنك فلسطين · كلية الطب والعلوم الصحية</div>
            <h1><span style="display:inline-flex; align-items:baseline; gap:0.5rem; flex-wrap:wrap;"><span>مِسمَع</span><span style="opacity:0.45; font-weight:300;">|</span><span class="en" dir="ltr" style="font-weight:700; opacity:0.95;">Masm3</span></span></h1>
            <p>منصّتك الطبية التفاعلية لإتقان المصطلحات الطبية وفهم معانيها ونطقها بلهجتين أمريكية وبريطانية، والتدرّب على الرسومات التشريحية والاختصارات وفق المقرر الرسمي.</p>
          </div>
          <div class="hero-stats">
            <div class="hero-stat"><strong>${DATA.terms.length}</strong><span>مصطلح وبند</span></div>
            <div class="hero-stat"><strong>${DATA.abbreviations.length}</strong><span>اختصار طبي</span></div>
            <div class="hero-stat"><strong>${totalDiagLabels}</strong><span>تركيب تشريحي</span></div>
            <div class="hero-stat"><strong>4</strong><span>أصوات طبيعية</span></div>
          </div>
        </section>

        ${activeQuiz ? `
          <div class="resume-banner">
            <div class="resume-info">
              <h4>لديك اختبار غير مكتمل: ${esc(activeQuiz.title)}</h4>
              <p>توقفت عند السؤال ${(activeQuiz.idx || 0) + 1} من ${(activeQuiz.items || []).length}</p>
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-primary btn-sm" id="resumeQuizBtn">استكمال الاختبار</button>
              <button type="button" class="btn btn-ghost btn-sm" id="discardQuizBtn">إلغاء</button>
            </div>
          </div>
        ` : ''}

        <div class="section-heading">
          <h2>أقسام المنصّة</h2>
          <span>اختر طريقة الدراسة أو الاختبار</span>
        </div>

        <div class="home-grid">
          <button type="button" class="nav-card" data-nav="library">
            <div class="nav-card-icon">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
            </div>
            <h3>مكتبة المصطلحات والنطق</h3>
            <p>تصفّح جميع الفصول والرسومات، ابحث بالعربية أو الإنجليزية، واستمع للمصطلح والمثال بـ 4 أصوات.</p>
            <div class="nav-card-meta"><span>${DATA.terms.length} مصطلح</span><span class="en" dir="ltr">Library</span></div>
          </button>

          <button type="button" class="nav-card" data-nav="listening">
            <div class="nav-card-icon green">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>
            </div>
            <h3>اختبار الاستماع</h3>
            <p>استمع إلى المصطلح الطبي دون ظهور كتابته، واختر المعنى الصحيح مع خيارات متقاربة ومراجعة أخطاء.</p>
            <div class="nav-card-meta"><span>متعدد الفصول</span><span class="en" dir="ltr">Listening</span></div>
          </button>

          <button type="button" class="nav-card" data-nav="image_mcq">
            <div class="nav-card-icon navy">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
            </div>
            <h3>اختبار الصور والاختيار من متعدد</h3>
            <p>رسومات الكتاب التشريحية الستة بنسخة مرقّمة خالية من الإجابات مع تكبير وتحريك.</p>
            <div class="nav-card-meta"><span>6 أجهزة · ${totalDiagLabels} جزء</span><span class="en" dir="ltr">Image MCQ</span></div>
          </button>

          <button type="button" class="nav-card" data-nav="writing">
            <div class="nav-card-icon">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
            </div>
            <h3>اختبار الكتابة</h3>
            <p>اكتب اسم كل تركيب تشريحي بالإنجليزية؛ تُثبَّت الإجابات الصحيحة عند مراجعة الأخطاء.</p>
            <div class="nav-card-meta"><span>تصحيح إملائي دقيق</span><span class="en" dir="ltr">Writing</span></div>
          </button>

          <button type="button" class="nav-card" data-nav="labeling">
            <div class="nav-card-icon green">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/></svg>
            </div>
            <h3>اختبار تحديد الأجزاء</h3>
            <p>يظهر اسم التركيب وتضغط مباشرة على موقعه فوق الرسمة، متوافق مع اللمس والتكبير.</p>
            <div class="nav-card-meta"><span>مناطق ضغط دقيقة</span><span class="en" dir="ltr">Labeling</span></div>
          </button>

          <button type="button" class="nav-card" data-nav="abbreviations">
            <div class="nav-card-icon navy">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/></svg>
            </div>
            <h3>الاختصارات الطبية</h3>
            <p>قسم مستقل للاختصارات الـ 75 مع 6 أنماط اختبار (اختيار، كتابة، عكسي، استماع، مختلط).</p>
            <div class="nav-card-meta"><span>75 اختصاراً</span><span class="en" dir="ltr">Abbreviations</span></div>
          </button>

          <button type="button" class="nav-card" data-nav="mistakes">
            <div class="nav-card-icon danger">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 9v4m0 4h.01"/><path d="m10.29 3.86-8.4 14.5A2 2 0 0 0 3.62 21h16.76a2 2 0 0 0 1.73-2.64l-8.4-14.5a2 2 0 0 0-3.42 0Z"/></svg>
            </div>
            <h3>مراجعة أخطائي</h3>
            <p>سجل موحّد ومحفوظ لجميع أخطائك في كل الاختبارات مع أكثر المصطلحات تكراراً في الخطأ.</p>
            <div class="nav-card-meta">
              <span>${st.needsReview ? `<span class="badge-count">${st.needsReview} خطأ</span>` : 'سجل نظيف'}</span>
              <span class="en" dir="ltr">Mistakes</span>
            </div>
          </button>

          <button type="button" class="nav-card" data-nav="stats">
            <div class="nav-card-icon warn">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
            </div>
            <h3>إحصائياتي</h3>
            <p>لوحة تقدم مفصلة لنسب الإتقان في كل فصل وكل جهاز تشريحي وفي الاختصارات الطبية.</p>
            <div class="nav-card-meta"><span>الدقة: ${st.accuracy}%</span><span class="en" dir="ltr">Progress</span></div>
          </button>

          <button type="button" class="nav-card" data-nav="settings">
            <div class="nav-card-icon navy">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
            </div>
            <h3>الإعدادات</h3>
            <p>اختيار اللهجة والصوت الافتراضي، المظهر الداكن/الفاتح، عرض ملاحظات خط اليد، وإعادة تعيين التقدم.</p>
            <div class="nav-card-meta"><span>تخصيص كامل</span><span class="en" dir="ltr">Settings</span></div>
          </button>
        </div>

        <section class="panel mt-3">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
            <h3 style="margin:0;">النسخة التعليمية من الرسومات التشريحية الستة</h3>
            <span class="text-soft" style="font-size:0.85rem;">اضغط على أي جهاز لاستعراضه بالأسماء الكاملة</span>
          </div>
          <div class="chips-group mt-2">
            ${DATA.diagrams.map(d => `<button type="button" class="chip" data-view-diag="${d.id}">${esc(d.nameAr)} (${d.items.length})</button>`).join('')}
          </div>
        </section>
      </div>
    `;

    bindGlobalNav(mainEl);
    if (activeQuiz) {
      mainEl.querySelector('#resumeQuizBtn').addEventListener('click', () => {
        if (activeQuiz.testType === 'listening') Masm3Quizzes.startListening(mainEl, DATA, activeQuiz);
      });
      mainEl.querySelector('#discardQuizBtn').addEventListener('click', () => {
        Masm3Store.setActiveQuiz(null);
        renderHome();
      });
    }
    mainEl.querySelectorAll('[data-view-diag]').forEach(btn => {
      btn.addEventListener('click', () => renderDiagramStudy(btn.dataset.viewDiag));
    });
  }

  // Educational Labeled Diagram Viewer
  function renderDiagramStudy(sysId) {
    const diag = DATA.diagrams.find(d => d.id === sysId) || DATA.diagrams[0];
    homeNavBtn.classList.remove('hidden');
    mainEl.innerHTML = `
      <div class="page-enter">
        <div class="page-header">
          <div class="page-header-left">
            <div>
              <h1>${esc(diag.nameAr)} <span class="tag pg">PDF p.${diag.pdfPage}</span></h1>
              <p class="en" dir="ltr" style="text-align:left;">${esc(diag.nameEn)} — Educational Labeled View</p>
            </div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-nav="home">الرئيسية</button>
        </div>
        <div class="panel">
          <div class="chips-group">
            ${DATA.diagrams.map(d => `<button type="button" class="chip ${d.id === diag.id ? 'active' : ''}" data-ds="${d.id}">${esc(d.nameAr)}</button>`).join('')}
          </div>
        </div>
        <div class="diagram-layout">
          <div id="studyStage"></div>
          <div class="panel">
            <h3>جميع التراكيب (${diag.items.length})</h3>
            <div class="writing-list">
              ${diag.items.map(it => `
                <div class="writing-row">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
                    <div>
                      <strong class="en" dir="ltr">${it.num}. ${esc(it.label)}</strong>
                      ${it.combiningForms ? `<span class="tag pg" style="margin-inline-start:0.35rem;">${esc(it.combiningForms)}</span>` : ''}
                      <div style="font-size:0.86rem; color:var(--med-green); font-weight:600;">${esc(it.meaningAr)}</div>
                      <div class="en" dir="ltr" style="font-size:0.78rem; color:var(--text-soft); text-align:left;">${esc(it.meaningEn)}</div>
                    </div>
                    <button type="button" class="audio-btn btn-sm" data-play-d="${esc(it.audioId)}">🔊</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    Masm3Diagram.mount(mainEl.querySelector('#studyStage'), diag, { mode: 'labeled', badges: [] });
    mainEl.querySelectorAll('[data-ds]').forEach(btn => btn.addEventListener('click', () => renderDiagramStudy(btn.dataset.ds)));
    mainEl.querySelectorAll('[data-play-d]').forEach(btn => btn.addEventListener('click', () => Masm3Audio.play(btn.dataset.playD, { button: btn })));
    bindGlobalNav(mainEl);
  }

  // =========================================================================
  // VOCABULARY & PRONUNCIATION LIBRARY
  // =========================================================================
  function renderLibrary() {
    let selectedCh = (Masm3Store.get().lastChapters || ['ch1']).slice();
    let selectedCat = 'all';
    let query = '';
    let showMeaning = true;
    let showExample = true;
    let pageLimit = 40;

    function render() {
      const ql = query.trim().toLowerCase();
      const filtered = DATA.terms.filter(t => {
        if (!t.chapters.some(c => selectedCh.includes(c))) return false;
        if (selectedCat !== 'all' && t.category !== selectedCat) return false;
        if (ql) {
          return t.term.toLowerCase().includes(ql) ||
                 t.meaningEn.toLowerCase().includes(ql) ||
                 t.meaningAr.includes(ql) ||
                 (t.example && t.example.toLowerCase().includes(ql));
        }
        return true;
      });
      const shown = filtered.slice(0, pageLimit);

      const curVoice = Masm3Store.get().voice;
      const notesToShow = Masm3Store.get().showHandwrittenNotes
        ? DATA.notes.filter(n => selectedCh.includes(n.chapter))
        : [];

      mainEl.innerHTML = `
        <div class="page-enter">
          <div class="page-header">
            <div class="page-header-left">
              <div>
                <h1>مكتبة المصطلحات والنطق <span class="en text-soft" style="font-size:0.72em;" dir="ltr">Vocabulary Library</span></h1>
                <p>اضغط على زر الاستماع لتشغيل كل مصطلح أو مثال بصورة مستقلة بأي من الأصوات الأربعة.</p>
              </div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-nav="home">الرئيسية</button>
          </div>

          <div class="panel">
            <div class="chips-group mb-2">
              <button type="button" class="chip ${selectedCh.length === DATA.chapters.length ? 'active' : ''}" data-lch="ALL">جميع الفصول</button>
              ${DATA.chapters.map(ch => `
                <button type="button" class="chip ${selectedCh.includes(ch.id) ? 'active' : ''}" data-lch="${ch.id}">
                  ${esc(ch.titleAr.split(':')[0])}
                  <span class="chip-num">(${DATA.terms.filter(t => t.chapters.includes(ch.id)).length})</span>
                </button>
              `).join('')}
            </div>

            <div class="library-toolbar">
              <input type="text" class="input library-search" id="libSearch" placeholder="ابحث بالمصطلح الإنجليزي أو المعنى العربي..." value="${esc(query)}" />
              <select class="select" id="libCat" style="max-width:210px;">
                <option value="all" ${selectedCat === 'all' ? 'selected' : ''}>جميع التصنيفات</option>
                ${Object.entries(CAT_LABELS).map(([k, v]) => `<option value="${k}" ${selectedCat === k ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>

            <div class="toggles-row mb-2">
              <button type="button" class="chip ${showMeaning ? 'active' : ''}" id="togMeaning">${showMeaning ? '✓ المعنى ظاهر' : 'إظهار المعنى'}</button>
              <button type="button" class="chip ${showExample ? 'active' : ''}" id="togExample">${showExample ? '✓ المثال ظاهر' : 'إظهار المثال'}</button>
              <span class="text-soft" style="font-size:0.86rem;">النتائج: <strong>${filtered.length}</strong> مصطلح</span>
            </div>

            <div class="chips-group">
              ${Masm3Audio.VOICES.map(v => `
                <button type="button" class="chip ${v.id === curVoice ? 'active' : ''}" data-lv="${v.id}">
                  <span dir="ltr">${v.short}</span> · ${v.labelAr.split('–')[0].trim()}
                </button>
              `).join('')}
            </div>
          </div>

          ${notesToShow.length ? `
            <div class="panel" style="border-color:var(--warning);">
              <h3 style="margin-bottom:0.5rem;">ملاحظات إضافية (مميّزة عن نص الكتاب الأصلي)</h3>
              ${notesToShow.map(n => `
                <div style="padding:0.65rem 0; border-top:1px solid var(--border);">
                  <div class="tag-row mb-1">
                    <span class="tag ${n.sourceType === 'handwritten_note' ? 'handwritten' : 'cat'}">
                      ${n.sourceType === 'handwritten_note' ? 'ملاحظة بخط اليد من نسخة الطالب' : 'مربع ملاحظة من الكتاب الأصلي'}
                    </span>
                    <span class="tag pg">PDF p.${n.pdfPage}</span>
                  </div>
                  <strong>${esc(n.titleAr)}</strong>
                  <ul style="margin:0.35rem 0 0; padding-inline-start:1.25rem; font-size:0.9rem;">
                    ${n.items.map(it => `<li>${esc(it.ar)} — <span class="en" dir="ltr"><strong>${esc(it.example)}</strong></span></li>`).join('')}
                  </ul>
                </div>
              `).join('')}
            </div>
          ` : ''}

          <div class="terms-grid" id="libTermsGrid">
            ${shown.length ? shown.map(t => `
              <article class="term-card">
                <div class="term-card-head">
                  <div>
                    <h3 class="term-title">${esc(t.term)}</h3>
                    ${t.pronGuide ? `<span class="term-pron">(${esc(t.pronGuide)})</span>` : ''}
                    <div class="tag-row mt-1">
                      <span class="tag cat">${CAT_LABELS[t.category] || t.category}</span>
                      <span class="tag pg">PDF p.${t.pdfPages.join(', ')}</span>
                      <span class="tag">${t.chapters.map(c => c.toUpperCase()).join(' · ')}</span>
                    </div>
                  </div>
                  ${t.audioId ? `<button type="button" class="audio-btn btn-sm" data-play="${esc(t.audioId)}">🔊 استماع</button>` : ''}
                </div>

                ${showMeaning ? `
                  <p class="term-meaning-en">${esc(t.meaningEn)}</p>
                  <p class="term-meaning-ar">${esc(t.meaningAr)}</p>
                  ${t.breakdown ? `<div class="term-breakdown">${esc(t.breakdown)}</div>` : ''}
                  ${t.noteEn ? `<div style="font-size:0.8rem; color:var(--text-soft); font-family:var(--font-en); direction:ltr; text-align:left;">${esc(t.noteEn)}</div>` : ''}
                ` : `<p class="text-soft" style="font-size:0.85rem; margin:0;">المعنى مخفي — اضغط «إظهار المعنى» لعرضه.</p>`}

                ${showExample && t.examples && t.examples.length ? t.examples.map(ex => `
                  <div class="term-example-box">
                    <div class="term-example-text">
                      <strong dir="ltr">${esc(ex.term)}</strong>
                      ${showMeaning ? `<p class="en" dir="ltr" style="text-align:left;">${esc(ex.meaningEn)}</p>${ex.meaningAr ? `<p style="color:var(--med-green); font-weight:600;">${esc(ex.meaningAr)}</p>` : ''}` : ''}
                    </div>
                    ${ex.audioId ? `<button type="button" class="audio-btn btn-sm" data-play="${esc(ex.audioId)}">🔊</button>` : ''}
                  </div>
                `).join('') : ''}
              </article>
            `).join('') : `<div class="panel empty-state" style="grid-column:1/-1;">لا توجد نتائج مطابقة للبحث أو الفلتر المحدد.</div>`}
          </div>

          ${filtered.length > shown.length ? `
            <div style="text-align:center;" class="mt-3">
              <button type="button" class="btn btn-outline" id="libMoreBtn">عرض المزيد (${filtered.length - shown.length} متبقي)</button>
            </div>
          ` : ''}
        </div>
      `;

      bindGlobalNav(mainEl);
      mainEl.querySelectorAll('[data-lch]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.lch;
          if (id === 'ALL') selectedCh = selectedCh.length === DATA.chapters.length ? ['ch1'] : DATA.chapters.map(c => c.id);
          else {
            if (selectedCh.includes(id)) {
              if (selectedCh.length > 1) selectedCh = selectedCh.filter(c => c !== id);
            } else selectedCh = [...selectedCh, id];
          }
          pageLimit = 40;
          Masm3Store.set({ lastChapters: selectedCh });
          render();
        });
      });
      const searchIn = mainEl.querySelector('#libSearch');
      searchIn.addEventListener('input', (e) => {
        query = e.target.value;
        pageLimit = 40;
        const pos = searchIn.selectionStart;
        render();
        const ni = mainEl.querySelector('#libSearch');
        ni.focus();
        ni.setSelectionRange(pos, pos);
      });
      mainEl.querySelector('#libCat').addEventListener('change', (e) => { selectedCat = e.target.value; pageLimit = 40; render(); });
      mainEl.querySelector('#togMeaning').addEventListener('click', () => { showMeaning = !showMeaning; render(); });
      mainEl.querySelector('#togExample').addEventListener('click', () => { showExample = !showExample; render(); });
      mainEl.querySelectorAll('[data-lv]').forEach(btn => {
        btn.addEventListener('click', () => {
          Masm3Store.set({ voice: btn.dataset.lv });
          syncVoiceBadge();
          render();
        });
      });
      mainEl.querySelectorAll('[data-play]').forEach(btn => {
        btn.addEventListener('click', () => Masm3Audio.play(btn.dataset.play, { button: btn }));
      });
      const moreBtn = mainEl.querySelector('#libMoreBtn');
      if (moreBtn) moreBtn.addEventListener('click', () => { pageLimit += 60; render(); });
    }

    render();
  }

  // =========================================================================
  // UNIFIED MISTAKES REVIEW («مراجعة أخطائي»)
  // =========================================================================
  function renderMistakes() {
    let filterType = 'all';
    let filterCh = 'all';

    function render() {
      const all = Object.values(Masm3Store.get().mistakes).sort((a, b) => b.count - a.count || b.ts - a.ts);
      const types = [...new Set(all.map(m => m.testType))];
      const chs = [...new Set(all.map(m => m.chapter).filter(Boolean))];
      const filtered = all.filter(m =>
        (filterType === 'all' || m.testType === filterType) &&
        (filterCh === 'all' || m.chapter === filterCh)
      );

      mainEl.innerHTML = `
        <div class="page-enter">
          <div class="page-header">
            <div class="page-header-left">
              <div>
                <h1>مراجعة أخطائي <span class="en text-soft" style="font-size:0.75em;" dir="ltr">Mistakes Review</span></h1>
                <p>سجل موحّد ومحفوظ على جهازك لجميع الأخطاء في كل الاختبارات، مرتّباً حسب الأكثر تكراراً.</p>
              </div>
            </div>
            <div class="btn-row">
              ${all.length ? `<button type="button" class="btn btn-danger btn-sm" id="clearMistakesBtn">مسح سجل الأخطاء</button>` : ''}
              <button type="button" class="btn btn-outline btn-sm" data-nav="home">الرئيسية</button>
            </div>
          </div>

          ${all.length ? `
            <div class="panel">
              <div class="library-toolbar" style="margin-bottom:0;">
                <select class="select" id="mTypeSel" style="max-width:220px;">
                  <option value="all">جميع أنواع الاختبارات</option>
                  ${types.map(t => `<option value="${esc(t)}" ${filterType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
                </select>
                <select class="select" id="mChSel" style="max-width:220px;">
                  <option value="all">جميع الفصول</option>
                  ${chs.map(c => `<option value="${esc(c)}" ${filterCh === c ? 'selected' : ''}>${esc(c.toUpperCase())}</option>`).join('')}
                </select>
                <span class="text-soft" style="font-size:0.88rem;">عدد الأخطاء: <strong>${filtered.length}</strong></span>
              </div>
            </div>

            ${filtered.map(m => `
              <div class="mistake-card">
                <div class="mistake-card-head">
                  <div>
                    <strong class="en" dir="ltr" style="font-size:1.15rem;">${esc(m.term)}</strong>
                    <div class="tag-row mt-1">
                      <span class="tag cat">${esc(m.testType)}</span>
                      ${m.chapter ? `<span class="tag">${esc(m.chapter.toUpperCase())}</span>` : ''}
                      ${m.pdfPage ? `<span class="tag pg">PDF p.${m.pdfPage}</span>` : ''}
                      <span class="badge-count">تكرّر الخطأ: ${m.count}</span>
                    </div>
                  </div>
                  <div class="btn-row" style="gap:0.4rem;">
                    ${m.audioId ? `<button type="button" class="audio-btn btn-sm" data-play-m="${esc(m.audioId)}">🔊 استماع</button>` : ''}
                    <button type="button" class="btn btn-outline btn-sm" data-master-m="${esc(m.key)}">✓ أتقنته</button>
                  </div>
                </div>
                <div style="font-size:0.84rem; color:var(--text-soft);">${esc(m.question)}</div>
                <div class="mistake-ans-grid">
                  <div class="ans-pill student"><strong>إجابتك:</strong> ${esc(m.studentAnswer || '—')}</div>
                  <div class="ans-pill correct"><strong>الصحيح:</strong> ${esc(m.correctAnswer)}</div>
                </div>
                ${m.meaningAr ? `<div style="font-size:0.88rem; color:var(--med-green); font-weight:600;">${esc(m.meaningAr)}</div>` : ''}
              </div>
            `).join('')}
          ` : `
            <div class="panel empty-state">
              <h3>🎉 سجل الأخطاء فارغ!</h3>
              <p>ابدأ بأي اختبار وستُحفظ هنا أي إجابة خاطئة تلقائياً لتتمكن من مراجعتها وإتقانها.</p>
              <button type="button" class="btn btn-primary mt-1" data-nav="listening">ابدأ اختبار الاستماع</button>
            </div>
          `}
        </div>
      `;

      bindGlobalNav(mainEl);
      const tSel = mainEl.querySelector('#mTypeSel');
      if (tSel) tSel.addEventListener('change', (e) => { filterType = e.target.value; render(); });
      const cSel = mainEl.querySelector('#mChSel');
      if (cSel) cSel.addEventListener('change', (e) => { filterCh = e.target.value; render(); });
      mainEl.querySelectorAll('[data-play-m]').forEach(btn => btn.addEventListener('click', () => Masm3Audio.play(btn.dataset.playM, { button: btn })));
      mainEl.querySelectorAll('[data-master-m]').forEach(btn => {
        btn.addEventListener('click', () => {
          Masm3Store.removeMistake(btn.dataset.masterM);
          toast('تمت إزالة المصطلح من قائمة المراجعة.');
          render();
        });
      });
      const clr = mainEl.querySelector('#clearMistakesBtn');
      if (clr) {
        clr.addEventListener('click', () => {
          confirmDialog('مسح سجل الأخطاء', 'هل أنت متأكد من مسح جميع الأخطاء المحفوظة؟ لا يمكن التراجع عن هذا الإجراء.', () => {
            Masm3Store.clearMistakes();
            toast('تم مسح سجل الأخطاء.');
            render();
          });
        });
      }
    }
    render();
  }

  // =========================================================================
  // PROGRESS & STATS DASHBOARD
  // =========================================================================
  function renderStats() {
    const st = computeStats();
    const hist = Masm3Store.get().history || [];

    mainEl.innerHTML = `
      <div class="page-enter">
        <div class="page-header">
          <div class="page-header-left">
            <div>
              <h1>إحصائياتي <span class="en text-soft" style="font-size:0.75em;" dir="ltr">Progress Tracking</span></h1>
              <p>يُحفظ جميع تقدمك محلياً على جهازك دون الحاجة لحساب.</p>
            </div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-nav="home">الرئيسية</button>
        </div>

        <div class="stats-summary-grid">
          <div class="stat-box"><strong>${st.totalTerms}</strong><span>إجمالي المصطلحات المتاحة</span></div>
          <div class="stat-box"><strong>${st.practicedCount}</strong><span>التدريبات المُنجزة</span></div>
          <div class="stat-box"><strong>${st.masteredCount}</strong><span>البنود المُتقنة</span></div>
          <div class="stat-box"><strong>${st.accuracy}%</strong><span>نسبة الإجابات الصحيحة</span></div>
        </div>

        <div class="panel">
          <h3>مستوى الإنجاز لكل فصل والاختصارات</h3>
          ${st.chapterStats.map(cs => `
            <div class="bar-row">
              <div class="bar-row-head">
                <span>${esc(cs.ch.titleAr)}</span>
                <span class="en" dir="ltr">${cs.done} / ${cs.total} (${cs.pct}%)</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${cs.pct}%"></div></div>
            </div>
          `).join('')}
        </div>

        <div class="panel">
          <h3>مستوى الإنجاز لكل جهاز تشريحي</h3>
          ${st.systemStats.map(ss => `
            <div class="bar-row">
              <div class="bar-row-head">
                <span>${esc(ss.d.nameAr)}</span>
                <span class="en" dir="ltr">${ss.done} / ${ss.total} (${ss.pct}%)</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${ss.pct}%"></div></div>
            </div>
          `).join('')}
        </div>

        <div class="panel">
          <h3>نتائج الاختبارات السابقة (${hist.length})</h3>
          ${hist.length ? hist.slice(0, 15).map(h => `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:0.65rem 0; border-top:1px solid var(--border); flex-wrap:wrap; gap:0.5rem;">
              <div>
                <strong>${esc(h.title)}</strong>
                <div class="text-soft" style="font-size:0.8rem;">${new Date(h.date).toLocaleString('ar-EG')}</div>
              </div>
              <span class="tag ${h.pct >= 75 ? 'cat' : 'handwritten'} en" dir="ltr">${h.score}/${h.total} (${h.pct}%)</span>
            </div>
          `).join('') : `<p class="text-muted">لم تُسجّل اختبارات مكتملة بعد.</p>`}
        </div>
      </div>
    `;
    bindGlobalNav(mainEl);
  }

  // =========================================================================
  // SETTINGS
  // =========================================================================
  function renderSettings() {
    const s = Masm3Store.get();
    mainEl.innerHTML = `
      <div class="page-enter">
        <div class="page-header">
          <div class="page-header-left">
            <div>
              <h1>الإعدادات <span class="en text-soft" style="font-size:0.75em;" dir="ltr">Settings</span></h1>
              <p>خصّص الصوت واللهجة، المظهر، وملاحظات الكتاب.</p>
            </div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-nav="home">الرئيسية</button>
        </div>

        <div class="panel">
          <h3>اختيار الصوت واللهجة الافتراضية</h3>
          <div class="voice-grid">
            ${Masm3Audio.VOICES.map(v => `
              <button type="button" class="voice-card ${s.voice === v.id ? 'active' : ''}" data-set-voice="${v.id}">
                <div class="voice-card-info">
                  <strong>${esc(v.labelEn)}</strong>
                  <span>${esc(v.labelAr)}</span>
                </div>
                <span class="audio-btn btn-sm" data-preview-voice="${v.id}">🔊 تجربة</span>
              </button>
            `).join('')}
          </div>
          <p class="text-soft mt-1" style="font-size:0.84rem;">جميع التسجيلات الصوتية مُولّدة مسبقاً بتقنية Neural TTS ومحفوظة ضمن ملفات الموقع لضمان نفس الجودة على iPhone وiPad وAndroid والحاسوب.</p>
        </div>

        <div class="panel">
          <h3>المظهر وطريقة العرض</h3>
          <div class="btn-row">
            <button type="button" class="btn ${s.theme === 'light' ? 'btn-primary' : 'btn-outline'}" id="setLight">☀ الوضع الفاتح</button>
            <button type="button" class="btn ${s.theme === 'dark' ? 'btn-primary' : 'btn-outline'}" id="setDark">☾ الوضع الداكن</button>
          </div>
          <label style="display:flex; align-items:center; gap:0.55rem; margin-top:1rem; cursor:pointer;">
            <input type="checkbox" id="toggleNotes" ${s.showHandwrittenNotes ? 'checked' : ''} />
            <span>إظهار الملاحظات المكتوبة بخط اليد (مميزة بوضوح عن المحتوى الأصلي للكتاب)</span>
          </label>
        </div>

        <div class="panel">
          <h3>إدارة البيانات المحلية</h3>
          <p class="text-muted">تُحفظ الإحصائيات وسجل الأخطاء محلياً عبر <span class="en" dir="ltr">localStorage</span> دون أي خادم أو تسجيل دخول.</p>
          <button type="button" class="btn btn-danger" id="resetAllBtn">إعادة تعيين جميع التقدم والبيانات</button>
        </div>
      </div>
    `;
    bindGlobalNav(mainEl);
    mainEl.querySelectorAll('[data-set-voice]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        if (e.target.closest('[data-preview-voice]')) return;
        Masm3Store.set({ voice: btn.dataset.setVoice });
        syncVoiceBadge();
        toast('تم تحديث الصوت الافتراضي.');
        renderSettings();
      });
    });
    mainEl.querySelectorAll('[data-preview-voice]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        Masm3Audio.play('cephalic', { voice: btn.dataset.previewVoice, button: btn });
      });
    });
    mainEl.querySelector('#setLight').addEventListener('click', () => { Masm3Store.set({ theme: 'light' }); applyTheme('light'); renderSettings(); });
    mainEl.querySelector('#setDark').addEventListener('click', () => { Masm3Store.set({ theme: 'dark' }); applyTheme('dark'); renderSettings(); });
    mainEl.querySelector('#toggleNotes').addEventListener('change', (e) => { Masm3Store.set({ showHandwrittenNotes: e.target.checked }); toast('تم حفظ التفضيل.'); });
    mainEl.querySelector('#resetAllBtn').addEventListener('click', () => {
      confirmDialog('إعادة تعيين التقدم', 'سيتم حذف جميع الإحصائيات وسجل الأخطاء ونتائج الاختبارات السابقة من هذا الجهاز. هل تريد المتابعة؟', () => {
        Masm3Store.resetAll();
        toast('تمت إعادة تعيين التقدم بنجاح.');
        renderHome();
      });
    });
  }

  // Router
  function navigate(route) {
    Masm3Audio.stop();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    homeNavBtn.classList.toggle('hidden', route === 'home');
    switch (route) {
      case 'home': renderHome(); break;
      case 'library': renderLibrary(); break;
      case 'listening': Masm3Quizzes.startListening(mainEl, DATA); break;
      case 'image_mcq': Masm3Quizzes.startImageMcq(mainEl, DATA); break;
      case 'writing': Masm3Quizzes.startWritingTest(mainEl, DATA); break;
      case 'labeling': Masm3Quizzes.startLabelingTest(mainEl, DATA); break;
      case 'abbreviations': Masm3Quizzes.startAbbreviations(mainEl, DATA); break;
      case 'mistakes': renderMistakes(); break;
      case 'stats': renderStats(); break;
      case 'settings': renderSettings(); break;
      default: renderHome();
    }
  }

  async function init() {
    applyTheme(Masm3Store.get().theme || 'light');
    syncVoiceBadge();
    bindGlobalNav(document);

    themeToggleBtn.addEventListener('click', () => {
      const next = Masm3Store.get().theme === 'dark' ? 'light' : 'dark';
      Masm3Store.set({ theme: next });
      applyTheme(next);
    });

    try {
      const [chapters, terms, abbreviations, diagrams, notes] = await Promise.all([
        fetch('data/chapters.json').then(r => r.json()),
        fetch('data/terms.json').then(r => r.json()),
        fetch('data/abbreviations.json').then(r => r.json()),
        fetch('data/diagrams.json').then(r => r.json()),
        fetch('data/notes.json').then(r => r.json()),
      ]);
      DATA = { chapters, terms, abbreviations, diagrams, notes };
      renderHome();
    } catch (err) {
      mainEl.innerHTML = `<div class="panel empty-state"><h3>تعذر تحميل ملفات البيانات</h3><p class="en" dir="ltr">${esc(err.message)}</p></div>`;
    }

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  return { init, navigate, toast, syncVoiceBadge, getData: () => DATA };
})();

document.addEventListener('DOMContentLoaded', () => Masm3UI.init());
