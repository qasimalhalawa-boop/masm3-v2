/* Masm3 Persistent Local Store (localStorage) */
const Masm3Store = (() => {
  const KEY = 'masm3_state_v1';

  const DEFAULT_STATE = {
    theme: 'light',
    voice: 'us_male',
    lastChapters: ['ch1'],
    lastDiagrams: ['cardiovascular'],
    lastListeningCount: 'all',
    showHandwrittenNotes: true,
    practiced: {},      // id -> { right: n, wrong: n, last: ts, chapter: str, type: str }
    mistakes: {},       // key -> { id, term, question, studentAnswer, correctAnswer, meaningEn, meaningAr, chapter, pdfPage, testType, count, audioId, diagramId, ts }
    history: [],        // [{ testType, title, score, total, pct, date, chapters }]
    activeQuiz: null,   // serialized state to resume unfinished quiz
  };

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return Object.assign(structuredClone(DEFAULT_STATE), parsed);
    } catch (e) {
      return structuredClone(DEFAULT_STATE);
    }
  }

  let state = load();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      // Storage quota fallback silently ignored
    }
  }

  function recordAttempt(itemKey, isCorrect, meta = {}) {
    if (!state.practiced[itemKey]) {
      state.practiced[itemKey] = { right: 0, wrong: 0, last: Date.now(), chapter: meta.chapter || '', system: meta.system || '', type: meta.testType || '' };
    }
    const rec = state.practiced[itemKey];
    if (isCorrect) rec.right += 1;
    else rec.wrong += 1;
    rec.last = Date.now();
    if (meta.chapter) rec.chapter = meta.chapter;
    if (meta.system) rec.system = meta.system;
    if (meta.testType) rec.type = meta.testType;

    if (!isCorrect && meta.term) {
      const mKey = `${meta.testType || 'quiz'}::${meta.term}::${meta.question || ''}`.slice(0, 180);
      if (!state.mistakes[mKey]) {
        state.mistakes[mKey] = {
          key: mKey,
          termId: itemKey,
          term: meta.term,
          question: meta.question || '',
          studentAnswer: meta.studentAnswer || '',
          correctAnswer: meta.correctAnswer || '',
          meaningEn: meta.meaningEn || '',
          meaningAr: meta.meaningAr || '',
          chapter: meta.chapter || '',
          pdfPage: meta.pdfPage || '',
          testType: meta.testType || 'listening',
          audioId: meta.audioId || '',
          diagramId: meta.diagramId || '',
          count: 0,
          ts: Date.now(),
        };
      }
      state.mistakes[mKey].count += 1;
      state.mistakes[mKey].studentAnswer = meta.studentAnswer || '';
      state.mistakes[mKey].ts = Date.now();
    }
    save();
  }

  function addHistory(entry) {
    state.history.unshift({
      ...entry,
      date: new Date().toISOString(),
    });
    if (state.history.length > 60) state.history = state.history.slice(0, 60);
    save();
  }

  function removeMistake(mKey) {
    delete state.mistakes[mKey];
    save();
  }

  function clearMistakes() {
    state.mistakes = {};
    save();
  }

  function setActiveQuiz(payload) {
    state.activeQuiz = payload ? { ...payload, updatedAt: Date.now() } : null;
    save();
  }

  function resetAll() {
    const keepTheme = state.theme;
    const keepVoice = state.voice;
    state = structuredClone(DEFAULT_STATE);
    state.theme = keepTheme;
    state.voice = keepVoice;
    save();
  }

  return {
    get: () => state,
    set: (patch) => { Object.assign(state, patch); save(); },
    save,
    recordAttempt,
    addHistory,
    removeMistake,
    clearMistakes,
    setActiveQuiz,
    resetAll,
  };
})();
