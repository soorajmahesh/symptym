import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Entrance, Gradient, PressScale, PrimaryButton } from '../components/ds';
import { Icon, type IconName } from '../components/Icon';
import { MicOrb } from '../components/MicOrb';
import { Burst, DrawCheck, usePortal } from '../components/Motion';
import { bookInPerson } from '../lib/care';
import { useStore } from '../lib/store';
import { colors, font, radii, shadows } from '../lib/theme';
import { API_URL, greetingFor, nextTurn } from '../lib/triage';
import type { Consult, Message } from '../lib/types';
import { uid } from '../lib/util';
import { speak, stopSpeaking, useVoiceInput, voiceHint } from '../lib/voice';

type Phase = 'idle' | 'speaking' | 'thinking';

const STEPS = 6; // questions in the offline interview
const OPENERS: Record<string, string> = {
  Headache: 'I have a headache',
  Fever: 'I have a fever',
  "Can't sleep": "I can't sleep",
  'Stomach ache': 'I have a stomach ache',
};

// Voice is off while the intake's wording is being tuned: every visit opens as a text chat.
const VOICE_DISABLED = true;
// Entrances start as the portal from the home screen dissolves.
const ARRIVE = 380;

export default function Triage() {
  const params = useLocalSearchParams<{ mode?: string; symptom?: string }>();
  const chatMode = VOICE_DISABLED || params.mode === 'chat';
  const { state, upsertConsult } = useStore();
  const pad = useSafeAreaInsets();
  const [consultId] = useState(() => uid('c'));
  const [createdAt] = useState(() => Date.now());
  const reportBtn = useRef<ViewInstance>(null);
  const openReport = usePortal(reportBtn);
  const [messages, setMessages] = useState<Message[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [paused, setPaused] = useState(false);
  const [voiceOut, setVoiceOut] = useState(!chatMode);
  const [done, setDone] = useState(false);
  const [draft, setDraft] = useState('');
  const messagesRef = useRef<Message[]>([]);
  const doneRef = useRef(false);
  const pausedRef = useRef(false);
  const lastQuestionRef = useRef<string | undefined>(undefined);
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

  // The last question asked primes Whisper with the kind of answer to expect.
  const listen = () => {
    if (!chatMode && !doneRef.current && !pausedRef.current && voice.available) voice.start(lastQuestionRef.current);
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
    lastQuestionRef.current = text;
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

    const result = await nextTurn({ messages: messagesRef.current, profile: state.profile, labs: state.labs, wearable: state.wearable, elapsedSeconds: (Date.now() - createdAt) / 1000 });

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
      intake: result.intake,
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
      ? ' ' // the caption above says "Thinking"
      : phase === 'speaking'
        ? 'Speaking…'
        : (voiceHint(voice) ?? 'Tap to speak');

  return (
    <Gradient name="screenHero" style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingTop: Math.max(pad.top + 9, 32), paddingHorizontal: 24, gap: 16 }}>
          <Entrance index={0} baseDelay={ARRIVE} style={s.header}>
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
            <Entrance index={1} baseDelay={ARRIVE} style={{ paddingHorizontal: 24, marginTop: 20 }}>
              <Caption text={currentQuestion} thinking={phase === 'thinking'} />
            </Entrance>
            <Entrance index={2} baseDelay={ARRIVE} scaleFrom={0.9} style={{ alignItems: 'center', gap: 6 }}>
              <MicOrb listening={voice.listening} speaking={phase === 'speaking'} onPress={onOrb} glow={200} ring={150} />
              <Text style={font(15, 600, colors.navy700)}>{voice.partial ? `“${voice.partial}”` : status}</Text>
            </Entrance>
            <Transcript messages={messages} thinking={false} scrollRef={scrollRef} style={{ flex: 1, marginTop: 12 }} compact />
          </View>
        )}

        <View style={[s.bottom, { paddingBottom: Math.max(pad.bottom, 16) }]}>
          {done ? (
            <ReportReady buttonRef={reportBtn} onOpen={() => openReport(() => router.replace({ pathname: '/report/[id]', params: { id: consultId, fresh: '1' } }), 'file')} />
          ) : (
            <Entrance baseDelay={ARRIVE} index={3} offset={40}>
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
            </Entrance>
          )}
        </View>
      </KeyboardAvoidingView>
    </Gradient>
  );
}

/** The finish: a check draws itself, particles burst, then the report button springs up. */
function ReportReady({ buttonRef, onOpen }: { buttonRef: React.RefObject<ViewInstance | null>; onOpen: () => void }) {
  const [burst, setBurst] = useState(0);
  const text = useRef(new Animated.Value(0)).current;
  const btn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const t = setTimeout(() => setBurst(1), 700); // as the check lands
    Animated.sequence([
      Animated.delay(650),
      Animated.timing(text, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(btn, { toValue: 1, speed: 9, bounciness: 10, useNativeDriver: true }),
    ]).start();
    return () => clearTimeout(t);
  }, [text, btn]);
  const lift = (v: Animated.Value, d: number) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [d, 0] }) }] });
  return (
    <View style={{ gap: 14, alignItems: 'center' }}>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Burst trigger={burst} count={20} distance={120} />
        <DrawCheck size={76} />
      </View>
      <Animated.View style={[{ alignItems: 'center', gap: 2 }, lift(text, 12)]}>
        <Text style={font(18, 800, colors.navy900)}>Your report is ready</Text>
        <Text style={font(14, 500, colors.slate600)}>We've matched you with a doctor.</Text>
      </Animated.View>
      <Animated.View ref={buttonRef} collapsable={false} style={[{ alignSelf: 'stretch' }, lift(btn, 30)]}>
        <PrimaryButton label="View my report" icon="file" onPress={onOpen} />
      </Animated.View>
    </View>
  );
}

/** Current question in large type; fades up when it changes. Shows "Thinking" while the next one is on its way. */
function Caption({ text, thinking }: { text: string; thinking: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [text, thinking, v]);
  if (thinking) {
    return (
      <Animated.View style={{ minHeight: 58, alignItems: 'center', justifyContent: 'center', opacity: v }}>
        <Thinking size={22} />
      </Animated.View>
    );
  }
  return (
    <Animated.Text
      accessibilityLiveRegion="polite"
      style={[
        font(22, 700, colors.navy900, { letterSpacing: -0.4, lineHeight: 1.3 }),
        { textAlign: 'center', minHeight: 58, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] },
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
  return (
    <View style={[s.bubble, s.ai, { paddingVertical: 14 }]}>
      <Thinking size={16} />
    </View>
  );
}

/** "Thinking" followed by three dots that pulse in turn. */
function Thinking({ size }: { size: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  const dot = Math.round(size * 0.32);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Math.round(size * 0.3) }} accessibilityLabel="Thinking" accessibilityLiveRegion="polite">
      <Text style={font(size, 700, colors.slate600, { letterSpacing: -0.2 })}>Thinking</Text>
      <View style={{ flexDirection: 'row', gap: Math.round(dot * 0.7), paddingTop: Math.round(size * 0.25) }}>
        {[0, 1, 2].map(i => (
          <Animated.View
            key={i}
            style={[s.typing, { width: dot, height: dot, borderRadius: dot / 2, opacity: v.interpolate({ inputRange: [0, (i + 0.5) / 3.5, 1], outputRange: [0.25, 1, 0.25] }) }]}
          />
        ))}
      </View>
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
});
