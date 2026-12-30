import { phrases, voices } from './atlas.js';

function enrich(rows) {
  return rows.map(row => {
    const entry = phrases.find(p => p.id === row.id);
    return { ...entry, ...row };
  });
}

export async function fetchPhrases() {
  try {
    const res = await fetch('/api/phrases');
    if (!res.ok) throw new Error('Phrase catalogue unavailable');
    return { phrases: enrich(await res.json()), live: true };
  } catch {
    return { phrases: [...phrases, {id:'excuse_me', labelUk:'Перепрошую', labelEn:'Excuse me'}], live: false };
  }
}

export async function fetchRecordings(phraseKey, bbox = null) {
  const bounds = bbox ? bbox.split(',').map(Number) : null;
  const library = voices.filter(v => v.phraseKey === phraseKey && (!bounds ||
    (v.lng >= bounds[0] && v.lat >= bounds[1] && v.lng <= bounds[2] && v.lat <= bounds[3])));
  try {
    const params = new URLSearchParams({ phraseKey });
    if (bbox) params.set('bbox', bbox);
    const res = await fetch('/api/recordings?' + params);
    if (!res.ok) throw new Error('Recordings unavailable');
    const rows = await res.json();
    return { recordings: [...library, ...rows.filter(r => r.audioUrl)], live: true };
  } catch {
    return { recordings: library, live: false };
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
