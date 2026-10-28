import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Card, Entrance, Field, Gradient, OnboardingScaffold, PrimaryButton, PressScale, ScreenIntro, StepHeader } from '../../components/ds';
import { useStore } from '../../lib/store';
import { colors, font, radii } from '../../lib/theme';

const MIN = 13;
const MAX = 100;
const ROW = 52;
const VISIBLE = 7; // rows shown in the wheel

export default function Age() {
  const { state, updateProfile } = useStore();
  const name = state.profile.firstName;
  const [age, setAge] = useState(state.profile.age);
  const [dobMode, setDobMode] = useState(false);
  const [year, setYear] = useState('');

  const yearAge = /^\d{4}$/.test(year) ? new Date().getFullYear() - Number(year) : null;
  const value = dobMode ? yearAge : age;
  const valid = value !== null && value >= MIN && value <= MAX;

  const next = () => {
    if (!valid) return;
    updateProfile({ age: value! });
    router.push('/onboarding/gender');
  };

  return (
    <OnboardingScaffold footer={<PrimaryButton label="Continue" onPress={next} disabled={!valid} />}>
      <Entrance index={0}>
        <StepHeader step={2} />
      </Entrance>
      <Entrance index={1}>
        <ScreenIntro title={name ? `How old are you, ${name}?` : 'How old are you?'} body="Age helps us tailor health advice and dosages." />
      </Entrance>
      <Entrance index={2}>
        {dobMode ? (
          <Card>
            <Field
              label="Year of birth"
              value={year}
              onChangeText={t => setYear(t.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              placeholder="1998"
              autoFocus
              suffix={yearAge !== null ? <Text style={font(15, 600, colors.navy700)}>{yearAge} years</Text> : null}
            />
          </Card>
        ) : (
          <AgeWheel value={age} onChange={setAge} />
        )}
      </Entrance>
      <Entrance index={3} style={{ flexDirection: 'row', justifyContent: 'center' }}>
        <Text style={font(14, 400, colors.slate600)}>{dobMode ? 'Prefer to pick your ' : 'Prefer to enter your '}</Text>
        <PressScale onPress={() => setDobMode(d => !d)}>
          <Text style={font(14, 700, colors.navy700)}>{dobMode ? 'age' : 'date of birth'}</Text>
        </PressScale>
        <Text style={font(14, 400, colors.slate600)}>?</Text>
      </Entrance>
    </OnboardingScaffold>
  );
}

/** Snapping wheel: rows scale and fade with distance from the highlighted center band. */
function AgeWheel({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const y = useRef(new Animated.Value((value - MIN) * ROW)).current;
  const last = useRef(value);
  const ages = Array.from({ length: MAX - MIN + 1 }, (_, i) => MIN + i);
  const pad = ((VISIBLE - 1) / 2) * ROW;

  return (
    <View style={s.card}>
      <Gradient name="tile" style={s.band} />
      <Animated.ScrollView
        style={{ height: VISIBLE * ROW }}
        contentContainerStyle={{ paddingVertical: pad }}
        contentOffset={{ x: 0, y: (value - MIN) * ROW }}
        snapToInterval={ROW}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
          useNativeDriver: true,
          listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
            const v = Math.min(MAX, Math.max(MIN, MIN + Math.round(e.nativeEvent.contentOffset.y / ROW)));
            if (v !== last.current) {
              last.current = v;
              Haptics.selectionAsync().catch(() => {});
              onChange(v);
            }
          },
        })}
        accessibilityRole="adjustable"
        accessibilityLabel="Age in years"
        accessibilityValue={{ now: value, min: MIN, max: MAX }}
      >
        {ages.map((a, i) => {
          const center = i * ROW;
          const dist = { inputRange: [center - 3 * ROW, center - ROW, center, center + ROW, center + 3 * ROW], extrapolate: 'clamp' as const };
          const scale = y.interpolate({ ...dist, outputRange: [0.7, 0.85, 1, 0.85, 0.7] });
          const opacity = y.interpolate({ ...dist, outputRange: [0.35, 0.75, 1, 0.75, 0.35] });
          const selected = a === value;
          return (
            <Animated.View key={a} style={[s.row, { opacity, transform: [{ scale }] }]}>
              <Text style={selected ? font(44, 800, colors.navy900) : font(30, 700, colors.slate700)}>{a}</Text>
              {selected && <Text style={[font(16, 600, colors.navy700), s.years]}>years</Text>}
            </Animated.View>
          );
        })}
      </Animated.ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radii.panel, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, paddingVertical: 12, overflow: 'hidden' },
  band: { position: 'absolute', left: 16, right: 16, top: 12 + 3 * ROW - 6, height: ROW + 12, borderRadius: radii.card },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  years: { position: 'absolute', left: '62%' },
});
