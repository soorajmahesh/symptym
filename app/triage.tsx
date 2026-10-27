import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Chip } from '../components/ui';
import { VoicePulse } from '../components/VoicePulse';
import { bookInPerson } from '../lib/care';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { API_URL, greetingFor, nextTurn } from '../lib/triage';
import type { Consult, Message } from '../lib/types';
import { uid } from '../lib/util';
import { speak, stopSpeaking, useVoiceInput } from '../lib/voice';

type Phase = 'idle' | 'speaking' | 'thinking';

// Step names shown in the header, as in the MVP's "Step 3 of 12" progress.
const STEPS = ['Chief complaint', 'Onset', 'Severity', 'Associated symptoms', 'Treatments tried', 'Anything else', 'Report'];

export default function Triage() {
  const { state, upsertConsult } = useStore();
  const [consultId] = useState(() => uid('c'));
  const [createdAt] = useState(() => Date.now());
  const [messages, setMessages] = useState<Message[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const [draft, setDraft] = useState('');
  const messagesRef = useRef<Message[]>([]);
  const doneRef = useRef(false);
  const pausedRef = useRef(false);
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  const voice = useVoiceInput(text => handleUser(text));

  const answered = messages.filter(m => m.role === 'user').length;
  const stepIndex = done ? STEPS.length - 1 : Math.min(answered, STEPS.length - 2);
  const stepLabel = API_URL ? `Question ${answered + 1}` : `Step ${stepIndex + 1} of ${STEPS.length}: ${STEPS[stepIndex]}`;
  const currentQuestion = [...messages].reverse().find(m => m.role === 'assistant')?.text ?? '';

  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: (stepIndex + 1) / STEPS.length, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [stepIndex, progress]);

  const push = (m: Message) => {
    messagesRef.current = [...messagesRef.current, m];
    setMessages(messagesRef.current);
  };

  const listen = () => {
    if (!doneRef.current && !pausedRef.current && voice.available) voice.start();
  };

  const say = (text: string, then?: () => void) => {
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
    ask(greetingFor(state.profile));
    return () => {
      stopSpeaking();
      voice.stop();
    };
    // Run once when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleUser(text: string) {
    if (doneRef.current || !text.trim()) return;
    Haptics.selectionAsync();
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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      router.replace({ pathname: '/emergency', params: { consultId } });
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    say(result.reply);
  }

  const onOrbPress = () => {
    if (voice.listening) voice.stop();
    else {
      stopSpeaking();
      setPhase('idle');
      pausedRef.current = false;
      setPaused(false);
      listen();
    }
  };

  const repeat = () => {
    voice.stop();
    if (currentQuestion) say(currentQuestion, listen);
  };

  const skip = () => {
    voice.stop();
    stopSpeaking();
    setPhase('idle');
  };

  const togglePause = () => {
    if (paused) {
      pausedRef.current = false;
      setPaused(false);
      listen();
    } else {
      pausedRef.current = true;
      setPaused(true);
      voice.stop();
      stopSpeaking();
      setPhase('idle');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerStyle: { backgroundColor: '#fff' },
          headerShadowVisible: true,
          headerBackVisible: false,
          headerTitleAlign: 'left',
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close" style={{ marginRight: 8 }}>
              <MaterialIcons name="close" size={24} color={colors.text} />
            </Pressable>
          ),
          headerTitle: () => (
            <View>
              <Text style={s.headerTitle}>Symptym Voice Intake</Text>
              <Text style={s.headerSub}>{stepLabel}</Text>
            </View>
          ),
          headerRight: () => (
            <Pressable onPress={() => router.push('/emergency')} style={s.sosBtn} accessibilityLabel="Emergency">
              <MaterialIcons name="emergency" size={20} color={colors.danger} />
              <Text style={s.sosText}>911</Text>
            </Pressable>
          ),
        }}
      />

      <View style={s.progressTrack}>
        <Animated.View
          style={[
            s.progressFill,
            { backgroundColor: done ? colors.accent : colors.primary, width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
          ]}
        />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
        <View style={s.body}>
          <QuestionCard text={currentQuestion || 'Starting pre-visit voice intake...'} thinking={phase === 'thinking'} />

          <VoicePulse listening={voice.listening} speaking={phase === 'speaking'} onPress={onOrbPress} />
          {voice.partial ? (
            <Text style={s.partial}>"{voice.partial}"</Text>
          ) : voice.error === 'audio-capture' ? (
            <Text style={s.partial}>Microphone unavailable here. Type your answer below.</Text>
          ) : null}

          {!done && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} style={{ flexGrow: 0 }}>
                <Chip label="I don't know" color={colors.blueGrey} onPress={() => handleUser("I don't know")} />
                <Chip label="Prefer not to say" color={colors.blueGrey} onPress={() => handleUser('Prefer not to say')} />
                <Chip label="No" color={colors.secondary} onPress={() => handleUser('No')} />
              </ScrollView>
              <View style={s.textBar}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="Type answer or tap mic to speak..."
                  placeholderTextColor="#9E9E9E"
                  style={s.input}
                  onSubmitEditing={() => handleUser(draft)}
                  returnKeyType="send"
                  submitBehavior="submit"
                />
                <Pressable onPress={() => handleUser(draft)} hitSlop={8} accessibilityLabel="Send">
                  <MaterialIcons name="send" size={20} color={colors.primary} />
                </Pressable>
              </View>
            </>
          )}

          <View style={s.transcript}>
            <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 12, gap: 8 }} onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
              {messages.map(m => (
                <Bubble key={m.id} message={m} />
              ))}
            </ScrollView>
          </View>

          {done && (
            <View style={s.complete}>
              <MaterialIcons name="check-circle" size={28} color={colors.ok} />
              <Text style={s.completeText}>Intake complete! Your clinical report is ready.</Text>
              <Button title="View Report" icon="description" variant="success" onPress={() => router.replace(`/report/${consultId}`)} />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>

      <View style={s.bottomBar}>
        <BarButton icon="replay" label="Repeat" onPress={repeat} />
        <BarButton icon="skip-next" label="Skip" onPress={skip} />
        <BarButton icon={paused ? 'play-arrow' : 'pause'} label={paused ? 'Resume' : 'Pause'} onPress={togglePause} />
      </View>
    </SafeAreaView>
  );
}

