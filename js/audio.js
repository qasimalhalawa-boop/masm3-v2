/* Masm3 Four-Voice Neural Audio Engine (Safari / iOS compatible) */
const Masm3Audio = (() => {
  const VOICES = [
    { id: 'us_male', labelEn: 'American English – Male', labelAr: 'أمريكي – صوت رجالي', short: 'US · M' },
    { id: 'us_female', labelEn: 'American English – Female', labelAr: 'أمريكي – صوت نسائي', short: 'US · F' },
    { id: 'uk_male', labelEn: 'British English (London) – Male', labelAr: 'بريطاني (لندن) – صوت رجالي', short: 'UK · M' },
    { id: 'uk_female', labelEn: 'British English (London) – Female', labelAr: 'بريطاني (لندن) – صوت نسائي', short: 'UK · F' },
  ];

  // Single reusable HTMLAudioElement keeps Safari iOS happy across replays
  const player = new Audio();
  player.preload = 'auto';
  player.setAttribute('playsinline', '');
  let activeBtn = null;
  let lastUrl = '';

  function getVoiceInfo(id) {
    return VOICES.find(v => v.id === id) || VOICES[0];
  }

  function clearActiveBtn() {
    if (activeBtn) {
      activeBtn.classList.remove('playing');
      activeBtn = null;
    }
  }

  player.addEventListener('ended', clearActiveBtn);
  player.addEventListener('error', () => {
    clearActiveBtn();
    if (window.Masm3UI && window.Masm3UI.toast) {
      window.Masm3UI.toast('تعذر تشغيل التسجيل الصوتي حالياً. تأكد من الاتصال أول مرة أو جرّب إعادة التحميل.');
    }
  });

  function play(audioId, opts = {}) {
    if (!audioId) return Promise.resolve();
    const voice = opts.voice || Masm3Store.get().voice || 'us_male';
    const url = `assets/audio/${voice}/${audioId}.mp3`;
    const btn = opts.button || null;

    try {
      clearActiveBtn();
      if (btn) {
        activeBtn = btn;
        btn.classList.add('playing');
      }
      if (lastUrl !== url) {
        player.src = url;
        lastUrl = url;
      } else {
        player.currentTime = 0;
      }
      const p = player.play();
      if (p && typeof p.catch === 'function') {
        return p.catch((err) => {
          clearActiveBtn();
          console.warn('Audio play interrupted:', err);
        });
      }
      return Promise.resolve();
    } catch (e) {
      clearActiveBtn();
      return Promise.resolve();
    }
  }

  function stop() {
    try {
      player.pause();
      player.currentTime = 0;
    } catch (_) {}
    clearActiveBtn();
  }

  return {
    VOICES,
    getVoiceInfo,
    play,
    stop,
  };
})();
