import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Entrance, Field, OnboardingScaffold, PrimaryButton, ScreenIntro, StepHeader, haptic } from '../../components/ds';
import { useStore } from '../../lib/store';
import { colors, font, radii, shadows, type } from '../../lib/theme';

type Units = 'imperial' | 'metric';

export default function Measurements() {
  const { state, updateProfile } = useStore();
  const p = state.profile;
  const [units, setUnits] = useState<Units>('imperial');
  const totalIn = p.heightCm / 2.54;
  const [ft, setFt] = useState(String(Math.floor(totalIn / 12)));
  const [inch, setInch] = useState(String(Math.round(totalIn % 12)));
  const [cm, setCm] = useState(String(Math.round(p.heightCm)));
  const [lb, setLb] = useState(String(Math.round(p.weightKg * 2.20462)));
  const [kg, setKg] = useState(String(Math.round(p.weightKg)));

  const heightCm = units === 'imperial' ? (Number(ft) * 12 + Number(inch)) * 2.54 : Number(cm);
  const weightKg = units === 'imperial' ? Number(lb) / 2.20462 : Number(kg);
  const valid = heightCm > 90 && heightCm < 250 && weightKg > 25 && weightKg < 300;

  // Keep both unit systems in sync when switching.
  const switchUnits = (u: Units) => {
    if (u === units) return;
    haptic.select();
    if (u === 'metric') {
      if (heightCm) setCm(String(Math.round(heightCm)));
      if (weightKg) setKg(String(Math.round(weightKg)));
    } else {
      const t = heightCm / 2.54;
      if (heightCm) {
        setFt(String(Math.floor(t / 12)));
        setInch(String(Math.round(t % 12)));
      }
      if (weightKg) setLb(String(Math.round(weightKg * 2.20462)));
    }
    setUnits(u);
  };

  const next = () => {
    if (!valid) return;
    updateProfile({ heightCm: Math.round(heightCm), weightKg: Math.round(weightKg * 10) / 10 });
    router.push('/onboarding/loading');
  };

  const num = (set: (v: string) => void, max: number) => (t: string) => set(t.replace(/\D/g, '').slice(0, max));
  const unit = (u: string) => <Text style={font(15, 600, colors.slate600)}>{u}</Text>;
  const big = font(26, 800, colors.navy900);

  return (
    <OnboardingScaffold footer={<PrimaryButton label="Create my profile" onPress={next} disabled={!valid} />}>
      <Entrance index={0}>
        <StepHeader step={5} />
      </Entrance>
      <Entrance index={1}>
        <ScreenIntro title="Your height & weight" body="Used for BMI, nutrition targets and safe dosing." />
      </Entrance>
      <Entrance index={2}>
        <Segmented value={units} onChange={switchUnits} />
      </Entrance>
      <Entrance index={3}>
        <Card style={{ gap: 12 }}>
          <Text style={type.label}>Height</Text>
          {units === 'imperial' ? (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Field style={{ flex: 1 }} soft height={64} value={ft} onChangeText={num(setFt, 1)} keyboardType="number-pad" inputStyle={big} suffix={unit('ft')} accessibilityLabel="Height feet" />
              <Field style={{ flex: 1 }} soft height={64} value={inch} onChangeText={num(setInch, 2)} keyboardType="number-pad" inputStyle={big} suffix={unit('in')} accessibilityLabel="Height inches" />
            </View>
          ) : (
            <Field soft height={64} value={cm} onChangeText={num(setCm, 3)} keyboardType="number-pad" inputStyle={big} suffix={unit('cm')} accessibilityLabel="Height in centimeters" />
          )}
        </Card>
      </Entrance>
      <Entrance index={4}>
        <Card style={{ gap: 12 }}>
          <Text style={type.label}>Weight</Text>
          {units === 'imperial' ? (
            <Field soft height={64} value={lb} onChangeText={num(setLb, 3)} keyboardType="number-pad" inputStyle={big} suffix={unit('lb')} accessibilityLabel="Weight in pounds" />
          ) : (
            <Field soft height={64} value={kg} onChangeText={num(setKg, 3)} keyboardType="number-pad" inputStyle={big} suffix={unit('kg')} accessibilityLabel="Weight in kilograms" />
          )}
        </Card>
      </Entrance>
    </OnboardingScaffold>
  );
}

/** Two-option toggle with a sliding white thumb. */
function Segmented({ value, onChange }: { value: Units; onChange: (u: Units) => void }) {
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(value === 'imperial' ? 0 : 1)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: value === 'imperial' ? 0 : 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [value, x]);
  const half = (width - 8) / 2;
  return (
    <View style={s.seg} onLayout={e => setWidth(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      {width > 0 && <Animated.View style={[s.thumb, shadows.segment, { width: half, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, half] }) }] }]} />}
      {(['imperial', 'metric'] as const).map(u => (
        <Pressable key={u} style={s.segItem} onPress={() => onChange(u)} accessibilityRole="tab" accessibilityState={{ selected: value === u }}>
          <Text style={font(15, 700, value === u ? colors.navy900 : colors.slate600)}>{u === 'imperial' ? 'ft / lb' : 'cm / kg'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  seg: { flexDirection: 'row', height: 52, padding: 4, borderRadius: radii.button, backgroundColor: colors.segmentTrack },
  thumb: { position: 'absolute', top: 4, left: 4, bottom: 4, borderRadius: 12, backgroundColor: colors.white },
  segItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
