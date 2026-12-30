import {scopeLabels,variantLabel} from './atlas.js';
import { fetchPhrases, fetchRecordings, submitRecording } from './api.js';
import { createPickerMap, createWorldMap } from './map.js';
import { MAX_AUDIO_BYTES, VoiceRecorder, isRecordingSupported } from './recorder.js';

const CITY_PRESETS = [
  { city: 'Харків', country: 'Україна', lat: 50, lng: 36.23, language: 'uk-UA' },
  { city: 'Київ', country: 'Україна', lat: 50.4501, lng: 30.5234, language: 'uk-UA' },
  { city: 'Львів', country: 'Україна', lat: 49.8397, lng: 24.0297, language: 'uk-UA' },
  { city: 'Ужгород', country: 'Україна', lat: 48.6208, lng: 22.2879, language: 'uk-UA' },
  { city: 'Варшава', country: 'Польща', lat: 52.2297, lng: 21.0122, language: 'pl-PL' },
  { city: 'Лондон', country: 'Велика Британія', lat: 51.5074, lng: -0.1278, language: 'en-GB' },
  { city: 'Нью-Йорк', country: 'США', lat: 40.7128, lng: -74.006, language: 'en-US' },
];

const BASE_WAVE = [24, 38, 55, 42, 68, 82, 46, 60, 90, 72, 50, 84, 62, 40, 76, 88, 54, 44, 66, 36, 52, 28];

const state = {
  phrases: [],
  activePhraseKey: 'good_morning',
  recordings: [],
  translations: [],
  filtered: [],
  selectedId: null,
  searchQuery: '',
  isPlaying: false,
  audioEl: null,
  audioCtx: null,
  analyser: null,
  waveRaf: 0,
  pickerMap: null,
  pickedLat: 50.4501,
  pickedLng: 30.5234,
  recorder: null,
  clip: null,
};

const el = {
  statusPill: document.getElementById('api-status-pill'),
  statusText: document.getElementById('api-status-text'),
  phraseChips: document.getElementById('phrase-chips'),
  filterInput: document.getElementById('phrase-filter-input'),
  mapContainer: document.getElementById('world-map'),
  mapCountBadge: document.getElementById('map-count-badge'),
  cityStrip: document.getElementById('city-strip'),
  panelContent: document.getElementById('panel-content'),
  panelEmpty: document.getElementById('panel-empty'),
  inspMeta: document.getElementById('insp-meta'),
  inspCity: document.getElementById('insp-city'),
  inspDialect: document.getElementById('insp-dialect'),
  inspSource: document.getElementById('insp-source'),
  inspPhrase: document.getElementById('insp-phrase'),
  inspPhonetic: document.getElementById('insp-phonetic'),
  inspSpeaker: document.getElementById('insp-speaker'),
  waveformBars: document.getElementById('waveform-bars'),
  playBtn: document.getElementById('play-voice-btn'),
  playLabel: document.getElementById('play-btn-label'),
  audioStatus: document.getElementById('audio-status'),
  modal: document.getElementById('add-voice-modal'),
  openModalBtn: document.getElementById('open-add-modal-btn'),
  emptyAddBtn: document.getElementById('empty-add-btn'),
  closeModalBtn: document.getElementById('close-modal-btn'),
  cancelModalBtn: document.getElementById('cancel-modal-btn'),
  form: document.getElementById('add-voice-form'),
  mPhrase: document.getElementById('m-phrase'),
  mPhraseText: document.getElementById('m-phrase-text'),
  mCity: document.getElementById('m-city'),
  mCountry: document.getElementById('m-country'),
  mLanguage: document.getElementById('m-language'),
  mDialect: document.getElementById('m-dialect'),
  mSpeaker: document.getElementById('m-speaker'),
  presetCities: document.getElementById('preset-cities'),
  pickerMapEl: document.getElementById('picker-map'),
  recStartBtn: document.getElementById('rec-start-btn'),
  recStopBtn: document.getElementById('rec-stop-btn'),
  recTimer: document.getElementById('rec-timer'),
  recFileInput: document.getElementById('rec-file-input'),
  micMeter: document.getElementById('mic-meter'),
  micMeterFill: document.getElementById('mic-meter-fill'),
  recPreviewWrap: document.getElementById('rec-preview-wrap'),
  recPreviewAudio: document.getElementById('rec-preview-audio'),
  recMeta: document.getElementById('rec-meta'),
  formError: document.getElementById('form-error'),
  formSuccess: document.getElementById('form-success'),
  submitBtn: document.getElementById('submit-voice-btn'),
};

