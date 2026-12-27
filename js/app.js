/* Masm3 v2 — from-scratch front end. Vanilla JS, no dependencies. */
'use strict';
(() => {
const KEY = 'masm3v2.state';
const VOICES = [
  { id: 'us_male', ar: 'أمريكي — رجل', en: 'US male' },
  { id: 'us_female', ar: 'أمريكي — امرأة', en: 'US female' },
  { id: 'uk_male', ar: 'بريطاني (لندن) — رجل', en: 'UK London male' },
  { id: 'uk_female', ar: 'بريطاني (لندن) — امرأة', en: 'UK London female' },
];
const CAT_AR = { combining_form: 'صيغة رابطة', medical_term: 'مصطلح طبي', anatomical_term: 'مصطلح تشريحي', abbreviation: 'اختصار', suffix: 'لاحقة', prefix: 'سابقة', medical_specialty: 'تخصص طبي' };
const TESTS = {
  listen: 'اختبار الاستماع', imgmcq: 'صور: اختيار من متعدد', imgwrite: 'صور: كتابة', label: 'صور: تحديد على الرسم',
  abA: 'اختصارات A: الاختصار ← المعنى', abB: 'اختصارات B: المعنى ← الاختصار', abC: 'اختصارات C: كتابة المصطلح الكامل',
  abD: 'اختصارات D: كتابة الاختصار', abE: 'اختصارات E: استماع ← المعنى', abF: 'اختصارات F: معانٍ متعددة وصيغ',
};

/* ---------- utils ---------- */
const $ = (s, r = document) => r.querySelector(s);
function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
}
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const norm = s => String(s || '').toLowerCase().replace(/[\/\-–—_.,()]/g, ' ').replace(/\s+/g, ' ').trim();
const flat = s => norm(s).replace(/\s/g, '');
const uniq = a => [...new Set(a)];
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }

