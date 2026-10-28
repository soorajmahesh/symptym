import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Entrance, Gradient, PressScale, PrimaryButton, SymptomChip } from '../components/ds';
import { Icon, type IconName } from '../components/Icon';
import { MicOrb } from '../components/MicOrb';
import { bookInPerson } from '../lib/care';
import { useStore } from '../lib/store';
import { colors, font, radii, shadows } from '../lib/theme';
import { API_URL, greetingFor, nextTurn } from '../lib/triage';
import type { Consult, Message } from '../lib/types';
import { uid } from '../lib/util';
import { speak, stopSpeaking, useVoiceInput } from '../lib/voice';

type Phase = 'idle' | 'speaking' | 'thinking';

const STEPS = 6; // questions in the offline interview
const OPENERS: Record<string, string> = {
  Headache: 'I have a headache',
  Fever: 'I have a fever',
  "Can't sleep": "I can't sleep",
  'Stomach ache': 'I have a stomach ache',
};

export default function Triage() {
  const params = useLocalSearchParams<{ mode?: string; symptom?: string }>();
  const chatMode = params.mode === 'chat';
  const { state, upsertConsult } = useStore();
  const pad = useSafeAreaInsets();
  const [consultId] = useState(() => uid('c'));
  const [createdAt] = useState(() => Date.now());
  const [messages, setMessages] = useState<Message[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [paused, setPaused] = useState(false);
  const [voiceOut, setVoiceOut] = useState(!chatMode);
  const [done, setDone] = useState(false);
  const [draft, setDraft] = useState('');
  const messagesRef = useRef<Message[]>([]);
  const doneRef = useRef(false);
  const pausedRef = useRef(false);
  const voiceOutRef = useRef(!chatMode);
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  const voice = useVoiceInput(text => handleUser(text));

  const answered = messages.filter(m => m.role === 'user').length;
  const currentQuestion = [...messages].reverse().find(m => m.role === 'assistant')?.text ?? '';

  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: done ? 1 : Math.min(answered / STEPS, 0.95), duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [answered, done, progress]);

  const push = (m: Message) => {
    messagesRef.current = [...messagesRef.current, m];
    setMessages(messagesRef.current);
  };

  const listen = () => {
    if (!chatMode && !doneRef.current && !pausedRef.current && voice.available) voice.start();
  };

  const say = (text: string, then?: () => void) => {
    if (!voiceOutRef.current) {
      setPhase('idle');
      then?.();
      return;
    }
    setPhase('speaking');
    speak(text, () => {
      setPhase('idle');
      then?.();
    });
  };

  const ask = (text: string) => {
    push({ id: uid('m'), role: 'assistant', text });
    say(text, listen);
  };

  useEffect(() => {
    const greet = greetingFor(state.profile);
    const opener = params.symptom ? (OPENERS[params.symptom] ?? `I have ${params.symptom.toLowerCase()}`) : null;
    if (opener) {
      push({ id: uid('m'), role: 'assistant', text: greet });
      handleUser(opener);
    } else {
      ask(greet);
    }
    return () => {
      stopSpeaking();
      voice.stop();
    };
    // Run once when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleUser(text: string) {
    if (doneRef.current || !text.trim()) return;
    Haptics.selectionAsync().catch(() => {});
    push({ id: uid('m'), role: 'user', text: text.trim() });
    setDraft('');
    setPhase('thinking');

    const result = await nextTurn({ messages: messagesRef.current, profile: state.profile, labs: state.labs, wearable: state.wearable });

    if (!result.done) {
      ask(result.reply);
      return;
    }

    doneRef.current = true;
    setDone(true);
    push({ id: uid('m'), role: 'assistant', text: result.reply });
    const consult: Consult = {
      id: consultId,
      createdAt,
      messages: messagesRef.current,
      report: result.report ?? undefined,
      status: result.urgency === 'emergency' ? 'emergency' : 'ready',
      appointment: result.urgency === 'urgent' && result.report ? bookInPerson(result.report.specialty) : undefined,
    };
    upsertConsult(consult);

    if (result.urgency === 'emergency') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      router.replace({ pathname: '/emergency', params: { consultId } });
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    say(result.reply);
  }

  const onOrb = () => {
    if (voice.listening) voice.stop();
    else {
      stopSpeaking();
      setPhase('idle');
      pausedRef.current = false;
      setPaused(false);
      listen();
    }
  };

  const togglePause = () => {
    const next = !paused;
    pausedRef.current = next;
    setPaused(next);
    if (next) {
      voice.stop();
      stopSpeaking();
      setPhase('idle');
    } else listen();
  };

  const toggleVoiceOut = () => {
    voiceOutRef.current = !voiceOut;
    setVoiceOut(!voiceOut);
    if (voiceOut) {
      stopSpeaking();
      setPhase('idle');
    }
  };

  const status = voice.listening
    ? 'Listening…'
    : phase === 'thinking'
      ? 'Thinking…'
      : phase === 'speaking'
        ? 'Speaking…'
        : voice.error === 'audio-capture'
          ? 'Mic unavailable here. Type below.'
          : 'Tap to speak';

  return (
    <Gradient name="screenHero" style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingTop: Math.max(pad.top + 9, 32), paddingHorizontal: 24, gap: 16 }}>
          <Entrance index={0} baseDelay={0} style={s.header}>
            <PressScale onPress={() => router.back()} scale={0.92} accessibilityLabel="Close" style={s.square}>
              <Icon name="close" color={colors.navy900} />
            </PressScale>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={font(13, 600, colors.slate600)}>
                {done ? 'Report ready' : API_URL ? `Question ${answered + 1}` : `Question ${Math.min(answered + 1, STEPS)} of ${STEPS}`}
              </Text>
              <View style={s.track}>
                <Animated.View style={{ width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height: 6 }}>
                  <Gradient name="progress" style={{ flex: 1, borderRadius: 3 }} />
                </Animated.View>
              </View>
            </View>
            <PressScale onPress={toggleVoiceOut} scale={0.92} accessibilityLabel={voiceOut ? 'Mute voice' : 'Unmute voice'} style={s.square}>
              <Icon name={voiceOut ? 'speaker' : 'speakerOff'} color={colors.navy900} />
            </PressScale>
            <PressScale onPress={() => router.push('/emergency')} scale={0.92} accessibilityLabel="Emergency" style={[s.square, s.sos]}>
              <Text style={font(13, 800, colors.danger)}>911</Text>
            </PressScale>
          </Entrance>
        </View>

        {chatMode ? (
          <Transcript messages={messages} thinking={phase === 'thinking'} scrollRef={scrollRef} style={{ flex: 1 }} />
        ) : (
          <View style={{ flex: 1 }}>
            <Entrance index={1} baseDelay={0} style={{ paddingHorizontal: 24, marginTop: 20 }}>
              <Caption text={currentQuestion} thinking={phase === 'thinking'} />
            </Entrance>
            <Entrance index={2} baseDelay={0} scaleFrom={0.9} style={{ alignItems: 'center', gap: 6 }}>
              <MicOrb listening={voice.listening} speaking={phase === 'speaking'} onPress={onOrb} glow={200} ring={150} />
              <Text style={font(15, 600, colors.navy700)}>{voice.partial ? `“${voice.partial}”` : status}</Text>
            </Entrance>
            <Transcript messages={messages} thinking={false} scrollRef={scrollRef} style={{ flex: 1, marginTop: 12 }} compact />
          </View>
        )}

        <View style={[s.bottom, { paddingBottom: Math.max(pad.bottom, 16) }]}>
          {done ? (
            <Entrance baseDelay={0} style={{ gap: 12 }}>
              <View style={s.doneRow}>
                <Icon name="check" size={20} color={colors.ok} strokeWidth={2.6} />
                <Text style={font(15, 700, colors.navy900)}>Intake complete. Your clinical report is ready.</Text>
              </View>
              <PrimaryButton label="View my report" icon="file" onPress={() => router.replace(`/report/${consultId}`)} />
            </Entrance>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
                <SymptomChip label="I don't know" onPress={() => handleUser("I don't know")} />
                <SymptomChip label="Prefer not to say" onPress={() => handleUser('Prefer not to say')} />
                <SymptomChip label="No" onPress={() => handleUser('No')} />
              </ScrollView>
              <View style={s.inputRow}>
                <View style={s.input}>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={chatMode ? 'Type how you feel…' : 'Or type your answer…'}
                    placeholderTextColor={colors.pending}
                    selectionColor={colors.navy700}
                    style={[font(16, 500, colors.ink), { flex: 1, paddingVertical: 14 }]}
                    onSubmitEditing={() => handleUser(draft)}
                    returnKeyType="send"
                    submitBehavior="submit"
                    autoFocus={chatMode}
                  />
                </View>
                <PressScale onPress={() => handleUser(draft)} scale={0.9} accessibilityLabel="Send" style={shadows.primary}>
                  <Gradient name="primary" style={s.send}>
                    <Icon name="send" size={20} color={colors.white} />
                  </Gradient>
                </PressScale>
              </View>
              {!chatMode && (
                <View style={s.controls}>
                  <Control icon="replay" label="Repeat" onPress={() => currentQuestion && say(currentQuestion, listen)} />
                  <Control icon={paused ? 'play' : 'pause'} label={paused ? 'Resume' : 'Pause'} onPress={togglePause} />
                </View>
              )}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Gradient>
  );
}

/** Current question in large type; fades up when it changes. */
function Caption({ text, thinking }: { text: string; thinking: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [text, v]);
  return (
    <Animated.Text
      accessibilityLiveRegion="polite"
      style={[
        font(22, 700, colors.navy900, { letterSpacing: -0.4, lineHeight: 1.3 }),
        { textAlign: 'center', minHeight: 58, opacity: thinking ? 0.45 : v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] },
      ]}
    >
      {text}
    </Animated.Text>
  );
}