let continuous = false;
const sequence = document.getElementById('sequence');
sequence.onclick = () => {
  if (continuous) { stopPlayback(); return; }
  if (!state.filtered.length) return;
  stopPlayback();
  continuous = true;
  sequence.textContent = 'Зупинити всі';
  togglePlay();
};

const worldMap = createWorldMap(el.mapContainer, (rec) => {
  selectRecording(rec.id);
});

function initWaveformBars() {
  el.waveformBars.innerHTML = '';
  BASE_WAVE.forEach((h) => {
    const bar = document.createElement('span');
    bar.className = 'wave-bar';
    bar.style.height = `${h}%`;
    el.waveformBars.appendChild(bar);
  });
}

function animateWaveform() {
  const bars = Array.from(el.waveformBars.children);
  if (!state.isPlaying) {
    bars.forEach((bar, i) => {
      bar.classList.remove('active');
      bar.style.height = `${BASE_WAVE[i]}%`;
    });
    return;
  }

  const freqBuffer = state.analyser ? new Uint8Array(state.analyser.frequencyBinCount) : null;

  const tick = (time) => {
    if (!state.isPlaying) return;
    if (state.analyser && freqBuffer) {
      state.analyser.getByteFrequencyData(freqBuffer);
      const step = Math.max(1, Math.floor(freqBuffer.length / bars.length));
      bars.forEach((bar, i) => {
        const val = freqBuffer[Math.min(freqBuffer.length - 1, i * step)] ?? 0;
        bar.classList.add('active');
        bar.style.height = `${Math.max(16, Math.round((val / 255) * 95))}%`;
      });
    } else {
      bars.forEach((bar, i) => {
        const wave = Math.sin(time * 0.011 + i * 0.65) * 0.5 + 0.5;
        const sec = Math.cos(time * 0.007 - i * 0.35) * 0.5 + 0.5;
        bar.classList.add('active');
        bar.style.height = `${Math.round(20 + (wave * 0.6 + sec * 0.4) * 74)}%`;
      });
    }
    state.waveRaf = window.requestAnimationFrame(tick);
  };

  state.waveRaf = window.requestAnimationFrame(tick);
}

function stopPlayback() {
  continuous = false;
  sequence.textContent = 'Слухати всі';
  if (state.audioEl) {
    state.audioEl.onerror = state.audioEl.onended = null;
    state.audioEl.pause();
    state.audioEl.currentTime = 0;
    state.audioEl = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (state.audioCtx) {
    state.audioCtx.close().catch(() => {});
    state.audioCtx = null;
  }
  if (state.waveRaf) {
    window.cancelAnimationFrame(state.waveRaf);
    state.waveRaf = 0;
  }
  state.analyser = null;
  state.isPlaying = false;
  el.playLabel.textContent = 'Слухати';
  animateWaveform();
}

async function togglePlay() {
  const rec = state.filtered.find((r) => r.id === state.selectedId);
  if (!rec) return;

  if (state.isPlaying) {
    stopPlayback();
    el.audioStatus.textContent = 'Зупинено';
    return;
  }

  const audio = new Audio(rec.audioUrl);
  try {
    audio.crossOrigin = 'anonymous';
    state.audioEl = audio;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      state.audioCtx = ctx;
      state.analyser = analyser;
    } catch {
      state.analyser = null;
    }

    audio.onended = () => {
      if (state.audioEl !== audio) return;
      const index = state.filtered.findIndex(r => r.id === rec.id);
      if (continuous && index >= 0 && index + 1 < state.filtered.length) {
        selectRecording(state.filtered[index + 1].id);
        continuous = true;
        sequence.textContent = 'Зупинити всі';
        togglePlay();
        return;
      }
      stopPlayback();
      el.audioStatus.textContent = 'Прослухано';
    };
    audio.onerror = () => {
      if (state.audioEl !== audio) return;
      stopPlayback();
      el.audioStatus.textContent = 'Запис недоступний. Спробуйте ще раз.';
    };

    state.isPlaying = true;
    el.playLabel.textContent = 'Зупинити';
    el.audioStatus.textContent = 'Відтворення...';
    animateWaveform();
    await audio.play();
  } catch {
    if (state.audioEl !== audio) return;
    stopPlayback();
    el.audioStatus.textContent = 'Не вдалося відтворити запис';
  }
}