/* ---------- state ---------- */
const defState = () => ({ theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', voice: 'us_male', showMean: true, showEx: true, stats: {}, mistakes: {}, session: null });
let S;
try { S = Object.assign(defState(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = defState(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full/blocked */ } };
const applyTheme = () => { document.documentElement.dataset.theme = S.theme; };
applyTheme();

/* ---------- audio ---------- */
const player = new Audio(); player.preload = 'auto'; player.setAttribute('playsinline', '');
let curBtn = null;
player.addEventListener('ended', () => { curBtn && curBtn.classList.remove('playing'); curBtn = null; });
player.addEventListener('error', () => { curBtn && curBtn.classList.remove('playing'); curBtn = null; toast('تعذّر تشغيل الصوت — تحقق من الاتصال أول مرة'); });
function speak(id, btn) {
  if (!id) return;
  curBtn && curBtn.classList.remove('playing');
  curBtn = btn || null; btn && btn.classList.add('playing');
  player.src = `assets/audio/${S.voice}/${id}.mp3`;
  player.play().catch(() => { btn && btn.classList.remove('playing'); });
}
const playBtn = (id, label = 'استمع') => { const b = el('button', { class: 'play', 'aria-label': label, title: label, type: 'button' }, '▶'); b.addEventListener('click', e => { e.stopPropagation(); speak(id, b); }); return b; };

/* ---------- data ---------- */
let D = null;
async function load() {
  const [chapters, terms, abbrs, diagrams, notes] = await Promise.all(['chapters', 'terms', 'abbreviations', 'diagrams', 'notes'].map(n => fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(n); return r.json(); })));
  D = { chapters, terms, abbrs, diagrams, notes };
}

/* ---------- router ---------- */
const IC = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  library: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
  tests: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  mistakes: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  progress: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
};
const icon = n => { const s = el('span', { class: 'ic', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${IC[n]}</svg>`; return s; };
const NAV = [['home', 'الرئيسية'], ['library', 'المفردات'], ['tests', 'الاختبارات'], ['mistakes', 'الأخطاء'], ['progress', 'تقدّمي'], ['settings', 'الإعدادات']];
let route = 'home';
function paintNav() {
  for (const id of ['nav', 'tabbar']) {
    const n = $('#' + id); n.replaceChildren(...NAV.map(([r, t]) => el('a', { href: '#/' + r, class: route === r || (r === 'tests' && route === 'quiz') ? 'on' : '' }, icon(r), el('span', { class: 'lbl' }, t))));
  }
}
function go() {
  route = (location.hash.replace(/^#\//, '') || 'home').split('?')[0];
  const views = { home, library, tests, quiz, mistakes, progress, settings };
  paintNav();
  const app = $('#app'); app.replaceChildren();
  (views[route] || home)(app);
  window.scrollTo(0, 0);
}
addEventListener('hashchange', go);

/* ---------- views ---------- */
function stat(n, t) { return el('div', { class: 'card stat' }, el('b', {}, String(n)), el('span', {}, t)); }
function heroArt() { const d = el('div', { class: 'hero-art', 'aria-hidden': 'true' }); d.innerHTML = '<svg viewBox="0 0 220 120" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M0 60h50l14-38 22 80 20-62 12 20h26l10-14 10 14h56"/></svg>'; return d; }
function home(app) {
  const abbrN = D.abbrs.length, diaN = D.diagrams.reduce((a, d) => a + d.items.length, 0);
  app.append(
    el('section', { class: 'hero' }, heroArt(), el('span', { class: 'kicker' }, 'جامعة بوليتكنك فلسطين'), el('h1', {}, 'مِسمَع — المصطلحات الطبية'), el('p', {}, 'تعلّم مصطلحات كتاب Medical Terminology: A Short Course (Chabner) بالصوت والصورة والاختبارات التفاعلية — بلا حساب وبلا اتصال بعد التحميل الأول.'),
      el('div', { class: 'row', style: 'margin-top:14px' }, el('a', { class: 'btn pri', href: '#/library' }, 'ابدأ المذاكرة'), el('a', { class: 'btn', href: '#/tests' }, 'اختبر نفسك'))));
  if (S.session) app.append(el('div', { class: 'card', style: 'margin-top:14px' }, el('div', { class: 'row' }, el('div', {}, el('b', {}, 'لديك اختبار لم يكتمل'), el('div', { class: 'muted' }, `${S.session.title} — السؤال ${S.session.i + 1} من ${S.session.qs.length}`)), el('span', { class: 'sp' }), el('a', { class: 'btn pri', href: '#/quiz' }, 'متابعة'), el('button', { class: 'btn', onclick: () => { S.session = null; save(); go(); } }, 'إلغاء'))));
  app.append(el('h2', {}, 'المحتوى'), el('div', { class: 'grid cols-4' }, stat(D.terms.length, 'مدخل في المفردات'), stat(abbrN, 'اختصارًا طبيًا'), stat(diaN, 'تسمية على 6 رسومات'), stat(4, 'أصوات عصبية')));
  const dueM = Object.values(S.mistakes).filter(m => !m.locked).length;
  app.append(el('h2', {}, 'الفصول'), el('div', { class: 'grid g2' }, D.chapters.filter(c => /^ch/.test(c.id)).map(c => { const n = D.terms.filter(t => t.chapters.includes(c.id)).length; return el('a', { class: 'card chap', href: '#/library?' + c.id }, el('span', { class: 'num' }, String(c.order)), el('div', { class: 'ct' }, el('b', {}, c.titleAr), el('div', { class: 'en muted' }, c.titleEn), el('div', { class: 'muted meta' }, el('span', {}, 'صفحات PDF ', el('bdi', { dir: 'ltr' }, c.pdfPages)), el('span', {}, el('bdi', { dir: 'ltr' }, String(n)), ' مدخل')))); })));
  if (dueM) app.append(el('p', {}, el('a', { class: 'btn', href: '#/mistakes' }, `راجع أخطاءك (${dueM})`)));
  const notes = D.notes;
  if (notes.length) app.append(el('h2', {}, 'ملاحظات الطلبة (بخط اليد في الكتاب)'), ...notes.map(n => el('details', { class: 'card', style: 'margin-bottom:8px' }, el('summary', {}, el('b', {}, n.titleAr), (/ص\s*\d/.test(n.titleAr) ? '' : ` — ص ${n.pdfPage}`)), (n.items || []).map(i => el('p', {}, i.ar, i.example ? el('span', { class: 'en muted', style: 'display:block' }, i.example) : null)))));
}

/* Library */
let lib = { ch: new Set(), q: '', cat: '', limit: 40 };
function library(app) {
  const pre = location.hash.split('?')[1]; if (pre && !lib.ch.size) lib.ch = new Set([pre]);
  app.append(el('h1', {}, 'مكتبة المفردات'));
  const chips = el('div', { class: 'row' });
  const list = el('div', { class: 'grid g2', style: 'margin-top:14px' });
  const count = el('div', { class: 'muted', style: 'margin-top:8px' });
  const more = el('button', { class: 'btn', style: 'margin:16px auto;display:flex', onclick: () => { lib.limit += 40; draw(); } }, 'عرض المزيد');
  const paintChips = () => chips.replaceChildren(el('button', { class: 'chip' + (lib.ch.size ? '' : ' on'), onclick: () => { lib.ch.clear(); lib.limit = 40; paintChips(); draw(); } }, 'الكل'), ...D.chapters.map(c => el('button', { class: 'chip' + (lib.ch.has(c.id) ? ' on' : ''), onclick: () => { lib.ch.has(c.id) ? lib.ch.delete(c.id) : lib.ch.add(c.id); lib.limit = 40; paintChips(); draw(); } }, c.id.startsWith('ch') ? 'الفصل ' + c.order : c.id === 'diagrams' ? 'الرسومات' : 'الاختصارات')));
  const search = el('input', { type: 'search', placeholder: 'ابحث بالعربية أو الإنجليزية…', value: lib.q, 'aria-label': 'بحث', oninput: e => { lib.q = e.target.value; lib.limit = 40; draw(); } });
  const catSel = el('select', { 'aria-label': 'التصنيف', onchange: e => { lib.cat = e.target.value; lib.limit = 40; draw(); } }, el('option', { value: '' }, 'كل التصنيفات'), ...Object.entries(CAT_AR).map(([k, v]) => el('option', { value: k, selected: lib.cat === k }, v)));
  const sw = (k, t) => el('label', { class: 'chip' }, el('input', { type: 'checkbox', checked: S[k], onchange: e => { S[k] = e.target.checked; save(); draw(); } }), ' ' + t);
  app.append(search, el('div', { class: 'row', style: 'margin:10px 0' }, catSel, sw('showMean', 'إظهار المعنى'), sw('showEx', 'إظهار المثال')), chips, count, list, more);
  paintChips();
  function draw() {
    const q = norm(lib.q), qa = lib.q.trim();
    const res = D.terms.filter(t => (!lib.ch.size || t.chapters.some(c => lib.ch.has(c))) && (!lib.cat || t.category === lib.cat) &&
      (!q || norm(t.term).includes(q) || norm(t.meaningEn).includes(q) || (t.meaningAr || '').includes(qa) || (t.examples || []).some(e => norm(e.term).includes(q) || (e.meaningAr || '').includes(qa))));
    count.textContent = `${res.length} نتيجة`;
    list.replaceChildren(...res.slice(0, lib.limit).map(termCard));
    more.style.display = res.length > lib.limit ? 'flex' : 'none';
  }
  draw();
}
function termCard(t) {
  const hide = !S.showMean;
  const mean = el('div', { class: 'mean' + (hide ? ' hidden-mean' : ''), title: hide ? 'اضغط للإظهار' : '', onclick: e => e.currentTarget.classList.remove('hidden-mean') },
    el('div', { class: 'en' }, t.meaningEn), el('div', {}, t.meaningAr));
  const exs = (t.examples && t.examples.length ? t.examples : (t.example ? [{ term: t.example, meaningEn: t.exampleMeaningEn, meaningAr: t.exampleMeaningAr, audioId: null }] : []));
  return el('article', { class: 'card term cat-' + t.category },
    el('div', { class: 'row' }, el('span', { class: 't' }, t.term), el('span', { class: 'sp' }), playBtn(t.audioId)),
    el('div', { class: 'row' }, el('span', { class: 'tag' }, CAT_AR[t.category] || t.category), el('span', { class: 'tag' }, 'ص ' + (t.pdfPages || []).join('، ')), el('span', { class: 'tag' }, t.chapters.map(c => c.replace('ch', 'ف')).join(' · '))),
    mean, t.breakdown ? el('div', { class: 'en muted' }, t.breakdown) : null,
    S.showEx ? exs.map(e => el('div', { class: 'ex' }, el('div', { class: 'row' }, el('b', { class: 'en' }, e.term), el('span', { class: 'sp' }), e.audioId ? playBtn(e.audioId) : null), el('div', { class: 'en' }, e.meaningEn), el('div', {}, e.meaningAr))) : null);
}

/* Tests hub */
const cfg = { dia: new Set(), n: 15 };
function tests(app) {
  app.append(el('h1', {}, 'الاختبارات'));
  if (S.session) app.append(el('div', { class: 'card' }, el('b', {}, 'اختبار غير مكتمل: ' + S.session.title), ' ', el('a', { class: 'btn pri sm', href: '#/quiz' }, 'متابعة')));
  const nSel = el('select', { onchange: e => cfg.n = +e.target.value }, [10, 15, 25, 50, 0].map(n => el('option', { value: n, selected: cfg.n === n }, n ? n + ' سؤال' : 'الكل')));
  const dchips = el('div', { class: 'row' }, D.diagrams.map(d => el('button', { class: 'chip' + (cfg.dia.has(d.id) ? ' on' : ''), onclick: e => { cfg.dia.has(d.id) ? cfg.dia.delete(d.id) : cfg.dia.add(d.id); e.target.classList.toggle('on'); } }, d.nameAr)));
  app.append(el('div', { class: 'card', style: 'margin-top:12px' }, el('div', { class: 'row' }, el('b', {}, 'عدد الأسئلة'), nSel), el('div', { class: 'muted', style: 'margin:10px 0 6px' }, 'الأجهزة لاختبارات الصور (بدون اختيار = الكل):'), dchips));
  const mk = (k, desc) => el('button', { class: 'card', style: 'text-align:start;cursor:pointer;font:inherit;color:inherit', onclick: () => startQuiz(k) }, el('b', {}, TESTS[k]), el('div', { class: 'muted' }, desc));
  app.append(el('h2', {}, 'المصطلحات والصور'), el('div', { class: 'grid cols-2' },
    mk('listen', 'اسمع النطق واختر المصطلح الصحيح'), mk('imgmcq', 'رقم على رسم غير مسمّى — اختر الاسم (تكبير وتحريك)'),
    mk('imgwrite', 'اكتب اسم التركيب المرقّم'), mk('label', 'اضغط على التركيب المطلوب في الرسم')),
    el('h2', {}, 'الاختصارات (75)'), el('div', { class: 'grid g2' },
      mk('abA', 'اختر المعنى الصحيح للاختصار'), mk('abB', 'اختر الاختصار الصحيح للمعنى'), mk('abC', 'اكتب المصطلح الكامل'), mk('abD', 'اكتب الاختصار (كل صيغه مقبولة)'),
      mk('abE', 'اسمع الاختصار واختر معناه'), mk('abF', 'اختصارات متعددة المعاني (CCU, CP, ER, IM…) وصيغ مختلفة (BP/B/P…)')));
}

/* ---------- question builders ---------- */
const pick4 = (correct, pool) => shuffle([correct, ...shuffle(uniq(pool.filter(x => x !== correct))).slice(0, 3)]);
const diaItems = () => { const ids = cfg.dia.size ? cfg.dia : new Set(D.diagrams.map(d => d.id)); return D.diagrams.filter(d => ids.has(d.id)).flatMap(d => d.items.map(it => ({ d, it }))); };
function build(type) {
  let qs = [];
  if (type === 'listen') {
    const pool = D.terms.filter(t => t.category !== 'abbreviation' && t.audioId && t.term.length > 2);
    qs = shuffle(pool).map(t => { const sib = pool.filter(x => x.category === t.category && norm(x.term) !== norm(t.term)).map(x => x.term); return { key: 'l:' + t.id, type, kind: 'mcq', audio: t.audioId, prompt: 'استمع ثم اختر المصطلح الصحيح', options: pick4(t.term, sib), answer: t.term, info: `${t.term} — ${t.meaningEn} | ${t.meaningAr}` }; });
  } else if (type === 'imgmcq' || type === 'imgwrite' || type === 'label') {
    qs = shuffle(diaItems()).map(({ d, it }) => {
      const base = { key: `${type}:${d.id}:${it.num}`, type, dia: d.id, num: it.num, audio: it.audioId, info: `${it.label} — ${it.meaningEn} | ${it.meaningAr}` };
      if (type === 'imgmcq') return { ...base, kind: 'mcq', badge: true, prompt: `ما اسم التركيب رقم ${it.num} في «${d.nameAr}»؟`, options: pick4(it.label, d.items.map(x => x.label).concat(D.diagrams.flatMap(x => x.items.map(y => y.label)))), answer: it.label };
      if (type === 'imgwrite') return { ...base, kind: 'text', badge: true, prompt: `اكتب اسم التركيب رقم ${it.num} في «${d.nameAr}»`, accept: uniq([it.label, ...(it.alternatives || [])]).map(flat), answer: it.label, ltr: true };
      return { ...base, kind: 'click', prompt: `اضغط على: ${it.label}`, sub: it.meaningAr, tx: it.targetX, ty: it.targetY, rad: Math.max(8, it.hitRadius || 9), answer: it.label };
    });
  } else if (type.startsWith('ab')) {
    const A = D.abbrs;
    const allMeans = uniq(A.flatMap(a => a.fullTerms));
    const allAbbr = uniq(A.map(a => a.abbreviation));
    if (type === 'abA') qs = A.map(a => ({ key: 'A:' + a.id, type, kind: 'mcq', prompt: `ما معنى الاختصار: ${a.abbreviation}؟`, big: a.abbreviation, audio: a.abbrAudioId, options: pick4(a.fullTermDisplay, A.map(x => x.fullTermDisplay)), answer: a.fullTermDisplay, info: `${a.abbreviation} = ${a.fullTermDisplay} | ${a.meaningAr}` }));
    if (type === 'abB') qs = A.map(a => ({ key: 'B:' + a.id, type, kind: 'mcq', prompt: `ما الاختصار الصحيح لـ: ${a.fullTermDisplay}؟ (${a.meaningAr})`, audio: a.fullAudioId, options: pick4(a.abbreviation, allAbbr), answer: a.abbreviation, info: `${a.abbreviation} = ${a.fullTermDisplay}` }));
    if (type === 'abC') qs = A.map(a => ({ key: 'C:' + a.id, type, kind: 'text', ltr: true, prompt: `اكتب المصطلح الكامل للاختصار: ${a.abbreviation}`, big: a.abbreviation, audio: a.abbrAudioId, accept: a.fullTerms.map(flat), answer: a.fullTermDisplay, info: `${a.abbreviation} = ${a.fullTermDisplay} | ${a.meaningAr}` }));
    if (type === 'abD') qs = A.map(a => ({ key: 'D:' + a.id, type, kind: 'text', ltr: true, prompt: `اكتب الاختصار لـ: ${a.fullTermDisplay} (${a.meaningAr})`, audio: a.fullAudioId, accept: a.variants.map(flat), answer: a.abbreviation, info: `الصيغ المقبولة: ${a.variants.join('، ')}` }));
    if (type === 'abE') qs = A.map(a => ({ key: 'E:' + a.id, type, kind: 'mcq', autoplay: true, prompt: 'استمع إلى الاختصار واختر معناه', audio: a.abbrAudioId, options: pick4(a.fullTermDisplay, A.map(x => x.fullTermDisplay)), answer: a.fullTermDisplay, info: `${a.abbreviation} = ${a.fullTermDisplay} | ${a.meaningAr}` }));
    if (type === 'abF') {
      qs = A.filter(a => a.multiMeaning).map(a => ({ key: 'Fm:' + a.id, type, kind: 'multi', prompt: `اختر كل المعاني الصحيحة للاختصار: ${a.abbreviation}`, big: a.abbreviation, audio: a.abbrAudioId, options: shuffle([...a.fullTerms, ...shuffle(allMeans.filter(m => !a.fullTerms.includes(m))).slice(0, 4 - Math.min(a.fullTerms.length, 3) + 1)]), answers: a.fullTerms, info: `${a.abbreviation} = ${a.fullTerms.join(' / ')}` }));
      qs = qs.concat(A.filter(a => a.variants.length > 1).map(a => ({ key: 'Fv:' + a.id, type, kind: 'multi', ltr: true, prompt: `اختر كل صيغ الاختصار الصحيحة لـ: ${a.fullTermDisplay}`, audio: a.fullAudioId, options: shuffle([...a.variants, ...shuffle(allAbbr.filter(x => !a.variants.includes(x) && !a.abbreviation.includes(x))).slice(0, 3)]), answers: a.variants, info: `الصيغ: ${a.abbreviation}` })));
    }
  }
  qs = shuffle(qs);
  return cfg.n && type !== 'abF' ? qs.slice(0, cfg.n) : qs;
}
function startQuiz(type) {
  const qs = build(type);
  if (!qs.length) return toast('لا توجد أسئلة');
  S.session = { type, title: TESTS[type], qs, i: 0, score: 0, res: [] }; save(); location.hash = '#/quiz';
}

/* ---------- image stage with zoom/pan ---------- */
function stage(q, onClickPct) {
  const d = D.diagrams.find(x => x.id === q.dia);
  const inner = el('div', { class: 'inner' }, el('img', { src: d.unlabeledImg, alt: `رسم ${d.nameAr} بدون تسميات`, width: d.width, height: d.height, draggable: 'false' }));
  const box = el('div', { class: 'stage', style: `aspect-ratio:${d.width}/${d.height};width:min(100%,calc(56vh * ${d.width / d.height}))` }, inner);
  let sc = 1, tx = 0, ty = 0;
  const apply = () => { const w = box.clientWidth, h = box.clientHeight; sc = Math.min(6, Math.max(1, sc)); tx = Math.min(0, Math.max(w - w * sc, tx)); ty = Math.min(0, Math.max(h - h * sc, ty)); inner.style.transform = `translate(${tx}px,${ty}px) scale(${sc})`; };
  const zoomAt = (f, cx, cy) => { const ns = Math.min(6, Math.max(1, sc * f)); tx = cx - (cx - tx) * ns / sc; ty = cy - (cy - ty) * ns / sc; sc = ns; apply(); };
  const ctr = f => zoomAt(f, box.clientWidth / 2, box.clientHeight / 2);
  box.append(el('div', { class: 'zoom' }, el('button', { type: 'button', 'aria-label': 'تكبير', onclick: e => { e.stopPropagation(); ctr(1.4); } }, '+'), el('button', { type: 'button', 'aria-label': 'تصغير', onclick: e => { e.stopPropagation(); ctr(1 / 1.4); } }, '−'), el('button', { type: 'button', 'aria-label': 'إعادة', onclick: e => { e.stopPropagation(); sc = 1; tx = ty = 0; apply(); } }, '⟲')));
  box.addEventListener('wheel', e => { e.preventDefault(); const r = box.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const ptrs = new Map(); let moved = 0, pd = 0;
  box.addEventListener('pointerdown', e => { if (e.target.closest('.zoom')) return; box.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pd = ptrs.size === 2 ? Math.hypot(...[...ptrs.values()].reduce((a, p) => [a[0] - p[0], a[1] - p[1]], [0, 0])) : 0; });
  box.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return; const p = ptrs.get(e.pointerId);
    if (ptrs.size === 1) { tx += e.clientX - p[0]; ty += e.clientY - p[1]; moved += Math.abs(e.clientX - p[0]) + Math.abs(e.clientY - p[1]); ptrs.set(e.pointerId, [e.clientX, e.clientY]); apply(); }
    else { ptrs.set(e.pointerId, [e.clientX, e.clientY]); const v = [...ptrs.values()]; const nd = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); if (pd) { const r = box.getBoundingClientRect(); zoomAt(nd / pd, (v[0][0] + v[1][0]) / 2 - r.left, (v[0][1] + v[1][1]) / 2 - r.top); } pd = nd; moved += 10; }
  });
  const end = e => { if (!ptrs.has(e.pointerId)) return; const wasSingle = ptrs.size === 1; ptrs.delete(e.pointerId); if (wasSingle && moved < 6 && onClickPct && e.type === 'pointerup') { const r = inner.getBoundingClientRect(); onClickPct((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); } };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  const addBadge = (it, me) => inner.append(el('div', { class: 'badge' + (me ? ' me' : ''), style: `left:${it.badgeX}%;top:${it.badgeY}%` }, String(it.num)));
  const addPin = (x, y, cls) => inner.append(el('div', { class: 'pin ' + cls, style: `left:${x}%;top:${y}%` }));
  return { box, d, addBadge, addPin };
}

/* ---------- quiz player ---------- */
function record(q, ok) {
  const st = (S.stats[q.type] = S.stats[q.type] || { c: 0, w: 0 }); ok ? st.c++ : st.w++;
  if (!ok) S.mistakes[q.key] = { q, locked: false, wrong: ((S.mistakes[q.key] || {}).wrong || 0) + 1 };
  else if (S.mistakes[q.key] && S.session && S.session.type === 'review') S.mistakes[q.key].locked = true;
}
function quiz(app) {
  const s = S.session;
  if (!s) { app.append(el('h1', {}, 'لا يوجد اختبار نشط'), el('a', { class: 'btn pri', href: '#/tests' }, 'اختر اختبارًا')); return; }
  if (s.i >= s.qs.length) return finish(app, s);
  const q = s.qs[s.i];
  app.append(el('div', { class: 'q-head' }, el('b', {}, s.title), el('span', { class: 'sp' }), el('span', { class: 'tag', dir: 'ltr' }, `${s.i + 1} / ${s.qs.length}`), el('span', { class: 'tag' }, `✓ ${s.score}`), el('a', { class: 'btn sm', href: '#/tests' }, 'خروج وحفظ')),
    el('div', { class: 'bar' }, el('i', { style: `width:${Math.max(3, s.i / s.qs.length * 100)}%` })));
  const card = el('div', { class: 'card', style: 'margin-top:14px' }); app.append(card);
  let done = false;
  const fbBox = el('div');
  const finishQ = (ok, extra) => {
    if (done) return; done = true; s.res[s.i] = ok; if (ok) s.score++;
    record(q, ok); save();
    fbBox.replaceChildren(el('div', { class: 'fb ' + (ok ? 'ok' : 'no') }, el('b', {}, ok ? '✓ إجابة صحيحة' : '✗ إجابة خاطئة'), extra || null, el('div', { class: 'det en' }, q.info || q.answer)));
    fbBox.append(el('div', { style: 'margin-top:12px' }, el('button', { class: 'btn pri', autofocus: true, onclick: () => { s.i++; save(); go(); } }, s.i + 1 >= s.qs.length ? 'النتيجة' : 'السؤال التالي')));
    if (q.type !== 'listen' && q.audio && !q.autoplay) speak(q.audio);
  };
  card.append(el('div', { class: 'row' }, el('div', { class: 'big', style: 'flex:1' }, q.prompt), q.audio ? playBtn(q.audio) : null));
  if (q.big) card.append(el('div', { class: 'en', style: 'font-size:2.2rem;font-weight:700;margin:8px 0;text-align:center' }, q.big));
  if (q.sub) card.append(el('div', { class: 'muted' }, q.sub));
  if (q.audio && (q.autoplay || q.type === 'listen')) setTimeout(() => speak(q.audio), 250);
  if (q.dia && q.kind !== 'click') {
    const st = stage(q); const d = st.d; d.items.forEach(it => st.addBadge(it, it.num === q.num)); card.append(st.box);
  }
  if (q.kind === 'mcq') {
    const btns = q.options.map(o => el('button', { class: 'opt' + (/[\u0600-\u06FF]/.test(o) ? ' ar' : ''), type: 'button', onclick: () => { btns.forEach(b => { b.disabled = true; if (b.dataset.v === q.answer) b.classList.add('ok'); }); const ok = o === q.answer; if (!ok) btns.find(b => b.dataset.v === o).classList.add('no'); finishQ(ok); }, 'data-v': o }, o));
    card.append(el('div', { class: 'opts' }, btns));
  } else if (q.kind === 'multi') {
    const sel = new Set(); const btns = q.options.map(o => el('button', { class: 'opt', type: 'button', 'aria-pressed': 'false', onclick: e => { if (done) return; sel.has(o) ? sel.delete(o) : sel.add(o); e.currentTarget.classList.toggle('sel'); e.currentTarget.setAttribute('aria-pressed', sel.has(o)); } }, o));
    card.append(el('div', { class: 'opts' }, btns), el('div', { style: 'margin-top:12px' }, el('button', { class: 'btn dark', onclick: () => { if (done) return; const ans = new Set(q.answers); const ok = sel.size === ans.size && [...sel].every(x => ans.has(x)); btns.forEach((b, i) => { b.disabled = true; b.classList.remove('sel'); const o = q.options[i]; if (ans.has(o)) b.classList.add('ok'); else if (sel.has(o)) b.classList.add('no'); }); finishQ(ok); } }, 'تحقق')));
  } else if (q.kind === 'text') {
    const inp = el('input', { type: 'text', dir: q.ltr ? 'ltr' : 'auto', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'اكتب إجابتك…', style: 'width:100%;max-width:420px', 'aria-label': 'إجابتك' });
    const chk = () => { if (done) return; const v = flat(inp.value); if (!v) return; inp.disabled = true; finishQ(q.accept.includes(v)); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') chk(); });
    card.append(el('div', { class: 'row', style: 'margin-top:14px' }, inp, el('button', { class: 'btn dark', onclick: chk }, 'تحقق'), el('button', { class: 'btn', onclick: () => { if (!done) { inp.disabled = true; finishQ(false); } } }, 'لا أعرف')));
    setTimeout(() => inp.focus(), 50);
  } else if (q.kind === 'click') {
    let st; st = stage(q, (x, y) => { if (done) return; const ok = Math.hypot(x - q.tx, y - q.ty) <= q.rad; st.addPin(x, y, ok ? 'good' : 'bad'); if (!ok) st.addPin(q.tx, q.ty, 'target'); finishQ(ok); });
    card.append(el('div', { class: 'muted' }, 'اضغط على الرسم (يمكنك التكبير والتحريك).'), st.box);
  }
  card.append(fbBox);
}
function finish(app, s) {
  const pct = Math.round(s.score / s.qs.length * 100);
  const wrong = s.qs.filter((_, i) => s.res[i] === false).length;
  app.append(el('h1', {}, 'انتهى الاختبار'), el('div', { class: 'card stat' }, el('b', {}, `${pct}%`), el('span', {}, `${s.score} صحيحة من ${s.qs.length} — ${wrong} خاطئة`)),
    el('div', { class: 'row', style: 'margin-top:14px' }, el('a', { class: 'btn pri', href: '#/tests', onclick: () => { S.session = null; save(); } }, 'اختبارات أخرى'), wrong ? el('a', { class: 'btn', href: '#/mistakes', onclick: () => { S.session = null; save(); } }, 'راجع أخطاءك') : null));
  S.session = null; save();
}

/* ---------- mistakes ---------- */
function mistakes(app) {
  const all = Object.values(S.mistakes); const open = all.filter(m => !m.locked), locked = all.filter(m => m.locked);
  app.append(el('h1', {}, 'مراجعة الأخطاء'), el('p', { class: 'muted' }, 'كل الأخطاء من كل الاختبارات هنا. عند الإجابة الصحيحة في المراجعة تُقفل الإجابة ولا يمكن تغييرها.'));
  app.append(el('div', { class: 'row' }, el('button', { class: 'btn pri', disabled: !open.length, onclick: () => { S.session = { type: 'review', title: 'مراجعة الأخطاء', qs: shuffle(open.map(m => m.q)), i: 0, score: 0, res: [] }; save(); location.hash = '#/quiz'; } }, `ابدأ مراجعة (${open.length})`), el('span', { class: 'tag' }, `محلولة ومقفلة: ${locked.length}`)));
  const row = m => el('div', { class: 'rev-item' + (m.locked ? ' locked' : '') }, el('div', {}, el('div', {}, m.q.prompt), el('div', { class: 'en muted' }, (m.locked ? '🔒 ' : '') + (m.q.info || m.q.answer)), el('span', { class: 'tag' }, TESTS[m.q.type] || m.q.type + ' · أخطأت ' + m.wrong)), m.q.audio ? playBtn(m.q.audio) : null);
  if (open.length) app.append(el('h2', {}, 'تحتاج مراجعة'), el('div', { class: 'card' }, open.map(row)));
  if (locked.length) app.append(el('h2', {}, 'محلولة (مقفلة)'), el('div', { class: 'card' }, locked.map(row)));
  if (!all.length) app.append(el('div', { class: 'card', style: 'margin-top:14px' }, 'لا توجد أخطاء بعد 👏'));
}

/* ---------- progress ---------- */
function progress(app) {
  app.append(el('h1', {}, 'تقدّمي'));
  const rows = Object.entries(TESTS).map(([k, t]) => { const s = S.stats[k] || { c: 0, w: 0 }; const n = s.c + s.w; return el('div', { class: 'card' }, el('b', {}, t), el('div', { class: 'bar', style: 'margin:8px 0' }, el('i', { style: `width:${n ? s.c / n * 100 : 0}%` })), el('div', { class: 'muted' }, n ? `${s.c} صحيحة · ${s.w} خاطئة · ${Math.round(s.c / n * 100)}%` : 'لم تبدأ بعد')); });
  const tc = Object.values(S.stats).reduce((a, s) => a + s.c, 0), tw = Object.values(S.stats).reduce((a, s) => a + s.w, 0);
  app.append(el('div', { class: 'grid g3' }, stat(tc + tw, 'إجمالي الأسئلة'), stat(tc + tw ? Math.round(tc / (tc + tw) * 100) + '%' : '—', 'الدقة'), stat(Object.values(S.mistakes).filter(m => !m.locked).length, 'أخطاء مفتوحة')), el('h2', {}, 'حسب نوع الاختبار'), el('div', { class: 'grid g2' }, rows));
}

/* ---------- settings ---------- */
function settings(app) {
  app.append(el('h1', {}, 'الإعدادات'), el('h2', {}, 'الصوت'));
  const box = el('div', { class: 'grid cols-2' });
  const paint = () => box.replaceChildren(...VOICES.map(v => el('div', { class: 'card row voice-card' }, el('label', { class: 'row', style: 'flex:1;cursor:pointer;min-width:0' }, el('input', { type: 'radio', name: 'v', checked: S.voice === v.id, onchange: () => { S.voice = v.id; save(); } }), el('div', { class: 'v-lbl' }, el('span', {}, v.ar), el('small', { class: 'en muted' }, v.en))), el('button', { class: 'play', type: 'button', 'aria-label': 'تجربة الصوت', onclick: () => { player.src = `assets/audio/${v.id}/cephalic.mp3`; player.play().catch(() => { }); } }, '▶'))));
  paint();
  app.append(box, el('h2', {}, 'المظهر'), el('div', { class: 'row' }, ['light', 'dark'].map(t => el('button', { class: 'chip' + (S.theme === t ? ' on' : ''), onclick: () => { S.theme = t; save(); applyTheme(); go(); } }, t === 'light' ? 'فاتح' : 'داكن'))),
    el('h2', {}, 'البيانات'), el('p', { class: 'muted' }, 'التقدم محفوظ في هذا المتصفح فقط. لا حسابات ولا إرسال بيانات.'), el('button', { class: 'btn', onclick: () => { if (confirm('حذف كل التقدم والأخطاء؟')) { localStorage.removeItem(KEY); S = defState(); applyTheme(); toast('تم الحذف'); go(); } } }, 'إعادة ضبط التقدم'),
    el('h2', {}, 'عن الموقع'), el('p', { class: 'muted' }, 'مرجع المحتوى: Medical Terminology: A Short Course (Chabner, الطبعة الثامنة) — الفصول 1–5 ورسومات الأجهزة والاختصارات. أرقام الصفحات هي أرقام صفحات ملف PDF. الكتاب الأصلي غير منشور هنا.'));
}

/* ---------- boot ---------- */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
load().then(go).catch(() => { $('#app').replaceChildren(el('div', { class: 'card' }, el('h1', {}, 'تعذّر تحميل البيانات'), el('p', {}, 'تحقق من الاتصال ثم أعد تحميل الصفحة.'), el('button', { class: 'btn pri', onclick: () => location.reload() }, 'إعادة التحميل'))); });
})();