function Transcript({
  messages,
  thinking,
  scrollRef,
  style,
  compact,
}: {
  messages: Message[];
  thinking: boolean;
  scrollRef: React.RefObject<ScrollViewInstance | null>;
  style?: object;
  compact?: boolean;
}) {
  // In voice mode the latest question is already shown large, so the log starts one message earlier.
  const shown = compact ? messages.slice(0, -1) : messages;
  return (
    <ScrollView
      ref={scrollRef}
      style={style}
      contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 12, gap: 10 }}
      onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      keyboardShouldPersistTaps="handled"
    >
      {shown.map(m => (
        <Bubble key={m.id} message={m} compact={compact} />
      ))}
      {thinking && <TypingDots />}
    </ScrollView>
  );
}

/** Transcript bubble that slides in from its own side. */
function Bubble({ message, compact }: { message: Message; compact?: boolean }) {
  const ai = message.role === 'assistant';
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 6 }).start();
  }, [v]);
  const anim = { opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [ai ? -18 : 18, 0] }) }] };
  const text = font(compact ? 14 : 16, 500, ai ? colors.ink : colors.white, { lineHeight: 1.45 });
  if (ai) {
    return (
      <Animated.View style={[s.bubble, s.ai, anim]}>
        <Text style={text}>{message.text}</Text>
      </Animated.View>
    );
  }
  return (
    <Animated.View style={[s.bubble, { alignSelf: 'flex-end', padding: 0 }, anim]}>
      <Gradient name="primary" style={s.user}>
        <Text style={text}>{message.text}</Text>
      </Gradient>
    </Animated.View>
  );
}