function renderPhrases() {
  el.phraseChips.innerHTML = '';
  el.mPhrase.innerHTML = '';

  state.phrases.forEach((phrase) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${phrase.id === state.activePhraseKey ? 'active' : ''}`;
    btn.textContent = phrase.labelUk;
    btn.addEventListener('click', () => {
      state.activePhraseKey = phrase.id;
      state.searchQuery = '';
      el.filterInput.value = '';
      renderPhrases();
      loadRecordings();
    });
    el.phraseChips.appendChild(btn);

    const opt = document.createElement('option');
    opt.value = phrase.id;
    opt.textContent = `${phrase.labelUk} (${phrase.labelEn})`;
    el.mPhrase.appendChild(opt);
  });

  el.mPhrase.value = state.activePhraseKey;
}

function applyFilter() {
  const dictionary = document.getElementById('dictionary');
  dictionary.replaceChildren(new Option('Переклади · ' + state.translations.length,''));
  const variants = document.getElementById('variants');
  variants.replaceChildren();
  state.translations.forEach((term,index) => {
    dictionary.add(new Option(variantLabel(term),String(index)));
    const item = document.createElement('button');
    item.className = 'btn-ghost';
    item.textContent = (term.hasAudio ? '▶ ' : '🎙 ') + variantLabel(term);
    item.onclick = () => choose(term);
    variants.append(item);
  });
  function choose(term) {
    const match = state.recordings.find(r => r.id === term.recordingId);
    if (term.hasAudio && match) {
      state.searchQuery = '';
      el.filterInput.value = '';
      applyFilter();
      selectRecording(match.id);
      togglePlay();
    } else {
      openModal();
      el.mLanguage.value = term.language;
      el.mPhraseText.value = term.text;
    }
  }
  dictionary.onchange = () => {
    if (dictionary.value !== '') choose(state.translations[Number(dictionary.value)]);
    dictionary.value = '';
  };
  const q = matchingPhrase(state.searchQuery) ? '' : state.searchQuery.trim().toLowerCase();
  state.filtered = !q
    ? state.recordings
    : state.recordings.filter((r) =>
        [r.city, r.country, r.phraseText, r.dialect || '', r.language]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );

  if (!state.filtered.some((r) => r.id === state.selectedId)) {
    state.selectedId = state.filtered[0]?.id ?? null;
  }

  renderWorkspace();
}

function selectRecording(id) {
  state.selectedId = id;
  renderWorkspace();
  const rec = state.filtered.find((r) => r.id === id);
  worldMap.focusRecording(rec);
}

function renderWorkspace() {
  el.mapCountBadge.textContent = `Точок на карті: ${state.filtered.length}`;
  worldMap.render(state.filtered, state.selectedId);

  el.cityStrip.innerHTML = '';
  state.filtered.forEach((rec) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `city-pill ${rec.id === state.selectedId ? 'active' : ''}`;
    btn.textContent = state.filtered.some(other => other !== rec && other.city === rec.city)
      ? rec.city + ' · ' + (rec.speakerName || rec.language) : rec.city;
    btn.addEventListener('click', () => selectRecording(rec.id));
    el.cityStrip.appendChild(btn);
  });

  const rec = state.filtered.find((r) => r.id === state.selectedId);
  stopPlayback();

  if (!rec) {
    el.panelContent.hidden = true;
    el.panelEmpty.hidden = false;
    return;
  }

  el.panelContent.hidden = false;
  el.panelEmpty.hidden = true;

  const phrase = state.phrases.find((p) => p.id === state.activePhraseKey);
  el.inspMeta.textContent = [scopeLabels[rec.scope], rec.country !== rec.city ? rec.country : '', rec.languageUk].filter(Boolean).join(' · ');
  el.inspCity.textContent = rec.city;
  el.inspDialect.textContent = rec.dialect || rec.languageEn;
  el.inspSource.textContent = phrase
    ? `Фраза: «${phrase.labelUk}» (${phrase.labelEn})`
    : `Фраза: ${rec.phraseKey}`;
  el.inspPhrase.textContent = rec.phraseText;
  const report = document.getElementById('report');
  report.hidden = Boolean(rec.source);
  report.textContent = 'Поскаржитися';
  report.onclick = async () => {
    if (!confirm('Передати запис модератору?')) return;
    const response = await fetch('/api/recordings/' + encodeURIComponent(rec.id) + '/report',
      {method:'POST'}).catch(() => null);
    if (state.selectedId === rec.id) report.textContent = response?.ok ? 'Скаргу надіслано' : 'Повторити скаргу';
  };
  document.getElementById('share').onclick = async () => {
    const link = new URL('/', location.origin);
    link.search = new URLSearchParams({phrase:rec.phraseKey,voice:rec.id});
    try {
      if (navigator.share) await navigator.share({url:link.href});
      else prompt('Скопіюйте посилання', link.href);
    } catch (e) { if (e.name !== 'AbortError') prompt('Скопіюйте посилання', link.href); }
  };
  const credits = document.getElementById('voice-credits');
  credits.replaceChildren();
  if (rec.source) {
    for (const [url, label] of [[rec.source, rec.credit], [rec.licenseUrl, rec.license]]) {
      const link = document.createElement('a');
      link.href = url;
      link.textContent = label;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      credits.append(link, ' · ');
    }
    credits.append(rec.changes || 'Оригінал');
  }

  if (rec.phonetic) {
    el.inspPhonetic.hidden = false;
    el.inspPhonetic.textContent = rec.phonetic;
  } else {
    el.inspPhonetic.hidden = true;
  }

  if (rec.speakerName) {
    el.inspSpeaker.hidden = false;
    el.inspSpeaker.textContent = `Голос: ${rec.speakerName}`;
  } else {
    el.inspSpeaker.hidden = true;
  }

  el.audioStatus.textContent = rec.audioUrl ? 'Реальний запис готовий' : 'Демо-озвучення';
}

let loadVersion = 0;
async function loadRecordings() {
  const version = ++loadVersion;
  stopPlayback();
  const wanted = state.selectedId;
  state.recordings = [];
  state.translations = [];
  applyFilter();
  let data;
  try {
    data = await fetchRecordings(state.activePhraseKey);
  } catch {
    if (version === loadVersion) updateStatusBadge(false);
    return;
  }
  const {recordings, translations} = data;
  if (version !== loadVersion) return;
  state.translations = translations;
  state.selectedId = wanted;
  state.recordings = recordings;
  updateStatusBadge(true);
  applyFilter();
}

function updateStatusBadge(live) {
  el.statusPill.classList.toggle('live', live);
  el.statusText.textContent = live ? 'Spring + MongoDB' : 'Помилка API · Оновити';
}

function setClip(clip) {
  if (state.clip?.url) {
    URL.revokeObjectURL(state.clip.url);
  }
  state.clip = clip;
  if (clip) {
    el.recPreviewAudio.src = clip.url;
    el.recMeta.textContent = `Готово: ${Math.round(clip.blob.size / 1024)} КБ · ${clip.mimeType}`;
    el.recPreviewWrap.hidden = false;
  } else {
    el.recPreviewWrap.hidden = true;
    el.recPreviewAudio.removeAttribute('src');
  }
}

function openModal() {
  el.formError.hidden = true;
  el.formSuccess.hidden = true;
  el.mPhrase.value = state.activePhraseKey;
  el.mPhraseText.value = '';
  el.modal.hidden = false;

  if (!isRecordingSupported()) {
    el.recStartBtn.disabled = true;
  }

  window.setTimeout(() => {
    if (!state.pickerMap) {
      state.pickerMap = createPickerMap(
        el.pickerMapEl,
        state.pickedLat,
        state.pickedLng,
        (lat, lng) => {
          state.pickedLat = lat;
          state.pickedLng = lng;
        }
      );
    }
  }, 40);
}

function closeModal() {
  if (el.submitBtn.disabled) return;
  state.recorder?.cleanup();
  setClip(null);
  document.getElementById('voice-consent').checked = false;
  el.recStartBtn.hidden = false;
  el.recStopBtn.hidden = true;
  el.micMeter.hidden = true;
  if (state.pickerMap) {
    state.pickerMap.destroy();
    state.pickerMap = null;
  }
  el.modal.hidden = true;
}

function initPresets() {
  el.presetCities.innerHTML = '';
  CITY_PRESETS.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'city-pill';
    btn.textContent = p.city;
    btn.addEventListener('click', () => {
      document.getElementById('m-scope').value = 'city';
      el.mCity.value = p.city;
      el.mCountry.value = p.country;
      el.mLanguage.value = p.language;
      state.pickedLat = p.lat;
      state.pickedLng = p.lng;
      state.pickerMap?.setPosition(p.lat, p.lng);
    });
    el.presetCities.appendChild(btn);
  });
}

function matchingPhrase(value) {
  const fold = s => s.trim().toLowerCase().replace(/[.!?…]+$/g, '');
  const query = fold(value);
  if (!query) return null;
  return state.phrases.find(p =>
    [p.labelUk, p.labelEn, ...Object.values(p.words || {}), ...(p.aliases || [])]
      .some(word => fold(word) === query));
}

el.filterInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  const match = matchingPhrase(state.searchQuery);
  if (match && match.id !== state.activePhraseKey) {
    state.activePhraseKey = match.id;
    renderPhrases();
    el.phraseChips.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    loadRecordings();
    return;
  }
  applyFilter();
});

el.playBtn.addEventListener('click', togglePlay);
el.openModalBtn.addEventListener('click', openModal);
el.emptyAddBtn.addEventListener('click', openModal);
el.closeModalBtn.addEventListener('click', closeModal);
el.cancelModalBtn.addEventListener('click', closeModal);

el.recStartBtn.addEventListener('click', async () => {
  el.formError.hidden = true;
  el.formSuccess.hidden = true;

  try {
    const rec = new VoiceRecorder();
    state.recorder = rec;
    rec.onProgress = (ms, level) => {
      el.recTimer.textContent = (ms / 1000).toFixed(1);
      el.micMeterFill.style.width = `${Math.max(8, Math.round(level * 100))}%`;
    };
    rec.onAutoStop = (clip) => {
      el.recStartBtn.hidden = false;
      el.recStopBtn.hidden = true;
      el.micMeter.hidden = true;
      setClip(clip);
    };
    rec.onError = (err) => {
      el.recStartBtn.hidden = false;
      el.recStopBtn.hidden = true;
      el.micMeter.hidden = true;
      el.formError.textContent = err.message;
      el.formError.hidden = false;
    };

    await rec.start();
    el.recStartBtn.hidden = true;
    el.recStopBtn.hidden = false;
    el.micMeter.hidden = false;
    el.recTimer.textContent = '0.0';
  } catch (err) {
    el.formError.textContent = err instanceof Error ? err.message : 'Не вдалося увімкнути мікрофон.';
    el.formError.hidden = false;
  }
});

el.recStopBtn.addEventListener('click', async () => {
  try {
    const clip = await state.recorder?.stop();
    el.recStartBtn.hidden = false;
    el.recStopBtn.hidden = true;
    el.micMeter.hidden = true;
    if (clip) setClip(clip);
  } catch (err) {
    el.recStartBtn.hidden = false;
    el.recStopBtn.hidden = true;
    el.micMeter.hidden = true;
    el.formError.textContent = err instanceof Error ? err.message : 'Помилка зупинки запису.';
    el.formError.hidden = false;
  }
});

el.recFileInput.addEventListener('change', (e) => {
  el.formError.hidden = true;
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > MAX_AUDIO_BYTES) {
    el.formError.textContent = `Файл завеликий (${Math.round(file.size / 1024)} КБ). Максимум — 1 МБ.`;
    el.formError.hidden = false;
    return;
  }
  setClip({
    blob: file,
    mimeType: file.type || 'audio/webm',
    durationMs: null,
    url: URL.createObjectURL(file),
  });
});

el.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.formError.hidden = true;
  el.formSuccess.hidden = true;

  if (!el.mPhraseText.value.trim()) {
    el.formError.textContent = 'Вкажіть, як ця фраза пишеться локально.';
    el.formError.hidden = false;
    return;
  }
  if (!el.mCity.value.trim() || !el.mCountry.value.trim() || !el.mLanguage.value.trim()) {
    el.formError.textContent = 'Заповніть місто, країну та код мови.';
    el.formError.hidden = false;
    return;
  }
  if (!state.clip) {
    el.formError.textContent = 'Запишіть голос із мікрофона або завантажте аудіофайл.';
    el.formError.hidden = false;
    return;
  }

  if (el.submitBtn.disabled) return;
  const consent = document.getElementById('voice-consent');
  if (!consent.checked) {
    el.formError.textContent = 'Підтвердьте згоду на публікацію голосу.';
    el.formError.hidden = false;
    return;
  }
  try {
    localStorage.setItem('atlas.check', '1');
    localStorage.removeItem('atlas.check');
    state.clip.key ??= crypto.randomUUID();
  } catch {
    el.formError.textContent = 'Для збереження ключа видалення потрібні HTTPS та локальне сховище браузера.';
    el.formError.hidden = false;
    return;
  }
  const fd = new FormData();
  fd.append('ownershipKey', state.clip.key);
  fd.append('consent', 'true');
  fd.append('phraseKey', el.mPhrase.value);
  fd.append('phraseText', el.mPhraseText.value.trim());
  fd.append('city', el.mCity.value.trim());
  fd.append('scope', document.getElementById('m-scope').value);
  fd.append('country', el.mCountry.value.trim());
  fd.append('lat', String(state.pickedLat));
  fd.append('lng', String(state.pickedLng));
  fd.append('language', el.mLanguage.value.trim());
  if (el.mDialect.value.trim()) fd.append('dialect', el.mDialect.value.trim());
  if (el.mSpeaker.value.trim()) fd.append('speakerName', el.mSpeaker.value.trim());
  if (state.clip.durationMs) fd.append('durationMs', String(state.clip.durationMs));
  fd.append('audio', state.clip.blob, 'voice.webm');

  try {
    el.submitBtn.disabled = true;
    el.submitBtn.textContent = 'Надсилання...';
    const sentKey = state.clip.key;
    const saved = await submitRecording(fd);
    localStorage.setItem('atlas.own.' + saved.id, JSON.stringify({
      key: sentKey, label: saved.phraseText + ' · ' + saved.city
    }));
    consent.checked = false;
    el.formSuccess.textContent =
      'Дякуємо! Запис надіслано зі статусом pending і зʼявиться на карті після модерації.';
    el.formSuccess.hidden = false;
    el.mPhraseText.value = '';
    el.mDialect.value = '';
    setClip(null);
  } catch (err) {
    el.formError.textContent = err instanceof Error ? err.message : 'Не вдалося надіслати запис.';
    el.formError.hidden = false;
  } finally {
    el.submitBtn.disabled = false;
    el.submitBtn.textContent = 'Надіслати на перевірку';
  }
});

async function bootstrap() {
  initWaveformBars();
  initPresets();
  const { phrases, live } = await fetchPhrases();
  state.phrases = phrases;
  const options = document.getElementById('phrase-options');
  const words = new Set(phrases.flatMap(p => [p.labelUk,p.labelEn,...Object.values(p.words || {}),...(p.aliases || [])]));
  options.replaceChildren(...[...words].map(word => new Option(word,word)));
  if (phrases.length > 0) {
    const key = new URLSearchParams(location.search).get('phrase');
    state.activePhraseKey = phrases.find(p => p.id === key)?.id || phrases[0].id;
    state.selectedId = new URLSearchParams(location.search).get('voice');
  }
  updateStatusBadge(live);
  renderPhrases();
  await loadRecordings();
}

el.statusPill.onclick = () => { if (!el.statusPill.classList.contains('live')) location.reload(); };
bootstrap().catch(() => updateStatusBadge(false));

document.getElementById('mine').onclick = () => {
  const list = document.getElementById('owned');
  list.replaceChildren();
  const dialog = document.getElementById('personal');
  dialog.showModal();
  try {
    for (const id of Object.keys(localStorage).filter(key => key.startsWith('atlas.own.'))) {
      const entry = JSON.parse(localStorage.getItem(id));
      const line = document.createElement('p');
      const remove = document.createElement('button');
      remove.className = 'btn-ghost';
      remove.textContent = 'Видалити';
      remove.onclick = async () => {
        if (!confirm('Назавжди видалити цей голос?')) return;
        const result = await fetch('/api/recordings/' + encodeURIComponent(id.slice(10)), {
          method:'DELETE', headers:{'X-Owner-Key': entry.key}
        }).catch(() => null);
        if (!result?.ok && result?.status !== 404) {
          remove.textContent = 'Повторити видалення';
          return;
        }
        localStorage.removeItem(id);
        line.remove();
        await loadRecordings();
      };
      line.append(entry.label, ' ', remove);
      list.append(line);
    }
    if (!list.children.length) list.textContent = 'На цьому пристрої ще немає записів.';
  } catch {
    list.textContent = 'Сховище недоступне.';
  }
};

const from = document.getElementById('from');
const to = document.getElementById('to');
const output = document.getElementById('translated');
const source = document.getElementById('source-text');
const languages = new Intl.DisplayNames(['uk'], {type:'language'});
for (const code of ['uk','en','pl','de','fr','es','it','pt','ja','zh','hi','sw','tr','ar','ru']) {
  for (const select of [from,to]) select.add(new Option(languages.of(code),code));
}
to.value = 'en';
function suggestLanguage() {
  const word = source.value.toLowerCase().trim();
  const phrase = matchingPhrase(word);
  const detected = Object.entries(phrase?.words || {}).find(([,text]) => text.toLowerCase() === word);
  if (detected) from.value = detected[0];
  else if (/[а-яіїєґ]/i.test(word)) from.value = /[ыэъё]/i.test(word) ? 'ru' : 'uk';
  else if (/[a-z]/i.test(word)) from.value = 'en';
  if (to.value === from.value) to.value = from.value === 'uk' ? 'en' : 'uk';
}
source.onchange = suggestLanguage;
document.getElementById('translate').onclick = () => {
  source.value = el.filterInput.value || state.phrases.find(p=>p.id === state.activePhraseKey)?.labelUk || '';
  suggestLanguage();
  output.textContent = '';
  document.getElementById('translator').showModal();
};
document.getElementById('translation').onsubmit = async event => {
  event.preventDefault();
  const text = source.value.trim();
  const phrase = matchingPhrase(text);
  if (phrase?.words?.[to.value]) {
    output.textContent = phrase.words[to.value];
    return;
  }
  const button = event.target.querySelector('button');
  button.disabled = true;
  output.textContent = 'Перекладаємо…';
  const params = new URLSearchParams({q:text,langpair:from.value+'|'+to.value});
  try {
    const response = await fetch('https://api.mymemory.translated.net/get?'+params, {
      signal:AbortSignal.timeout(9000),referrerPolicy:'no-referrer'
    });
    const result = await response.json();
    if (!response.ok || Number(result.responseStatus) !== 200 || !result.responseData?.translatedText) throw Error();
    output.textContent = result.responseData.translatedText + ' · MyMemory';
  } catch {
    output.textContent = 'Сервіс перекладу недоступний. Спробуйте ще раз.';
  } finally {
    button.disabled = false;
  }
};