/** Large caption card for the current question; fades in when the question changes. */
function QuestionCard({ text, thinking }: { text: string; thinking: boolean }) {
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [text, fade]);
  return (
    <View style={s.card}>
      <View style={s.cardHead}>
        <MaterialIcons name="record-voice-over" size={20} color={colors.primary} />
        <Text style={s.cardLabel}>{thinking ? 'THINKING…' : 'CURRENT QUESTION (CAPTIONS)'}</Text>
      </View>
      <Animated.Text
        accessibilityLiveRegion="polite"
        style={[s.question, { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}
      >
        {text}
      </Animated.Text>
    </View>
  );
}

/** Transcript bubble that slides in from its own side. */
function Bubble({ message }: { message: Message }) {
  const isAi = message.role === 'assistant';
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 5 }).start();
  }, [v]);
  return (
    <Animated.View
      style={[
        s.bubble,
        isAi ? s.aiBubble : s.userBubble,
        { opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [isAi ? -16 : 16, 0] }) }] },
      ]}
    >
      <Text style={[s.speaker, { color: isAi ? colors.blueGrey : '#0D47A1' }]}>{isAi ? 'AI' : 'PATIENT'}</Text>
      <Text style={s.bubbleText}>{message.text}</Text>
    </Animated.View>
  );
}

function BarButton({ icon, label, onPress }: { icon: ComponentProps<typeof MaterialIcons>['name']; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.barBtn, pressed && { opacity: 0.6 }]}>
      <MaterialIcons name={icon} size={22} color={colors.primary} />
      <Text style={s.barText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  headerTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  headerSub: { fontSize: 12, color: colors.subtle },
  sosBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
  sosText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
  progressTrack: { height: 4, backgroundColor: colors.border },
  progressFill: { height: 4 },
  body: { flex: 1, paddingHorizontal: 20, paddingTop: 12, gap: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  cardLabel: { fontSize: 11, fontWeight: '700', color: colors.muted, letterSpacing: 0.8 },
  question: { fontSize: 18, fontWeight: '600', color: colors.text, lineHeight: 25 },
  partial: { textAlign: 'center', color: colors.subtle, fontStyle: 'italic', marginTop: -4 },
  chips: { gap: 8, paddingHorizontal: 2, justifyContent: 'center', flexGrow: 1 },
  textBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 24, borderWidth: 1, borderColor: colors.borderStrong, paddingHorizontal: 16, paddingVertical: 4 },
  input: { flex: 1, fontSize: 14, paddingVertical: 10, color: colors.text },
  transcript: { flex: 1, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: colors.border, minHeight: 80 },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
  aiBubble: { alignSelf: 'flex-start', backgroundColor: colors.aiBubble },
  userBubble: { alignSelf: 'flex-end', backgroundColor: colors.primarySoft, alignItems: 'flex-end' },
  speaker: { fontSize: 10, fontWeight: '700', marginBottom: 2 },
  bubbleText: { fontSize: 14, color: colors.text, lineHeight: 19 },
  complete: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, backgroundColor: colors.okSoft, borderRadius: 12, borderWidth: 1, borderColor: '#66BB6A', marginBottom: 8 },
  completeText: { flex: 1, fontWeight: '700', color: colors.text },
  bottomBar: { flexDirection: 'row', justifyContent: 'space-evenly', paddingVertical: 8, backgroundColor: '#fff', borderTopWidth: 1, borderColor: colors.borderStrong },
  barBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8 },
  barText: { color: colors.primary, fontWeight: '600', fontSize: 15 },
});
