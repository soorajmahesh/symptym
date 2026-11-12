import { Camera } from 'expo-camera';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL } from './triage';

// Speech-to-text runs entirely on the phone: we record raw 16 kHz PCM from the mic, check it
// for speech with Silero VAD, and transcribe it with Whisper (whisper.cpp via whisper.rn).
// No OS dictation, no network, except the one-time model downloads. Both native modules need a
// development build; in Expo Go they're missing and the patient types instead.
// The slice of whisper.rn we use, typed here: its package points TypeScript at raw sources
// that don't typecheck under our config. It only exports subpaths, hence 'whisper.rn/index'.
type WhisperContext = {
  transcribeData(
    pcm: ArrayBuffer,
    options?: { language?: string; prompt?: string },
  ): { stop: () => Promise<void>; promise: Promise<{ result: string; isAborted: boolean }> };
};
type VadContext = {
  // Segment times are in centiseconds.
  detectSpeechData(pcm: ArrayBuffer, options?: { threshold?: number; minSpeechDurationMs?: number }): Promise<{ t0: number; t1: number }[]>;
};
type WhisperModule = {
  initWhisper(options: { filePath: string; useGpu?: boolean; useCoreMLIos?: boolean }): Promise<WhisperContext>;
  initWhisperVad(options: { filePath: string; useGpu?: boolean; nThreads?: number }): Promise<VadContext>;
};
let whisper: WhisperModule | null = null;
let Mic: typeof import('@fugood/react-native-audio-pcm-stream').default | null = null;
try {
  whisper = require('whisper.rn/index');
  Mic = require('@fugood/react-native-audio-pcm-stream').default;
} catch {
  whisper = null;
  Mic = null;
}

export const voiceInputAvailable = !!whisper && !!Mic;

const HF = 'https://huggingface.co';
// Whisper small.en, 5-bit quantized (~190 MB): much better than base on names, numbers and
// one-word answers, and still quick on recent iPhones.
const MODEL = { name: 'ggml-small.en-q5_1.bin', url: `${HF}/ggerganov/whisper.cpp/resolve/main/ggml-small.en-q5_1.bin`, bytes: 190098681 };
// Silero voice-activity model (~0.9 MB): tells speech from noise so noise isn't transcribed.
const VAD_MODEL = { name: 'ggml-silero-v6.2.0.bin', url: `${HF}/ggml-org/whisper-vad/resolve/main/ggml-silero-v6.2.0.bin`, bytes: 885098 };
// Earlier builds shipped base.en; delete it to free the space.
const OLD_MODELS = ['ggml-base.en-q5_1.bin'];

const SAMPLE_RATE = 16000;
const SAMPLES_PER_CS = SAMPLE_RATE / 100;
const CHUNK_BYTES = 4096; // 128 ms of 16-bit mono audio per mic callback
const CHUNK_MS = (CHUNK_BYTES / 2 / SAMPLE_RATE) * 1000;

// End-of-utterance detection on mic energy (RMS, 0..1). Speech must be well above the room's
// noise floor, which favors the patient's voice near the phone over talk in the background.
const MIN_SPEECH_RMS = 0.015;
const NOISE_MULTIPLE = 4;
const END_SILENCE_MS = 800;
const NO_SPEECH_MS = 8000;
const MAX_UTTERANCE_MS = 12000;
const PAD_MS = 250; // audio kept either side of the speech the VAD finds
const PARTIAL_EVERY_MS = 700;

export type ModelState = { status: 'idle' | 'downloading' | 'loading' | 'ready' | 'error'; progress: number };

let model: ModelState = { status: 'idle', progress: 0 };
const modelListeners = new Set<(m: ModelState) => void>();
const setModel = (m: ModelState) => {
  model = m;
  modelListeners.forEach(l => l(m));
};

type Engines = { stt: WhisperContext; vad: VadContext };
let enginesPromise: Promise<Engines> | null = null;

async function ensureFile(dir: Directory, spec: typeof MODEL, onProgress: (written: number) => void) {
  const file = new File(dir, spec.name);
  // A partial download from an interrupted session has the wrong size; fetch it again.
  if (file.exists && file.size === spec.bytes) return file;
  if (file.exists) file.delete();
  const task = File.createDownloadTask(spec.url, file, {
    // Byte counts can arrive as BigInt; mixing those with numbers throws.
    onProgress: ({ bytesWritten }) => onProgress(Number(bytesWritten)),
  });
  await task.downloadAsync();
  return file;
}

