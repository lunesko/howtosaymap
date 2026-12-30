export const MIN_DURATION_MS = 300;
export const MAX_DURATION_MS = 10000;
export const MAX_AUDIO_BYTES = 1024 * 1024;

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];

export function getSupportedAudioMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  return MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported(mime)) || '';
}

export function isRecordingSupported() {
  return Boolean(
    navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
  );
}

export class VoiceRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this.startedAt = 0;
    this.stopTimer = null;
    this.tickTimer = null;
    this.audioCtx = null;
    this.analyser = null;
    this.mimeType = '';
    this.onProgress = null;
    this.onAutoStop = null;
    this.onError = null;
  }

  async start() {
    if (!isRecordingSupported()) {
      throw new Error('Ваш браузер не підтримує запис з мікрофона (MediaRecorder API).');
    }

    this.cleanup();

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });

    this.mimeType = getSupportedAudioMimeType();
    const options = { audioBitsPerSecond: 48000 };
    if (this.mimeType) options.mimeType = this.mimeType;

    this.chunks = [];
    this.mediaRecorder = new MediaRecorder(this.stream, options);
    this.mimeType = this.mediaRecorder.mimeType || this.mimeType || 'audio/webm';

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 64;
      source.connect(this.analyser);
    } catch {
      this.analyser = null;
    }

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.startedAt = performance.now();
    this.mediaRecorder.start(200);

    const freqData = this.analyser ? new Uint8Array(this.analyser.frequencyBinCount) : null;

    this.tickTimer = window.setInterval(() => {
      const elapsed = Math.min(MAX_DURATION_MS, performance.now() - this.startedAt);
      let level = 0;
      if (this.analyser && freqData) {
        this.analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i += 1) sum += freqData[i];
        level = Math.min(1, sum / (freqData.length * 140));
      }
      this.onProgress?.(elapsed, level);
    }, 60);

    this.stopTimer = window.setTimeout(() => {
      this.stop()
        .then((clip) => {
          if (clip) this.onAutoStop?.(clip);
        })
        .catch((err) => {
          this.onError?.(err instanceof Error ? err : new Error(String(err)));
        });
    }, MAX_DURATION_MS - 150);
  }

  stop() {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        this.cleanup();
        resolve(null);
        return;
      }

      const recorder = this.mediaRecorder;
      const durationMs = Math.round(performance.now() - this.startedAt);

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || this.mimeType || 'audio/webm';
        const blob = new Blob(this.chunks, { type: finalMime });
        this.cleanup();

        if (durationMs < MIN_DURATION_MS) {
          reject(new Error('Запис занадто короткий. Говоріть хоча б 0.3 секунди.'));
          return;
        }
        if (blob.size > MAX_AUDIO_BYTES) {
          reject(new Error(`Запис перевищує 1 МБ (${Math.round(blob.size / 1024)} КБ).`));
          return;
        }

        resolve({
          blob,
          mimeType: finalMime,
          durationMs: Math.min(durationMs, MAX_DURATION_MS),
          url: URL.createObjectURL(blob),
        });
      };

      recorder.onerror = () => {
        this.cleanup();
        reject(new Error('Сталася помилка під час запису аудіо.'));
      };

      recorder.stop();
    });
  }

  cleanup() {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.mediaRecorder = null;
  }
}
