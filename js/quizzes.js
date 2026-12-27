/* Masm3 Quiz Engines:
 * 1) Listening Test (multi-chapter, 4 voices, close distractors, no repeats, retry mistakes)
 * 2) Image-Based MCQ (6 anatomical systems, zoom/pan, numbered badges, retry mistakes)
 * 3) Writing Test on Anatomical Diagrams (independent fields, green/red grading, lock correct answers in mistake review!)
 * 4) Anatomical Labeling Test (click exact structure on diagram at any zoom/pan/orientation)
 * 5) Medical Abbreviation Tests (A–F: Abbr->Full, Full->Abbr, Writing, Reverse Writing, Listening, Mixed — multi-meaning aware!)
 */
const Masm3Quizzes = (() => {
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normText(s) {
    return String(s || '').toLowerCase().trim().replace(/\s+/g, ' ');
  }

  function renderStatsBar(total, done, right, wrong) {
    const rem = Math.max(0, total - done);
    const pct = total ? Math.round((done / total) * 100) : 0;
    return `
      <div class="quiz-stats-bar">
        <div class="qstat"><strong>${total}</strong><span>الإجمالي</span></div>
        <div class="qstat"><strong>${done}</strong><span>المنجز</span></div>
        <div class="qstat good"><strong>${right}</strong><span>صحيح</span></div>
        <div class="qstat bad"><strong>${wrong}</strong><span>خطأ</span></div>
        <div class="qstat"><strong>${rem}</strong><span>المتبقي (${pct}%)</span></div>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
    `;
  }

  function renderVoiceBar(onChange) {
    const cur = Masm3Store.get().voice;
    const html = `
      <div class="chips-group" data-voice-bar>
        ${Masm3Audio.VOICES.map(v => `
          <button type="button" class="chip ${v.id === cur ? 'active' : ''}" data-pick-voice="${v.id}">
            <span dir="ltr">${v.short}</span> · <span>${v.labelAr.split('–')[0].trim()}</span>
          </button>
        `).join('')}
      </div>
    `;
    return {
      html,
      bind(root) {
        root.querySelectorAll('[data-pick-voice]').forEach(btn => {
          btn.addEventListener('click', () => {
            const vid = btn.dataset.pickVoice;
            Masm3Store.set({ voice: vid });
            Masm3UI.syncVoiceBadge();
            root.querySelectorAll('[data-pick-voice]').forEach(b => b.classList.toggle('active', b.dataset.pickVoice === vid));
            if (onChange) onChange(vid);
          });
        });
      }
    };
  }

  // Semantically close distractors from same category/chapter first
  function buildCloseDistractors(target, pool, getVal, count = 3) {
    const tVal = normText(getVal(target));
    const sameCat = pool.filter(x => x.id !== target.id && x.category === target.category && normText(getVal(x)) !== tVal && getVal(x));
    const sameCh = pool.filter(x => x.id !== target.id && x.chapter === target.chapter && normText(getVal(x)) !== tVal && getVal(x));
    const rest = pool.filter(x => x.id !== target.id && normText(getVal(x)) !== tVal && getVal(x));

    // Rank by similar length & shared keywords (makes distractors realistic & non-trivial!)
    const tLen = tVal.length;
    const rank = (list) => shuffle(list).sort((a, b) => Math.abs(getVal(a).length - tLen) - Math.abs(getVal(b).length - tLen));

    const picked = [];
    const seen = new Set([tVal]);
    for (const candidate of [...rank(sameCat).slice(0, 12), ...rank(sameCh).slice(0, 12), ...rank(rest).slice(0, 20)]) {
      const val = getVal(candidate);
      const nv = normText(val);
      if (!seen.has(nv)) {
        seen.add(nv);
        picked.push(val);
        if (picked.length === count) break;
      }
    }
    return shuffle([getVal(target), ...picked]);
  }

  function renderResultScreen(container, { title, testType, right, total, mistakes, onRetryMistakes, onRestart, onHome, showAudio }) {
    const pct = total ? Math.round((right / total) * 100) : 0;
    container.innerHTML = `
      <div class="page-enter">
        <div class="result-hero">
          <div class="score-circle" style="--pct:${pct}%">
            <div class="score-circle-inner">
              <strong>${pct}%</strong>
              <span>${right}/${total}</span>
            </div>
          </div>
          <h2>${esc(title)}</h2>
          <p class="text-muted">${pct >= 85 ? 'أداء ممتاز! واصل التقدّم بثبات.' : pct >= 60 ? 'أداء جيد جداً، راجع الأخطاء لإتقان جميع المصطلحات.' : 'خطوة رائعة للتعلّم! راجع الأخطاء وأعد المحاولة لتثبيت المعلومات.'}</p>
          <div class="btn-row justify-center mt-2">
            ${mistakes.length ? `<button type="button" class="btn btn-primary" id="resRetryMistakes">إعادة اختبار الأخطاء فقط (${mistakes.length})</button>` : ''}
            <button type="button" class="btn btn-navy" id="resRestart">إعادة الاختبار كاملاً</button>
            <button type="button" class="btn btn-outline" id="resHome">العودة للرئيسية</button>
          </div>
        </div>
        ${mistakes.length ? `
          <div class="panel">
            <h3>المصطلحات التي أخطأت فيها (${mistakes.length})</h3>
            ${mistakes.map((m, idx) => `
              <div class="mistake-card">
                <div class="mistake-card-head">
                  <div>
                    <strong class="en" style="font-size:1.08rem;" dir="ltr">${esc(m.term)}</strong>
                    ${m.meaningAr ? `<div style="font-size:0.86rem; color:var(--med-green); font-weight:600;">${esc(m.meaningAr)}</div>` : ''}
                  </div>
                  ${showAudio && m.audioId ? `<button type="button" class="audio-btn btn-sm" data-play-res="${esc(m.audioId)}">🔊 استماع</button>` : ''}
                </div>
                <div class="mistake-ans-grid">
                  <div class="ans-pill student"><strong>إجابتك:</strong> ${esc(m.studentAnswer || '—')}</div>
                  <div class="ans-pill correct"><strong>الصحيح:</strong> ${esc(m.correctAnswer)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div class="panel empty-state">🎉 رائع! لم تُسجَّل أي أخطاء في هذه الجولة.</div>`}
      </div>
    `;
    container.querySelectorAll('[data-play-res]').forEach(btn => {
      btn.addEventListener('click', () => Masm3Audio.play(btn.dataset.playRes, { button: btn }));
    });
    if (mistakes.length) container.querySelector('#resRetryMistakes').addEventListener('click', onRetryMistakes);
    container.querySelector('#resRestart').addEventListener('click', onRestart);
    container.querySelector('#resHome').addEventListener('click', onHome);
  }

  // =========================================================================
  // 1) LISTENING TEST
  // =========================================================================
  function startListening(container, data, savedResume = null) {
    const store = Masm3Store.get();
    let selectedChapters = savedResume ? savedResume.chapters : (store.lastChapters || ['ch1']);
    let customCount = savedResume ? savedResume.count : (store.lastListeningCount || 'all');

    function getPool(chs) {
      return data.terms.filter(t => t.audioId && t.meaningEn && t.chapters.some(c => chs.includes(c)));
    }

    if (savedResume && savedResume.items && savedResume.items.length) {
      runRound(savedResume.items, getPool(selectedChapters), savedResume);
      return;
    }

    function renderSetup() {
      const pool = getPool(selectedChapters);
      const voiceBar = renderVoiceBar();
      container.innerHTML = `
        <div class="page-enter">
          <div class="page-header">
            <div class="page-header-left">
              <div>
                <h1>اختبار الاستماع <span class="en text-soft" style="font-size:0.75em;" dir="ltr">Listening Test</span></h1>
                <p>استمع إلى المصطلح الطبي دون ظهور كتابته، ثم اختر معناه الصحيح من 4 خيارات متقاربة.</p>
              </div>
            </div>
          </div>

          <div class="panel">
            <h3>1. اختر الفصول (يمكن اختيار فصل أو عدة فصول معاً)</h3>
            <div class="chips-group" id="lsChapters">
              <button type="button" class="chip ${selectedChapters.length === data.chapters.length ? 'active' : ''}" data-ch="ALL">جميع الفصول</button>
              ${data.chapters.map(ch => `
                <button type="button" class="chip ${selectedChapters.includes(ch.id) ? 'active' : ''}" data-ch="${ch.id}">
                  <span>${esc(ch.titleAr.split(':')[0])}</span>
                  <span class="chip-num">(${data.terms.filter(t => t.audioId && t.meaningEn && t.chapters.includes(ch.id)).length})</span>
                </button>
              `).join('')}
            </div>
            <p class="mt-2" style="font-weight:700; color:var(--teal-dark);">
              عدد المصطلحات المتاحة للاختبار: <span class="en" dir="ltr">${pool.length}</span> مصطلح
            </p>
          </div>

          <div class="panel">
            <h3>2. اختر اللهجة والصوت</h3>
            ${voiceBar.html}
          </div>

          <div class="panel">
            <h3>3. عدد الأسئلة في الجولة</h3>
            <div class="btn-row">
              <label style="display:inline-flex; align-items:center; gap:0.4rem; cursor:pointer;">
                <input type="radio" name="lsCountMode" value="all" ${customCount === 'all' ? 'checked' : ''} /> اختبار جميع المصطلحات (${pool.length})
              </label>
              <label style="display:inline-flex; align-items:center; gap:0.4rem; cursor:pointer;">
                <input type="radio" name="lsCountMode" value="custom" ${customCount !== 'all' ? 'checked' : ''} /> عدد محدد:
              </label>
              <input type="number" id="lsCustomNum" class="input" style="width:110px;" min="1" max="${Math.max(1, pool.length)}" value="${customCount !== 'all' ? customCount : Math.min(20, pool.length || 20)}" />
            </div>
          </div>

          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="lsStartBtn" ${pool.length < 4 ? 'disabled' : ''}>بدء اختبار الاستماع</button>
            <button type="button" class="btn btn-outline" data-nav="home">العودة للرئيسية</button>
          </div>
        </div>
      `;
      voiceBar.bind(container);
      container.querySelectorAll('[data-ch]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ch = btn.dataset.ch;
          if (ch === 'ALL') {
            selectedChapters = selectedChapters.length === data.chapters.length ? ['ch1'] : data.chapters.map(c => c.id);
          } else {
            if (selectedChapters.includes(ch)) {
              if (selectedChapters.length > 1) selectedChapters = selectedChapters.filter(c => c !== ch);
            } else {
              selectedChapters = [...selectedChapters, ch];
            }
          }
          Masm3Store.set({ lastChapters: selectedChapters });
          renderSetup();
        });
      });
      container.querySelector('#lsStartBtn').addEventListener('click', () => {
        const mode = container.querySelector('input[name="lsCountMode"]:checked').value;
        let items = shuffle(pool);
        if (mode === 'custom') {
          const n = Math.max(1, Math.min(pool.length, parseInt(container.querySelector('#lsCustomNum').value, 10) || 10));
          customCount = n;
          items = items.slice(0, n);
        } else {
          customCount = 'all';
        }
        Masm3Store.set({ lastChapters: selectedChapters, lastListeningCount: customCount });
        runRound(items, pool, null);
      });
    }

    function runRound(items, fullPool, resumeObj) {
      let idx = resumeObj ? resumeObj.idx : 0;
      let right = resumeObj ? resumeObj.right : 0;
      let wrong = resumeObj ? resumeObj.wrong : 0;
      let mistakes = resumeObj ? resumeObj.mistakes : [];
      let answered = false;

      function saveResume() {
        Masm3Store.setActiveQuiz({
          testType: 'listening',
          title: 'اختبار الاستماع',
          chapters: selectedChapters,
          count: customCount,
          items, idx, right, wrong, mistakes
        });
      }

      function renderQ() {
        if (idx >= items.length) {
          Masm3Store.setActiveQuiz(null);
          const pct = items.length ? Math.round((right / items.length) * 100) : 0;
          Masm3Store.addHistory({ testType: 'listening', title: 'اختبار الاستماع', score: right, total: items.length, pct, chapters: selectedChapters });
          renderResultScreen(container, {
            title: 'نتيجة اختبار الاستماع',
            testType: 'listening',
            right, total: items.length, mistakes,
            showAudio: true,
            onRetryMistakes: () => runRound(shuffle(mistakes.map(m => items.find(i => i.id === m.termId) || fullPool.find(i => i.id === m.termId)).filter(Boolean)), fullPool, null),
            onRestart: () => runRound(shuffle(items), fullPool, null),
            onHome: () => Masm3UI.navigate('home'),
          });
          return;
        }
        answered = false;
        const item = items[idx];
        const options = buildCloseDistractors(item, fullPool, x => x.meaningEn, 3);
        const voiceBar = renderVoiceBar(() => Masm3Audio.play(item.audioId));

        container.innerHTML = `
          <div class="page-enter">
            <div class="page-header">
              <div class="page-header-left"><h1>اختبار الاستماع</h1></div>
              <button type="button" class="btn btn-outline btn-sm" id="lsExitBtn">حفظ وخروج</button>
            </div>
            ${renderStatsBar(items.length, idx, right, wrong)}
            <div class="panel" style="text-align:center; padding:1.75rem 1.25rem;">
              <p class="text-soft mb-1">السؤال ${idx + 1} من ${items.length} · استمع واختر المعنى الصحيح</p>
              <div class="mt-1 mb-2">
                <button type="button" class="audio-btn audio-btn-lg" id="lsPlayBtn">🔊 تشغيل النطق الطبي</button>
              </div>
              <div class="mb-2" style="display:flex; justify-content:center;">${voiceBar.html}</div>

              <div class="options-grid" id="lsOptions">
                ${options.map((opt, oi) => `
                  <button type="button" class="option-btn" data-opt="${oi}">
                    <span>${esc(opt)}</span>
                  </button>
                `).join('')}
              </div>

              <div id="lsFeedback"></div>
            </div>
          </div>
        `;
        voiceBar.bind(container);
        const playBtn = container.querySelector('#lsPlayBtn');
        playBtn.addEventListener('click', () => Masm3Audio.play(item.audioId, { button: playBtn }));
        // Attempt auto-play (works seamlessly after user click on Start)
        setTimeout(() => Masm3Audio.play(item.audioId, { button: playBtn }), 120);

        container.querySelector('#lsExitBtn').addEventListener('click', () => {
          saveResume();
          Masm3UI.toast('تم حفظ تقدمك لاستكماله لاحقاً.');
          Masm3UI.navigate('home');
        });

        container.querySelectorAll('#lsOptions .option-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            if (answered) return;
            answered = true;
            const chosen = options[parseInt(btn.dataset.opt, 10)];
            const isCorrect = normText(chosen) === normText(item.meaningEn);
            if (isCorrect) right += 1; else wrong += 1;

            container.querySelectorAll('#lsOptions .option-btn').forEach((b, bi) => {
              b.disabled = true;
              if (normText(options[bi]) === normText(item.meaningEn)) b.classList.add('correct');
              else if (bi === parseInt(btn.dataset.opt, 10) && !isCorrect) b.classList.add('wrong');
            });

            Masm3Store.recordAttempt(item.id, isCorrect, {
              term: item.term,
              question: `Listening: ${item.term}`,
              studentAnswer: chosen,
              correctAnswer: item.meaningEn,
              meaningEn: item.meaningEn,
              meaningAr: item.meaningAr,
              chapter: item.chapters[0],
              pdfPage: item.pdfPages[0],
              testType: 'listening',
              audioId: item.audioId,
            });
            if (!isCorrect) {
              mistakes.push({
                termId: item.id, term: item.term, studentAnswer: chosen,
                correctAnswer: item.meaningEn, meaningAr: item.meaningAr, audioId: item.audioId
              });
            }
            saveResume();

            container.querySelector('#lsFeedback').innerHTML = `
              <div class="feedback-box ${isCorrect ? 'ok' : 'err'}" style="text-align:start;">
                <h4>${isCorrect ? '✓ إجابة صحيحة!' : '✗ إجابة غير صحيحة'}</h4>
                <p><strong class="en" style="font-size:1.15rem;" dir="ltr">${esc(item.term)}</strong> <span class="tag pg">PDF p.${item.pdfPages.join(', ')}</span></p>
                <p class="en" dir="ltr" style="text-align:left;">${esc(item.meaningEn)}</p>
                <p style="color:var(--med-green); font-weight:700;">${esc(item.meaningAr)}</p>
                ${item.breakdown ? `<div class="term-breakdown mt-1">${esc(item.breakdown)}</div>` : ''}
                <div class="btn-row mt-2">
                  <button type="button" class="audio-btn btn-sm" id="lsReplayBtn">🔊 إعادة الاستماع</button>
                  <button type="button" class="btn btn-primary btn-sm" id="lsNextBtn">${idx + 1 < items.length ? 'السؤال التالي ←' : 'عرض النتيجة النهائية'}</button>
                </div>
              </div>
            `;
            const rp = container.querySelector('#lsReplayBtn');
            rp.addEventListener('click', () => Masm3Audio.play(item.audioId, { button: rp }));
            container.querySelector('#lsNextBtn').addEventListener('click', () => { idx += 1; saveResume(); renderQ(); });
          });
        });
      }

      renderQ();
    }

    renderSetup();
  }

  // =========================================================================
  // 2) IMAGE-BASED MCQ (6 Anatomical Diagrams)
  // =========================================================================
  function startImageMcq(container, data) {
    let selectedSystems = (Masm3Store.get().lastDiagrams || ['cardiovascular']).filter(id => data.diagrams.some(d => d.id === id));
    if (!selectedSystems.length) selectedSystems = ['cardiovascular'];

    function renderSetup() {
      const qCount = data.diagrams.filter(d => selectedSystems.includes(d.id)).reduce((s, d) => s + d.items.length, 0);
      container.innerHTML = `
        <div class="page-enter">
          <div class="page-header">
            <div class="page-header-left">
              <div>
                <h1>اختبار الصور والاختيار من متعدد <span class="en text-soft" style="font-size:0.72em;" dir="ltr">Image-Based MCQ</span></h1>
                <p>اختر جهازاً واحداً أو عدة أجهزة أو جميع الأجهزة التشريحية الستة.</p>
              </div>
            </div>
          </div>

          <div class="panel">
            <h3>اختر الأجهزة التشريحية المطلوبة</h3>
            <div class="chips-group">
              <button type="button" class="chip ${selectedSystems.length === data.diagrams.length ? 'active' : ''}" data-sys="ALL">جميع الأجهزة (${data.diagrams.reduce((s, d) => s + d.items.length, 0)})</button>
              ${data.diagrams.map(d => `
                <button type="button" class="chip ${selectedSystems.includes(d.id) ? 'active' : ''}" data-sys="${d.id}">
                  <span>${esc(d.nameAr)}</span>
                  <span class="chip-num">(${d.items.length})</span>
                </button>
              `).join('')}
            </div>
            <p class="mt-2" style="font-weight:700; color:var(--teal-dark);">إجمالي الأجزاء في الاختبار: ${qCount}</p>
          </div>

          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="imStartBtn">بدء الاختبار</button>
            <button type="button" class="btn btn-outline" data-nav="home">العودة للرئيسية</button>
          </div>
        </div>
      `;
      container.querySelectorAll('[data-sys]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.sys;
          if (id === 'ALL') {
            selectedSystems = selectedSystems.length === data.diagrams.length ? ['cardiovascular'] : data.diagrams.map(d => d.id);
          } else {
            if (selectedSystems.includes(id)) {
              if (selectedSystems.length > 1) selectedSystems = selectedSystems.filter(s => s !== id);
            } else selectedSystems = [...selectedSystems, id];
          }
          Masm3Store.set({ lastDiagrams: selectedSystems });
          renderSetup();
        });
      });
      container.querySelector('#imStartBtn').addEventListener('click', () => {
        const questions = [];
        data.diagrams.filter(d => selectedSystems.includes(d.id)).forEach(d => {
          d.items.forEach(it => questions.push({ diagram: d, item: it }));
        });
        runRound(shuffle(questions));
      });
    }

    function runRound(questions) {
      let idx = 0, right = 0, wrong = 0;
      const mistakes = [];
      let answered = false;

      function renderQ() {
        if (idx >= questions.length) {
          const pct = questions.length ? Math.round((right / questions.length) * 100) : 0;
          Masm3Store.addHistory({ testType: 'image_mcq', title: 'اختبار الصور والاختيار من متعدد', score: right, total: questions.length, pct, chapters: selectedSystems });
          renderResultScreen(container, {
            title: 'نتيجة اختبار الصور (MCQ)',
            testType: 'image_mcq',
            right, total: questions.length, mistakes, showAudio: true,
            onRetryMistakes: () => runRound(shuffle(mistakes.map(m => m._q).filter(Boolean))),
            onRestart: () => runRound(shuffle(questions)),
            onHome: () => Masm3UI.navigate('home'),
          });
          return;
        }
        answered = false;
        const q = questions[idx];
        const { diagram, item } = q;
        // Prefer distractors from SAME anatomical system first
        const sameSysLabels = diagram.items.filter(x => x.label !== item.label).map(x => x.label);
        const allOtherLabels = data.diagrams.filter(d => d.id !== diagram.id).flatMap(d => d.items.map(x => x.label));
        const dist = [];
        const seen = new Set([normText(item.label)]);
        for (const c of [...shuffle(sameSysLabels), ...shuffle(allOtherLabels)]) {
          if (!seen.has(normText(c))) {
            seen.add(normText(c));
            dist.push(c);
            if (dist.length === 3) break;
          }
        }
        const options = shuffle([item.label, ...dist]);

        container.innerHTML = `
          <div class="page-enter">
            <div class="page-header">
              <div class="page-header-left">
                <div>
                  <h1>${esc(diagram.nameAr)}</h1>
                  <p class="en" dir="ltr" style="text-align:left;">${esc(diagram.nameEn)} — PDF p.${diagram.pdfPage}</p>
                </div>
              </div>
              <button type="button" class="btn btn-outline btn-sm" id="imExit">إنهاء</button>
            </div>
            ${renderStatsBar(questions.length, idx, right, wrong)}
            <div class="diagram-layout">
              <div id="imStageWrap"></div>
              <div class="panel">
                <h3>ما اسم التركيب المحدّد بالرقم <span style="display:inline-flex; align-items:center; justify-content:center; width:30px; height:30px; border-radius:50%; background:#E11D48; color:#fff; font-family:var(--font-en);">${item.num}</span> ؟</h3>
                <div class="options-grid" id="imOpts">
                  ${options.map((o, oi) => `<button type="button" class="option-btn" data-oi="${oi}"><span>${esc(o)}</span></button>`).join('')}
                </div>
                <div id="imFeedback"></div>
                <div class="btn-row mt-2">
                  <button type="button" class="btn btn-outline btn-sm" id="imPrev" ${idx === 0 ? 'disabled' : ''}>→ السابق</button>
                  <button type="button" class="btn btn-primary btn-sm hidden" id="imNext">${idx + 1 < questions.length ? 'السؤال التالي ←' : 'عرض النتيجة'}</button>
                </div>
              </div>
            </div>
          </div>
        `;

        const badges = diagram.items.map(it => ({
          num: it.num, x: it.badgeX, y: it.badgeY,
          state: it.num === item.num ? 'active' : ''
        }));
        const vp = Masm3Diagram.mount(container.querySelector('#imStageWrap'), diagram, { mode: 'unlabeled', badges });

        container.querySelector('#imExit').addEventListener('click', () => renderSetup());
        container.querySelector('#imPrev').addEventListener('click', () => { if (idx > 0) { idx -= 1; renderQ(); } });

        container.querySelectorAll('#imOpts .option-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            if (answered) return;
            answered = true;
            const chosen = options[parseInt(btn.dataset.oi, 10)];
            const ok = normText(chosen) === normText(item.label);
            if (ok) right += 1; else wrong += 1;

            container.querySelectorAll('#imOpts .option-btn').forEach((b, bi) => {
              b.disabled = true;
              if (normText(options[bi]) === normText(item.label)) b.classList.add('correct');
              else if (bi === parseInt(btn.dataset.oi, 10) && !ok) b.classList.add('wrong');
            });

            vp.renderBadges(diagram.items.map(it => ({
              num: it.num, x: it.badgeX, y: it.badgeY,
              state: it.num === item.num ? (ok ? 'correct' : 'wrong') : ''
            })));

            Masm3Store.recordAttempt(`diag_${diagram.id}_${item.num}`, ok, {
              term: item.label,
              question: `${diagram.nameEn} #${item.num}`,
              studentAnswer: chosen,
              correctAnswer: item.label,
              meaningEn: item.meaningEn,
              meaningAr: item.meaningAr,
              chapter: 'diagrams',
              system: diagram.id,
              pdfPage: diagram.pdfPage,
              testType: 'image_mcq',
              audioId: item.audioId,
              diagramId: diagram.id,
            });
            if (!ok) {
              mistakes.push({
                _q: q, term: item.label, studentAnswer: chosen,
                correctAnswer: item.label, meaningAr: item.meaningAr, audioId: item.audioId
              });
            }

            container.querySelector('#imFeedback').innerHTML = `
              <div class="feedback-box ${ok ? 'ok' : 'err'}">
                <h4>${ok ? '✓ إجابة صحيحة!' : `✗ الإجابة الصحيحة: ${esc(item.label)}`}</h4>
                <p style="color:var(--med-green); font-weight:700;">${esc(item.meaningAr)}</p>
                <p class="en" dir="ltr" style="font-size:0.84rem;">${esc(item.meaningEn)}</p>
                <button type="button" class="audio-btn btn-sm mt-1" id="imPlayAns">🔊 استماع</button>
              </div>
            `;
            container.querySelector('#imPlayAns').addEventListener('click', (e) => Masm3Audio.play(item.audioId, { button: e.currentTarget }));
            const nextBtn = container.querySelector('#imNext');
            nextBtn.classList.remove('hidden');
            nextBtn.addEventListener('click', () => { idx += 1; renderQ(); });
          });
        });
      }
      renderQ();
    }

    renderSetup();
  }

  // =========================================================================
  // 3) WRITING TEST (Anatomical Diagrams — lock correct answers on review!)
  // =========================================================================
  function startWritingTest(container, data) {
    let curSysId = (Masm3Store.get().lastDiagrams || ['cardiovascular'])[0];
    if (!data.diagrams.some(d => d.id === curSysId)) curSysId = 'cardiovascular';
    let statuses = {}; // num -> 'unanswered' | 'correct' | 'wrong'
    let values = {};   // num -> string
    let revealed = {}; // num -> bool
    let activeNum = null;

    function resetDiagramState() {
      statuses = {};
      values = {};
      revealed = {};
      activeNum = null;
    }

    function render() {
      const diagram = data.diagrams.find(d => d.id === curSysId);
      const total = diagram.items.length;
      const rightCount = Object.values(statuses).filter(s => s === 'correct').length;
      const wrongCount = Object.values(statuses).filter(s => s === 'wrong').length;
      const done = rightCount + wrongCount;

      container.innerHTML = `
        <div class="page-enter">
          <div class="page-header">
            <div class="page-header-left">
              <div>
                <h1>اختبار الكتابة <span class="en text-soft" style="font-size:0.75em;" dir="ltr">Writing Test</span></h1>
                <p>اكتب المصطلح الطبي بالإنجليزية لكل رقم على الرسمة، وعند مراجعة الأخطاء تبقى الإجابات الصحيحة ثابتة ومقفلة.</p>
              </div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-nav="home">الرئيسية</button>
          </div>

          <div class="panel">
            <div class="chips-group">
              ${data.diagrams.map(d => `
                <button type="button" class="chip ${d.id === curSysId ? 'active' : ''}" data-w-sys="${d.id}">
                  ${esc(d.nameAr)} (${d.items.length})
                </button>
              `).join('')}
            </div>
          </div>

          ${renderStatsBar(total, done, rightCount, wrongCount)}

          <div class="diagram-layout">
            <div id="wtStageWrap"></div>
            <div class="panel">
              <div class="btn-row mb-2">
                <button type="button" class="btn btn-primary btn-sm" id="wtCheckBtn">تصحيح الإجابات</button>
                <button type="button" class="btn btn-navy btn-sm" id="wtReviewBtn" ${wrongCount === 0 ? 'disabled' : ''}>مراجعة الأخطاء فقط</button>
                <button type="button" class="btn btn-outline btn-sm" id="wtResetBtn">إعادة اختبار ومسح الكل</button>
              </div>
              <div class="writing-list" id="wtList">
                ${diagram.items.map(it => {
                  const st = statuses[it.num] || 'unanswered';
                  const locked = st === 'correct';
                  return `
                    <div class="writing-row ${st === 'correct' ? 'correct' : st === 'wrong' ? 'wrong' : ''}" data-row-num="${it.num}">
                      <div class="writing-row-top">
                        <span class="writing-num">${it.num}</span>
                        <input type="text" class="writing-input" dir="ltr" placeholder="Type medical term..."
                          data-in-num="${it.num}" value="${esc(values[it.num] || '')}" ${locked ? 'disabled' : ''} autocomplete="off" spellcheck="false" />
                        <button type="button" class="btn btn-ghost btn-sm" data-show-ans="${it.num}" title="إظهار الحل">الحل</button>
                      </div>
                      ${st === 'correct' ? `<div class="writing-hint" style="color:var(--success); font-weight:700;">✓ ${esc(it.label)} — ${esc(it.meaningAr)}</div>` : ''}
                      ${st === 'wrong' ? `<div class="writing-hint" style="color:var(--danger);">✗ خطأ إملائي أو مصطلح غير مطابق. حاول مرة أخرى أو اضغط «الحل».</div>` : ''}
                      ${revealed[it.num] ? `<div class="writing-hint" style="color:var(--teal-dark); font-weight:700;">الحل الصحيح: ${esc(it.label)} (${esc(it.meaningAr)})</div>` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      `;

      const badges = diagram.items.map(it => ({
        num: it.num, x: it.badgeX, y: it.badgeY,
        state: statuses[it.num] === 'correct' ? 'correct' : statuses[it.num] === 'wrong' ? 'wrong' : (activeNum === it.num ? 'active' : '')
      }));
      const vp = Masm3Diagram.mount(container.querySelector('#wtStageWrap'), diagram, {
        mode: 'unlabeled', badges,
        onBadgeClick: (b) => {
          activeNum = b.num;
          const inp = container.querySelector(`[data-in-num="${b.num}"]`);
          if (inp) { inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); inp.focus(); }
          vp.renderBadges(diagram.items.map(it => ({
            num: it.num, x: it.badgeX, y: it.badgeY,
            state: statuses[it.num] === 'correct' ? 'correct' : statuses[it.num] === 'wrong' ? 'wrong' : (activeNum === it.num ? 'active' : '')
          })));
        }
      });

      container.querySelectorAll('[data-w-sys]').forEach(btn => {
        btn.addEventListener('click', () => {
          curSysId = btn.dataset.wSys;
          Masm3Store.set({ lastDiagrams: [curSysId] });
          resetDiagramState();
          render();
        });
      });

      container.querySelectorAll('[data-in-num]').forEach(inp => {
        const n = parseInt(inp.dataset.inNum, 10);
        inp.addEventListener('focus', () => { activeNum = n; });
        inp.addEventListener('input', () => { values[n] = inp.value; });
      });

      container.querySelectorAll('[data-show-ans]').forEach(btn => {
        btn.addEventListener('click', () => {
          const n = parseInt(btn.dataset.showAns, 10);
          revealed[n] = !revealed[n];
          render();
        });
      });

      container.querySelector('#wtCheckBtn').addEventListener('click', () => {
        let newRight = 0, newWrong = 0;
        diagram.items.forEach(it => {
          if (statuses[it.num] === 'correct') { newRight++; return; }
          const raw = (values[it.num] || '').trim();
          if (!raw) return;
          const norm = normText(raw);
          const valid = (it.alternatives && it.alternatives.length ? it.alternatives : [it.label]).map(normText);
          const ok = valid.includes(norm);
          statuses[it.num] = ok ? 'correct' : 'wrong';
          if (ok) { newRight++; values[it.num] = it.label; } else newWrong++;

          Masm3Store.recordAttempt(`write_${diagram.id}_${it.num}`, ok, {
            term: it.label,
            question: `Write label #${it.num} (${diagram.nameEn})`,
            studentAnswer: raw,
            correctAnswer: it.label,
            meaningEn: it.meaningEn,
            meaningAr: it.meaningAr,
            chapter: 'diagrams',
            system: diagram.id,
            pdfPage: diagram.pdfPage,
            testType: 'writing',
            audioId: it.audioId,
            diagramId: diagram.id,
          });
        });
        if (newRight === diagram.items.length) {
          Masm3Store.addHistory({ testType: 'writing', title: `اختبار الكتابة: ${diagram.nameAr}`, score: newRight, total: diagram.items.length, pct: 100, chapters: [diagram.id] });
          Masm3UI.toast('🎉 أحسنت! أجبت عن جميع أجزاء الرسمة بصورة صحيحة!');
        }
        render();
      });

      // Mistakes Review: KEEP correct answers locked & visible, clear ONLY wrong answers!
      container.querySelector('#wtReviewBtn').addEventListener('click', () => {
        diagram.items.forEach(it => {
          if (statuses[it.num] === 'wrong') {
            statuses[it.num] = 'unanswered';
            values[it.num] = '';
            revealed[it.num] = false;
          }
        });
        Masm3UI.toast('تم تثبيت الإجابات الصحيحة وإفراغ الخاطئة فقط لإعادة كتابتها.');
        render();
      });

      container.querySelector('#wtResetBtn').addEventListener('click', () => {
        resetDiagramState();
        render();
      });
    }

    render();
  }

  // =========================================================================
  // 4) ANATOMICAL LABELING CLICK TEST (Exact transform-safe hit regions!)
  // =========================================================================
  function startLabelingTest(container, data) {
    let selectedSystems = (Masm3Store.get().lastDiagrams || ['cardiovascular']).filter(id => data.diagrams.some(d => d.id === id));
    if (!selectedSystems.length) selectedSystems = ['cardiovascular'];

    function renderSetup() {
      const qCount = data.diagrams.filter(d => selectedSystems.includes(d.id)).reduce((s, d) => s + d.items.length, 0);
      container.innerHTML = `
        <div class="page-enter">
          <div class="page-header">
            <div class="page-header-left">
              <div>
                <h1>اختبار تحديد الأجزاء <span class="en text-soft" style="font-size:0.72em;" dir="ltr">Anatomical Labeling</span></h1>
                <p>سيظهر لك اسم التركيب التشريحي بالإنجليزية؛ اضغط على موضعه الصحيح مباشرة فوق الرسمة.</p>
              </div>
            </div>
          </div>

          <div class="panel">
            <h3>اختر الأجهزة التشريحية</h3>
            <div class="chips-group">
              <button type="button" class="chip ${selectedSystems.length === data.diagrams.length ? 'active' : ''}" data-lsys="ALL">جميع الأجهزة (${data.diagrams.reduce((s, d) => s + d.items.length, 0)})</button>
              ${data.diagrams.map(d => `
                <button type="button" class="chip ${selectedSystems.includes(d.id) ? 'active' : ''}" data-lsys="${d.id}">
                  ${esc(d.nameAr)} (${d.items.length})
                </button>
              `).join('')}
            </div>
            <p class="mt-2" style="font-weight:700; color:var(--teal-dark);">عدد الأجزاء المطلوبة: ${qCount}</p>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="lbStartBtn">بدء اختبار تحديد الأجزاء</button>
            <button type="button" class="btn btn-outline" data-nav="home">العودة للرئيسية</button>
          </div>
        </div>
      `;
      container.querySelectorAll('[data-lsys]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.lsys;
          if (id === 'ALL') {
            selectedSystems = selectedSystems.length === data.diagrams.length ? ['cardiovascular'] : data.diagrams.map(d => d.id);
          } else {
            if (selectedSystems.includes(id)) {
              if (selectedSystems.length > 1) selectedSystems = selectedSystems.filter(s => s !== id);
            } else selectedSystems = [...selectedSystems, id];
          }
          Masm3Store.set({ lastDiagrams: selectedSystems });
          renderSetup();
        });
      });
      container.querySelector('#lbStartBtn').addEventListener('click', () => {
        const qs = [];
        data.diagrams.filter(d => selectedSystems.includes(d.id)).forEach(d => {
          d.items.forEach(it => qs.push({ diagram: d, item: it }));
        });
        runRound(shuffle(qs));
      });
    }

    function runRound(questions) {
      let idx = 0, right = 0, wrong = 0;
      const mistakes = [];
      let answered = false;

      function renderQ() {
        if (idx >= questions.length) {
          const pct = questions.length ? Math.round((right / questions.length) * 100) : 0;
          Masm3Store.addHistory({ testType: 'labeling', title: 'اختبار تحديد الأجزاء', score: right, total: questions.length, pct, chapters: selectedSystems });
          renderResultScreen(container, {
            title: 'نتيجة اختبار تحديد الأجزاء',
            testType: 'labeling',
            right, total: questions.length, mistakes, showAudio: true,
            onRetryMistakes: () => runRound(shuffle(mistakes.map(m => m._q).filter(Boolean))),
            onRestart: () => runRound(shuffle(questions)),
            onHome: () => Masm3UI.navigate('home'),
          });
          return;
        }
        answered = false;
        const q = questions[idx];
        const { diagram, item } = q;

        container.innerHTML = `
          <div class="page-enter">
            <div class="page-header">
              <div class="page-header-left">
                <div>
                  <h1>${esc(diagram.nameAr)}</h1>
                  <p class="text-soft">اضغط مباشرة على موضع التركيب في الرسمة (يعمل مع التكبير والتحريك).</p>
                </div>
              </div>
              <button type="button" class="btn btn-outline btn-sm" id="lbExit">إنهاء</button>
            </div>
            ${renderStatsBar(questions.length, idx, right, wrong)}
            <div class="diagram-layout">
              <div id="lbStageWrap"></div>
              <div class="panel">
                <p class="text-soft mb-1">حدّد موقع التركيب التالي:</p>
                <h2 class="en" dir="ltr" style="text-align:left; font-size:1.65rem; color:var(--navy);">${esc(item.label)}</h2>
                <button type="button" class="audio-btn btn-sm" id="lbPlay">🔊 استماع للنطق</button>
                <div id="lbFeedback" class="mt-2"></div>
                <div class="btn-row mt-2">
                  <button type="button" class="btn btn-primary hidden" id="lbNext">${idx + 1 < questions.length ? 'السؤال التالي ←' : 'عرض النتيجة'}</button>
                </div>
              </div>
            </div>
          </div>
        `;

        container.querySelector('#lbExit').addEventListener('click', () => renderSetup());
        container.querySelector('#lbPlay').addEventListener('click', (e) => Masm3Audio.play(item.audioId, { button: e.currentTarget }));

        const vp = Masm3Diagram.mount(container.querySelector('#lbStageWrap'), diagram, {
          mode: 'unlabeled',
          crosshair: true,
          badges: [], // Hide badges so student clicks the real anatomical structure!
          onStageClick: (px, py) => {
            if (answered) return;
            answered = true;
            // Accept click near EITHER the anatomical target structure OR its leader-line badge position!
            const dTarget = Math.hypot(px - item.targetX, py - item.targetY);
            const dBadge = Math.hypot(px - item.badgeX, py - item.badgeY);
            const rad = Math.max(8, item.hitRadius || 9);
            const ok = dTarget <= rad || dBadge <= 6.5;

            if (ok) right += 1; else wrong += 1;
            const markers = ok
              ? [{ x: item.targetX, y: item.targetY, cls: 'hit-good' }]
              : [
                  { x: px, y: py, cls: 'hit-bad' },
                  { x: item.targetX, y: item.targetY, cls: 'hit-target' }
                ];
            vp.setMarkers(markers);

            Masm3Store.recordAttempt(`label_${diagram.id}_${item.num}`, ok, {
              term: item.label,
              question: `Locate ${item.label} on ${diagram.nameEn}`,
              studentAnswer: `(${px.toFixed(0)}%, ${py.toFixed(0)}%)`,
              correctAnswer: `${item.label} (${diagram.nameEn})`,
              meaningEn: item.meaningEn,
              meaningAr: item.meaningAr,
              chapter: 'diagrams',
              system: diagram.id,
              pdfPage: diagram.pdfPage,
              testType: 'labeling',
              audioId: item.audioId,
              diagramId: diagram.id,
            });
            if (!ok) {
              mistakes.push({
                _q: q, term: item.label,
                studentAnswer: 'موضع غير دقيق',
                correctAnswer: item.label, meaningAr: item.meaningAr, audioId: item.audioId
              });
            }

            container.querySelector('#lbFeedback').innerHTML = `
              <div class="feedback-box ${ok ? 'ok' : 'err'}">
                <h4>${ok ? '✓ تحديد دقيق وصحيح!' : '✗ موضع غير صحيح — تم توضيح الموضع الصحيح بالدائرة الزرقاء'}</h4>
                <p style="color:var(--med-green); font-weight:700;">${esc(item.meaningAr)}</p>
                <p class="en" dir="ltr" style="font-size:0.85rem;">${esc(item.meaningEn)}</p>
              </div>
            `;
            const nb = container.querySelector('#lbNext');
            nb.classList.remove('hidden');
            nb.addEventListener('click', () => { idx += 1; renderQ(); });
          }
        });
      }
      renderQ();
    }

    renderSetup();
  }

  // =========================================================================
  // 5) MEDICAL ABBREVIATION TESTS (A-F, EXACT 75 ITEMS, MULTI-MEANING AWARE!)
  // =========================================================================
  function startAbbreviations(container, data) {
    const abbrs = data.abbreviations;

    function renderHub() {
      const voiceBar = renderVoiceBar();
      container.innerHTML = `
        <div class="page-enter">
          <div class="page-header">
            <div class="page-header-left">
              <div>
                <h1>الاختصارات الطبية <span class="en text-soft" style="font-size:0.75em;" dir="ltr">75 Medical Abbreviations</span></h1>
                <p>جميع الاختصارات الـ 75 المطلوبة من صفحات PDF 334–341، مع مراعاة تعدد المعاني والصيغ البديلة.</p>
              </div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-nav="home">الرئيسية</button>
          </div>

          <div class="panel">
            <h3>اختر الصوت واللهجة</h3>
            ${voiceBar.html}
          </div>

          <div class="abbr-modes-grid">
            <button type="button" class="nav-card" data-ab-mode="A">
              <div class="nav-card-icon">A</div>
              <h3 class="en" dir="ltr">Abbreviation → Full Term</h3>
              <p>يظهر الاختصار وتختار المصطلح الكامل الصحيح من 4 خيارات.</p>
            </button>
            <button type="button" class="nav-card" data-ab-mode="B">
              <div class="nav-card-icon green">B</div>
              <h3 class="en" dir="ltr">Full Term → Abbreviation</h3>
              <p>يظهر المصطلح الكامل وتختار الاختصار الصحيح.</p>
            </button>
            <button type="button" class="nav-card" data-ab-mode="C">
              <div class="nav-card-icon navy">C</div>
              <h3 class="en" dir="ltr">Writing Test</h3>
              <p>يظهر الاختصار وتكتب المصطلح الكامل بالإنجليزية.</p>
            </button>
            <button type="button" class="nav-card" data-ab-mode="D">
              <div class="nav-card-icon warn">D</div>
              <h3 class="en" dir="ltr">Reverse Writing Test</h3>
              <p>يظهر المصطلح الكامل وتكتب الاختصار المناسب (يقبل الصيغ البديلة).</p>
            </button>
            <button type="button" class="nav-card" data-ab-mode="E">
              <div class="nav-card-icon">E</div>
              <h3 class="en" dir="ltr">Listening Test</h3>
              <p>استمع إلى المصطلح الطبي الكامل واختر الاختصار الصحيح.</p>
            </button>
            <button type="button" class="nav-card" data-ab-mode="F">
              <div class="nav-card-icon danger">F</div>
              <h3 class="en" dir="ltr">Mixed Test</h3>
              <p>اختبار عشوائي شامل يجمع بين جميع الأنواع الخمسة السابقة.</p>
            </button>
          </div>

          <div class="panel">
            <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:0.75rem; margin-bottom:0.9rem;">
              <h3 style="margin:0;">تصفح جميع الاختصارات الـ 75</h3>
              <input type="text" class="input" id="abSearch" placeholder="ابحث بالاختصار أو المعنى العربي/الإنجليزي..." style="max-width:320px;" />
            </div>
            <div class="terms-grid" id="abBrowseGrid"></div>
          </div>
        </div>
      `;
      voiceBar.bind(container);

      function renderBrowse(q = '') {
        const ql = q.trim().toLowerCase();
        const filtered = abbrs.filter(a =>
          !ql ||
          a.abbreviation.toLowerCase().includes(ql) ||
          a.meaningEn.toLowerCase().includes(ql) ||
          a.meaningAr.includes(ql)
        );
        container.querySelector('#abBrowseGrid').innerHTML = filtered.map(a => `
          <div class="term-card">
            <div class="term-card-head">
              <div>
                <h3 class="term-title">${esc(a.abbreviation)}</h3>
                <div class="tag-row mt-1">
                  <span class="tag pg">PDF p.${a.pdfPage}</span>
                  ${a.multiMeaning ? '<span class="tag handwritten">متعدد المعاني</span>' : ''}
                </div>
              </div>
              <button type="button" class="audio-btn btn-sm" data-play-ab="${esc(a.abbrAudioId)}">🔊 الاختصار</button>
            </div>
            <p class="term-meaning-en">${esc(a.meaningEn)}</p>
            <p class="term-meaning-ar">${esc(a.meaningAr)}</p>
            <div class="term-example-box">
              <div class="term-example-text">
                <strong dir="ltr">${esc(a.fullTermDisplay)}</strong>
              </div>
              <button type="button" class="audio-btn btn-sm" data-play-ab="${esc(a.fullAudioId)}">🔊 كامل</button>
            </div>
          </div>
        `).join('');
        container.querySelectorAll('[data-play-ab]').forEach(btn => {
          btn.addEventListener('click', () => Masm3Audio.play(btn.dataset.playAb, { button: btn }));
        });
      }
      renderBrowse();
      container.querySelector('#abSearch').addEventListener('input', (e) => renderBrowse(e.target.value));
      container.querySelectorAll('[data-ab-mode]').forEach(btn => {
        btn.addEventListener('click', () => runAbbrTest(btn.dataset.abMode, shuffle(abbrs)));
      });
    }

    function runAbbrTest(modeKey, items) {
      let idx = 0, right = 0, wrong = 0;
      const mistakes = [];
      let answered = false;

      const modeNames = {
        A: 'Abbreviation → Full Term',
        B: 'Full Term → Abbreviation',
        C: 'Writing Test (Abbr → Full)',
        D: 'Reverse Writing (Full → Abbr)',
        E: 'Listening Test (Full → Abbr)',
        F: 'Mixed Abbreviations Test',
      };

      function pickStepMode() {
        if (modeKey !== 'F') return modeKey;
        const pool = ['A', 'B', 'C', 'D', 'E'];
        return pool[Math.floor(Math.random() * pool.length)];
      }

      // Ensure NO valid meaning of the same abbreviation ever appears as a wrong distractor!
      function abbrMcqDistractors(target, field) {
        const forbidden = new Set();
        if (field === 'full') {
          target.fullTerms.forEach(ft => forbidden.add(normText(ft)));
          forbidden.add(normText(target.fullTermDisplay));
        } else {
          target.variants.forEach(v => forbidden.add(normText(v)));
          forbidden.add(normText(target.abbreviation));
        }
        const correctDisplay = field === 'full' ? target.fullTermDisplay : target.abbreviation;
        const picked = [];
        for (const cand of shuffle(abbrs)) {
          if (cand.id === target.id) continue;
          const val = field === 'full' ? cand.fullTermDisplay : cand.abbreviation;
          const nv = normText(val);
          // For multi-meaning check overlap
          const overlaps = field === 'full' && cand.fullTerms.some(ft => forbidden.has(normText(ft)));
          if (!overlaps && !forbidden.has(nv) && !picked.some(p => normText(p) === nv)) {
            picked.push(val);
            if (picked.length === 3) break;
          }
        }
        return shuffle([correctDisplay, ...picked]);
      }

      function renderQ() {
        if (idx >= items.length) {
          const pct = items.length ? Math.round((right / items.length) * 100) : 0;
          Masm3Store.addHistory({ testType: `abbr_${modeKey}`, title: `الاختصارات: ${modeNames[modeKey]}`, score: right, total: items.length, pct, chapters: ['abbr'] });
          renderResultScreen(container, {
            title: `نتيجة ${modeNames[modeKey]}`,
            testType: `abbr_${modeKey}`,
            right, total: items.length, mistakes, showAudio: true,
            onRetryMistakes: () => runAbbrTest(modeKey, shuffle(mistakes.map(m => m._item).filter(Boolean))),
            onRestart: () => runAbbrTest(modeKey, shuffle(items)),
            onHome: () => renderHub(),
          });
          return;
        }
        answered = false;
        const item = items[idx];
        const stepMode = pickStepMode();
        const isWriting = stepMode === 'C' || stepMode === 'D';
        const isListening = stepMode === 'E';

        const promptHtml = stepMode === 'A' || stepMode === 'C'
          ? `<h2 class="en" dir="ltr" style="font-size:2.1rem; color:var(--navy);">${esc(item.abbreviation)}</h2>${item.multiMeaning ? '<span class="tag handwritten">هذا الاختصار له أكثر من معنى مقبول</span>' : ''}`
          : stepMode === 'E'
            ? `<button type="button" class="audio-btn audio-btn-lg" id="abListenPlay">🔊 استمع للمصطلح الكامل</button>`
            : `<h2 class="en" dir="ltr" style="font-size:1.55rem; color:var(--navy);">${esc(item.fullTermDisplay)}</h2>`;

        let options = [];
        let answerDisplay = '';
        let field = 'full';
        if (stepMode === 'A') { field = 'full'; options = abbrMcqDistractors(item, 'full'); answerDisplay = item.fullTermDisplay; }
        else if (stepMode === 'B' || stepMode === 'E') { field = 'abbr'; options = abbrMcqDistractors(item, 'abbr'); answerDisplay = item.abbreviation; }
        else if (stepMode === 'C') { answerDisplay = item.fullTermDisplay; }
        else if (stepMode === 'D') { answerDisplay = item.abbreviation; }

        container.innerHTML = `
          <div class="page-enter">
            <div class="page-header">
              <div class="page-header-left">
                <div>
                  <h1>الاختصارات — <span class="en" dir="ltr">${esc(modeNames[modeKey])}</span></h1>
                  <p class="text-soft">PDF p.${item.pdfPage} · نوع السؤال: ${esc(modeNames[stepMode])}</p>
                </div>
              </div>
              <button type="button" class="btn btn-outline btn-sm" id="abBackHub">العودة للاختصارات</button>
            </div>
            ${renderStatsBar(items.length, idx, right, wrong)}
            <div class="panel" style="text-align:center; padding:1.75rem 1.25rem;">
              <div class="mb-2">${promptHtml}</div>
              ${isWriting ? `
                <div style="max-width:460px; margin:1rem auto 0;">
                  <input type="text" class="input" id="abWriteIn" dir="ltr" style="text-align:center; font-family:var(--font-en); font-size:1.05rem;"
                    placeholder="${stepMode === 'C' ? 'Type the full medical term...' : 'Type the abbreviation...'}" autocomplete="off" spellcheck="false" />
                  <div class="btn-row justify-center mt-2">
                    <button type="button" class="btn btn-primary" id="abWriteCheck">تحقق من الإجابة</button>
                  </div>
                </div>
              ` : `
                <div class="options-grid" id="abOpts" style="max-width:620px; margin:1rem auto 0;">
                  ${options.map((o, oi) => `<button type="button" class="option-btn" data-oi="${oi}"><span>${esc(o)}</span></button>`).join('')}
                </div>
              `}
              <div id="abFeedback" style="max-width:620px; margin:1rem auto 0; text-align:start;"></div>
            </div>
          </div>
        `;

        container.querySelector('#abBackHub').addEventListener('click', () => renderHub());
        if (isListening) {
          const lp = container.querySelector('#abListenPlay');
          lp.addEventListener('click', () => Masm3Audio.play(item.fullAudioId, { button: lp }));
          setTimeout(() => Masm3Audio.play(item.fullAudioId, { button: lp }), 120);
        }

        function finish(ok, studentAns) {
          if (answered) return;
          answered = true;
          if (ok) right += 1; else wrong += 1;

          Masm3Store.recordAttempt(`abbr_${item.id}_${stepMode}`, ok, {
            term: item.abbreviation,
            question: `Abbreviation (${modeNames[stepMode]}): ${stepMode === 'A' || stepMode === 'C' ? item.abbreviation : item.fullTermDisplay}`,
            studentAnswer: studentAns,
            correctAnswer: answerDisplay,
            meaningEn: item.meaningEn,
            meaningAr: item.meaningAr,
            chapter: 'abbr',
            pdfPage: item.pdfPage,
            testType: `abbr_${modeKey}`,
            audioId: item.fullAudioId,
          });
          if (!ok) {
            mistakes.push({
              _item: item, term: item.abbreviation, studentAnswer: studentAns,
              correctAnswer: answerDisplay, meaningAr: item.meaningAr, audioId: item.fullAudioId
            });
          }

          container.querySelector('#abFeedback').innerHTML = `
            <div class="feedback-box ${ok ? 'ok' : 'err'}">
              <h4>${ok ? '✓ إجابة صحيحة!' : '✗ إجابة غير صحيحة'}</h4>
              <p><strong class="en" dir="ltr">${esc(item.abbreviation)}</strong> = <span class="en" dir="ltr">${esc(item.fullTermDisplay)}</span></p>
              <p style="color:var(--med-green); font-weight:700;">${esc(item.meaningAr)}</p>
              <div class="btn-row mt-1">
                <button type="button" class="audio-btn btn-sm" id="abRepA">🔊 الاختصار</button>
                <button type="button" class="audio-btn btn-sm" id="abRepF">🔊 المصطلح الكامل</button>
                <button type="button" class="btn btn-primary btn-sm" id="abNextBtn">${idx + 1 < items.length ? 'التالي ←' : 'عرض النتيجة'}</button>
              </div>
            </div>
          `;
          container.querySelector('#abRepA').addEventListener('click', (e) => Masm3Audio.play(item.abbrAudioId, { button: e.currentTarget }));
          container.querySelector('#abRepF').addEventListener('click', (e) => Masm3Audio.play(item.fullAudioId, { button: e.currentTarget }));
          container.querySelector('#abNextBtn').addEventListener('click', () => { idx += 1; renderQ(); });
        }

        if (isWriting) {
          const inp = container.querySelector('#abWriteIn');
          const chk = container.querySelector('#abWriteCheck');
          const submit = () => {
            const val = inp.value.trim();
            if (!val) return;
            inp.disabled = true;
            chk.disabled = true;
            const nv = normText(val);
            let ok = false;
            if (stepMode === 'C') {
              // Accept ANY of the valid full meanings for multi-meaning abbreviations (CCU, CP, ER, IM) OR the full joined display!
              const accepted = [...item.fullTerms.map(normText), normText(item.fullTermDisplay)];
              // Also allow stripping parenthetical like "(count)"
              item.fullTerms.forEach(ft => accepted.push(normText(ft.replace(/\([^)]*\)/g, ''))));
              ok = accepted.includes(nv);
            } else {
              // Accept any valid variant spelling (case-insensitive normalized, preserving medical forms)
              const accepted = [...item.variants.map(normText), normText(item.abbreviation)];
              ok = accepted.includes(nv);
            }
            finish(ok, val);
          };
          chk.addEventListener('click', submit);
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
          inp.focus();
        } else {
          container.querySelectorAll('#abOpts .option-btn').forEach(btn => {
            btn.addEventListener('click', () => {
              if (answered) return;
              const chosen = options[parseInt(btn.dataset.oi, 10)];
              const ok = normText(chosen) === normText(answerDisplay);
              container.querySelectorAll('#abOpts .option-btn').forEach((b, bi) => {
                b.disabled = true;
                if (normText(options[bi]) === normText(answerDisplay)) b.classList.add('correct');
                else if (bi === parseInt(btn.dataset.oi, 10) && !ok) b.classList.add('wrong');
              });
              finish(ok, chosen);
            });
          });
        }
      }

      renderQ();
    }

    renderHub();
  }

  return {
    startListening,
    startImageMcq,
    startWritingTest,
    startLabelingTest,
    startAbbreviations,
  };
})();
