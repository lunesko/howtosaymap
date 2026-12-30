const FALLBACK_PHRASES = [
  { id: 'good_morning', labelUk: 'Доброго ранку', labelEn: 'Good morning', sortOrder: 1 },
  { id: 'thank_you', labelUk: 'Дякую', labelEn: 'Thank you', sortOrder: 2 },
  { id: 'goodbye', labelUk: 'Бувай', labelEn: 'Goodbye', sortOrder: 3 },
  { id: 'how_much', labelUk: 'Скільки це коштує?', labelEn: 'How much is it?', sortOrder: 4 },
  { id: 'excuse_me', labelUk: 'Перепрошую', labelEn: 'Excuse me', sortOrder: 5 },
];

const FALLBACK_RECORDINGS = [
  {
    id: 'demo-gm-london',
    phraseKey: 'good_morning',
    phraseText: 'Good morning',
    phonetic: '/ɡʊd ˈmɔːnɪŋ/',
    city: 'Лондон',
    country: 'Велика Британія',
    lat: 51.5072,
    lng: -0.1276,
    language: 'en-GB',
    dialect: 'Англійська · британська вимова',
    speakerName: 'Oliver',
    audioUrl: null,
  },
  {
    id: 'demo-gm-ny',
    phraseKey: 'good_morning',
    phraseText: 'Good morning',
    phonetic: '/ɡʊd ˈmɔːrnɪŋ/',
    city: 'Нью-Йорк',
    country: 'США',
    lat: 40.7128,
    lng: -74.006,
    language: 'en-US',
    dialect: 'Англійська · американський ритм',
    speakerName: 'Maya',
    audioUrl: null,
  },
  {
    id: 'demo-gm-kyiv',
    phraseKey: 'good_morning',
    phraseText: 'Доброго ранку',
    phonetic: '/ˈdɔbrɔɦɔ ˈrɑnku/',
    city: 'Київ',
    country: 'Україна',
    lat: 50.4501,
    lng: 30.5234,
    language: 'uk-UA',
    dialect: 'Українська · наддніпрянська норма',
    speakerName: 'Олена',
    audioUrl: null,
  },
  {
    id: 'demo-gm-lviv',
    phraseKey: 'good_morning',
    phraseText: 'Добренький ранок',
    phonetic: '/ˈdɔbrɛnʲkɪj ˈrɑnɔk/',
    city: 'Львів',
    country: 'Україна',
    lat: 49.8397,
    lng: 24.0297,
    language: 'uk-UA',
    dialect: 'Українська · галицька інтонація',
    speakerName: 'Тарас',
    audioUrl: null,
  },
  {
    id: 'demo-gm-uzhhorod',
    phraseKey: 'good_morning',
    phraseText: 'Добрий раночок',
    phonetic: '/ˈdɔbrɪj rɑˈnɔtʃɔk/',
    city: 'Ужгород',
    country: 'Україна',
    lat: 48.6208,
    lng: 22.2879,
    language: 'uk-UA',
    dialect: 'Українська · закарпатський говір',
    speakerName: 'Іван',
    audioUrl: null,
  },
  {
    id: 'demo-ty-kyiv',
    phraseKey: 'thank_you',
    phraseText: 'Дякую',
    phonetic: '/ˈdʲɑkuju/',
    city: 'Київ',
    country: 'Україна',
    lat: 50.4501,
    lng: 30.5234,
    language: 'uk-UA',
    dialect: 'Українська · стандартна',
    speakerName: 'Олена',
    audioUrl: null,
  },
  {
    id: 'demo-gb-kyiv',
    phraseKey: 'goodbye',
    phraseText: 'Бувай',
    phonetic: '/buˈvɑj/',
    city: 'Київ',
    country: 'Україна',
    lat: 50.4501,
    lng: 30.5234,
    language: 'uk-UA',
    dialect: 'Українська · стандартна',
    speakerName: 'Олена',
    audioUrl: null,
  },
];

export async function fetchPhrases() {
  try {
    const res = await fetch('/api/phrases');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { phrases: data, live: true };
  } catch {
    return { phrases: FALLBACK_PHRASES, live: false };
  }
}

export async function fetchRecordings(phraseKey, bbox = null) {
  try {
    const params = new URLSearchParams({ phraseKey });
    if (bbox) params.set('bbox', bbox);
    const res = await fetch(`/api/recordings?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { recordings: data, live: true };
  } catch {
    return {
      recordings: FALLBACK_RECORDINGS.filter((r) => r.phraseKey === phraseKey),
      live: false,
    };
  }
}

export async function submitRecording(formData) {
  const res = await fetch('/api/recordings', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    let msg = `Помилка сервера (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error) msg = errBody.error;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(msg);
  }

  return res.json();
}
