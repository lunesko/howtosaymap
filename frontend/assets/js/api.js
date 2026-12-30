export async function fetchPhrases() {
  const res = await fetch('/api/phrases');
  if (!res.ok) throw new Error('Phrase catalogue unavailable');
  return {phrases:await res.json(),live:true};
}

export async function fetchRecordings(phraseKey) {
  const response = await fetch('/api/phrases/' + encodeURIComponent(phraseKey) + '/details');
  if (!response.ok) throw new Error('Recordings unavailable');
  return response.json();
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