/** Downloads (first run only) and loads the Whisper and VAD models. Safe to call repeatedly. */
export function prepareVoice(): Promise<Engines> | null {
  if (!whisper) return null;
  if (enginesPromise) return enginesPromise;
  const w = whisper;
  enginesPromise = (async () => {
    const dir = new Directory(Paths.document, 'whisper');
    dir.create({ intermediates: true, idempotent: true });
    for (const name of OLD_MODELS) {
      const old = new File(dir, name);
      if (old.exists) old.delete();
    }
    const total = MODEL.bytes + VAD_MODEL.bytes;
    const report = (done: number) => setModel({ status: 'downloading', progress: Math.min(done / total, 1) });
    const vadFile = await ensureFile(dir, VAD_MODEL, report);
    const modelFile = await ensureFile(dir, MODEL, n => report(VAD_MODEL.bytes + n));
    setModel({ status: 'loading', progress: 1 });
    // Core ML needs a separate encoder bundle; Metal (useGpu) is fast enough for short answers.
    const [stt, vad] = await Promise.all([
      w.initWhisper({ filePath: modelFile.uri, useGpu: true, useCoreMLIos: false }),
      w.initWhisperVad({ filePath: vadFile.uri, useGpu: true, nThreads: 4 }),
    ]);
    setModel({ status: 'ready', progress: 1 });
    return { stt, vad };
  })().catch(e => {
    enginesPromise = null;
    setModel({ status: 'error', progress: 0 });
    throw e;
  });
  return enginesPromise;
}

// The mic stream is a process-wide singleton; route its chunks to whichever session is live.
let onChunk: ((pcm: Int16Array) => void) | null = null;
let micListening = false;
function initMic() {
  if (!Mic) return;
  // Re-init every session: it re-applies the record-capable audio session, which playing the
  // cloud voice through expo-audio switches away from.
  Mic.init({ sampleRate: SAMPLE_RATE, channels: 1, bitsPerSample: 16, audioSource: 6, bufferSize: CHUNK_BYTES, wavFile: '' });
  if (!micListening) {
    Mic.on('data', b64 => onChunk?.(decodePcm(b64)));
    micListening = true;
  }
}

