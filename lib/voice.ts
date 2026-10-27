import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';

// expo-speech-recognition is a native module: it exists in development builds
// (`npx expo run:ios` / `run:android`) but not in Expo Go. Without it the app
// still speaks, and the patient types their answers.
let SR: any = null;
try {
  SR = require('expo-speech-recognition').ExpoSpeechRecognitionModule;
} catch {
  SR = null;
}

export const voiceInputAvailable = !!SR;

export function useVoiceInput(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => {
    if (!SR) return;
    const subs = [
      SR.addListener('start', () => {
        setError(null);
        setListening(true);
      }),
      SR.addListener('end', () => setListening(false)),
      SR.addListener('error', (e: { error: string; message: string }) => {
        // 'audio-capture' is expected in the iOS Simulator, which has no mic for speech recognition.
        if (e.error !== 'aborted' && e.error !== 'no-speech') setError(e.error);
        setListening(false);
      }),
      SR.addListener('result', (e: { isFinal: boolean; results: { transcript: string }[] }) => {
        const text = e.results?.[0]?.transcript ?? '';
        setPartial(text);
        if (e.isFinal && text.trim()) {
          setPartial('');
          onFinalRef.current(text.trim());
        }
      }),
    ];
    return () => subs.forEach((s: { remove: () => void }) => s.remove());
  }, []);

  const start = useCallback(async () => {
    if (!SR) return false;
    const perm = await SR.requestPermissionsAsync();
    if (!perm.granted) return false;
    Speech.stop();
    SR.start({ lang: 'en-US', interimResults: true, continuous: false });
    return true;
  }, []);

  const stop = useCallback(() => SR?.stop(), []);

  return { listening, partial, error, start, stop, available: !!SR };
}

export function speak(text: string, onDone?: () => void) {
  Speech.stop();
  Speech.speak(text, { language: 'en-US', rate: 1.0, onDone, onStopped: onDone, onError: onDone });
}

export const stopSpeaking = () => Speech.stop();