function TypingDots() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={[s.bubble, s.ai, { flexDirection: 'row', gap: 5, paddingVertical: 16 }]}>
      {[0, 1, 2].map(i => (
        <Animated.View
          key={i}
          style={[s.typing, { opacity: v.interpolate({ inputRange: [0, (i + 0.5) / 3.5, 1], outputRange: [0.3, 1, 0.3] }) }]}
        />
      ))}
    </View>
  );
}

function Control({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.control, pressed && { opacity: 0.6 }]} accessibilityRole="button">
      <Icon name={icon} size={18} color={colors.navy700} fill={icon === 'pause' || icon === 'play' ? colors.navy700 : undefined} />
      <Text style={font(14, 700, colors.navy700)}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  square: { width: 44, height: 44, borderRadius: radii.input, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  sos: { borderColor: '#F3C9CB' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: 'hidden' },
  bubble: { maxWidth: '82%', borderRadius: radii.card, paddingHorizontal: 16, paddingVertical: 12 },
  ai: { alignSelf: 'flex-start', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 6 },
  user: { borderRadius: radii.card, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 12 },
  typing: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.navy700 },
  bottom: { paddingHorizontal: 24, paddingTop: 12, gap: 12, borderTopWidth: 1, borderColor: colors.tabDivider, backgroundColor: 'rgba(255,255,255,0.92)' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, borderRadius: radii.button, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, paddingHorizontal: 16 },
  send: { width: 52, height: 52, borderRadius: radii.button, alignItems: 'center', justifyContent: 'center' },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  control: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
});