function decodePcm(b64: string): Int16Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length & ~1);
  for (let i = 0; i < bytes.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

function rms(pcm: Int16Array) {
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
  return Math.sqrt(sum / Math.max(pcm.length, 1)) / 32768;
}

function join(chunks: Int16Array[]): Int16Array<ArrayBuffer> {
  const out = new Int16Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

/** Copies a sample range into its own buffer (whisper.rn reads the whole ArrayBuffer). */
function slice(pcm: Int16Array, from: number, to: number): ArrayBuffer {
  return pcm.slice(Math.max(0, from), Math.min(pcm.length, to)).buffer;
}

// Whisper marks silence and noise with tags like [BLANK_AUDIO] or (wind blowing).
function clean(text: string) {
  return text
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function useVoiceInput(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [modelState, setModelState] = useState(model);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;
  const sessionRef = useRef<{ finish: (keep: boolean) => void } | null>(null);
  // Blocks a second start() while the first waits on permission or the model download.
  const startingRef = useRef(false);

  useEffect(() => {
    modelListeners.add(setModelState);
    prepareVoice()?.catch(() => {});
    return () => {
      modelListeners.delete(setModelState);
      sessionRef.current?.finish(false);
    };
  }, []);

  /**
   * Listens for one answer. `hint` primes Whisper with the words it should expect
   * (e.g. "Male. Female."), which helps a lot with short answers.
   */
  const start = useCallback(async (hint?: string) => {
    if (!voiceInputAvailable || sessionRef.current || startingRef.current) return false;
    startingRef.current = true;
    try {
      return await begin(hint);
    } finally {
      startingRef.current = false;
    }
  }, []);

  async function begin(hint?: string) {
    setError(null);
    const perm = await Camera.requestMicrophonePermissionsAsync();
    if (!perm.granted) {
      setError('mic-denied');
      return false;
    }
    let engines: Engines;
    try {
      engines = await prepareVoice()!;
    } catch {
      setError('model-failed');
      return false;
    }
    stopSpeaking();
    initMic();

    const chunks: Int16Array[] = [];
    let noise = 1;
    let loud = 0;
    let speechAt = -1; // chunk index where speech began
    let silentMs = 0;
    let busy: { stop: () => Promise<void> } | null = null;
    let lastPartial = 0;
    let done = false;
    const options = { language: 'en', prompt: hint };

    const transcribe = (pcm: ArrayBuffer) => {
      const job = engines.stt.transcribeData(pcm, options);
      busy = job;
      return job.promise.finally(() => {
        busy = null;
      });
    };

    const finish = async (keep: boolean) => {
      if (done) return;
      done = true;
      onChunk = null;
      sessionRef.current = null;
      // stop() returns a promise on Android but nothing on iOS.
      Promise.resolve(Mic?.stop()).catch(() => {});
      setListening(false);
      if (busy) await busy.stop().catch(() => {});
      if (!keep || speechAt < 0) {
        setPartial('');
        return;
      }
      try {
        const audio = join(chunks);
        // Transcribe only the stretch the VAD calls speech. If it finds none, it was noise:
        // skip Whisper, which would otherwise invent a word or two.
        const segments = await engines.vad.detectSpeechData(audio.buffer);
        if (!segments.length) {
          console.log('[debug] whisper: VAD found no speech');
          setPartial('');
          return;
        }
        const pad = (PAD_MS / 1000) * SAMPLE_RATE;
        const from = segments[0].t0 * SAMPLES_PER_CS - pad;
        const to = segments[segments.length - 1].t1 * SAMPLES_PER_CS + pad;
        const { result } = await transcribe(slice(audio, from, to));
        const text = clean(result);
        console.log('[debug] whisper final', JSON.stringify(result));
        setPartial('');
        if (text) onFinalRef.current(text);
      } catch {
        setPartial('');
        setError('transcribe-failed');
      }
    };

    onChunk = pcm => {
      chunks.push(pcm);
      const level = rms(pcm);
      const elapsed = chunks.length * CHUNK_MS;
      // Track the room's noise floor from the quietest chunks, and require speech well above it.
      noise = Math.min(noise * 1.02, Math.max(level, 0.001));
      const threshold = Math.max(MIN_SPEECH_RMS, noise * NOISE_MULTIPLE);
      if (level > threshold) {
        loud++;
        silentMs = 0;
        if (speechAt < 0 && loud >= 2) speechAt = chunks.length - 2;
      } else {
        loud = 0;
        if (speechAt >= 0) silentMs += CHUNK_MS;
      }

      if (speechAt < 0 && elapsed > NO_SPEECH_MS) return void finish(false);
      if (speechAt >= 0 && (silentMs >= END_SILENCE_MS || elapsed > MAX_UTTERANCE_MS)) return void finish(true);

      // Live preview while the patient is still talking.
      if (speechAt >= 0 && !busy && elapsed - lastPartial >= PARTIAL_EVERY_MS) {
        lastPartial = elapsed;
        transcribe(join(chunks.slice(Math.max(0, speechAt - 2))).buffer)
          .then(({ result, isAborted }) => {
            if (!done && !isAborted) setPartial(clean(result));
          })
          .catch(() => {});
      }
    };

    sessionRef.current = { finish };
    setPartial('');
    setListening(true);
    Mic!.start();
    return true;
  }

  const stop = useCallback(() => sessionRef.current?.finish(true), []);

  return { listening, partial, error, start, stop, available: voiceInputAvailable, model: modelState };
}

/** Status line for the mic while it can't listen yet, or null when it's ready. */
export function voiceHint(v: { available: boolean; error: string | null; model: ModelState }): string | null {
  if (!v.available) return 'Voice needs the full app build. Type below.';
  if (v.error === 'mic-denied') return 'Allow microphone access in Settings, or type below.';
  if (v.model.status === 'downloading') return `Getting voice ready… ${Math.round(v.model.progress * 100)}%`;
  if (v.model.status === 'loading') return 'Getting voice ready…';
  if (v.model.status === 'error' || v.error === 'model-failed') return "Voice couldn't load. Check your connection, or type below.";
  if (v.error === 'transcribe-failed') return "Didn't catch that. Tap to try again.";
  return null;
}

// ---------------------------------------------------------------------------
// Speaking: the server's ElevenLabs voice when it's reachable, the phone's own voice otherwise.
// ---------------------------------------------------------------------------

// Play speech even with the iPhone's silent switch on, alongside the microphone.
setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true }).catch(() => {});

let speakId = 0; // bumps on every speak/stop, so late audio never plays over newer speech
let player: AudioPlayer | null = null;
let playerSub: { remove(): void } | null = null;
// If Sarah's audio hasn't started loading by then, use the phone's voice instead.
const CLOUD_VOICE_TIMEOUT_MS = 6000;

function stopPlayer() {
  playerSub?.remove();
  playerSub = null;
  player?.remove();
  player = null;
}

/** Speaks `text` in Sarah's voice (streamed from the server), then calls `onDone`. Not called if the speech is stopped or replaced. */
export function speak(text: string, onDone?: () => void) {
  stopSpeaking();
  const id = speakId;
  const done = () => {
    if (id === speakId) onDone?.();
  };
  const deviceVoice = () => Speech.speak(text, { language: 'en-US', rate: 1.0, onDone: done, onError: done });
  if (!API_URL) return deviceVoice();

  // The player streams the URL directly, so speech starts before the whole clip arrives.
  const p = createAudioPlayer(`${API_URL}/tts?text=${encodeURIComponent(text)}`);
  player = p;
  let loaded = false;
  const fallback = setTimeout(() => {
    if (loaded || player !== p) return;
    console.log('[voice] cloud voice did not load, using the device voice');
    stopPlayer();
    deviceVoice();
  }, CLOUD_VOICE_TIMEOUT_MS);
  playerSub = p.addListener('playbackStatusUpdate', status => {
    if (player !== p) return;
    if (status.isLoaded) loaded = true;
    if (!status.didJustFinish) return;
    clearTimeout(fallback);
    stopPlayer();
    done();
  });
  p.play();
}

export function stopSpeaking() {
  speakId++;
  Speech.stop();
  stopPlayer();
}
