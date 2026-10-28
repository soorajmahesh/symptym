import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Entrance, Gradient, PressScale, SoftButton, SymptomChip } from '../../components/ds';
import { Icon } from '../../components/Icon';
import { MicOrb } from '../../components/MicOrb';
import { useStore } from '../../lib/store';
import { colors, font, radii, type } from '../../lib/theme';
import { fullName, greeting } from '../../lib/util';

const SYMPTOMS = ['Headache', 'Fever', "Can't sleep", 'Stomach ache'];

export default function Home() {
  const { state } = useStore();
  const pad = useSafeAreaInsets();

  const start = (params: { mode?: 'voice' | 'chat'; symptom?: string }) => router.push({ pathname: '/triage', params });

  return (
    <Gradient name="screenHero" style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: Math.max(pad.top + 9, 32), paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <Entrance index={0} style={s.top}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={font(14, 500, colors.slate600)}>{greeting()}</Text>
            <Text style={font(20, 700, colors.navy900)}>{fullName(state.profile) || 'Welcome'}</Text>
          </View>
          <Bell />
        </Entrance>

        <Entrance index={1} style={{ marginTop: 32 }}>
          <Text style={[type.homeTitle, { textAlign: 'center' }]}>How are you{'\n'}feeling today?</Text>
        </Entrance>

        <Entrance index={2} scaleFrom={0.9} style={{ alignItems: 'center', marginTop: 24, gap: 14 }}>
          <MicOrb listening={false} onPress={() => start({ mode: 'voice' })} />
          <Text style={font(16, 600, colors.navy700)}>Tap to speak</Text>
        </Entrance>

        <Entrance index={3} style={s.chips}>
          {SYMPTOMS.map(sym => (
            <SymptomChip key={sym} label={sym} onPress={() => start({ mode: 'voice', symptom: sym })} />
          ))}
        </Entrance>

        <Entrance index={4} style={{ marginTop: 20 }}>
          <SoftButton label="Chat instead" icon="chat" onPress={() => start({ mode: 'chat' })} />
        </Entrance>
      </ScrollView>
    </Gradient>
  );
}

/** Bell with an unread dot that pops in, and a gentle ring on arrival. */
function Bell() {
  const ring = useRef(new Animated.Value(0)).current;
  const dot = useRef(new Animated.Value(0)).current;
  const play = () => {
    ring.setValue(0);
    Animated.timing(ring, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }).start();
  };
  useEffect(() => {
    Animated.timing(dot, { toValue: 1, duration: 520, delay: 700, easing: Easing.out(Easing.back(2)), useNativeDriver: true }).start();
    const t = setTimeout(play, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const input = Array.from({ length: 21 }, (_, i) => i / 20);
  const rotate = ring.interpolate({ inputRange: input, outputRange: input.map(t => `${Math.sin(t * Math.PI * 5) * 0.28 * (1 - t)}rad`) });
  return (
    <PressScale
      onPress={() => {
        play();
        router.push('/(tabs)/care');
      }}
      scale={0.92}
      accessibilityLabel="Notifications"
      style={s.bell}
    >
      {/* Rotate around the bell's top: shift down, rotate, shift back. */}
      <Animated.View style={{ transform: [{ translateY: -10 }, { rotate }, { translateY: 10 }] }}>
        <Icon name="bell" color={colors.navy900} />
      </Animated.View>
      <Animated.View style={[s.dot, { transform: [{ scale: dot }] }]} />
    </PressScale>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center' },
  bell: { width: 44, height: 44, borderRadius: radii.input, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 10, right: 11, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.sky500, borderWidth: 2, borderColor: colors.white },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 20 },
});
